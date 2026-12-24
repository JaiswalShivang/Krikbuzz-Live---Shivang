import { AppError } from "../core/errors/AppError.js";
import type { IChatRepository } from "../core/interfaces/IChatRepository.js";
import type { IMatchRepository } from "../core/interfaces/IMatchRepository.js";
import type { IModerationService } from "../core/interfaces/IModerationService.js";
import type { IPubSubBus } from "../core/interfaces/IPubSubBus.js";
import type { IRateLimiter } from "../core/interfaces/IRateLimiter.js";
import type { ChatMessageRecord, PublicUser } from "../core/types/domain.js";
import type { IChatIdempotencyStore } from "../infrastructure/RedisChatIdempotencyStore.js";
import type { RuntimeMetrics } from "./RuntimeMetrics.js";

export interface SendChatMessageInput {
  readonly matchId: string;
  readonly user: PublicUser;
  readonly text: string;
  readonly clientMsgId?: string;
}

const IDEMPOTENCY_TTL_SEC = 30;

export class ChatService {
  constructor(
    private readonly matches: IMatchRepository,
    private readonly chatRepository: IChatRepository,
    private readonly rateLimiter: IRateLimiter,
    private readonly moderation: IModerationService,
    private readonly pubSub: IPubSubBus,
    private readonly instanceId: string,
    private readonly maxMessages: number,
    private readonly windowMs: number,
    private readonly idempotencyStore?: IChatIdempotencyStore,
    private readonly metrics?: RuntimeMetrics,
  ) {}

  async sendMessage(input: SendChatMessageInput): Promise<ChatMessageRecord> {
    const idemKey = input.clientMsgId
      ? `chat:idem:${input.user.id}:${input.clientMsgId}`
      : null;

    if (idemKey && this.idempotencyStore) {
      const existing = await this.idempotencyStore.get(idemKey).catch(() => null);
      if (existing) {
        return existing;
      }
    }

    const match = await this.matches.findById(input.matchId);
    if (!match) {
      throw new AppError(404, `Match not found: ${input.matchId}`);
    }

    const rateKey = `ratelimit:chat:${input.user.id}`;
    const allowed = await this.rateLimiter.allow(
      rateKey,
      this.maxMessages,
      this.windowMs,
    );
    if (!allowed) {
      this.metrics?.incChatRateLimited();
      throw new AppError(
        429,
        `Rate limit exceeded: max ${this.maxMessages} messages per ${Math.round(this.windowMs / 1000)} seconds`,
      );
    }

    const trimmed = input.text.trim();
    const verdict = await this.moderation.check(trimmed);
    if (verdict.flagged) {
      this.metrics?.incChatBlocked();
      throw new AppError(422, "Message blocked by moderation");
    }

    const saved = await this.chatRepository.create({
      matchId: input.matchId,
      userId: input.user.id,
      userName: input.user.name,
      text: trimmed,
    });

    if (idemKey && this.idempotencyStore) {
      await this.idempotencyStore
        .set(idemKey, saved, IDEMPOTENCY_TTL_SEC)
        .catch(() => {});
    }

    const event = JSON.stringify({
      type: "chat",
      matchId: input.matchId,
      instanceId: this.instanceId,
      timestamp: new Date().toISOString(),
      payload: {
        message: saved,
      },
    });
    await this.pubSub.publish(`match:${input.matchId}`, event);

    return saved;
  }

  async getRecentMessages(
    matchId: string,
    limit = 100,
  ): Promise<readonly ChatMessageRecord[]> {
    const match = await this.matches.findById(matchId);
    if (!match) {
      throw new AppError(404, `Match not found: ${matchId}`);
    }
    return this.chatRepository.findRecentByMatch(matchId, limit);
  }
}
