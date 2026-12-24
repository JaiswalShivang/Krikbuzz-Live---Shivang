import { AppError } from "../core/errors/AppError.js";
import type { ILogger } from "../core/interfaces/ILogger.js";
import type { IMatchRepository } from "../core/interfaces/IMatchRepository.js";
import type { IPredictionRepository } from "../core/interfaces/IPredictionRepository.js";
import type { IPubSubBus } from "../core/interfaces/IPubSubBus.js";
import type {
  BallRecord,
  LeaderboardEntry,
  PredictionBucketCode,
  PredictionBucketLabel,
  PredictionRecord,
  PublicPrediction,
} from "../core/types/domain.js";
import type { ScorecardCalculator } from "./ScorecardCalculator.js";

const BUCKET_ORDER: readonly PredictionBucketCode[] = [
  "B_0_5",
  "B_6_10",
  "B_11_PLUS",
];

const LABEL_TO_CODE: Record<PredictionBucketLabel, PredictionBucketCode> = {
  "0-5": "B_0_5",
  "6-10": "B_6_10",
  "11+": "B_11_PLUS",
};

const CODE_TO_LABEL: Record<PredictionBucketCode, PredictionBucketLabel> = {
  B_0_5: "0-5",
  B_6_10: "6-10",
  B_11_PLUS: "11+",
};

function isUniqueConstraintError(err: unknown): boolean {
  return (
    typeof err === "object" &&
    err !== null &&
    "code" in err &&
    (err as { code?: unknown }).code === "P2002"
  );
}

export interface SubmitPredictionInput {
  readonly matchId: string;
  readonly userId: string;
  readonly innings: number;
  readonly over: number;
  readonly bucket: PredictionBucketLabel;
}

export class PredictionService {
  constructor(
    private readonly matches: IMatchRepository,
    private readonly predictions: IPredictionRepository,
    private readonly calculator: ScorecardCalculator,
    private readonly pubSub: IPubSubBus,
    private readonly instanceId: string,
    private readonly logger: ILogger,
  ) {}

  async submitPrediction(
    input: SubmitPredictionInput,
  ): Promise<PublicPrediction> {
    const match = await this.matches.findById(input.matchId);
    if (!match) {
      throw new AppError(404, `Match not found: ${input.matchId}`);
    }

    if (input.over < 0 || input.over >= match.totalOvers) {
      throw new AppError(
        400,
        `Over must be between 0 and ${match.totalOvers - 1}`,
      );
    }

    const balls = await this.matches.getBallsByMatch(match.id);
    const scorecard = this.calculator.calculate(match, balls);

    if (this.isOverLocked(match.status, scorecard.currentInnings, balls, input.innings, input.over)) {
      throw new AppError(
        409,
        `Over ${input.over} of innings ${input.innings} is locked because it has already started`,
      );
    }

    const existing = await this.predictions.findByUniqueKey(
      match.id,
      input.userId,
      input.innings,
      input.over,
    );
    if (existing) {
      throw new AppError(
        409,
        `Prediction already submitted for innings ${input.innings}, over ${input.over}`,
      );
    }

    const bucketCode = LABEL_TO_CODE[input.bucket];

    try {
      const created = await this.predictions.create({
        matchId: match.id,
        userId: input.userId,
        innings: input.innings,
        over: input.over,
        bucket: bucketCode,
      });
      return this.toPublicPrediction(created);
    } catch (err) {
      if (isUniqueConstraintError(err)) {
        throw new AppError(
          409,
          `Prediction already submitted for innings ${input.innings}, over ${input.over}`,
        );
      }
      throw err;
    }
  }

  async scoreCompletedOver(
    matchId: string,
    innings: number,
    over: number,
    allBalls: readonly BallRecord[],
  ): Promise<readonly LeaderboardEntry[]> {
    const overBalls = allBalls.filter(
      (ball) => ball.innings === innings && ball.over === over,
    );
    const overRuns = overBalls.reduce(
      (sum, ball) => sum + ball.runs + ball.extras,
      0,
    );
    const actualBucket = this.runsToBucket(overRuns);
    const actualIndex = BUCKET_ORDER.indexOf(actualBucket);

    const pending = await this.predictions.findUnscoredForOver(
      matchId,
      innings,
      over,
    );

    const updates = pending.map((prediction) => {
      const predictedIndex = BUCKET_ORDER.indexOf(prediction.bucket);
      const diff = Math.abs(predictedIndex - actualIndex);
      const points = diff === 0 ? 10 : diff === 1 ? 3 : 0;
      return {
        id: prediction.id,
        points,
      };
    });

    if (updates.length > 0) {
      await this.predictions.applyScores(updates);
    }

    const leaderboard = await this.buildLeaderboard(matchId);

    const event = JSON.stringify({
      type: "leaderboard",
      matchId,
      instanceId: this.instanceId,
      timestamp: new Date().toISOString(),
      payload: {
        matchId,
        innings,
        over,
        overRuns,
        actualBucket: CODE_TO_LABEL[actualBucket],
        scoredCount: updates.length,
        leaderboard,
      },
    });

    await this.pubSub.publish(`match:${matchId}`, event);

    this.logger.info("over predictions scored", {
      matchId,
      innings,
      over,
      overRuns,
      actualBucket: CODE_TO_LABEL[actualBucket],
      scoredCount: updates.length,
    });

    return leaderboard;
  }

  async getLeaderboard(matchId: string): Promise<readonly LeaderboardEntry[]> {
    const match = await this.matches.findById(matchId);
    if (!match) {
      throw new AppError(404, `Match not found: ${matchId}`);
    }
    return this.buildLeaderboard(matchId);
  }

  async getUserPredictions(
    matchId: string,
    userId: string,
  ): Promise<readonly PublicPrediction[]> {
    const match = await this.matches.findById(matchId);
    if (!match) {
      throw new AppError(404, `Match not found: ${matchId}`);
    }
    const rows = await this.predictions.findByUserAndMatch(matchId, userId);
    return rows.map((row) => this.toPublicPrediction(row));
  }

  private async buildLeaderboard(
    matchId: string,
  ): Promise<readonly LeaderboardEntry[]> {
    const rows = await this.predictions.findAllWithUsersByMatch(matchId);
    const totals = new Map<
      string,
      {
        userId: string;
        userName: string;
        points: number;
        predictionsScored: number;
        exactHits: number;
      }
    >();

    for (const row of rows) {
      if (!row.scored) {
        continue;
      }
      const existing = totals.get(row.userId) ?? {
        userId: row.userId,
        userName: row.userName,
        points: 0,
        predictionsScored: 0,
        exactHits: 0,
      };
      const pts = row.points ?? 0;
      existing.points += pts;
      existing.predictionsScored += 1;
      if (pts === 10) {
        existing.exactHits += 1;
      }
      totals.set(row.userId, existing);
    }

    return Array.from(totals.values())
      .sort((a, b) => {
        if (b.points !== a.points) {
          return b.points - a.points;
        }
        if (b.exactHits !== a.exactHits) {
          return b.exactHits - a.exactHits;
        }
        return a.userName.localeCompare(b.userName);
      })
      .map((entry, idx) => ({
        rank: idx + 1,
        ...entry,
      }));
  }

  private isOverLocked(
    matchStatus: string,
    activeInnings: number,
    balls: readonly BallRecord[],
    targetInnings: number,
    targetOver: number,
  ): boolean {
    if (matchStatus === "COMPLETED") {
      return true;
    }
    if (targetInnings < activeInnings) {
      return true;
    }
    const inningsBalls = balls.filter((b) => b.innings === targetInnings);
    if (inningsBalls.some((b) => b.over === targetOver)) {
      return true;
    }
    const legalBalls = inningsBalls.filter((b) => b.isLegal).length;
    return legalBalls > targetOver * 6;
  }

  private runsToBucket(runs: number): PredictionBucketCode {
    if (runs <= 5) {
      return "B_0_5";
    }
    if (runs <= 10) {
      return "B_6_10";
    }
    return "B_11_PLUS";
  }

  private toPublicPrediction(record: PredictionRecord): PublicPrediction {
    return {
      id: record.id,
      matchId: record.matchId,
      userId: record.userId,
      innings: record.innings,
      over: record.over,
      bucket: CODE_TO_LABEL[record.bucket],
      points: record.points,
      scored: record.scored,
    };
  }
}
