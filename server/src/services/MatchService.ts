import { AppError } from "../core/errors/AppError.js";
import type { IInningsSummaryRepository } from "../core/interfaces/IInningsSummaryRepository.js";
import type { IMatchRepository } from "../core/interfaces/IMatchRepository.js";
import type {
  BallRecord,
  InningsSummaryRecord,
  MatchRecord,
  MatchScorecard,
  MatchWithScorecard,
} from "../core/types/domain.js";
import type { ScorecardCalculator } from "./ScorecardCalculator.js";

const TEAM_FULL_NAMES: Record<string, string> = {
  IND: "India",
  AUS: "Australia",
  ENG: "England",
  SA: "South Africa",
  NZ: "New Zealand",
  PAK: "Pakistan",
};

function teamDisplayName(code: string): string {
  return TEAM_FULL_NAMES[code.toUpperCase()] ?? code;
}

function buildStatusText(match: MatchRecord, scorecard: MatchScorecard): string {
  if (scorecard.resultText) {
    const normalized = scorecard.resultText
      .replace(new RegExp(`^${match.teamA}\\b`), teamDisplayName(match.teamA))
      .replace(new RegExp(`^${match.teamB}\\b`), teamDisplayName(match.teamB));
    return normalized;
  }

  const firstInningsDone = scorecard.innings.some(
    (entry) => entry.innings === 1 && entry.isCompleted,
  );
  if (
    scorecard.currentInnings === 2 &&
    firstInningsDone &&
    scorecard.target !== null &&
    scorecard.requiredRuns !== null
  ) {
    return `${teamDisplayName(scorecard.battingTeam)} need ${scorecard.requiredRuns} off ${scorecard.ballsRemaining}`;
  }

  if (scorecard.legalBalls === 0 && scorecard.runs === 0) {
    return "Waiting for first ball";
  }

  return "First innings in progress";
}

export class MatchService {
  constructor(
    private readonly matches: IMatchRepository,
    private readonly calculator: ScorecardCalculator,
    private readonly summaries?: IInningsSummaryRepository,
  ) {}

  async listMatches(): Promise<readonly MatchWithScorecard[]> {
    const allMatches = await this.matches.findAll();
    const enriched = await Promise.all(
      allMatches.map(async (match) => {
        const balls = await this.matches.getBallsByMatch(match.id);
        const scorecard = this.calculator.calculate(match, balls);
        const latestBall = balls.at(-1);
        return {
          ...match,
          scorecard,
          statusText: buildStatusText(match, scorecard),
          recentBalls: balls.slice(-6),
          updatedAt: latestBall
            ? latestBall.createdAt.toISOString()
            : new Date().toISOString(),
        };
      }),
    );

    const priority: Record<string, number> = {
      demo: 0,
      "eng-vs-sa": 1,
      "nz-vs-pak": 2,
    };
    return enriched.sort(
      (a, b) => (priority[a.id] ?? 99) - (priority[b.id] ?? 99),
    );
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

  async getSummariesByMatch(
    matchId: string,
  ): Promise<readonly InningsSummaryRecord[]> {
    const match = await this.matches.findById(matchId);
    if (!match) {
      throw new AppError(404, `Match not found: ${matchId}`);
    }
    if (!this.summaries) {
      return [];
    }
    return this.summaries.findByMatch(matchId);
  }
}
