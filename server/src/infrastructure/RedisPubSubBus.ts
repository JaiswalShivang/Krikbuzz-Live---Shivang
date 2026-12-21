import { Redis } from "ioredis";
import type { ILogger } from "../core/interfaces/ILogger.js";
import type {
  IPubSubBus,
  PubSubHandler,
} from "../core/interfaces/IPubSubBus.js";

export class RedisPubSubBus implements IPubSubBus {
  private readonly publisher: Redis;
  private readonly subscriber: Redis;
  private readonly handlers = new Map<string, Set<PubSubHandler>>();
  private connected = false;

  constructor(
    redisUrl: string,
    private readonly logger: ILogger,
  ) {
    this.publisher = new Redis(redisUrl, {
      lazyConnect: true,
      maxRetriesPerRequest: null,
    });
    this.subscriber = new Redis(redisUrl, {
      lazyConnect: true,
      maxRetriesPerRequest: null,
    });

    this.publisher.on("error", (err) => {
      this.logger.error("redis publisher error", { error: err.message });
    });

    this.subscriber.on("error", (err) => {
      this.logger.error("redis subscriber error", { error: err.message });
    });

    this.subscriber.on("message", (channel, payload) => {
      const channelHandlers = this.handlers.get(channel);
      if (!channelHandlers) {
        return;
      }
      for (const handler of channelHandlers) {
        handler(channel, payload);
      }
    });
  }

  async connect(): Promise<void> {
    if (this.connected) {
      return;
    }
    await Promise.all([this.publisher.connect(), this.subscriber.connect()]);
    this.connected = true;
    this.logger.info("redis pubsub connected");
  }

  async publish(channel: string, payload: string): Promise<number> {
    return this.publisher.publish(channel, payload);
  }

  async subscribe(channel: string, handler: PubSubHandler): Promise<void> {
    let channelHandlers = this.handlers.get(channel);
    const shouldSubscribe = !channelHandlers;
    if (!channelHandlers) {
      channelHandlers = new Set<PubSubHandler>();
      this.handlers.set(channel, channelHandlers);
    }
    channelHandlers.add(handler);
    if (shouldSubscribe) {
      await this.subscriber.subscribe(channel);
    }
  }

  async unsubscribe(channel: string): Promise<void> {
    if (!this.handlers.has(channel)) {
      return;
    }
    this.handlers.delete(channel);
    await this.subscriber.unsubscribe(channel);
  }

  async getSubscriberCount(channel: string): Promise<number> {
    try {
      const result = await this.publisher.pubsub("NUMSUB", channel);
      if (Array.isArray(result) && result.length >= 2) {
        const count = Number(result[1]);
        return Number.isFinite(count) ? count : 0;
      }
      return 0;
    } catch {
      return 0;
    }
  }

  async disconnect(): Promise<void> {
    if (!this.connected) {
      return;
    }
    this.handlers.clear();
    await Promise.allSettled([this.publisher.quit(), this.subscriber.quit()]);
    this.connected = false;
    this.logger.info("redis pubsub disconnected");
  }

  async isHealthy(): Promise<boolean> {
    try {
      const result = await this.publisher.ping();
      return result === "PONG";
    } catch {
      return false;
    }
  }
}
