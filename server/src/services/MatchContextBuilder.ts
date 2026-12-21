import type {
  BallRecord,
  BatterStats,
  BowlerStats,
  FallOfWicket,
  InningsGroundingContext,
  MatchGroundingContext,
  MatchRecord,
  OverSummary,
} from "../core/types/domain.js";
import type { ScorecardCalculator } from "./ScorecardCalculator.js";

export class MatchContextBuilder {
  constructor(private readonly calculator: ScorecardCalculator) {}

  build(
    match: MatchRecord,
    allBalls: readonly BallRecord[],
  ): MatchGroundingContext {
    const scorecard = this.calculator.calculate(match, allBalls);
    const inningsContexts = scorecard.innings.map((summary) =>
      this.buildInningsContext(
        summary.innings,
        summary.battingTeam,
        summary.bowlingTeam,
        allBalls.filter((b) => b.innings === summary.innings),
        summary.runs,
        summary.wickets,
        summary.overs,
        summary.runRate,
        summary.isCompleted,
      ),
    );

    return {
      match: {
        id: match.id,
        title: match.title,
        teamA: match.teamA,
        teamB: match.teamB,
        status: match.status,
        currentInnings: scorecard.currentInnings,
        totalOvers: match.totalOvers,
      },
      scorecard: {
        runs: scorecard.runs,
        wickets: scorecard.wickets,
        overs: scorecard.overs,
        runRate: scorecard.runRate,
        target: scorecard.target,
        requiredRuns: scorecard.requiredRuns,
        ballsRemaining: scorecard.ballsRemaining,
        resultText: scorecard.resultText,
      },
      innings: inningsContexts,
    };
  }

  buildSingleInnings(
    match: MatchRecord,
    innings: number,
    allBalls: readonly BallRecord[],
  ): InningsGroundingContext {
    const scorecard = this.calculator.calculate(match, allBalls);
    const target = innings === 2 ? scorecard.target : null;
    const battingTeam = innings === 1 ? match.teamA : match.teamB;
    const bowlingTeam = innings === 1 ? match.teamB : match.teamA;
    const summary = this.calculator.calculateInnings(
      innings,
      battingTeam,
      bowlingTeam,
      allBalls,
      match.totalOvers,
      target,
    );

    return this.buildInningsContext(
      innings,
      battingTeam,
      bowlingTeam,
      allBalls.filter((b) => b.innings === innings),
      summary.runs,
      summary.wickets,
      summary.overs,
      summary.runRate,
      summary.isCompleted,
    );
  }

  private buildInningsContext(
    innings: number,
    battingTeam: string,
    bowlingTeam: string,
    balls: readonly BallRecord[],
    runs: number,
    wickets: number,
    overs: string,
    runRate: number,
    isCompleted: boolean,
  ): InningsGroundingContext {
    const batterMap = new Map<
      string,
      {
        batter: string;
        runs: number;
        balls: number;
        fours: number;
        sixes: number;
        dismissal: string | null;
      }
    >();

    const bowlerMap = new Map<
      string,
      {
        bowler: string;
        legalBalls: number;
        runsConceded: number;
        wickets: number;
        wides: number;
        noBalls: number;
      }
    >();

    const overMap = new Map<
      number,
      {
        over: number;
        runs: number;
        wickets: number;
        legalBalls: number;
        extras: number;
      }
    >();

    const fallOfWickets: FallOfWicket[] = [];
    let runningRuns = 0;
    let runningWickets = 0;
    let runningLegalBalls = 0;

    for (const ball of balls) {
      runningRuns += ball.runs + ball.extras;
      if (ball.isLegal) {
        runningLegalBalls += 1;
      }

      const batterEntry = batterMap.get(ball.batter) ?? {
        batter: ball.batter,
        runs: 0,
        balls: 0,
        fours: 0,
        sixes: 0,
        dismissal: null,
      };
      batterEntry.runs += ball.runs;
      if (ball.isLegal || ball.extraType === "NB") {
        batterEntry.balls += 1;
      }
      if (ball.runs === 4) {
        batterEntry.fours += 1;
      }
      if (ball.runs === 6) {
        batterEntry.sixes += 1;
      }
      if (ball.isWicket) {
        batterEntry.dismissal = `${ball.wicketType ?? "OUT"} b ${ball.bowler}`;
      }
      batterMap.set(ball.batter, batterEntry);

      const bowlerEntry = bowlerMap.get(ball.bowler) ?? {
        bowler: ball.bowler,
        legalBalls: 0,
        runsConceded: 0,
        wickets: 0,
        wides: 0,
        noBalls: 0,
      };
      bowlerEntry.runsConceded += ball.runs + ball.extras;
      if (ball.isLegal) {
        bowlerEntry.legalBalls += 1;
      }
      if (ball.isWicket && ball.wicketType !== "RUN_OUT") {
        bowlerEntry.wickets += 1;
      }
      if (ball.extraType === "WD") {
        bowlerEntry.wides += 1;
      }
      if (ball.extraType === "NB") {
        bowlerEntry.noBalls += 1;
      }
      bowlerMap.set(ball.bowler, bowlerEntry);

      const overEntry = overMap.get(ball.over) ?? {
        over: ball.over,
        runs: 0,
        wickets: 0,
        legalBalls: 0,
        extras: 0,
      };
      overEntry.runs += ball.runs + ball.extras;
      overEntry.extras += ball.extras;
      if (ball.isLegal) {
        overEntry.legalBalls += 1;
      }
      if (ball.isWicket) {
        overEntry.wickets += 1;
      }
      overMap.set(ball.over, overEntry);

      if (ball.isWicket) {
        runningWickets += 1;
        fallOfWickets.push({
          wicketNumber: runningWickets,
          score: `${runningRuns}/${runningWickets}`,
          overs: this.calculator.formatOvers(runningLegalBalls),
          batter: ball.batter,
          bowler: ball.bowler,
          wicketType: ball.wicketType ?? "OUT",
        });
      }
    }

    const battingStats: BatterStats[] = Array.from(batterMap.values()).map(
      (entry) => ({
        ...entry,
        strikeRate:
          entry.balls > 0
            ? Number(((entry.runs / entry.balls) * 100).toFixed(2))
            : 0,
      }),
    );

    const bowlingStats: BowlerStats[] = Array.from(bowlerMap.values()).map(
      (entry) => ({
        ...entry,
        overs: this.calculator.formatOvers(entry.legalBalls),
        economy:
          entry.legalBalls > 0
            ? Number(((entry.runsConceded / entry.legalBalls) * 6).toFixed(2))
            : 0,
      }),
    );

    const overByOver: OverSummary[] = Array.from(overMap.values()).sort(
      (a, b) => a.over - b.over,
    );

    return {
      innings,
      battingTeam,
      bowlingTeam,
      runs,
      wickets,
      overs,
      runRate,
      isCompleted,
      battingStats,
      bowlingStats,
      overByOver,
      fallOfWickets,
    };
  }
}
