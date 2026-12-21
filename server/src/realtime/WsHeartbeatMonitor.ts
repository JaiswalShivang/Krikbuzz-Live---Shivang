import type { ILogger } from "../core/interfaces/ILogger.js";
import type { WsConnectionRegistry } from "./WsConnectionRegistry.js";

export class WsHeartbeatMonitor {
  private timer: NodeJS.Timeout | null = null;

  constructor(
    private readonly registry: WsConnectionRegistry,
    private readonly intervalMs: number,
    private readonly logger: ILogger,
  ) {}

  start(): void {
    if (this.timer) {
      return;
    }

    this.timer = setInterval(() => {
      for (const client of this.registry.getAllClients()) {
        if (!client.isAlive) {
          this.logger.warn("terminating stale websocket", {
            clientId: client.id,
          });
          client.socket.terminate();
          continue;
        }
        client.isAlive = false;
        client.socket.ping();
      }
    }, this.intervalMs);

    this.timer.unref();
  }

  stop(): void {
    if (!this.timer) {
      return;
    }
    clearInterval(this.timer);
    this.timer = null;
  }
}
