import type { InningsSummaryRecord } from "../types/domain.js";

export interface IInningsSummaryRepository {
  upsert(
    matchId: string,
    innings: number,
    highlights: readonly string[],
  ): Promise<InningsSummaryRecord>;
  findByMatch(matchId: string): Promise<readonly InningsSummaryRecord[]>;
}
