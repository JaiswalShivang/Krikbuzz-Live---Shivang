import { AppError } from "../core/errors/AppError.js";
import type { IMatchRepository } from "../core/interfaces/IMatchRepository.js";
import type { BallRecord, MatchWithScorecard } from "../core/types/domain.js";
import type { ScorecardCalculator } from "./ScorecardCalculator.js";

export class MatchService {
  constructor(
    private readonly matches: IMatchRepository,
    private readonly calculator: ScorecardCalculator,
  ) {}

  async listMatches(): Promise<readonly MatchWithScorecard[]> {
    const allMatches = await this.matches.findAll();
    const enriched = await Promise.all(
      allMatches.map(async (match) => {
        const balls = await this.matches.getBallsByMatch(match.id);
        return {
          ...match,
          scorecard: this.calculator.calculate(match, balls),
        };
      }),
    );
    return enriched;
  }

  async getBallsSince(
    matchId: string,
    sinceSeq: number,
  ): Promise<readonly BallRecord[]> {
    const match = await this.matches.findById(matchId);
    if (!match) {
      throw new AppError(404, `Match not found: ${matchId}`);
    }
    return this.matches.getBallsSince(matchId, sinceSeq);
  }
}
