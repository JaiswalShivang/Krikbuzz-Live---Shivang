import { createServer } from "node:http";
import { describe, expect, it } from "vitest";
import WebSocket from "ws";
import type { AppConfig } from "../../src/config/env.js";
import type {
  CachedBallsRange,
  IBallCache,
} from "../../src/core/interfaces/IBallCache.js";
import type {
  BallRecord,
  MatchRecord,
  MatchScorecard,
} from "../../src/core/types/domain.js";
import { WebSocketGateway } from "../../src/realtime/WebSocketGateway.js";
import { PingHandler } from "../../src/realtime/handlers/PingHandler.js";
import { WsMessageRouter } from "../../src/realtime/WsMessageRouter.js";
import { BallReplayService } from "../../src/services/BallReplayService.js";
import { ScorecardCalculator } from "../../src/services/ScorecardCalculator.js";
import {
  InMemoryBallCache,
  InMemoryMatchRepository,
  InMemoryPubSubBus,
  SilentLogger,
} from "../helpers/inMemoryFakes.js";

function makeBall(overrides: Partial<BallRecord> & { seq: number }): BallRecord {
  return {
    id: `b-${overrides.seq}`,
    matchId: "demo",
    innings: 1,
    over: 0,
    ballInOver: 1,
    isLegal: true,
    runs: 1,
    extras: 0,
    extraType: null,
    isWicket: false,
    wicketType: null,
    batter: "R. Sharma",
    bowler: "M. Starc",
    commentary: null,
    createdAt: new Date(),
    ...overrides,
  };
}

class DelayedOverlapBallCache implements IBallCache {
  private readonly inner = new InMemoryBallCache();
  private readonly onLookupDelay?: () => Promise<void>;

  constructor(onLookupDelay?: () => Promise<void>) {
    this.onLookupDelay = onLookupDelay;
  }

  async connect(): Promise<void> {}
  async disconnect(): Promise<void> {}

  async appendBall(matchId: string, ball: BallRecord): Promise<void> {
    await this.inner.appendBall(matchId, ball);
  }

  async getRecentBalls(
    matchId: string,
    count: number,
  ): Promise<readonly BallRecord[]> {
    return this.inner.getRecentBalls(matchId, count);
  }

  async getBallsSince(
    matchId: string,
    sinceSeq: number,
  ): Promise<CachedBallsRange> {
    const result = await this.inner.getBallsSince(matchId, sinceSeq);
    if (this.onLookupDelay) {
      await this.onLookupDelay();
    }
    return result;
  }

  async setLatestScorecard(
    matchId: string,
    scorecard: MatchScorecard,
  ): Promise<void> {
    await this.inner.setLatestScorecard(matchId, scorecard);
  }

  async getLatestScorecard(matchId: string) {
    return this.inner.getLatestScorecard(matchId);
  }

  async setCycleStartSeq(matchId: string, cycleStartSeq: number): Promise<void> {
    await this.inner.setCycleStartSeq(matchId, cycleStartSeq);
  }

  async clearMatch(matchId: string): Promise<void> {
    await this.inner.clearMatch(matchId);
  }
}

const TEST_CONFIG: AppConfig = {
  port: 0,
  nodeEnv: "test",
  instanceId: "test-ws",
  databaseUrl: "postgresql://test",
  redisUrl: "redis://test",
  frontendUrls: ["http://localhost:3000"],
  jwtSecret: "test-jwt-secret-key-at-least-32-chars",
  jwtExpiresIn: "1h",
  adminEmail: "admin@krikbuzz.live",
  adminPassword: "Admin@123456",
  adminName: "Admin",
  runSimulator: false,
  runSeed: false,
  simulatorIntervalMs: 2500,
  ballCacheLimit: 250,
  maxWsConnections: 100,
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

describe("ScorecardCalculator edge-case cricket math", () => {
  const calculator = new ScorecardCalculator();
  const match: MatchRecord = {
    id: "demo",
    title: "IND vs AUS",
    teamA: "IND",
    teamB: "AUS",
    status: "LIVE",
    currentInnings: 1,
    totalOvers: 5,
  };

  it("returns runRate 0 without NaN when zero legal balls exist, even with wides or no-balls", () => {
    const empty = calculator.calculate(match, []);
    expect(empty.overs).toBe("0.0");
    expect(empty.runRate).toBe(0);
    expect(Number.isNaN(empty.runRate)).toBe(false);

    const extrasOnly = calculator.calculate(match, [
      makeBall({ seq: 1, isLegal: false, runs: 0, extras: 1, extraType: "WD" }),
      makeBall({ seq: 2, isLegal: false, runs: 4, extras: 1, extraType: "NB" }),
    ]);
    expect(extrasOnly.runs).toBe(6);
    expect(extrasOnly.legalBalls).toBe(0);
    expect(extrasOnly.overs).toBe("0.0");
    expect(extrasOnly.runRate).toBe(0);
    expect(Number.isFinite(extrasOnly.runRate)).toBe(true);
  });

  it("holds 0.5 on wide and no-ball and advances strictly to 1.0 on the 6th legal ball", () => {
    const balls = [
      makeBall({ seq: 1, over: 0, ballInOver: 1 }),
      makeBall({ seq: 2, over: 0, ballInOver: 2 }),
      makeBall({ seq: 3, over: 0, ballInOver: 3 }),
      makeBall({ seq: 4, over: 0, ballInOver: 4 }),
      makeBall({ seq: 5, over: 0, ballInOver: 5 }),
    ];
    expect(calculator.calculate(match, balls).overs).toBe("0.5");

    balls.push(
      makeBall({
        seq: 6,
        over: 0,
        ballInOver: 5,
        isLegal: false,
        runs: 0,
        extras: 1,
        extraType: "WD",
      }),
    );
    expect(calculator.calculate(match, balls).overs).toBe("0.5");

    balls.push(
      makeBall({
        seq: 7,
        over: 0,
        ballInOver: 5,
        isLegal: false,
        runs: 0,
        extras: 1,
        extraType: "NB",
      }),
    );
    expect(calculator.calculate(match, balls).overs).toBe("0.5");

    balls.push(makeBall({ seq: 8, over: 0, ballInOver: 6 }));
    expect(calculator.calculate(match, balls).overs).toBe("1.0");
  });
});

describe("WebSocketGateway replay buffer race deduplication & rollover", () => {
  it("buffers overlapping live Pub/Sub balls during async replay without gaps or duplicates", async () => {
    const pubSub = new InMemoryPubSubBus();
    const matches = new InMemoryMatchRepository();
    const calculator = new ScorecardCalculator();
    const logger = new SilentLogger();
    const match: MatchRecord = {
      id: "demo",
      title: "IND vs AUS",
      teamA: "IND",
      teamB: "AUS",
      status: "LIVE",
      currentInnings: 1,
      totalOvers: 5,
    };
    matches.seedMatch(match);

    let firedMidReplay = false;
    const ballCache = new DelayedOverlapBallCache(async () => {
      if (firedMidReplay) {
        return;
      }
      firedMidReplay = true;
      await new Promise((r) => setTimeout(r, 25));
      for (const liveSeq of [4, 5]) {
        const liveBall = makeBall({ seq: liveSeq, ballInOver: liveSeq });
        await pubSub.publish(
          "match:demo",
          JSON.stringify({
            type: "ball",
            matchId: "demo",
            seq: liveSeq,
            instanceId: "test-ws",
            timestamp: new Date().toISOString(),
            payload: { ball: liveBall, scorecard: null },
          }),
        );
      }
    });

    for (const seq of [1, 2, 3, 4]) {
      const ball = makeBall({ seq, ballInOver: seq });
      matches.seedBall(ball);
      await ballCache.appendBall("demo", ball);
    }

    const replayService = new BallReplayService(
      ballCache,
      matches,
      calculator,
      logger,
    );
    const router = new WsMessageRouter().register(new PingHandler());
    const gateway = new WebSocketGateway(
      TEST_CONFIG,
      pubSub,
      replayService,
      router,
      logger,
    );

    const server = createServer();
    await gateway.attach(server);
    await new Promise<void>((resolve) => server.listen(0, "127.0.0.1", resolve));

    const addr = server.address() as { port: number };
    const ws = new WebSocket(
      `ws://127.0.0.1:${addr.port}/ws?matchId=demo&since=1`,
    );

    const receivedSeqs: number[] = [];
    const types: string[] = [];

    await new Promise<void>((resolve, reject) => {
      const timer = setTimeout(() => reject(new Error("WS test timeout")), 5000);
      ws.on("message", (raw) => {
        const msg = JSON.parse(raw.toString()) as { type: string; seq?: number };
        types.push(msg.type);
        if (msg.type === "ball" && typeof msg.seq === "number") {
          receivedSeqs.push(msg.seq);
        }
        if (msg.type === "replay_complete") {
          clearTimeout(timer);
          resolve();
        }
      });
      ws.on("error", reject);
    });

    expect(receivedSeqs).toEqual([2, 3, 4, 5]);
    expect(types.indexOf("replay_complete")).toBeGreaterThan(-1);

    ws.close();
    await gateway.close();
    await new Promise<void>((resolve) => server.close(() => resolve()));
  });

  it("emits match_reset and replays current loop when reconnecting with sinceSeq from before rollover", async () => {
    const pubSub = new InMemoryPubSubBus();
    const matches = new InMemoryMatchRepository();
    const calculator = new ScorecardCalculator();
    const logger = new SilentLogger();
    matches.seedMatch({
      id: "demo",
      title: "IND vs AUS",
      teamA: "IND",
      teamB: "AUS",
      status: "LIVE",
      currentInnings: 1,
      totalOvers: 5,
    });

    const ballCache = new InMemoryBallCache();
    for (const seq of [1, 2, 3]) {
      const ball = makeBall({ seq, ballInOver: seq });
      matches.seedBall(ball);
      await ballCache.appendBall("demo", ball);
    }

    const replayService = new BallReplayService(
      ballCache,
      matches,
      calculator,
      logger,
    );
    const router = new WsMessageRouter().register(new PingHandler());
    const gateway = new WebSocketGateway(
      TEST_CONFIG,
      pubSub,
      replayService,
      router,
      logger,
    );

    const server = createServer();
    await gateway.attach(server);
    await new Promise<void>((resolve) => server.listen(0, "127.0.0.1", resolve));

    const addr = server.address() as { port: number };
    const ws = new WebSocket(
      `ws://127.0.0.1:${addr.port}/ws?matchId=demo&since=55`,
    );

    const events: Array<{ type: string; seq?: number }> = [];
    await new Promise<void>((resolve, reject) => {
      const timer = setTimeout(() => reject(new Error("WS rollover timeout")), 5000);
      ws.on("message", (raw) => {
        const msg = JSON.parse(raw.toString()) as { type: string; seq?: number };
        events.push(msg);
        if (msg.type === "replay_complete") {
          clearTimeout(timer);
          resolve();
        }
      });
      ws.on("error", reject);
    });

    const resetIdx = events.findIndex((e) => e.type === "match_reset");
    expect(resetIdx).toBeGreaterThan(-1);
    const ballSeqsAfterReset = events
      .slice(resetIdx + 1)
      .filter((e) => e.type === "ball")
      .map((e) => e.seq);
    expect(ballSeqsAfterReset).toEqual([1, 2, 3]);

    ws.close();
    await gateway.close();
    await new Promise<void>((resolve) => server.close(() => resolve()));
  });

  it("emits match_reset and monotonic post-rollover seqs without repeating seq=1 when cycleStartSeq advances", async () => {
    const pubSub = new InMemoryPubSubBus();
    const matches = new InMemoryMatchRepository();
    const calculator = new ScorecardCalculator();
    const logger = new SilentLogger();
    matches.seedMatch({
      id: "demo",
      title: "IND vs AUS",
      teamA: "IND",
      teamB: "AUS",
      status: "LIVE",
      currentInnings: 1,
      totalOvers: 5,
      lastSeq: 60,
      cycleStartSeq: 59,
    });

    const ballCache = new InMemoryBallCache();
    await ballCache.setCycleStartSeq("demo", 59);
    for (const seq of [59, 60]) {
      const ball = makeBall({ seq, ballInOver: seq - 58 });
      matches.seedBall(ball);
      await ballCache.appendBall("demo", ball);
    }

    const replayService = new BallReplayService(
      ballCache,
      matches,
      calculator,
      logger,
    );
    const router = new WsMessageRouter().register(new PingHandler());
    const gateway = new WebSocketGateway(
      TEST_CONFIG,
      pubSub,
      replayService,
      router,
      logger,
    );

    const server = createServer();
    await gateway.attach(server);
    await new Promise<void>((resolve) => server.listen(0, "127.0.0.1", resolve));

    const addr = server.address() as { port: number };
    const ws = new WebSocket(
      `ws://127.0.0.1:${addr.port}/ws?matchId=demo&since=55`,
    );

    const events: Array<{ type: string; seq?: number }> = [];
    await new Promise<void>((resolve, reject) => {
      const timer = setTimeout(() => reject(new Error("WS monotonic rollover timeout")), 5000);
      ws.on("message", (raw) => {
        const msg = JSON.parse(raw.toString()) as { type: string; seq?: number };
        events.push(msg);
        if (msg.type === "replay_complete") {
          clearTimeout(timer);
          resolve();
        }
      });
      ws.on("error", reject);
    });

    const resetIdx = events.findIndex((e) => e.type === "match_reset");
    expect(resetIdx).toBeGreaterThan(-1);
    const ballSeqsAfterReset = events
      .slice(resetIdx + 1)
      .filter((e) => e.type === "ball")
      .map((e) => e.seq);
    expect(ballSeqsAfterReset).toEqual([59, 60]);

    ws.close();
    await gateway.close();
    await new Promise<void>((resolve) => server.close(() => resolve()));
  });
});
