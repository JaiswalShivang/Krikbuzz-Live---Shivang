import type { IBallLifecycleObserver } from "../../core/interfaces/IBallLifecycleObserver.js";
import type { ILogger } from "../../core/interfaces/ILogger.js";
import type { BallPersistedEvent } from "../../core/types/domain.js";
import type { PushNotificationService } from "../PushNotificationService.js";

export class WicketPushObserver implements IBallLifecycleObserver {
  constructor(
    private readonly pushService: PushNotificationService,
    private readonly logger: ILogger,
  ) {}

  onBallPersisted(event: BallPersistedEvent): void {
    if (!event.ball.isWicket || !this.pushService.isEnabled()) {
      return;
    }

    const score = `${event.scorecard.battingTeam} ${event.scorecard.runs}/${event.scorecard.wickets}`;
    const dismissal = event.ball.wicketType ?? "OUT";
    const body = `${event.ball.over}.${event.ball.ballInOver} ${event.ball.batter} (${dismissal}) b ${event.ball.bowler} · ${score}`;

    void this.pushService
      .sendWicketPush({
        title: "WICKET — Krikbuzz Live",
        body,
        matchId: event.match.id,
        seq: event.ball.seq,
        url: "/",
      })
      .catch((err: unknown) => {
        const message = err instanceof Error ? err.message : "Unknown error";
        this.logger.warn("wicket push observer failed", {
          matchId: event.match.id,
          seq: event.ball.seq,
          error: message,
        });
      });
  }
}
