import type { IBallCache } from "../core/interfaces/IBallCache.js";
import type { IBallLifecycleObserver } from "../core/interfaces/IBallLifecycleObserver.js";
import type { ILogger } from "../core/interfaces/ILogger.js";
import type { IMatchRepository } from "../core/interfaces/IMatchRepository.js";
import type { IPubSubBus } from "../core/interfaces/IPubSubBus.js";
import type {
  BallPersistedEvent,
  BallRecord,
  MatchScorecard,
  SimulatedDeliveryOverride,
} from "../core/types/domain.js";
import type { BallGenerator } from "./BallGenerator.js";
import type { ScorecardCalculator } from "./ScorecardCalculator.js";

export interface SimulatedBallResult {
  readonly ball: BallRecord;
  readonly scorecard: MatchScorecard;
  readonly wasReset: boolean;
}

export class MatchSimulationService {
  constructor(
    private readonly matches: IMatchRepository,
    private readonly generator: BallGenerator,
    private readonly calculator: ScorecardCalculator,
    private readonly ballCache: IBallCache,
    private readonly pubSub: IPubSubBus,
    private readonly instanceId: string,
    private readonly logger: ILogger,
    private readonly observers: readonly IBallLifecycleObserver[] = [],
  ) {}

  async simulateNextBall(
    matchId: string,
    override?: SimulatedDeliveryOverride,
    options?: { readonly triggerSource?: "simulator" | "admin" },
  ): Promise<SimulatedBallResult> {
    const allowAutoReset = matchId === "demo" || matchId === "eng-vs-sa";

    const result = await this.matches.persistNextBall(
      matchId,
      allowAutoReset,
      (match, existingBalls, nextSeq) =>
        this.generator.planNextBall(match, existingBalls, nextSeq, override),
    );

    const channel = `match:${matchId}`;

    if (result.wasReset) {
      await this.ballCache.clearMatch(matchId);
      await this.ballCache.setCycleStartSeq(matchId, result.ball.seq);
      const resetEvent = JSON.stringify({
        type: "match_reset",
        matchId,
        seq: 0,
        instanceId: this.instanceId,
        timestamp: new Date().toISOString(),
        payload: { matchId },
      });
      await this.pubSub.publish(channel, resetEvent);
      this.logger.info("match reset for new loop", {
        matchId,
        cycleStartSeq: result.ball.seq,
      });
    } else if (result.ball.seq === 1) {
      await this.ballCache.setCycleStartSeq(matchId, 1);
    }

    await this.ballCache.appendBall(matchId, result.ball);

    const scorecard = this.calculator.calculate(
      result.updatedMatch,
      result.allBalls,
    );
    await this.ballCache.setLatestScorecard(matchId, scorecard);

    const event = JSON.stringify({
      type: "ball",
      matchId,
      seq: result.ball.seq,
      instanceId: this.instanceId,
      timestamp: new Date().toISOString(),
      payload: {
        ball: result.ball,
        scorecard,
      },
    });
    await this.pubSub.publish(channel, event);

    const first = this.calculator.calculateInnings(
      1,
      result.updatedMatch.teamA,
      result.updatedMatch.teamB,
      result.allBalls,
      result.updatedMatch.totalOvers,
      null,
    );
    const inningsScorecard =
      result.ball.innings === 1
        ? first
        : this.calculator.calculateInnings(
            2,
            result.updatedMatch.teamB,
            result.updatedMatch.teamA,
            result.allBalls,
            result.updatedMatch.totalOvers,
            first.isCompleted ? first.runs + 1 : null,
          );

    const inningsCompleted = inningsScorecard.isCompleted;
    const overCompleted =
      (result.ball.isLegal && result.ball.ballInOver === 6) || inningsCompleted;

    const lifecycleEvent: BallPersistedEvent = {
      match: result.updatedMatch,
      ball: result.ball,
      allBalls: result.allBalls,
      scorecard,
      wasReset: result.wasReset,
      overCompleted,
      inningsCompleted,
      triggerSource: options?.triggerSource ?? "simulator",
    };

    for (const observer of this.observers) {
      observer.onBallPersisted(lifecycleEvent);
    }

    return {
      ball: result.ball,
      scorecard,
      wasReset: result.wasReset,
    };
  }
}
