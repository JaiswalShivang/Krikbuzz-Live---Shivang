import type { IBallCache } from "../core/interfaces/IBallCache.js";
import type { ILogger } from "../core/interfaces/ILogger.js";
import type { IMatchRepository } from "../core/interfaces/IMatchRepository.js";
import type { BallRecord, MatchScorecard } from "../core/types/domain.js";
import type { RuntimeMetrics } from "./RuntimeMetrics.js";
import type { ScorecardCalculator } from "./ScorecardCalculator.js";

export type ReplaySource = "redis" | "postgres";

export interface ReplayResult {
  readonly balls: readonly BallRecord[];
  readonly scorecard: MatchScorecard | null;
  readonly source: ReplaySource;
  readonly didReset?: boolean;
}

export class BallReplayService {
  constructor(
    private readonly ballCache: IBallCache,
    private readonly matches: IMatchRepository,
    private readonly calculator: ScorecardCalculator,
    private readonly logger: ILogger,
    private readonly metrics?: RuntimeMetrics,
  ) {}

  async getMissedBalls(
    matchId: string,
    sinceSeq: number,
  ): Promise<ReplayResult> {
    const allowsLoopReset = matchId === "demo" || matchId === "eng-vs-sa";

    try {
      const cached = await this.ballCache.getBallsSince(matchId, sinceSeq);
      const cycleStartSeq = cached.cycleStartSeq ?? 1;
      const seqRolledBack =
        cached.maxSeq !== null && cached.maxSeq > 0 && sinceSeq > cached.maxSeq;
      const cycleAdvancedPastClient =
        sinceSeq > 0 && sinceSeq < cycleStartSeq;
      const rolledOver =
        allowsLoopReset && (seqRolledBack || cycleAdvancedPastClient);

      if (rolledOver) {
        if (cached.minSeq !== null && cached.minSeq <= cycleStartSeq) {
          this.metrics?.incRedisReplayHit();
          const replayFloor = seqRolledBack ? 0 : sinceSeq;
          const fresh = await this.ballCache.getBallsSince(
            matchId,
            replayFloor,
          );
          const scorecard =
            (await this.ballCache.getLatestScorecard(matchId)) ??
            (await this.computeScorecardFromDb(matchId));
          return {
            balls: fresh.balls,
            scorecard,
            source: "redis",
            didReset: true,
          };
        }
      } else {
        const cacheCoversRange =
          cached.minSeq !== null &&
          (cached.minSeq <= sinceSeq + 1 ||
            (sinceSeq === 0 && cached.minSeq <= cycleStartSeq));

        if (cacheCoversRange) {
          this.metrics?.incRedisReplayHit();
          const scorecard = await this.ballCache.getLatestScorecard(matchId);
          if (scorecard || cached.balls.length === 0) {
            return {
              balls: cached.balls,
              scorecard,
              source: "redis",
            };
          }
          const computed = await this.computeScorecardFromDb(matchId);
          return {
            balls: cached.balls,
            scorecard: computed,
            source: "redis",
          };
        }
      }
    } catch (err) {
      const message = err instanceof Error ? err.message : "Unknown error";
      this.logger.warn("redis replay lookup failed, falling back to postgres", {
        matchId,
        sinceSeq,
        error: message,
      });
    }

    const match = await this.matches.findById(matchId);
    if (!match) {
      return {
        balls: [],
        scorecard: null,
        source: "postgres",
      };
    }

    const allBalls = await this.matches.getBallsByMatch(matchId);
    const maxDbSeq = allBalls.at(-1)?.seq ?? 0;
    const matchCycleStart = match.cycleStartSeq ?? 1;
    const seqRolledBack = maxDbSeq > 0 && sinceSeq > maxDbSeq;
    const didReset =
      allowsLoopReset &&
      (seqRolledBack || (sinceSeq > 0 && sinceSeq < matchCycleStart));
    const missedBalls =
      didReset && seqRolledBack
        ? allBalls
        : allBalls.filter((ball) => ball.seq > sinceSeq);
    const scorecard = this.calculator.calculate(match, allBalls);
    this.metrics?.incPostgresReplayFallback();

    return {
      balls: missedBalls,
      scorecard,
      source: "postgres",
      didReset,
    };
  }

  private async computeScorecardFromDb(
    matchId: string,
  ): Promise<MatchScorecard | null> {
    const match = await this.matches.findById(matchId);
    if (!match) {
      return null;
    }
    const allBalls = await this.matches.getBallsByMatch(matchId);
    return this.calculator.calculate(match, allBalls);
  }
}
