import type { IBallLifecycleObserver } from "../../core/interfaces/IBallLifecycleObserver.js";
import type { ILogger } from "../../core/interfaces/ILogger.js";
import type { BallPersistedEvent } from "../../core/types/domain.js";
import type { AiMatchService } from "../AiMatchService.js";

export class AiCommentaryObserver implements IBallLifecycleObserver {
  constructor(
    private readonly aiService: AiMatchService,
    private readonly logger: ILogger,
  ) {}

  onBallPersisted(event: BallPersistedEvent): void {
    this.aiService.markBallBroadcast(
      event.match.id,
      event.ball.seq,
      event.wasReset,
    );

    void this.aiService
      .enrichBallCommentary(event.ball, {
        forceAi: event.triggerSource === "admin",
      })
      .catch((err: unknown) => {
        const message = err instanceof Error ? err.message : "Unknown error";
        this.logger.error("ai commentary observer failed", {
          matchId: event.match.id,
          seq: event.ball.seq,
          error: message,
        });
      });
  }
}
