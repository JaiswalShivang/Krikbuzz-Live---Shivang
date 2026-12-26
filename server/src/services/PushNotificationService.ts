import * as webpushNamespace from "web-push";
import type { ILogger } from "../core/interfaces/ILogger.js";
import type {
  IPushSubscriptionStore,
  StoredPushSubscription,
} from "../infrastructure/RedisPushSubscriptionStore.js";

const webpush =
  (webpushNamespace as unknown as { default?: typeof webpushNamespace })
    .default ?? webpushNamespace;

export interface WicketPushPayload {
  readonly title: string;
  readonly body: string;
  readonly matchId: string;
  readonly seq: number;
  readonly url: string;
}

export type PushSender = (
  subscription: StoredPushSubscription,
  payload: string,
) => Promise<unknown>;

export interface PushServiceOptions {
  readonly publicKey: string | null;
  readonly privateKey: string | null;
  readonly subject: string;
  readonly store: IPushSubscriptionStore;
  readonly logger: ILogger;
  readonly sender?: PushSender;
}

export class PushNotificationService {
  private readonly publicKey: string | null;
  private readonly privateKey: string | null;
  private readonly configured: boolean;
  private readonly store: IPushSubscriptionStore;
  private readonly logger: ILogger;
  private readonly sender: PushSender;

  constructor(options: PushServiceOptions) {
    this.publicKey = options.publicKey;
    this.privateKey = options.privateKey;
    this.store = options.store;
    this.logger = options.logger;
    this.configured = Boolean(options.publicKey && options.privateKey);
    if (
      !options.sender &&
      this.configured &&
      options.publicKey &&
      options.privateKey
    ) {
      webpush.setVapidDetails(
        options.subject,
        options.publicKey,
        options.privateKey,
      );
    }
    this.sender =
      options.sender ??
      ((sub, payload) =>
        webpush.sendNotification(
          {
            endpoint: sub.endpoint,
            keys: sub.keys,
          },
          payload,
          { TTL: 60 },
        ));
  }

  isEnabled(): boolean {
    return this.configured;
  }

  getPublicKey(): string | null {
    return this.configured ? this.publicKey : null;
  }

  async subscribe(subscription: StoredPushSubscription): Promise<void> {
    await this.store.save(subscription);
  }

  async unsubscribe(endpoint: string): Promise<void> {
    await this.store.remove(endpoint);
  }

  async sendWicketPush(payload: WicketPushPayload): Promise<number> {
    if (!this.configured) {
      return 0;
    }
    const subscribers = await this.store.listByMatch(payload.matchId);
    if (subscribers.length === 0) {
      return 0;
    }

    const serialized = JSON.stringify(payload);
    let sent = 0;

    await Promise.allSettled(
      subscribers.map(async (sub) => {
        try {
          await this.sender(sub, serialized);
          sent += 1;
        } catch (err: unknown) {
          const statusCode =
            typeof err === "object" &&
            err !== null &&
            "statusCode" in err &&
            typeof (err as { statusCode?: unknown }).statusCode === "number"
              ? (err as { statusCode: number }).statusCode
              : null;
          if (statusCode === 404 || statusCode === 410) {
            await this.store.remove(sub.endpoint).catch(() => undefined);
            return;
          }
          const message = err instanceof Error ? err.message : "Unknown error";
          this.logger.warn("web push delivery failed", {
            matchId: payload.matchId,
            seq: payload.seq,
            statusCode,
            error: message,
          });
        }
      }),
    );

    return sent;
  }
}
