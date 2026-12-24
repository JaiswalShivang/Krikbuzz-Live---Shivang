import { randomUUID } from "node:crypto";
import type { IncomingMessage, Server } from "node:http";
import type { Duplex } from "node:stream";
import { WebSocket, WebSocketServer, type RawData } from "ws";
import type { AppConfig } from "../config/env.js";
import type { ILogger } from "../core/interfaces/ILogger.js";
import type { IPubSubBus } from "../core/interfaces/IPubSubBus.js";
import type { IRealtimeGateway } from "../core/interfaces/IRealtimeGateway.js";
import type {
  WsClientMessage,
  WsConnectionContext,
  WsServerEvent,
} from "../core/interfaces/IWsProtocol.js";
import type { BallReplayService } from "../services/BallReplayService.js";
import {
  WsConnectionRegistry,
  type MatchStreamState,
  type TrackedSocket,
} from "./WsConnectionRegistry.js";
import { WsHeartbeatMonitor } from "./WsHeartbeatMonitor.js";
import type { WsMessageRouter } from "./WsMessageRouter.js";

const GLOBAL_CHANNEL = "krikbuzz:ws:broadcast";
const MATCH_CHANNEL_PREFIX = "match:";
const BACKPRESSURE_HIGH_WATER_MARK = 64 * 1024;

type SendPriority = "critical" | "normal";

interface ParsedConnectionQuery {
  readonly matchId: string | null;
  readonly sinceSeq: number;
  readonly error: string | null;
}

interface EnvelopeMeta {
  readonly type: string | null;
  readonly seq: number | null;
}

export class WebSocketGateway implements IRealtimeGateway {
  private readonly wss: WebSocketServer;
  private readonly registry = new WsConnectionRegistry();
  private readonly heartbeat: WsHeartbeatMonitor;
  private readonly pendingSubscribes = new Map<string, Promise<void>>();
  private server: Server | null = null;
  private readonly upgradeListener = (
    request: IncomingMessage,
    socket: Duplex,
    head: Buffer,
  ) => {
    this.handleUpgrade(request, socket, head);
  };

  constructor(
    private readonly config: AppConfig,
    private readonly pubSub: IPubSubBus,
    private readonly replayService: BallReplayService,
    private readonly router: WsMessageRouter,
    private readonly logger: ILogger,
  ) {
    this.wss = new WebSocketServer({
      noServer: true,
      maxPayload: config.wsMaxPayloadBytes,
    });
    this.heartbeat = new WsHeartbeatMonitor(
      this.registry,
      config.wsHeartbeatIntervalMs,
      logger,
    );
  }

  async attach(server: Server): Promise<void> {
    this.server = server;

    await this.pubSub.subscribe(GLOBAL_CHANNEL, (_channel, payload) => {
      this.deliverToAllLocal(payload);
    });

    server.on("upgrade", this.upgradeListener);
    this.wss.on("connection", (socket, request) => {
      this.handleConnection(socket, request);
    });
    this.heartbeat.start();

    this.logger.info("websocket gateway attached", { path: this.config.wsPath });
  }

  async broadcast(event: WsServerEvent): Promise<void> {
    const serialized = JSON.stringify({
      ...event,
      instanceId: event.instanceId ?? this.config.instanceId,
    });
    await this.pubSub.publish(GLOBAL_CHANNEL, serialized);
  }

  async publishToMatch(matchId: string, event: WsServerEvent): Promise<void> {
    const serialized = JSON.stringify({
      ...event,
      matchId,
      instanceId: event.instanceId ?? this.config.instanceId,
    });
    await this.pubSub.publish(this.matchChannel(matchId), serialized);
  }

  getConnectedCount(): number {
    return this.registry.getConnectedCount();
  }

  async close(): Promise<void> {
    this.heartbeat.stop();

    if (this.server) {
      this.server.off("upgrade", this.upgradeListener);
      this.server = null;
    }

    for (const client of this.registry.getAllClients()) {
      try {
        client.socket.close(1001, "Server shutting down");
      } catch {
        client.socket.terminate();
      }
    }

    await new Promise<void>((resolve) => {
      this.wss.close(() => resolve());
    });

    this.pendingSubscribes.clear();
    this.registry.clear();
    this.logger.info("websocket gateway closed");
  }

  private handleUpgrade(
    request: IncomingMessage,
    socket: Duplex,
    head: Buffer,
  ): void {
    const pathname = this.extractPathname(request.url);
    if (pathname !== this.config.wsPath) {
      socket.destroy();
      return;
    }

    this.wss.handleUpgrade(request, socket, head, (ws) => {
      this.wss.emit("connection", ws, request);
    });
  }

  private handleConnection(socket: WebSocket, request: IncomingMessage): void {
    if (this.registry.getConnectedCount() >= this.config.maxWsConnections) {
      socket.close(1013, "Server at capacity");
      return;
    }

    const clientId = randomUUID();
    const record = this.registry.register(clientId, socket);
    const context = this.createConnectionContext(clientId, record);

    socket.on("pong", () => {
      record.isAlive = true;
    });

    socket.on("message", (data) => {
      void this.handleIncomingMessage(data, context);
    });

    socket.on("close", () => {
      void this.handleDisconnect(clientId);
    });

    socket.on("error", (err) => {
      this.logger.warn("websocket client error", {
        clientId,
        error: err.message,
      });
    });

    const query = this.parseConnectionQuery(request.url);
    if (query.error) {
      context.send({
        type: "error",
        instanceId: this.config.instanceId,
        timestamp: new Date().toISOString(),
        payload: { message: query.error },
      });
      socket.close(1008, query.error);
      return;
    }

    this.logger.info("websocket client connected", {
      clientId,
      matchId: query.matchId,
      sinceSeq: query.sinceSeq,
      activeConnections: this.registry.getConnectedCount(),
    });

    context.send({
      type: "connected",
      matchId: query.matchId ?? undefined,
      instanceId: this.config.instanceId,
      timestamp: new Date().toISOString(),
      payload: {
        clientId,
        matchId: query.matchId,
        since: query.sinceSeq,
      },
    });

    if (query.matchId) {
      void this.attachMatchWithReplay(
        record,
        query.matchId,
        query.sinceSeq,
      ).catch((err: unknown) => {
        const message = err instanceof Error ? err.message : "Unknown error";
        this.logger.error("websocket replay failed", {
          clientId,
          matchId: query.matchId,
          sinceSeq: query.sinceSeq,
          error: message,
        });
        if (!record.closed) {
          context.send({
            type: "error",
            matchId: query.matchId ?? undefined,
            instanceId: this.config.instanceId,
            timestamp: new Date().toISOString(),
            payload: { message: "Failed to replay missed events" },
          });
        }
      });
    }
  }

  private createConnectionContext(
    clientId: string,
    record: TrackedSocket,
  ): WsConnectionContext {
    return {
      clientId,
      send: (event) => {
        const priority: SendPriority = this.isCriticalEventType(event.type)
          ? "critical"
          : "normal";
        this.safeSend(record.socket, JSON.stringify(event), priority);
      },
      subscribe: async (matchId: string, sinceSeq = 0) => {
        await this.attachMatchWithReplay(record, matchId, sinceSeq);
      },
      unsubscribe: async (matchId: string) => {
        const isLastLocal = this.registry.unsubscribeFromMatch(
          clientId,
          matchId,
        );
        if (isLastLocal) {
          this.pendingSubscribes.delete(matchId);
          await this.pubSub.unsubscribe(this.matchChannel(matchId));
        }
      },
      getSubscriptions: () => {
        const current = this.registry.getClient(clientId);
        return current ? Array.from(current.subscriptions) : [];
      },
    };
  }

  private async attachMatchWithReplay(
    record: TrackedSocket,
    matchId: string,
    sinceSeq: number,
  ): Promise<void> {
    const subscription = this.registry.beginMatchBuffering(
      record.id,
      matchId,
      sinceSeq,
    );
    if (!subscription) {
      return;
    }

    await this.ensureMatchChannelSubscribed(
      matchId,
      subscription.isFirstLocalSubscriber,
    );

    if (record.closed || record.matchStates.get(matchId) !== subscription.state) {
      return;
    }

    const replay = await this.replayService.getMissedBalls(matchId, sinceSeq);

    if (record.closed || record.matchStates.get(matchId) !== subscription.state) {
      return;
    }

    const state = subscription.state;
    let replayedCount = 0;

    if (replay.didReset) {
      state.lastSentSeq = 0;
      this.safeSend(
        record.socket,
        JSON.stringify({
          type: "match_reset",
          matchId,
          seq: 0,
          instanceId: this.config.instanceId,
          timestamp: new Date().toISOString(),
          payload: { matchId },
        }),
        "critical",
      );
    }

    for (const ball of replay.balls) {
      if (ball.seq <= state.lastSentSeq) {
        continue;
      }
      state.lastSentSeq = ball.seq;
      replayedCount += 1;
      this.safeSend(
        record.socket,
        JSON.stringify({
          type: "ball",
          matchId,
          seq: ball.seq,
          instanceId: this.config.instanceId,
          timestamp: new Date().toISOString(),
          payload: {
            ball,
            scorecard: replay.scorecard,
          },
        }),
        "critical",
      );
    }

    this.flushBufferAndGoLive(record, state, Boolean(replay.didReset));

    this.safeSend(
      record.socket,
      JSON.stringify({
        type: "replay_complete",
        matchId,
        seq: state.lastSentSeq,
        instanceId: this.config.instanceId,
        timestamp: new Date().toISOString(),
        payload: {
          replayedCount,
          source: replay.source,
          lastSeq: state.lastSentSeq,
        },
      }),
      "critical",
    );
  }

  private async ensureMatchChannelSubscribed(
    matchId: string,
    isFirstLocalSubscriber: boolean,
  ): Promise<void> {
    const existingPending = this.pendingSubscribes.get(matchId);
    if (existingPending) {
      await existingPending;
      return;
    }

    if (!isFirstLocalSubscriber) {
      return;
    }

    const channel = this.matchChannel(matchId);
    const subscribePromise = this.pubSub
      .subscribe(channel, (_channel, payload) => {
        this.deliverToMatchLocal(matchId, payload);
      })
      .finally(() => {
        if (this.pendingSubscribes.get(matchId) === subscribePromise) {
          this.pendingSubscribes.delete(matchId);
        }
      });

    this.pendingSubscribes.set(matchId, subscribePromise);
    await subscribePromise;
  }

  private flushBufferAndGoLive(
    record: TrackedSocket,
    state: MatchStreamState,
    didResetDuringReplay = false,
  ): void {
    while (state.buffer.length > 0) {
      const pending = state.buffer.splice(0, state.buffer.length);
      for (const rawPayload of pending) {
        if (record.closed) {
          state.buffer.length = 0;
          return;
        }
        const meta = this.parseEnvelopeMeta(rawPayload);
        if (didResetDuringReplay && meta.type === "match_reset") {
          continue;
        }
        this.deliverLiveEvent(record, state, rawPayload, meta);
      }
    }
    state.mode = "LIVE";
  }

  private deliverLiveEvent(
    record: TrackedSocket,
    state: MatchStreamState,
    rawPayload: string,
    meta: EnvelopeMeta,
  ): void {
    if (meta.type === "match_reset") {
      state.lastSentSeq = 0;
      this.safeSend(record.socket, rawPayload, "critical");
      return;
    }

    if (meta.type === "ball" && meta.seq !== null) {
      if (meta.seq <= state.lastSentSeq) {
        return;
      }
      state.lastSentSeq = meta.seq;
      this.safeSend(record.socket, rawPayload, "critical");
      return;
    }

    const priority: SendPriority = this.isCriticalEventType(meta.type)
      ? "critical"
      : "normal";
    this.safeSend(record.socket, rawPayload, priority);
  }

  private async handleIncomingMessage(
    raw: RawData,
    context: WsConnectionContext,
  ): Promise<void> {
    const parsed = this.parseClientMessage(raw);
    if (!parsed) {
      context.send({
        type: "error",
        timestamp: new Date().toISOString(),
        payload: { message: "Invalid JSON message envelope" },
      });
      return;
    }

    try {
      const handled = await this.router.route(parsed, context);
      if (!handled) {
        context.send({
          type: "error",
          timestamp: new Date().toISOString(),
          payload: { message: `Unsupported message type: ${parsed.type}` },
        });
      }
    } catch (err) {
      const errorMessage = err instanceof Error ? err.message : "Unknown error";
      this.logger.error("websocket message handling failed", {
        clientId: context.clientId,
        type: parsed.type,
        error: errorMessage,
      });
      context.send({
        type: "error",
        timestamp: new Date().toISOString(),
        payload: { message: "Failed to process message" },
      });
    }
  }

  private async handleDisconnect(clientId: string): Promise<void> {
    const emptiedMatches = this.registry.unregister(clientId);
    await Promise.allSettled(
      emptiedMatches.map((matchId) => {
        this.pendingSubscribes.delete(matchId);
        return this.pubSub.unsubscribe(this.matchChannel(matchId));
      }),
    );
    this.logger.info("websocket client disconnected", {
      clientId,
      activeConnections: this.registry.getConnectedCount(),
    });
  }

  private deliverToAllLocal(payload: string): void {
    const meta = this.parseEnvelopeMeta(payload);
    const priority: SendPriority = this.isCriticalEventType(meta.type)
      ? "critical"
      : "normal";
    for (const client of this.registry.getAllClients()) {
      this.safeSend(client.socket, payload, priority);
    }
  }

  private deliverToMatchLocal(matchId: string, rawPayload: string): void {
    const meta = this.parseEnvelopeMeta(rawPayload);
    for (const client of this.registry.getMatchClients(matchId)) {
      const state = client.matchStates.get(matchId);
      if (!state) {
        continue;
      }
      if (state.mode === "BUFFERING") {
        state.buffer.push(rawPayload);
        continue;
      }
      this.deliverLiveEvent(client, state, rawPayload, meta);
    }
  }

  private isCriticalEventType(type: string | null): boolean {
    return (
      type === "ball" ||
      type === "match_reset" ||
      type === "connected" ||
      type === "replay_complete" ||
      type === "error" ||
      type === "pong" ||
      type === "subscribed" ||
      type === "unsubscribed"
    );
  }

  private safeSend(
    socket: WebSocket,
    payload: string,
    priority: SendPriority,
  ): void {
    if (socket.readyState !== WebSocket.OPEN) {
      return;
    }
    if (
      priority === "normal" &&
      socket.bufferedAmount > BACKPRESSURE_HIGH_WATER_MARK
    ) {
      return;
    }
    socket.send(payload);
  }

  private parseEnvelopeMeta(rawPayload: string): EnvelopeMeta {
    try {
      const parsed = JSON.parse(rawPayload) as Record<string, unknown>;
      const type = typeof parsed["type"] === "string" ? parsed["type"] : null;
      const seq =
        typeof parsed["seq"] === "number" && Number.isFinite(parsed["seq"])
          ? parsed["seq"]
          : null;
      return { type, seq };
    } catch {
      return { type: null, seq: null };
    }
  }

  private parseConnectionQuery(
    rawUrl: string | undefined,
  ): ParsedConnectionQuery {
    try {
      const url = new URL(rawUrl ?? "/", "http://localhost");
      const rawMatchId = url.searchParams.get("matchId");
      const matchId =
        rawMatchId !== null && rawMatchId.trim() !== ""
          ? rawMatchId.trim()
          : null;

      const rawSince = url.searchParams.get("since");
      if (rawSince === null || rawSince.trim() === "") {
        return { matchId, sinceSeq: 0, error: null };
      }

      const trimmedSince = rawSince.trim();
      if (!/^\d+$/.test(trimmedSince)) {
        return { matchId, sinceSeq: 0, error: null };
      }

      const parsedSince = Number.parseInt(trimmedSince, 10);
      return {
        matchId,
        sinceSeq: Number.isSafeInteger(parsedSince) && parsedSince >= 0 ? parsedSince : 0,
        error: null,
      };
    } catch {
      return {
        matchId: null,
        sinceSeq: 0,
        error: "Invalid WebSocket connection URL",
      };
    }
  }

  private parseClientMessage(raw: RawData): WsClientMessage | null {
    try {
      const text = Buffer.isBuffer(raw)
        ? raw.toString("utf8")
        : Array.isArray(raw)
          ? Buffer.concat(raw).toString("utf8")
          : Buffer.from(raw).toString("utf8");
      const value: unknown = JSON.parse(text);
      if (
        typeof value !== "object" ||
        value === null ||
        typeof (value as Record<string, unknown>)["type"] !== "string"
      ) {
        return null;
      }
      return value as WsClientMessage;
    } catch {
      return null;
    }
  }

  private extractPathname(rawUrl: string | undefined): string {
    try {
      return new URL(rawUrl ?? "/", "http://localhost").pathname;
    } catch {
      return "/";
    }
  }

  private matchChannel(matchId: string): string {
    return `${MATCH_CHANNEL_PREFIX}${matchId}`;
  }
}
