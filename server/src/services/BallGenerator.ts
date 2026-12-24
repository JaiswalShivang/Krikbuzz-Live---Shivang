import type {
  BallRecord,
  CreateBallInput,
  MatchRecord,
  MatchStatusType,
  SimulatedDeliveryOverride,
} from "../core/types/domain.js";
import type { ScorecardCalculator } from "./ScorecardCalculator.js";

const BALLS_PER_OVER = 6;
const MAX_WICKETS = 10;

const TEAM_ROSTERS: Record<string, readonly string[]> = {
  IND: [
    "R. Sharma",
    "Y. Jaiswal",
    "V. Kohli",
    "S. Yadav",
    "R. Pant",
    "H. Pandya",
    "R. Jadeja",
    "A. Patel",
    "K. Yadav",
    "J. Bumrah",
    "M. Siraj",
  ],
  AUS: [
    "T. Head",
    "M. Marsh",
    "S. Smith",
    "G. Maxwell",
    "J. Inglis",
    "M. Stoinis",
    "T. David",
    "P. Cummins",
    "M. Starc",
    "A. Zampa",
    "J. Hazlewood",
  ],
  ENG: [
    "J. Buttler",
    "P. Salt",
    "W. Jacks",
    "H. Brook",
    "L. Livingstone",
    "S. Curran",
    "M. Ali",
    "C. Jordan",
    "J. Archer",
    "A. Rashid",
    "M. Wood",
  ],
  SA: [
    "Q. de Kock",
    "R. Hendricks",
    "A. Markram",
    "H. Klaasen",
    "D. Miller",
    "T. Stubbs",
    "M. Jansen",
    "K. Maharaj",
    "K. Rabada",
    "A. Nortje",
    "T. Shamsi",
  ],
  NZ: [
    "F. Allen",
    "D. Conway",
    "K. Williamson",
    "D. Mitchell",
    "G. Phillips",
    "J. Neesham",
    "M. Santner",
    "T. Southee",
    "T. Boult",
    "M. Henry",
    "L. Ferguson",
  ],
  PAK: [
    "B. Azam",
    "M. Rizwan",
    "F. Zaman",
    "S. Ayub",
    "I. Ahmed",
    "S. Khan",
    "I. Wasim",
    "S. Afridi",
    "N. Shah",
    "H. Rauf",
    "M. Amir",
  ],
};

interface DeliveryOutcome {
  readonly isLegal: boolean;
  readonly runs: number;
  readonly extras: number;
  readonly extraType: string | null;
  readonly isWicket: boolean;
  readonly wicketType: string | null;
  readonly commentary: string;
}

export interface NextBallPlan {
  readonly ball: CreateBallInput;
  readonly nextInnings: number;
  readonly nextStatus: MatchStatusType;
  readonly resetFirst: boolean;
}

export class BallGenerator {
  constructor(private readonly calculator: ScorecardCalculator) {}

  planNextBall(
    match: MatchRecord,
    existingBalls: readonly BallRecord[],
    nextSeq: number,
    override?: SimulatedDeliveryOverride,
  ): NextBallPlan {
    const first = this.calculator.calculateInnings(
      1,
      match.teamA,
      match.teamB,
      existingBalls,
      match.totalOvers,
      null,
    );
    const target = first.isCompleted ? first.runs + 1 : null;
    const second = this.calculator.calculateInnings(
      2,
      match.teamB,
      match.teamA,
      existingBalls,
      match.totalOvers,
      target,
    );

    const matchFinished =
      match.status === "COMPLETED" || (first.isCompleted && second.isCompleted);

    if (matchFinished) {
      const freshBall = this.buildDelivery(
        match,
        [],
        nextSeq,
        1,
        match.teamA,
        match.teamB,
        override,
      );
      return {
        ball: freshBall,
        nextInnings: 1,
        nextStatus: "LIVE",
        resetFirst: true,
      };
    }

    const innings = first.isCompleted ? 2 : 1;
    const battingTeam = innings === 1 ? match.teamA : match.teamB;
    const bowlingTeam = innings === 1 ? match.teamB : match.teamA;
    const inningsBalls = existingBalls.filter((b) => b.innings === innings);

    const ball = this.buildDelivery(
      match,
      inningsBalls,
      nextSeq,
      innings,
      battingTeam,
      bowlingTeam,
      override,
    );

    const projectedBalls = [
      ...existingBalls,
      {
        ...ball,
        id: "projected",
        createdAt: new Date(),
      },
    ];

    const projectedFirst = this.calculator.calculateInnings(
      1,
      match.teamA,
      match.teamB,
      projectedBalls,
      match.totalOvers,
      null,
    );
    const projectedTarget = projectedFirst.isCompleted
      ? projectedFirst.runs + 1
      : null;
    const projectedSecond = this.calculator.calculateInnings(
      2,
      match.teamB,
      match.teamA,
      projectedBalls,
      match.totalOvers,
      projectedTarget,
    );

    const nextStatus: MatchStatusType =
      projectedFirst.isCompleted && projectedSecond.isCompleted
        ? "COMPLETED"
        : "LIVE";
    const nextInnings = innings === 1 && projectedFirst.isCompleted ? 2 : innings;

    return {
      ball,
      nextInnings,
      nextStatus,
      resetFirst: false,
    };
  }

  private buildDelivery(
    match: MatchRecord,
    inningsBalls: readonly BallRecord[],
    seq: number,
    innings: number,
    battingTeam: string,
    bowlingTeam: string,
    override?: SimulatedDeliveryOverride,
  ): CreateBallInput {
    const legalBalls = inningsBalls.filter((b) => b.isLegal).length;
    const wickets = inningsBalls.filter((b) => b.isWicket).length;
    const over = Math.floor(legalBalls / BALLS_PER_OVER);
    const batter = override?.batter ?? this.pickBatter(battingTeam, inningsBalls);
    const bowler = override?.bowler ?? this.pickBowler(bowlingTeam, over);
    const hasExplicitOutcome =
      override !== undefined &&
      (override.runs !== undefined ||
        override.extras !== undefined ||
        override.isLegal !== undefined ||
        override.isWide !== undefined ||
        override.isNoBall !== undefined ||
        override.extraType !== undefined ||
        override.isWicket !== undefined ||
        override.wicketType !== undefined);
    const outcome = hasExplicitOutcome
      ? this.buildExplicitOutcome(batter, bowler, wickets, override)
      : this.pickOutcome(batter, bowler, wickets);
    const ballInOver = outcome.isLegal
      ? (legalBalls % BALLS_PER_OVER) + 1
      : legalBalls % BALLS_PER_OVER;

    return {
      matchId: match.id,
      seq,
      innings,
      over,
      ballInOver,
      isLegal: outcome.isLegal,
      runs: outcome.runs,
      extras: outcome.extras,
      extraType: outcome.extraType,
      isWicket: outcome.isWicket,
      wicketType: outcome.wicketType,
      batter,
      bowler,
      commentary:
        override?.commentary !== undefined
          ? override.commentary
          : outcome.commentary,
    };
  }

  private buildExplicitOutcome(
    batter: string,
    bowler: string,
    wickets: number,
    override: SimulatedDeliveryOverride,
  ): DeliveryOutcome {
    const resolvedExtraType =
      override.extraType !== undefined
        ? override.extraType
        : override.isWide
          ? "WD"
          : override.isNoBall
            ? "NB"
            : null;
    const isLegal = override.isLegal ?? resolvedExtraType === null;
    const extras = override.extras ?? (resolvedExtraType !== null ? 1 : 0);
    const isWicket = Boolean(override.isWicket) && wickets < MAX_WICKETS;
    const wicketType = isWicket ? (override.wicketType ?? "BOWLED") : null;
    const runs = override.runs ?? 0;

    let commentary: string;
    if (isWicket) {
      commentary = `WICKET! ${batter} dismissed (${wicketType}) by ${bowler}.`;
    } else if (resolvedExtraType === "WD") {
      commentary = `Wide ball from ${bowler}, ${extras} extra added.`;
    } else if (resolvedExtraType === "NB") {
      commentary = `No ball from ${bowler}! ${runs} off the bat plus ${extras} extra.`;
    } else if (runs === 6) {
      commentary = `SIX! ${batter} launches ${bowler} high over long-on!`;
    } else if (runs === 4) {
      commentary = `FOUR! ${batter} creams ${bowler} through the covers.`;
    } else if (runs === 0) {
      commentary = `Dot ball. Tight line from ${bowler} to ${batter}.`;
    } else {
      commentary = `${batter} scores ${runs} off ${bowler}.`;
    }

    return {
      isLegal,
      runs,
      extras,
      extraType: resolvedExtraType,
      isWicket,
      wicketType,
      commentary,
    };
  }

  private pickBatter(team: string, inningsBalls: readonly BallRecord[]): string {
    const roster = this.getRoster(team, "Batter");
    let strikerIdx = 0;
    let nonStrikerIdx = 1;
    let nextBatterIdx = 2;
    let legalCount = 0;

    for (const ball of inningsBalls) {
      if (ball.isWicket) {
        if (nextBatterIdx < roster.length) {
          strikerIdx = nextBatterIdx;
          nextBatterIdx += 1;
        }
      } else if (ball.runs % 2 === 1) {
        const temp = strikerIdx;
        strikerIdx = nonStrikerIdx;
        nonStrikerIdx = temp;
      }

      if (ball.isLegal) {
        legalCount += 1;
        if (legalCount % BALLS_PER_OVER === 0) {
          const temp = strikerIdx;
          strikerIdx = nonStrikerIdx;
          nonStrikerIdx = temp;
        }
      }
    }

    return roster[strikerIdx] ?? `${team} Batter`;
  }

  private pickBowler(team: string, over: number): string {
    const roster = this.getRoster(team, "Bowler");
    const bowlers = roster.slice(-5);
    const idx = over % bowlers.length;
    return bowlers[idx] ?? `${team} Bowler`;
  }

  private getRoster(team: string, fallbackPrefix: string): readonly string[] {
    const known = TEAM_ROSTERS[team.toUpperCase()];
    if (known) {
      return known;
    }
    return Array.from(
      { length: 11 },
      (_, idx) => `${team} ${fallbackPrefix} ${idx + 1}`,
    );
  }

  private pickOutcome(
    batter: string,
    bowler: string,
    wickets: number,
  ): DeliveryOutcome {
    const roll = Math.random();

    if (roll < 0.06 && wickets < MAX_WICKETS) {
      const types = ["BOWLED", "CAUGHT", "LBW", "RUN_OUT"] as const;
      const wicketType = types[Math.floor(Math.random() * types.length)] ?? "BOWLED";
      return {
        isLegal: true,
        runs: 0,
        extras: 0,
        extraType: null,
        isWicket: true,
        wicketType,
        commentary: `WICKET! ${batter} dismissed (${wicketType}) by ${bowler}.`,
      };
    }

    if (roll < 0.11) {
      return {
        isLegal: false,
        runs: 0,
        extras: 1,
        extraType: "WD",
        isWicket: false,
        wicketType: null,
        commentary: `Wide ball from ${bowler}, 1 extra run added.`,
      };
    }

    if (roll < 0.14) {
      const nbRuns = Math.random() < 0.35 ? 4 : Math.random() < 0.6 ? 1 : 0;
      return {
        isLegal: false,
        runs: nbRuns,
        extras: 1,
        extraType: "NB",
        isWicket: false,
        wicketType: null,
        commentary: `No ball from ${bowler}! ${nbRuns} off the bat plus 1 extra.`,
      };
    }

    if (roll < 0.32) {
      return {
        isLegal: true,
        runs: 0,
        extras: 0,
        extraType: null,
        isWicket: false,
        wicketType: null,
        commentary: `Dot ball. Tight line from ${bowler} to ${batter}.`,
      };
    }

    if (roll < 0.60) {
      return {
        isLegal: true,
        runs: 1,
        extras: 0,
        extraType: null,
        isWicket: false,
        wicketType: null,
        commentary: `${batter} works it into the gap for a quick single.`,
      };
    }

    if (roll < 0.74) {
      return {
        isLegal: true,
        runs: 2,
        extras: 0,
        extraType: null,
        isWicket: false,
        wicketType: null,
        commentary: `Crisp placement by ${batter}, they run hard for two.`,
      };
    }

    if (roll < 0.77) {
      return {
        isLegal: true,
        runs: 3,
        extras: 0,
        extraType: null,
        isWicket: false,
        wicketType: null,
        commentary: `Driven deep past cover, three runs taken by ${batter}.`,
      };
    }

    if (roll < 0.91) {
      return {
        isLegal: true,
        runs: 4,
        extras: 0,
        extraType: null,
        isWicket: false,
        wicketType: null,
        commentary: `FOUR! ${batter} creams ${bowler} through the covers.`,
      };
    }

    return {
      isLegal: true,
      runs: 6,
      extras: 0,
      extraType: null,
      isWicket: false,
      wicketType: null,
      commentary: `SIX! ${batter} launches ${bowler} high over long-on!`,
    };
  }
}
