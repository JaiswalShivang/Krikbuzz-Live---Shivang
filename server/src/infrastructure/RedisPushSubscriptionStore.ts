import { Redis } from "ioredis";
import type { ILogger } from "../core/interfaces/ILogger.js";

export interface StoredPushSubscription {
  readonly endpoint: string;
  readonly keys: {
    readonly p256dh: string;
    readonly auth: string;
  };
  readonly matchId?: string;
}

export interface IPushSubscriptionStore {
  save(subscription: StoredPushSubscription): Promise<void>;
  remove(endpoint: string): Promise<void>;
  listByMatch(matchId: string): Promise<readonly StoredPushSubscription[]>;
}

const PUSH_SUBS_KEY = "push:subscriptions";

export class RedisPushSubscriptionStore implements IPushSubscriptionStore {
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
      this.logger.warn("redis push subscription store error", {
        error: err.message,
      });
    });
  }

  async connect(): Promise<void> {
    if (this.connected) {
      return;
    }
    await this.client.connect();
    this.connected = true;
  }

  async save(subscription: StoredPushSubscription): Promise<void> {
    await this.client.hset(
      PUSH_SUBS_KEY,
      subscription.endpoint,
      JSON.stringify(subscription),
    );
  }

  async remove(endpoint: string): Promise<void> {
    await this.client.hdel(PUSH_SUBS_KEY, endpoint);
  }

  async listByMatch(
    matchId: string,
  ): Promise<readonly StoredPushSubscription[]> {
    const rawValues = await this.client.hvals(PUSH_SUBS_KEY);
    const matches: StoredPushSubscription[] = [];
    for (const raw of rawValues) {
      try {
        const parsed = JSON.parse(raw) as StoredPushSubscription;
        if (!parsed.endpoint || !parsed.keys?.p256dh || !parsed.keys?.auth) {
          continue;
        }
        if (!parsed.matchId || parsed.matchId === matchId) {
          matches.push(parsed);
        }
      } catch {
        continue;
      }
    }
    return matches;
  }

  async disconnect(): Promise<void> {
    if (!this.connected) {
      return;
    }
    await this.client.quit();
    this.connected = false;
  }
}
