import type { ConnectionStatus, WsEnvelope } from "@/types/krikbuzz";

export interface MatchWsCallbacks {
  readonly getSinceSeq: () => number;
  readonly onStatusChange: (status: ConnectionStatus) => void;
  readonly onLatency: (ms: number) => void;
  readonly onEvent: (event: WsEnvelope, context: { isReplaying: boolean }) => void;
  readonly onReplayBatch?: (events: readonly WsEnvelope[]) => void;
  readonly onReplayComplete: (meta: {
    replayedCount: number;
    fromSeq: number | null;
    toSeq: number | null;
    isReconnect: boolean;
    replayedEvents: readonly WsEnvelope[];
  }) => void;
  readonly onOfflineCountdown: (seconds: number) => void;
}

const MIN_BACKOFF_MS = 1000;
const MAX_BACKOFF_MS = 20000;
const PING_INTERVAL_MS = 5000;

export class MatchWebSocketClient {
  private socket: WebSocket | null = null;
  private reconnectTimer: ReturnType<typeof setTimeout> | null = null;
  private pingTimer: ReturnType<typeof setInterval> | null = null;
  private offlineTimer: ReturnType<typeof setTimeout> | null = null;
  private countdownTimer: ReturnType<typeof setInterval> | null = null;
  private backoffMs = MIN_BACKOFF_MS;
  private disposed = false;
  private manualOffline = false;
  private hasConnectedOnce = false;
  private isReplaying = false;
  private replaySeqs: number[] = [];
  private replayBallEvents: WsEnvelope[] = [];
  private pingSentAt: number | null = null;
  private offlineSinceSeq: number | null = null;
  private readonly handleBrowserOffline = () => {
    if (this.disposed || this.manualOffline) {
      return;
    }
    this.clearReconnectAndPing();
    this.closeSocketSilently();
    this.callbacks.onStatusChange("OFFLINE");
  };
  private readonly handleBrowserOnline = () => {
    if (this.disposed || this.manualOffline) {
      return;
    }
    this.backoffMs = MIN_BACKOFF_MS;
    this.connect();
  };

  constructor(
    private readonly wsBaseUrl: string,
    private readonly matchId: string,
    private readonly callbacks: MatchWsCallbacks,
  ) {}

  start(): void {
    this.disposed = false;
    if (typeof window !== "undefined") {
      window.addEventListener("offline", this.handleBrowserOffline);
      window.addEventListener("online", this.handleBrowserOnline);
    }
    this.connect();
  }

  stop(): void {
    this.disposed = true;
    if (typeof window !== "undefined") {
      window.removeEventListener("offline", this.handleBrowserOffline);
      window.removeEventListener("online", this.handleBrowserOnline);
    }
    this.clearTimers();
    this.closeSocketSilently();
  }

  simulateOffline(durationMs = 5000): void {
    if (this.disposed || this.manualOffline) {
      return;
    }

    this.manualOffline = true;
    this.offlineSinceSeq = this.callbacks.getSinceSeq();
    this.clearReconnectAndPing();
    this.closeSocketSilently();
    this.callbacks.onStatusChange("OFFLINE");

    let remaining = Math.ceil(durationMs / 1000);
    this.callbacks.onOfflineCountdown(remaining);

    this.countdownTimer = setInterval(() => {
      remaining = Math.max(0, remaining - 1);
      this.callbacks.onOfflineCountdown(remaining);
    }, 1000);

    this.offlineTimer = setTimeout(() => {
      if (this.countdownTimer) {
        clearInterval(this.countdownTimer);
        this.countdownTimer = null;
      }
      this.callbacks.onOfflineCountdown(0);
      this.manualOffline = false;
      if (!this.disposed) {
        this.backoffMs = MIN_BACKOFF_MS;
        this.connect();
      }
    }, durationMs);
  }

  private connect(): void {
    if (this.disposed || this.manualOffline) {
      return;
    }
    if (typeof navigator !== "undefined" && navigator.onLine === false) {
      this.clearReconnectAndPing();
      this.closeSocketSilently();
      this.callbacks.onStatusChange("OFFLINE");
      return;
    }

    this.clearReconnectAndPing();
    this.closeSocketSilently();
    this.callbacks.onStatusChange("RECONNECTING");

    const since = this.offlineSinceSeq ?? this.callbacks.getSinceSeq();
    const url = `${this.wsBaseUrl}/ws?matchId=${encodeURIComponent(this.matchId)}&since=${since}`;
    const socket = new WebSocket(url);
    this.socket = socket;
    this.isReplaying = true;
    this.replaySeqs = [];
    this.replayBallEvents = [];

    socket.onopen = () => {
      if (this.socket !== socket || this.disposed) {
        return;
      }
      this.backoffMs = MIN_BACKOFF_MS;
      this.offlineSinceSeq = null;
      this.sendPing();
      this.pingTimer = setInterval(() => {
        this.sendPing();
      }, PING_INTERVAL_MS);
    };

    socket.onmessage = (event) => {
      if (this.socket !== socket || this.disposed) {
        return;
      }
      const parsed = this.parseEnvelope(event.data);
      if (!parsed) {
        return;
      }

      if (parsed.type === "pong") {
        if (this.pingSentAt !== null) {
          const rtt = Math.max(1, Math.round(performance.now() - this.pingSentAt));
          this.pingSentAt = null;
          this.callbacks.onLatency(rtt);
        }
        return;
      }

      if (parsed.type === "connected") {
        this.callbacks.onEvent(parsed, { isReplaying: true });
        return;
      }

      if (parsed.type === "replay_complete") {
        const isReconnect = this.hasConnectedOnce;
        this.hasConnectedOnce = true;
        this.isReplaying = false;
        const fromSeq = this.replaySeqs.length > 0 ? (this.replaySeqs[0] ?? null) : null;
        const toSeq =
          this.replaySeqs.length > 0
            ? (this.replaySeqs[this.replaySeqs.length - 1] ?? null)
            : null;
        const payload = parsed.payload as { replayedCount?: number } | undefined;
        const replayedCount =
          typeof payload?.replayedCount === "number"
            ? payload.replayedCount
            : this.replaySeqs.length;

        const batched = this.replayBallEvents;
        this.replayBallEvents = [];

        if (batched.length > 0) {
          if (this.callbacks.onReplayBatch) {
            this.callbacks.onReplayBatch(batched);
          } else {
            for (const item of batched) {
              this.callbacks.onEvent(item, { isReplaying: true });
            }
          }
        }

        this.callbacks.onStatusChange("LIVE");
        this.callbacks.onReplayComplete({
          replayedCount,
          fromSeq,
          toSeq,
          isReconnect,
          replayedEvents: batched,
        });
        this.replaySeqs = [];
        return;
      }

      if (parsed.type === "ball" && this.isReplaying) {
        if (typeof parsed.seq === "number") {
          this.replaySeqs.push(parsed.seq);
        }
        this.replayBallEvents.push(parsed);
        return;
      }

      this.callbacks.onEvent(parsed, { isReplaying: this.isReplaying });
    };

    socket.onclose = () => {
      if (this.socket !== socket) {
        return;
      }
      this.socket = null;
      this.clearReconnectAndPing();
      if (this.disposed || this.manualOffline) {
        return;
      }
      this.callbacks.onStatusChange("RECONNECTING");
      this.scheduleReconnect();
    };

    socket.onerror = () => {
      if (this.socket === socket) {
        socket.close();
      }
    };
  }

  private sendPing(): void {
    if (!this.socket || this.socket.readyState !== WebSocket.OPEN) {
      return;
    }
    this.pingSentAt = performance.now();
    this.socket.send(JSON.stringify({ type: "ping" }));
  }

  private scheduleReconnect(): void {
    const jitter = Math.floor(Math.random() * 250);
    const delay = this.backoffMs + jitter;
    this.backoffMs = Math.min(MAX_BACKOFF_MS, this.backoffMs * 2);
    this.reconnectTimer = setTimeout(() => {
      this.connect();
    }, delay);
  }

  private closeSocketSilently(): void {
    const existing = this.socket;
    this.socket = null;
    if (existing) {
      existing.onopen = null;
      existing.onmessage = null;
      existing.onclose = null;
      existing.onerror = null;
      try {
        existing.close();
      } catch {
        return;
      }
    }
  }

  private clearReconnectAndPing(): void {
    if (this.reconnectTimer) {
      clearTimeout(this.reconnectTimer);
      this.reconnectTimer = null;
    }
    if (this.pingTimer) {
      clearInterval(this.pingTimer);
      this.pingTimer = null;
    }
  }

  private clearTimers(): void {
    this.clearReconnectAndPing();
    if (this.offlineTimer) {
      clearTimeout(this.offlineTimer);
      this.offlineTimer = null;
    }
    if (this.countdownTimer) {
      clearInterval(this.countdownTimer);
      this.countdownTimer = null;
    }
  }

  private parseEnvelope(raw: unknown): WsEnvelope | null {
    if (typeof raw !== "string") {
      return null;
    }
    try {
      const parsed = JSON.parse(raw) as unknown;
      if (
        typeof parsed !== "object" ||
        parsed === null ||
        typeof (parsed as Record<string, unknown>)["type"] !== "string"
      ) {
        return null;
      }
      return parsed as WsEnvelope;
    } catch {
      return null;
    }
  }
}
