import type { BallRecord } from "@/types/krikbuzz";

export interface BatterStats {
  readonly name: string;
  readonly runs: number;
  readonly balls: number;
  readonly fours: number;
  readonly sixes: number;
  readonly strikeRate: number;
  readonly isOut: boolean;
  readonly isStriker: boolean;
}

export interface BowlerStats {
  readonly name: string;
  readonly legalBalls: number;
  readonly overs: string;
  readonly runs: number;
  readonly wickets: number;
  readonly economy: number;
  readonly dots: number;
}

export interface OverSummary {
  readonly innings: number;
  readonly over: number;
  readonly runs: number;
  readonly wickets: number;
  readonly legalBalls: number;
  readonly totalRunsAfter: number;
  readonly totalWicketsAfter: number;
  readonly isComplete: boolean;
}

function formatOvers(legalBalls: number): string {
  const whole = Math.floor(legalBalls / 6);
  const rem = legalBalls % 6;
  return `${whole}.${rem}`;
}

export function deriveInningsBattingStats(
  balls: readonly BallRecord[],
  innings: number,
  currentBatter: string | null,
): readonly BatterStats[] {
  const order: string[] = [];
  const map = new Map<
    string,
    {
      runs: number;
      balls: number;
      fours: number;
      sixes: number;
      isOut: boolean;
    }
  >();

  for (const ball of balls) {
    if (ball.innings !== innings) {
      continue;
    }
    let entry = map.get(ball.batter);
    if (!entry) {
      entry = { runs: 0, balls: 0, fours: 0, sixes: 0, isOut: false };
      map.set(ball.batter, entry);
      order.push(ball.batter);
    }
    entry.runs += ball.runs;
    if (ball.extraType !== "WD") {
      entry.balls += 1;
    }
    if (ball.runs === 4) {
      entry.fours += 1;
    } else if (ball.runs === 6) {
      entry.sixes += 1;
    }
    if (ball.isWicket) {
      entry.isOut = true;
    }
  }

  return order.map((name) => {
    const stat = map.get(name)!;
    const strikeRate = stat.balls > 0 ? (stat.runs / stat.balls) * 100 : 0;
    return {
      name,
      runs: stat.runs,
      balls: stat.balls,
      fours: stat.fours,
      sixes: stat.sixes,
      strikeRate,
      isOut: stat.isOut,
      isStriker: currentBatter === name && !stat.isOut,
    };
  });
}

export function deriveInningsBowlingStats(
  balls: readonly BallRecord[],
  innings: number,
): readonly BowlerStats[] {
  const order: string[] = [];
  const map = new Map<
    string,
    {
      legalBalls: number;
      runs: number;
      wickets: number;
      dots: number;
    }
  >();

  for (const ball of balls) {
    if (ball.innings !== innings) {
      continue;
    }
    let entry = map.get(ball.bowler);
    if (!entry) {
      entry = { legalBalls: 0, runs: 0, wickets: 0, dots: 0 };
      map.set(ball.bowler, entry);
      order.push(ball.bowler);
    }
    if (ball.isLegal) {
      entry.legalBalls += 1;
    }
    entry.runs += ball.runs + ball.extras;
    if (ball.isWicket) {
      entry.wickets += 1;
    }
    if (ball.isLegal && ball.runs === 0 && ball.extras === 0 && !ball.isWicket) {
      entry.dots += 1;
    }
  }

  return order.map((name) => {
    const stat = map.get(name)!;
    const economy =
      stat.legalBalls > 0 ? (stat.runs / stat.legalBalls) * 6 : 0;
    return {
      name,
      legalBalls: stat.legalBalls,
      overs: formatOvers(stat.legalBalls),
      runs: stat.runs,
      wickets: stat.wickets,
      economy,
      dots: stat.dots,
    };
  });
}

export function deriveOverSummaries(
  balls: readonly BallRecord[],
  innings: number,
  totalOvers: number,
): readonly OverSummary[] {
  const inningsBalls = balls
    .filter((ball) => ball.innings === innings)
    .sort((a, b) => a.seq - b.seq);

  const byOver = new Map<
    number,
    {
      runs: number;
      wickets: number;
      legalBalls: number;
      totalRunsAfter: number;
      totalWicketsAfter: number;
    }
  >();

  let runningRuns = 0;
  let runningWickets = 0;

  for (const ball of inningsBalls) {
    runningRuns += ball.runs + ball.extras;
    if (ball.isWicket) {
      runningWickets += 1;
    }
    const existing = byOver.get(ball.over) ?? {
      runs: 0,
      wickets: 0,
      legalBalls: 0,
      totalRunsAfter: runningRuns,
      totalWicketsAfter: runningWickets,
    };
    existing.runs += ball.runs + ball.extras;
    if (ball.isWicket) {
      existing.wickets += 1;
    }
    if (ball.isLegal) {
      existing.legalBalls += 1;
    }
    existing.totalRunsAfter = runningRuns;
    existing.totalWicketsAfter = runningWickets;
    byOver.set(ball.over, existing);
  }

  const summaries: OverSummary[] = [];
  for (let over = 0; over < totalOvers; over += 1) {
    const item = byOver.get(over);
    if (!item) {
      continue;
    }
    summaries.push({
      innings,
      over,
      runs: item.runs,
      wickets: item.wickets,
      legalBalls: item.legalBalls,
      totalRunsAfter: item.totalRunsAfter,
      totalWicketsAfter: item.totalWicketsAfter,
      isComplete: item.legalBalls >= 6,
    });
  }

  return summaries;
}

export function getEndOfOverMap(
  balls: readonly BallRecord[],
  totalOvers: number,
): ReadonlyMap<number, OverSummary> {
  const result = new Map<number, OverSummary>();
  const inningsSet = new Set(balls.map((ball) => ball.innings));

  for (const innings of inningsSet) {
    const ordered = balls
      .filter((ball) => ball.innings === innings)
      .sort((a, b) => a.seq - b.seq);
    const summaries = deriveOverSummaries(balls, innings, totalOvers);
    const summaryByOver = new Map<number, OverSummary>();
    for (const s of summaries) {
      if (s.isComplete) {
        summaryByOver.set(s.over, s);
      }
    }
    const seenFinal = new Set<number>();
    for (let i = ordered.length - 1; i >= 0; i -= 1) {
      const ball = ordered[i]!;
      if (seenFinal.has(ball.over)) {
        continue;
      }
      const summary = summaryByOver.get(ball.over);
      if (summary) {
        result.set(ball.seq, summary);
        seenFinal.add(ball.over);
      }
    }
  }

  return result;
}
