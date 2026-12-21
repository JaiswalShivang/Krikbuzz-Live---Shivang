import type { IBallLifecycleObserver } from "../../core/interfaces/IBallLifecycleObserver.js";
import type { ILogger } from "../../core/interfaces/ILogger.js";
import type { BallPersistedEvent } from "../../core/types/domain.js";
import type { PredictionService } from "../PredictionService.js";

export class OverScoringObserver implements IBallLifecycleObserver {
  constructor(
    private readonly predictionService: PredictionService,
    private readonly logger: ILogger,
  ) {}

  onBallPersisted(event: BallPersistedEvent): void {
    if (!event.overCompleted) {
      return;
    }

    void this.predictionService
      .scoreCompletedOver(
        event.match.id,
        event.ball.innings,
        event.ball.over,
        event.allBalls,
      )
      .catch((err: unknown) => {
        const message = err instanceof Error ? err.message : "Unknown error";
        this.logger.error("over scoring observer failed", {
          matchId: event.match.id,
          innings: event.ball.innings,
          over: event.ball.over,
          error: message,
        });
      });
  }
}
