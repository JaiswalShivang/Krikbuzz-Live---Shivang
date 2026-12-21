import type { ChatMessageRecord } from "../types/domain.js";

export interface CreateChatMessageInput {
  readonly matchId: string;
  readonly userId: string;
  readonly userName: string;
  readonly text: string;
}

export interface IChatRepository {
  create(input: CreateChatMessageInput): Promise<ChatMessageRecord>;
  findRecentByMatch(
    matchId: string,
    limit: number,
  ): Promise<readonly ChatMessageRecord[]>;
}
