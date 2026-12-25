import type { IBallLifecycleObserver } from "../../core/interfaces/IBallLifecycleObserver.js";
import type { ILogger } from "../../core/interfaces/ILogger.js";
import type { BallPersistedEvent } from "../../core/types/domain.js";
import type { AiMatchService } from "../AiMatchService.js";

export class InningsSummaryObserver implements IBallLifecycleObserver {
  constructor(
    private readonly aiService: AiMatchService,
    private readonly logger: ILogger,
  ) {}

  onBallPersisted(event: BallPersistedEvent): void {
    if (!event.inningsCompleted) {
      return;
    }

    void this.aiService
      .generateInningsSummary(event.match, event.ball.innings, event.allBalls, {
        forceAi: event.triggerSource === "admin",
      })
      .catch((err: unknown) => {
        const message = err instanceof Error ? err.message : "Unknown error";
        this.logger.error("innings summary observer failed", {
          matchId: event.match.id,
          innings: event.ball.innings,
          error: message,
        });
      });
  }
}
