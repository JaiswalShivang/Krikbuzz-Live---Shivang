import { Redis } from "ioredis";
import type {
  CachedBallsRange,
  IBallCache,
} from "../core/interfaces/IBallCache.js";
import type { ILogger } from "../core/interfaces/ILogger.js";
import type { BallRecord, MatchScorecard } from "../core/types/domain.js";

function deserializeBall(raw: string): BallRecord {
  const parsed = JSON.parse(raw) as Omit<BallRecord, "createdAt"> & {
    createdAt: string;
  };
  return {
    ...parsed,
    createdAt: new Date(parsed.createdAt),
  };
}

export class RedisBallCache implements IBallCache {
  private readonly client: Redis;
  private connected = false;

  constructor(
    redisUrl: string,
    private readonly maxBalls: number,
    private readonly logger: ILogger,
  ) {
    this.client = new Redis(redisUrl, {
      lazyConnect: true,
      maxRetriesPerRequest: null,
    });
    this.client.on("error", (err) => {
      this.logger.error("redis ball cache error", { error: err.message });
    });
  }

  async connect(): Promise<void> {
    if (this.connected) {
      return;
    }
    await this.client.connect();
    this.connected = true;
    this.logger.info("redis ball cache connected");
  }

  async appendBall(matchId: string, ball: BallRecord): Promise<void> {
    const key = this.ballsKey(matchId);
    const serialized = JSON.stringify(ball);
    const pipeline = this.client.pipeline();
    pipeline.zremrangebyscore(key, ball.seq, ball.seq);
    pipeline.zadd(key, ball.seq, serialized);
    pipeline.zremrangebyrank(key, 0, -(this.maxBalls + 1));
    await pipeline.exec();
  }

  async getRecentBalls(
    matchId: string,
    count: number,
  ): Promise<readonly BallRecord[]> {
    const limit = Math.max(1, Math.min(count, this.maxBalls));
    const entries = await this.client.zrange(this.ballsKey(matchId), -limit, -1);
    return entries.map(deserializeBall);
  }

  async getBallsSince(
    matchId: string,
    sinceSeq: number,
  ): Promise<CachedBallsRange> {
    const key = this.ballsKey(matchId);
    const pipeline = this.client.pipeline();
    pipeline.zrangebyscore(key, `(${sinceSeq}`, "+inf");
    pipeline.zrange(key, 0, 0, "WITHSCORES");
    pipeline.zrange(key, -1, -1, "WITHSCORES");
    pipeline.get(this.cycleStartKey(matchId));
    const results = await pipeline.exec();

    const rangeEntries = (results?.[0]?.[1] as string[] | undefined) ?? [];
    const minWithScore = (results?.[1]?.[1] as string[] | undefined) ?? [];
    const maxWithScore = (results?.[2]?.[1] as string[] | undefined) ?? [];
    const rawCycleStart = results?.[3]?.[1] as string | null | undefined;

    const minSeq =
      minWithScore.length >= 2 && minWithScore[1] !== undefined
        ? Number(minWithScore[1])
        : null;
    const maxSeq =
      maxWithScore.length >= 2 && maxWithScore[1] !== undefined
        ? Number(maxWithScore[1])
        : null;
    const parsedCycleStart =
      typeof rawCycleStart === "string" && /^\d+$/.test(rawCycleStart)
        ? Number.parseInt(rawCycleStart, 10)
        : null;

    return {
      balls: rangeEntries.map(deserializeBall),
      minSeq: minSeq !== null && Number.isFinite(minSeq) ? minSeq : null,
      maxSeq: maxSeq !== null && Number.isFinite(maxSeq) ? maxSeq : null,
      cycleStartSeq:
        parsedCycleStart !== null && Number.isFinite(parsedCycleStart)
          ? parsedCycleStart
          : null,
    };
  }

  async setLatestScorecard(
    matchId: string,
    scorecard: MatchScorecard,
  ): Promise<void> {
    await this.client.set(this.scorecardKey(matchId), JSON.stringify(scorecard));
  }

  async getLatestScorecard(matchId: string): Promise<MatchScorecard | null> {
    const raw = await this.client.get(this.scorecardKey(matchId));
    if (!raw) {
      return null;
    }
    return JSON.parse(raw) as MatchScorecard;
  }

  async setCycleStartSeq(matchId: string, cycleStartSeq: number): Promise<void> {
    await this.client.set(
      this.cycleStartKey(matchId),
      String(Math.max(1, cycleStartSeq)),
    );
  }

  async clearMatch(matchId: string): Promise<void> {
    await this.client.del(
      this.ballsKey(matchId),
      this.scorecardKey(matchId),
      this.cycleStartKey(matchId),
    );
  }

  async disconnect(): Promise<void> {
    if (!this.connected) {
      return;
    }
    await this.client.quit();
    this.connected = false;
    this.logger.info("redis ball cache disconnected");
  }

  private ballsKey(matchId: string): string {
    return `match:${matchId}:balls`;
  }

  private scorecardKey(matchId: string): string {
    return `match:${matchId}:scorecard`;
  }

  private cycleStartKey(matchId: string): string {
    return `match:${matchId}:cycle_start`;
  }
}
