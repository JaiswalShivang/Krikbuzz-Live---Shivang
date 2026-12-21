import type { BallPersistedEvent } from "../types/domain.js";

export interface IBallLifecycleObserver {
  onBallPersisted(event: BallPersistedEvent): void;
}
