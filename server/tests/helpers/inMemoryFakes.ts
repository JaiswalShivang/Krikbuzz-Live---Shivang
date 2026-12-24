import { randomUUID } from "node:crypto";
import type { Express } from "express";
import type { AppConfig } from "../../src/config/env.js";
import { AppError } from "../../src/core/errors/AppError.js";
import type {
  CachedBallsRange,
  IBallCache,
} from "../../src/core/interfaces/IBallCache.js";
import type { IChatRepository } from "../../src/core/interfaces/IChatRepository.js";
import type { IInningsSummaryRepository } from "../../src/core/interfaces/IInningsSummaryRepository.js";
import type { ILogger } from "../../src/core/interfaces/ILogger.js";
import type {
  IMatchRepository,
  NextBallTransactionResult,
  UpsertMatchInput,
} from "../../src/core/interfaces/IMatchRepository.js";
import type {
  CreatePredictionInput,
  IPredictionRepository,
  PredictionScoreUpdate,
  PredictionWithUser,
} from "../../src/core/interfaces/IPredictionRepository.js";
import type {
  IPubSubBus,
  PubSubHandler,
} from "../../src/core/interfaces/IPubSubBus.js";
import type { IRateLimiter } from "../../src/core/interfaces/IRateLimiter.js";
import type {
  CreateUserInput,
  IUserRepository,
} from "../../src/core/interfaces/IUserRepository.js";
import type {
  BallRecord,
  ChatMessageRecord,
  CreateBallInput,
  InningsSummaryRecord,
  MatchRecord,
  MatchScorecard,
  MatchStatusType,
  PredictionRecord,
  StoredUser,
} from "../../src/core/types/domain.js";
import { createApp } from "../../src/http/createApp.js";
import { BcryptPasswordHasher } from "../../src/infrastructure/BcryptPasswordHasher.js";
import { JwtTokenService } from "../../src/infrastructure/JwtTokenService.js";
import { NoopLlmProvider } from "../../src/infrastructure/llm/NoopLlmProvider.js";
import { AiMatchService } from "../../src/services/AiMatchService.js";
import { AuthService } from "../../src/services/AuthService.js";
import { BallGenerator } from "../../src/services/BallGenerator.js";
import { ChatService } from "../../src/services/ChatService.js";
import { MatchContextBuilder } from "../../src/services/MatchContextBuilder.js";
import { MatchService } from "../../src/services/MatchService.js";
import { MatchSimulationService } from "../../src/services/MatchSimulationService.js";
import { ModerationService } from "../../src/services/ModerationService.js";
import { PredictionService } from "../../src/services/PredictionService.js";
import { ScorecardCalculator } from "../../src/services/ScorecardCalculator.js";
import { OverScoringObserver } from "../../src/services/observers/OverScoringObserver.js";

export class SilentLogger implements ILogger {
  info(): void {}
  warn(): void {}
  error(): void {}
}

export class InMemoryUserRepository implements IUserRepository {
  private readonly usersById = new Map<string, StoredUser>();
  private readonly usersByEmail = new Map<string, StoredUser>();

  async findByEmail(email: string): Promise<StoredUser | null> {
    return this.usersByEmail.get(email) ?? null;
  }

  async findById(id: string): Promise<StoredUser | null> {
    return this.usersById.get(id) ?? null;
  }

  async create(input: CreateUserInput): Promise<StoredUser> {
    if (this.usersByEmail.has(input.email)) {
      throw new AppError(409, "An account with this email already exists");
    }
    const user: StoredUser = {
      id: randomUUID(),
      email: input.email,
      passwordHash: input.passwordHash,
      name: input.name,
      role: input.role,
    };
    this.usersById.set(user.id, user);
    this.usersByEmail.set(user.email, user);
    return user;
  }

  async upsertSeedUser(input: CreateUserInput): Promise<StoredUser> {
    const existing = this.usersByEmail.get(input.email);
    if (existing) {
      return existing;
    }
    return this.create(input);
  }
}

export class InMemoryMatchRepository implements IMatchRepository {
  private readonly matches = new Map<string, MatchRecord>();
  private readonly ballsByMatch = new Map<string, BallRecord[]>();

  seedMatch(match: MatchRecord): void {
    this.matches.set(match.id, match);
    if (!this.ballsByMatch.has(match.id)) {
      this.ballsByMatch.set(match.id, []);
    }
  }

  seedBall(ball: BallRecord): void {
    const list = this.ballsByMatch.get(ball.matchId) ?? [];
    list.push(ball);
    list.sort((a, b) => a.seq - b.seq);
    this.ballsByMatch.set(ball.matchId, list);
  }

  async findAll(): Promise<readonly MatchRecord[]> {
    return Array.from(this.matches.values());
  }

  async findById(id: string): Promise<MatchRecord | null> {
    return this.matches.get(id) ?? null;
  }

  async upsertSeedMatch(input: UpsertMatchInput): Promise<MatchRecord> {
    const existing = this.matches.get(input.id);
    if (existing) {
      return existing;
    }
    const record: MatchRecord = { ...input };
    this.seedMatch(record);
    return record;
  }

  async getBallsByMatch(matchId: string): Promise<readonly BallRecord[]> {
    return [...(this.ballsByMatch.get(matchId) ?? [])];
  }

  async getBallsSince(
    matchId: string,
    sinceSeq: number,
  ): Promise<readonly BallRecord[]> {
    return (this.ballsByMatch.get(matchId) ?? []).filter(
      (ball) => ball.seq > sinceSeq,
    );
  }

  async updateBallCommentary(
    ballId: string,
    commentary: string,
  ): Promise<BallRecord> {
    for (const [matchId, balls] of this.ballsByMatch.entries()) {
      const idx = balls.findIndex((ball) => ball.id === ballId);
      if (idx !== -1) {
        const current = balls[idx]!;
        const updated: BallRecord = { ...current, commentary };
        balls[idx] = updated;
        this.ballsByMatch.set(matchId, balls);
        return updated;
      }
    }
    throw new AppError(404, `Ball not found: ${ballId}`);
  }

  async persistNextBall(
    matchId: string,
    allowAutoReset: boolean,
    buildNextBall: (
      match: MatchRecord,
      existingBalls: readonly BallRecord[],
      nextSeq: number,
    ) => {
      ball: CreateBallInput;
      nextInnings: number;
      nextStatus: MatchStatusType;
      resetFirst: boolean;
    },
  ): Promise<NextBallTransactionResult> {
    const match = this.matches.get(matchId);
    if (!match) {
      throw new AppError(404, `Match not found: ${matchId}`);
    }

    const existing = this.ballsByMatch.get(matchId) ?? [];
    const lastSeq = Math.max(match.lastSeq ?? 0, existing.at(-1)?.seq ?? 0);
    const plan = buildNextBall(match, existing, lastSeq + 1);

    let baseBalls = existing;
    let wasReset = false;
    if (plan.resetFirst) {
      if (!allowAutoReset) {
        throw new AppError(409, `Match ${matchId} is already completed`);
      }
      baseBalls = [];
      wasReset = true;
    }

    const createdBall: BallRecord = {
      id: randomUUID(),
      ...plan.ball,
      seq: plan.ball.seq,
      createdAt: new Date(),
    };

    const nextBalls = [...baseBalls, createdBall];
    this.ballsByMatch.set(matchId, nextBalls);

    const updatedMatch: MatchRecord = {
      ...match,
      currentInnings: plan.nextInnings,
      status: plan.nextStatus,
      lastSeq: createdBall.seq,
      cycleStartSeq: wasReset ? createdBall.seq : (match.cycleStartSeq ?? 1),
    };
    this.matches.set(matchId, updatedMatch);

    return {
      ball: createdBall,
      allBalls: nextBalls,
      updatedMatch,
      wasReset,
    };
  }
}

export class InMemoryPredictionRepository implements IPredictionRepository {
  private readonly records: PredictionRecord[] = [];

  constructor(private readonly users: IUserRepository) {}

  async findByUniqueKey(
    matchId: string,
    userId: string,
    innings: number,
    over: number,
  ): Promise<PredictionRecord | null> {
    return (
      this.records.find(
        (r) =>
          r.matchId === matchId &&
          r.userId === userId &&
          r.innings === innings &&
          r.over === over,
      ) ?? null
    );
  }

  async create(input: CreatePredictionInput): Promise<PredictionRecord> {
    const record: PredictionRecord = {
      id: randomUUID(),
      matchId: input.matchId,
      userId: input.userId,
      innings: input.innings,
      over: input.over,
      bucket: input.bucket,
      points: null,
      scored: false,
    };
    this.records.push(record);
    return record;
  }

  async findUnscoredForOver(
    matchId: string,
    innings: number,
    over: number,
  ): Promise<readonly PredictionRecord[]> {
    return this.records.filter(
      (r) =>
        r.matchId === matchId &&
        r.innings === innings &&
        r.over === over &&
        !r.scored,
    );
  }

  async applyScores(updates: readonly PredictionScoreUpdate[]): Promise<void> {
    for (const update of updates) {
      const idx = this.records.findIndex((r) => r.id === update.id);
      if (idx !== -1) {
        const current = this.records[idx]!;
        this.records[idx] = {
          ...current,
          points: update.points,
          scored: true,
        };
      }
    }
  }

  async findAllWithUsersByMatch(
    matchId: string,
  ): Promise<readonly PredictionWithUser[]> {
    const matching = this.records.filter((r) => r.matchId === matchId);
    const result: PredictionWithUser[] = [];
    for (const row of matching) {
      const user = await this.users.findById(row.userId);
      result.push({
        id: row.id,
        userId: row.userId,
        userName: user?.name ?? "Unknown",
        points: row.points,
        scored: row.scored,
      });
    }
    return result;
  }

  async findByUserAndMatch(
    matchId: string,
    userId: string,
  ): Promise<readonly PredictionRecord[]> {
    return this.records.filter(
      (r) => r.matchId === matchId && r.userId === userId,
    );
  }
}

export class InMemoryChatRepository implements IChatRepository {
  readonly messages: ChatMessageRecord[] = [];

  async create(input: {
    matchId: string;
    userId: string;
    userName: string;
    text: string;
  }): Promise<ChatMessageRecord> {
    const record: ChatMessageRecord = {
      id: randomUUID(),
      matchId: input.matchId,
      userId: input.userId,
      userName: input.userName,
      text: input.text,
      createdAt: new Date(),
    };
    this.messages.push(record);
    return record;
  }

  async findRecentByMatch(
    matchId: string,
    limit: number,
  ): Promise<readonly ChatMessageRecord[]> {
    return this.messages
      .filter((m) => m.matchId === matchId)
      .slice(-limit);
  }
}

export class InMemoryInningsSummaryRepository
  implements IInningsSummaryRepository
{
  private readonly records = new Map<string, InningsSummaryRecord>();

  async upsert(
    matchId: string,
    innings: number,
    highlights: readonly string[],
  ): Promise<InningsSummaryRecord> {
    const record: InningsSummaryRecord = {
      id: randomUUID(),
      matchId,
      innings,
      highlights: [...highlights],
      createdAt: new Date(),
    };
    this.records.set(`${matchId}:${innings}`, record);
    return record;
  }

  async findByMatch(matchId: string): Promise<readonly InningsSummaryRecord[]> {
    return Array.from(this.records.values()).filter(
      (r) => r.matchId === matchId,
    );
  }
}

export class InMemoryBallCache implements IBallCache {
  private readonly ballsByMatch = new Map<string, BallRecord[]>();
  private readonly scorecards = new Map<string, MatchScorecard>();
  private readonly cycleStarts = new Map<string, number>();

  async connect(): Promise<void> {}
  async disconnect(): Promise<void> {}

  async appendBall(matchId: string, ball: BallRecord): Promise<void> {
    const list = (this.ballsByMatch.get(matchId) ?? []).filter(
      (b) => b.seq !== ball.seq,
    );
    list.push(ball);
    list.sort((a, b) => a.seq - b.seq);
    this.ballsByMatch.set(matchId, list.slice(-200));
  }

  async getRecentBalls(
    matchId: string,
    count: number,
  ): Promise<readonly BallRecord[]> {
    return (this.ballsByMatch.get(matchId) ?? []).slice(-count);
  }

  async getBallsSince(
    matchId: string,
    sinceSeq: number,
  ): Promise<CachedBallsRange> {
    const list = this.ballsByMatch.get(matchId) ?? [];
    return {
      balls: list.filter((b) => b.seq > sinceSeq),
      minSeq: list[0]?.seq ?? null,
      maxSeq: list.at(-1)?.seq ?? null,
      cycleStartSeq: this.cycleStarts.get(matchId) ?? null,
    };
  }

  async setLatestScorecard(
    matchId: string,
    scorecard: MatchScorecard,
  ): Promise<void> {
    this.scorecards.set(matchId, scorecard);
  }

  async getLatestScorecard(matchId: string): Promise<MatchScorecard | null> {
    return this.scorecards.get(matchId) ?? null;
  }

  async setCycleStartSeq(matchId: string, cycleStartSeq: number): Promise<void> {
    this.cycleStarts.set(matchId, cycleStartSeq);
  }

  async clearMatch(matchId: string): Promise<void> {
    this.ballsByMatch.delete(matchId);
    this.scorecards.delete(matchId);
    this.cycleStarts.delete(matchId);
  }
}

export class InMemoryPubSubBus implements IPubSubBus {
  readonly published: Array<{ channel: string; payload: string }> = [];
  private readonly handlers = new Map<string, Set<PubSubHandler>>();

  async connect(): Promise<void> {}
  async disconnect(): Promise<void> {}
  async isHealthy(): Promise<boolean> {
    return true;
  }

  async publish(channel: string, payload: string): Promise<number> {
    this.published.push({ channel, payload });
    const set = this.handlers.get(channel);
    if (!set) {
      return 0;
    }
    for (const handler of set) {
      handler(channel, payload);
    }
    return set.size;
  }

  async subscribe(channel: string, handler: PubSubHandler): Promise<void> {
    const set = this.handlers.get(channel) ?? new Set<PubSubHandler>();
    set.add(handler);
    this.handlers.set(channel, set);
  }

  async unsubscribe(channel: string): Promise<void> {
    this.handlers.delete(channel);
  }

  async getSubscriberCount(channel: string): Promise<number> {
    return this.handlers.get(channel)?.size ?? 0;
  }
}

export class InMemorySlidingWindowRateLimiter implements IRateLimiter {
  private readonly buckets = new Map<string, number[]>();

  async connect(): Promise<void> {}
  async disconnect(): Promise<void> {}

  async allow(
    key: string,
    maxRequests: number,
    windowMs: number,
  ): Promise<boolean> {
    const now = Date.now();
    const active = (this.buckets.get(key) ?? []).filter(
      (timestamp) => now - timestamp < windowMs,
    );
    if (active.length >= maxRequests) {
      this.buckets.set(key, active);
      return false;
    }
    active.push(now);
    this.buckets.set(key, active);
    return true;
  }
}

export interface TestHarness {
  readonly app: Express;
  readonly users: InMemoryUserRepository;
  readonly matches: InMemoryMatchRepository;
  readonly predictions: InMemoryPredictionRepository;
  readonly chat: InMemoryChatRepository;
  readonly summaries: InMemoryInningsSummaryRepository;
  readonly pubSub: InMemoryPubSubBus;
  readonly predictionService: PredictionService;
  readonly simulationService: MatchSimulationService;
  readonly adminEmail: string;
  readonly adminPassword: string;
}

export async function createTestHarness(): Promise<TestHarness> {
  const config: AppConfig = {
    port: 4000,
    nodeEnv: "test",
    instanceId: "test-api",
    databaseUrl: "postgresql://test",
    redisUrl: "redis://test",
    frontendUrls: ["http://localhost:3000"],
    jwtSecret: "test-jwt-secret-key-at-least-32-chars",
    jwtExpiresIn: "1h",
    adminEmail: "admin@krikbuzz.live",
    adminPassword: "AdminTestPassword!",
    adminName: "Test Admin",
    runSimulator: false,
    runSeed: false,
    simulatorIntervalMs: 2500,
    ballCacheLimit: 250,
    maxWsConnections: 5000,
    wsPath: "/ws",
    wsHeartbeatIntervalMs: 30000,
    wsMaxPayloadBytes: 65536,
    llmApiKey: null,
    llmProvider: "auto",
    llmModel: null,
    llmFallbackApiKey: null,
    llmFallbackProvider: "auto",
    llmFallbackModel: null,
    chatRateLimitMax: 5,
    chatRateLimitWindowMs: 10000,
    authRateLimitMax: 30,
    authRateLimitWindowMs: 60000,
  };

  const logger = new SilentLogger();
  const users = new InMemoryUserRepository();
  const matches = new InMemoryMatchRepository();
  const predictions = new InMemoryPredictionRepository(users);
  const chat = new InMemoryChatRepository();
  const summaries = new InMemoryInningsSummaryRepository();
  const ballCache = new InMemoryBallCache();
  const pubSub = new InMemoryPubSubBus();
  const rateLimiter = new InMemorySlidingWindowRateLimiter();
  const hasher = new BcryptPasswordHasher(4);
  const tokens = new JwtTokenService(config.jwtSecret, config.jwtExpiresIn);
  const llm = new NoopLlmProvider();

  await users.upsertSeedUser({
    email: config.adminEmail,
    passwordHash: await hasher.hash(config.adminPassword),
    name: config.adminName,
    role: "ADMIN",
  });

  matches.seedMatch({
    id: "demo",
    title: "IND vs AUS - Live T5",
    teamA: "IND",
    teamB: "AUS",
    status: "LIVE",
    currentInnings: 1,
    totalOvers: 5,
  });

  const calculator = new ScorecardCalculator();
  const generator = new BallGenerator(calculator);
  const contextBuilder = new MatchContextBuilder(calculator);
  const authService = new AuthService(users, hasher, tokens);
  const matchService = new MatchService(matches, calculator, summaries);
  const predictionService = new PredictionService(
    matches,
    predictions,
    calculator,
    pubSub,
    config.instanceId,
    logger,
  );
  const moderationService = new ModerationService(llm);
  const chatService = new ChatService(
    matches,
    chat,
    rateLimiter,
    moderationService,
    pubSub,
    config.instanceId,
    config.chatRateLimitMax,
    config.chatRateLimitWindowMs,
  );
  const aiService = new AiMatchService(
    matches,
    summaries,
    contextBuilder,
    llm,
    pubSub,
    config.instanceId,
    logger,
  );
  const simulationService = new MatchSimulationService(
    matches,
    generator,
    calculator,
    ballCache,
    pubSub,
    config.instanceId,
    logger,
    [new OverScoringObserver(predictionService, logger)],
  );

  const app = createApp({
    config,
    logger,
    authService,
    matchService,
    simulationService,
    predictionService,
    chatService,
    aiService,
  });

  return {
    app,
    users,
    matches,
    predictions,
    chat,
    summaries,
    pubSub,
    predictionService,
    simulationService,
    adminEmail: config.adminEmail,
    adminPassword: config.adminPassword,
  };
}
