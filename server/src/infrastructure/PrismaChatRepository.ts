import type {
  CreateChatMessageInput,
  IChatRepository,
} from "../core/interfaces/IChatRepository.js";
import type { ChatMessageRecord } from "../core/types/domain.js";
import type { PrismaClient } from "../generated/prisma/client.js";

export class PrismaChatRepository implements IChatRepository {
  constructor(private readonly prisma: PrismaClient) {}

  async create(input: CreateChatMessageInput): Promise<ChatMessageRecord> {
    return this.prisma.chatMessage.create({
      data: {
        matchId: input.matchId,
        userId: input.userId,
        userName: input.userName,
        text: input.text,
      },
    });
  }

  async findRecentByMatch(
    matchId: string,
    limit: number,
  ): Promise<readonly ChatMessageRecord[]> {
    const rows = await this.prisma.chatMessage.findMany({
      where: { matchId },
      orderBy: { createdAt: "desc" },
      take: limit,
    });
    return rows.reverse();
  }
}
