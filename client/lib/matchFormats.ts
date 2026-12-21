import type {
  BallRecord,
  InningsSummary,
  MatchScorecard,
} from "@/types/krikbuzz";

export type MatchFormatId =
  | "demo-5ov"
  | "t20-ind-aus"
  | "ipl-super-over"
  | "odi-ind-aus"
  | "test-ind-aus";

export type FormatBadgeTone = "amber" | "emerald" | "crimson" | "azure" | "cream";

export interface MatchFormatMeta {
  readonly id: MatchFormatId;
  readonly shortLabel: string;
  readonly title: string;
  readonly subtitle: string;
  readonly badgeText: string;
  readonly badgeTone: FormatBadgeTone;
  readonly isLiveDemo: boolean;
  readonly teamA: string;
  readonly teamB: string;
  readonly totalOvers: number;
}

export interface FixtureSnapshot {
  readonly meta: MatchFormatMeta;
  readonly scorecard: MatchScorecard;
  readonly balls: readonly BallRecord[];
  readonly inningsSummaries: readonly InningsSummary[];
  readonly primaryStatusLabel: string;
  readonly secondaryMetricLabel: string;
  readonly progressCurrent: number;
  readonly progressTotal: number;
  readonly progressTone: "gold" | "emerald" | "crimson" | "azure";
  readonly extraBadge: string | null;
}

export const MATCH_FORMAT_CATALOG: readonly MatchFormatMeta[] = [
  {
    id: "demo-5ov",
    shortLabel: "IND vs AUS · 5OV",
    title: "IND vs AUS (5-Over Demo)",
    subtitle: "LIVE · Demo Loop",
    badgeText: "5-OVER DEMO",
    badgeTone: "amber",
    isLiveDemo: true,
    teamA: "IND",
    teamB: "AUS",
    totalOvers: 5,
  },
  {
    id: "t20-ind-aus",
    shortLabel: "IND vs AUS · T20I",
    title: "IND vs AUS (T20 International)",
    subtitle: "T20 Match · 20 Overs",
    badgeText: "T20I",
    badgeTone: "emerald",
    isLiveDemo: false,
    teamA: "IND",
    teamB: "AUS",
    totalOvers: 20,
  },
  {
    id: "ipl-super-over",
    shortLabel: "MI vs CSK · SO",
    title: "MI vs CSK (IPL Super Over)",
    subtitle: "Super Over · 1 Over",
    badgeText: "SUPER OVER",
    badgeTone: "crimson",
    isLiveDemo: false,
    teamA: "MI",
    teamB: "CSK",
    totalOvers: 1,
  },
  {
    id: "odi-ind-aus",
    shortLabel: "IND vs AUS · ODI",
    title: "IND vs AUS (ODI Series)",
    subtitle: "ODI Match · 50 Overs",
    badgeText: "ODI",
    badgeTone: "azure",
    isLiveDemo: false,
    teamA: "IND",
    teamB: "AUS",
    totalOvers: 50,
  },
  {
    id: "test-ind-aus",
    shortLabel: "IND vs AUS · TEST",
    title: "IND vs AUS (Test Match)",
    subtitle: "Test Match · 5 Days",
    badgeText: "TEST · DAY 3",
    badgeTone: "cream",
    isLiveDemo: false,
    teamA: "IND",
    teamB: "AUS",
    totalOvers: 90,
  },
];

export function getMatchFormatMeta(id: MatchFormatId): MatchFormatMeta {
  return (
    MATCH_FORMAT_CATALOG.find((item) => item.id === id) ??
    MATCH_FORMAT_CATALOG[0]!
  );
}

export function getFormatBadgeClasses(tone: FormatBadgeTone): string {
  switch (tone) {
    case "amber":
      return "border-amber-500/40 bg-amber-500/12 text-amber-300";
    case "emerald":
      return "border-[#00E599]/40 bg-[#00E599]/12 text-[#00E599]";
    case "crimson":
      return "border-[#FF3B4E]/50 bg-[#FF3B4E]/15 text-[#FF8A95] animate-pulse";
    case "azure":
      return "border-sky-400/40 bg-sky-500/12 text-sky-300";
    case "cream":
      return "border-[#E5D3A1]/45 bg-[#E5D3A1]/12 text-[#F3E5BE]";
  }
}

function makeBall(
  matchId: string,
  seq: number,
  innings: number,
  over: number,
  ballInOver: number,
  runs: number,
  batter: string,
  bowler: string,
  commentary: string,
  options?: {
    isLegal?: boolean;
    extras?: number;
    extraType?: string | null;
    isWicket?: boolean;
    wicketType?: string | null;
  },
): BallRecord {
  return {
    id: `${matchId}-${seq}`,
    matchId,
    seq,
    innings,
    over,
    ballInOver,
    isLegal: options?.isLegal ?? true,
    runs,
    extras: options?.extras ?? 0,
    extraType: options?.extraType ?? null,
    isWicket: options?.isWicket ?? false,
    wicketType: options?.wicketType ?? null,
    batter,
    bowler,
    commentary,
    createdAt: "2026-12-21T13:00:00.000Z",
    commentaryPending: false,
  };
}

const STATIC_FIXTURES: Record<Exclude<MatchFormatId, "demo-5ov">, FixtureSnapshot> = {
  "t20-ind-aus": {
    meta: getMatchFormatMeta("t20-ind-aus"),
    scorecard: {
      matchId: "t20-ind-aus",
      status: "LIVE",
      currentInnings: 1,
      totalOvers: 20,
      lastSeq: 30,
      battingTeam: "IND",
      bowlingTeam: "AUS",
      runs: 56,
      wickets: 1,
      legalBalls: 30,
      overs: "5.0",
      runRate: 11.2,
      target: null,
      requiredRuns: null,
      ballsRemaining: 90,
      lastBallLabel: "5.0",
      currentBatter: "V. Kohli",
      currentBowler: "M. Starc",
      resultText: null,
      innings: [
        {
          innings: 1,
          battingTeam: "IND",
          bowlingTeam: "AUS",
          runs: 56,
          wickets: 1,
          legalBalls: 30,
          overs: "5.0",
          oversDecimal: 5,
          runRate: 11.2,
          isCompleted: false,
        },
      ],
    },
    balls: [
      makeBall("t20-ind-aus", 25, 1, 4, 1, 4, "V. Kohli", "M. Starc", "Cracked through extra cover for a blistering four"),
      makeBall("t20-ind-aus", 26, 1, 4, 2, 0, "V. Kohli", "M. Starc", "Hard length, defended solidly back down the pitch"),
      makeBall("t20-ind-aus", 27, 1, 4, 3, 2, "V. Kohli", "M. Starc", "Flicked cleanly into the gap at deep mid-wicket"),
      makeBall("t20-ind-aus", 28, 1, 4, 4, 6, "V. Kohli", "M. Starc", "Picked up early and launched into the stands"),
      makeBall("t20-ind-aus", 29, 1, 4, 5, 1, "V. Kohli", "M. Starc", "Tapped to short third for a brisk single"),
      makeBall("t20-ind-aus", 30, 1, 4, 6, 4, "R. Sharma", "M. Starc", "Timed past mid-off, races across the emerald turf"),
    ],
    inningsSummaries: [
      {
        innings: 1,
        highlights: [
          "Powerplay surging: India race to 56/1 after 5.0 overs.",
          "Starc concedes 17 in the fifth over with a six and two fours.",
          "Run-rate projection climbs steeply to 224 at the current tempo.",
        ],
        receivedAt: "2026-12-21T13:00:00.000Z",
      },
    ],
    primaryStatusLabel: "POWERPLAY · 5.0 / 6.0 OV",
    secondaryMetricLabel: "PROJECTED: 224 · CRR 11.20",
    progressCurrent: 56,
    progressTotal: 224,
    progressTone: "emerald",
    extraBadge: "PP1 ACTIVE",
  },
  "ipl-super-over": {
    meta: getMatchFormatMeta("ipl-super-over"),
    scorecard: {
      matchId: "ipl-super-over",
      status: "LIVE",
      currentInnings: 2,
      totalOvers: 1,
      lastSeq: 10,
      battingTeam: "MI",
      bowlingTeam: "CSK",
      runs: 11,
      wickets: 1,
      legalBalls: 4,
      overs: "0.4",
      runRate: 16.5,
      target: 18,
      requiredRuns: 7,
      ballsRemaining: 2,
      lastBallLabel: "0.4",
      currentBatter: "S. Yadav",
      currentBowler: "M. Pathirana",
      resultText: null,
      innings: [
        {
          innings: 1,
          battingTeam: "CSK",
          bowlingTeam: "MI",
          runs: 17,
          wickets: 1,
          legalBalls: 6,
          overs: "1.0",
          oversDecimal: 1,
          runRate: 17.0,
          isCompleted: true,
        },
        {
          innings: 2,
          battingTeam: "MI",
          bowlingTeam: "CSK",
          runs: 11,
          wickets: 1,
          legalBalls: 4,
          overs: "0.4",
          oversDecimal: 0.67,
          runRate: 16.5,
          isCompleted: false,
        },
      ],
    },
    balls: [
      makeBall("ipl-super-over", 7, 2, 0, 1, 4, "S. Yadav", "M. Pathirana", "Scooped fine over short leg to open the chase"),
      makeBall("ipl-super-over", 8, 2, 0, 2, 6, "S. Yadav", "M. Pathirana", "Wristy whip sails high over deep square leg"),
      makeBall("ipl-super-over", 9, 2, 0, 3, 0, "R. Sharma", "M. Pathirana", "Shattered the off stump with a searing yorker", {
        isWicket: true,
        wicketType: "bowled",
      }),
      makeBall("ipl-super-over", 10, 2, 0, 4, 1, "S. Yadav", "M. Pathirana", "Drilled to long-on for a desperate single"),
    ],
    inningsSummaries: [
      {
        innings: 1,
        highlights: [
          "CSK posted 17/1 in the sudden-death over off J. Bumrah.",
          "MI down to their final wicket (1/2) with two legal balls left.",
          "Sudden death thriller: 7 required from 2 deliveries.",
        ],
        receivedAt: "2026-12-21T13:00:00.000Z",
      },
    ],
    primaryStatusLabel: "SUDDEN DEATH · NEED 7 OFF 2",
    secondaryMetricLabel: "WKTS 1/2 · 2 BALLS LEFT",
    progressCurrent: 11,
    progressTotal: 18,
    progressTone: "crimson",
    extraBadge: "FINAL WICKET",
  },
  "odi-ind-aus": {
    meta: getMatchFormatMeta("odi-ind-aus"),
    scorecard: {
      matchId: "odi-ind-aus",
      status: "LIVE",
      currentInnings: 2,
      totalOvers: 50,
      lastSeq: 186,
      battingTeam: "IND",
      bowlingTeam: "AUS",
      runs: 198,
      wickets: 3,
      legalBalls: 186,
      overs: "31.0",
      runRate: 6.39,
      target: 312,
      requiredRuns: 114,
      ballsRemaining: 114,
      lastBallLabel: "31.0",
      currentBatter: "S. Gill",
      currentBowler: "P. Cummins",
      resultText: null,
      innings: [
        {
          innings: 1,
          battingTeam: "AUS",
          bowlingTeam: "IND",
          runs: 311,
          wickets: 7,
          legalBalls: 300,
          overs: "50.0",
          oversDecimal: 50,
          runRate: 6.22,
          isCompleted: true,
        },
        {
          innings: 2,
          battingTeam: "IND",
          bowlingTeam: "AUS",
          runs: 198,
          wickets: 3,
          legalBalls: 186,
          overs: "31.0",
          oversDecimal: 31,
          runRate: 6.39,
          isCompleted: false,
        },
      ],
    },
    balls: [
      makeBall("odi-ind-aus", 181, 2, 30, 1, 1, "S. Gill", "P. Cummins", "Pushed into the off side for an easy strike rotation"),
      makeBall("odi-ind-aus", 182, 2, 30, 2, 0, "K. Rahul", "P. Cummins", "Right on the money, blocked toward point"),
      makeBall("odi-ind-aus", 183, 2, 30, 3, 4, "K. Rahul", "P. Cummins", "Glorious straight drive splits mid-on and mid-off"),
      makeBall("odi-ind-aus", 184, 2, 30, 4, 2, "K. Rahul", "P. Cummins", "Tucked softly past square leg for a brisk couple"),
      makeBall("odi-ind-aus", 185, 2, 30, 5, 1, "K. Rahul", "P. Cummins", "Guided down to third man to bring Gill back"),
      makeBall("odi-ind-aus", 186, 2, 30, 6, 4, "S. Gill", "P. Cummins", "Short and punished fiercely through deep square"),
    ],
    inningsSummaries: [
      {
        innings: 1,
        highlights: [
          "Australia set a demanding 312 target after 50 overs (311/7).",
          "Powerplay 2 control: India cruising slightly ahead at CRR 6.39.",
          "Required rate holds steady at 6.00 with 7 wickets in hand.",
        ],
        receivedAt: "2026-12-21T13:00:00.000Z",
      },
    ],
    primaryStatusLabel: "NEED 114 OFF 114 · PP2 (MIDDLE)",
    secondaryMetricLabel: "PROJECTED: 319 · REQUIRED: 6.00",
    progressCurrent: 198,
    progressTotal: 312,
    progressTone: "azure",
    extraBadge: "POWERPLAY 2",
  },
  "test-ind-aus": {
    meta: getMatchFormatMeta("test-ind-aus"),
    scorecard: {
      matchId: "test-ind-aus",
      status: "LIVE",
      currentInnings: 2,
      totalOvers: 90,
      lastSeq: 412,
      battingTeam: "IND",
      bowlingTeam: "AUS",
      runs: 284,
      wickets: 4,
      legalBalls: 412,
      overs: "68.4",
      runRate: 4.14,
      target: null,
      requiredRuns: null,
      ballsRemaining: 128,
      lastBallLabel: "68.4",
      currentBatter: "R. Pant",
      currentBowler: "N. Lyon",
      resultText: null,
      innings: [
        {
          innings: 1,
          battingTeam: "AUS",
          bowlingTeam: "IND",
          runs: 242,
          wickets: 10,
          legalBalls: 450,
          overs: "75.0",
          oversDecimal: 75,
          runRate: 3.23,
          isCompleted: true,
        },
        {
          innings: 2,
          battingTeam: "IND",
          bowlingTeam: "AUS",
          runs: 284,
          wickets: 4,
          legalBalls: 412,
          overs: "68.4",
          oversDecimal: 68.67,
          runRate: 4.14,
          isCompleted: false,
        },
      ],
    },
    balls: [
      makeBall("test-ind-aus", 407, 2, 68, 1, 0, "R. Pant", "N. Lyon", "Tossed up outside off, sharp turn past the edge"),
      makeBall("test-ind-aus", 408, 2, 68, 2, 2, "R. Pant", "N. Lyon", "Danced down and nudged past mid-wicket"),
      makeBall("test-ind-aus", 409, 2, 68, 3, 4, "R. Pant", "N. Lyon", "Swept hard behind square to stretch the lead"),
      makeBall("test-ind-aus", 410, 2, 68, 4, 0, "R. Pant", "N. Lyon", "Dead-batted calmly off the spinning surface"),
      makeBall("test-ind-aus", 411, 2, 68, 5, 1, "R. Pant", "N. Lyon", "Worked gently to deep point off the back foot"),
      makeBall("test-ind-aus", 412, 2, 68, 6, 0, "R. Jadeja", "N. Lyon", "Solid forward defence closes out the over"),
    ],
    inningsSummaries: [
      {
        innings: 1,
        highlights: [
          "Day 3 · Session 2: India tighten their grip with a 42-run lead.",
          "Lyon extracting sharp turn from the rough in the 69th over.",
          "Pant counter-attacking freely while Jadeja holds the other end.",
        ],
        receivedAt: "2026-12-21T13:00:00.000Z",
      },
    ],
    primaryStatusLabel: "DAY 3 · SESSION 2 · IND LEAD BY 42",
    secondaryMetricLabel: "AUS 242 ALL OUT · CRR 4.14",
    progressCurrent: 284,
    progressTotal: 350,
    progressTone: "gold",
    extraBadge: "DAY 3 · S2",
  },
};

export function getStaticFixture(id: Exclude<MatchFormatId, "demo-5ov">): FixtureSnapshot {
  return STATIC_FIXTURES[id];
}

export function buildDemoFormatSummary(
  scorecard: MatchScorecard | null,
): Pick<
  FixtureSnapshot,
  | "primaryStatusLabel"
  | "secondaryMetricLabel"
  | "progressCurrent"
  | "progressTotal"
  | "progressTone"
  | "extraBadge"
> {
  const runs = scorecard?.runs ?? 0;
  const target = scorecard?.target ?? null;
  const requiredRuns = scorecard?.requiredRuns ?? null;
  const ballsRemaining = scorecard?.ballsRemaining ?? 0;
  const runRate = scorecard?.runRate ?? 0;
  const activeInnings = scorecard?.currentInnings ?? 1;

  if (scorecard?.resultText) {
    return {
      primaryStatusLabel: scorecard.resultText.toUpperCase(),
      secondaryMetricLabel: `CRR ${runRate.toFixed(2)}`,
      progressCurrent: target ? Math.min(runs, target) : runs,
      progressTotal: target ?? Math.max(runs, 1),
      progressTone: "emerald",
      extraBadge: "RESULT",
    };
  }

  if (activeInnings === 2 && target !== null && requiredRuns !== null) {
    const rrr = ballsRemaining > 0 ? (requiredRuns / ballsRemaining) * 6 : 0;
    return {
      primaryStatusLabel: `NEED ${requiredRuns} RUNS OFF ${ballsRemaining} BALLS`,
      secondaryMetricLabel: `RRR ${rrr.toFixed(2)} · CRR ${runRate.toFixed(2)}`,
      progressCurrent: runs,
      progressTotal: target,
      progressTone: "gold",
      extraBadge: null,
    };
  }

  const legalBalls = scorecard?.legalBalls ?? 0;
  const projected = legalBalls > 0 ? Math.round((runs / legalBalls) * 30) : 0;
  return {
    primaryStatusLabel: `INNINGS ${activeInnings} LIVE · ${30 - legalBalls} BALLS LEFT`,
    secondaryMetricLabel:
      projected > 0
        ? `PROJECTED: ${projected} · CRR ${runRate.toFixed(2)}`
        : `CRR ${runRate.toFixed(2)}`,
    progressCurrent: legalBalls,
    progressTotal: 30,
    progressTone: "emerald",
    extraBadge: null,
  };
}
