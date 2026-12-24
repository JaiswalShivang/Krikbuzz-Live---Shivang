import type {
  BallRecord,
  InningsScorecard,
  MatchRecord,
  MatchScorecard,
} from "../core/types/domain.js";

const BALLS_PER_OVER = 6;
const MAX_WICKETS = 10;

export class ScorecardCalculator {
  formatOvers(legalBalls: number): string {
    const completedOvers = Math.floor(legalBalls / BALLS_PER_OVER);
    const ballsInCurrentOver = legalBalls % BALLS_PER_OVER;
    return `${completedOvers}.${ballsInCurrentOver}`;
  }

  calculateInnings(
    innings: number,
    battingTeam: string,
    bowlingTeam: string,
    balls: readonly BallRecord[],
    totalOvers: number,
    target: number | null,
  ): InningsScorecard {
    const inningsBalls = balls.filter((b) => b.innings === innings);
    const runs = inningsBalls.reduce((sum, b) => sum + b.runs + b.extras, 0);
    const wickets = inningsBalls.filter((b) => b.isWicket).length;
    const legalBalls = inningsBalls.filter((b) => b.isLegal).length;
    const maxLegalBalls = totalOvers * BALLS_PER_OVER;
    const runRate =
      legalBalls > 0 ? Number(((runs / legalBalls) * BALLS_PER_OVER).toFixed(2)) : 0;
    const oversDecimal = Number((legalBalls / BALLS_PER_OVER).toFixed(2));
    const chasedTarget = target !== null && runs >= target;
    const isCompleted =
      legalBalls >= maxLegalBalls || wickets >= MAX_WICKETS || chasedTarget;

    return {
      innings,
      battingTeam,
      bowlingTeam,
      runs,
      wickets,
      legalBalls,
      overs: this.formatOvers(legalBalls),
      oversDecimal,
      runRate,
      isCompleted,
    };
  }

  calculate(
    match: MatchRecord,
    balls: readonly BallRecord[],
  ): MatchScorecard {
    const first = this.calculateInnings(
      1,
      match.teamA,
      match.teamB,
      balls,
      match.totalOvers,
      null,
    );
    const target = first.isCompleted ? first.runs + 1 : null;
    const second = this.calculateInnings(
      2,
      match.teamB,
      match.teamA,
      balls,
      match.totalOvers,
      target,
    );

    const hasInningsTwoBalls = balls.some((b) => b.innings === 2);
    const activeInningsNumber =
      first.isCompleted && (match.currentInnings === 2 || hasInningsTwoBalls)
        ? 2
        : 1;
    const active = activeInningsNumber === 2 ? second : first;
    const maxLegalBalls = match.totalOvers * BALLS_PER_OVER;
    const ballsRemaining = Math.max(0, maxLegalBalls - active.legalBalls);
    const requiredRuns =
      activeInningsNumber === 2 && target !== null
        ? Math.max(0, target - second.runs)
        : null;

    const lastBall = balls.at(-1) ?? null;
    const lastBallLabel = lastBall
      ? `${lastBall.over}.${lastBall.ballInOver}`
      : null;

    const inningsList: InningsScorecard[] =
      activeInningsNumber === 2 || first.isCompleted ? [first, second] : [first];

    let resultText: string | null = null;
    if (first.isCompleted && second.isCompleted && target !== null) {
      if (second.runs >= target) {
        const wicketsLeft = MAX_WICKETS - second.wickets;
        resultText = `${match.teamB} won by ${wicketsLeft} wicket${wicketsLeft === 1 ? "" : "s"}`;
      } else if (first.runs > second.runs) {
        const margin = first.runs - second.runs;
        resultText = `${match.teamA} won by ${margin} run${margin === 1 ? "" : "s"}`;
      } else {
        resultText = "Match tied";
      }
    }

    return {
      matchId: match.id,
      status: match.status,
      currentInnings: activeInningsNumber,
      totalOvers: match.totalOvers,
      lastSeq: lastBall?.seq ?? 0,
      battingTeam: active.battingTeam,
      bowlingTeam: active.bowlingTeam,
      runs: active.runs,
      wickets: active.wickets,
      legalBalls: active.legalBalls,
      overs: active.overs,
      runRate: active.runRate,
      target: activeInningsNumber === 2 ? target : null,
      requiredRuns,
      ballsRemaining,
      lastBallLabel,
      currentBatter: lastBall?.batter ?? null,
      currentBowler: lastBall?.bowler ?? null,
      resultText,
      innings: inningsList,
    };
  }
}
