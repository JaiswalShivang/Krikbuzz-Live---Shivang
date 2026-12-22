import { Redis } from "ioredis";
import type { ILogger } from "../core/interfaces/ILogger.js";
import type { ChatMessageRecord } from "../core/types/domain.js";

export interface IChatIdempotencyStore {
  get(key: string): Promise<ChatMessageRecord | null>;
  set(key: string, message: ChatMessageRecord, ttlSec: number): Promise<void>;
}

export class RedisChatIdempotencyStore implements IChatIdempotencyStore {
  private readonly client: Redis;
  private connected = false;

  constructor(
    redisUrl: string,
    private readonly logger: ILogger,
  ) {
    this.client = new Redis(redisUrl, {
      lazyConnect: true,
      maxRetriesPerRequest: null,
    });
    this.client.on("error", (err) => {
      this.logger.warn("redis chat idempotency error", { error: err.message });
    });
  }

  async connect(): Promise<void> {
    if (this.connected) {
      return;
    }
    await this.client.connect();
    this.connected = true;
  }

  async get(key: string): Promise<ChatMessageRecord | null> {
    const raw = await this.client.get(key);
    if (!raw) {
      return null;
    }
    const parsed = JSON.parse(raw) as Omit<ChatMessageRecord, "createdAt"> & {
      createdAt: string;
    };
    return {
      ...parsed,
      createdAt: new Date(parsed.createdAt),
    };
  }

  async set(
    key: string,
    message: ChatMessageRecord,
    ttlSec: number,
  ): Promise<void> {
    await this.client.set(key, JSON.stringify(message), "EX", ttlSec, "NX");
  }

  async disconnect(): Promise<void> {
    if (!this.connected) {
      return;
    }
    await this.client.quit();
    this.connected = false;
  }
}
