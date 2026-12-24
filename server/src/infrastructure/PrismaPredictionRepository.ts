import type {
  CreatePredictionInput,
  IPredictionRepository,
  PredictionScoreUpdate,
  PredictionWithUser,
} from "../core/interfaces/IPredictionRepository.js";
import type { PredictionRecord } from "../core/types/domain.js";
import type { PrismaClient } from "../generated/prisma/client.js";

export class PrismaPredictionRepository implements IPredictionRepository {
  constructor(private readonly prisma: PrismaClient) {}

  async findByUniqueKey(
    matchId: string,
    userId: string,
    innings: number,
    over: number,
  ): Promise<PredictionRecord | null> {
    return this.prisma.prediction.findUnique({
      where: {
        matchId_userId_innings_over: {
          matchId,
          userId,
          innings,
          over,
        },
      },
    });
  }

  async create(input: CreatePredictionInput): Promise<PredictionRecord> {
    return this.prisma.prediction.create({
      data: {
        matchId: input.matchId,
        userId: input.userId,
        innings: input.innings,
        over: input.over,
        bucket: input.bucket,
      },
    });
  }

  async findUnscoredForOver(
    matchId: string,
    innings: number,
    over: number,
  ): Promise<readonly PredictionRecord[]> {
    return this.prisma.prediction.findMany({
      where: {
        matchId,
        innings,
        over,
        scored: false,
      },
    });
  }

  async applyScores(updates: readonly PredictionScoreUpdate[]): Promise<void> {
    if (updates.length === 0) {
      return;
    }

    await this.prisma.$transaction(
      updates.map((update) =>
        this.prisma.prediction.update({
          where: { id: update.id },
          data: {
            points: update.points,
            scored: true,
          },
        }),
      ),
    );
  }

  async findAllWithUsersByMatch(
    matchId: string,
  ): Promise<readonly PredictionWithUser[]> {
    const rows = await this.prisma.prediction.findMany({
      where: { matchId },
      select: {
        id: true,
        userId: true,
        points: true,
        scored: true,
        user: {
          select: {
            name: true,
          },
        },
      },
    });

    return rows.map((row) => ({
      id: row.id,
      userId: row.userId,
      userName: row.user.name,
      points: row.points,
      scored: row.scored,
    }));
  }

  async findByUserAndMatch(
    matchId: string,
    userId: string,
  ): Promise<readonly PredictionRecord[]> {
    return this.prisma.prediction.findMany({
      where: { matchId, userId },
      orderBy: [{ innings: "asc" }, { over: "asc" }],
    });
  }
}
