import type { IInningsSummaryRepository } from "../core/interfaces/IInningsSummaryRepository.js";
import type { InningsSummaryRecord } from "../core/types/domain.js";
import type { PrismaClient } from "../generated/prisma/client.js";

export class PrismaInningsSummaryRepository implements IInningsSummaryRepository {
  constructor(private readonly prisma: PrismaClient) {}

  async upsert(
    matchId: string,
    innings: number,
    highlights: readonly string[],
  ): Promise<InningsSummaryRecord> {
    const record = await this.prisma.inningsSummary.upsert({
      where: {
        matchId_innings: {
          matchId,
          innings,
        },
      },
      update: {
        highlights: [...highlights],
      },
      create: {
        matchId,
        innings,
        highlights: [...highlights],
      },
    });

    return {
      id: record.id,
      matchId: record.matchId,
      innings: record.innings,
      highlights: Array.isArray(record.highlights)
        ? record.highlights.map((item) => String(item))
        : [],
      createdAt: record.createdAt,
    };
  }

  async findByMatch(matchId: string): Promise<readonly InningsSummaryRecord[]> {
    const rows = await this.prisma.inningsSummary.findMany({
      where: { matchId },
      orderBy: { innings: "asc" },
    });

    return rows.map((record) => ({
      id: record.id,
      matchId: record.matchId,
      innings: record.innings,
      highlights: Array.isArray(record.highlights)
        ? record.highlights.map((item) => String(item))
        : [],
      createdAt: record.createdAt,
    }));
  }
}
