import type { CreateBallInput } from "../core/types/domain.js";

export const DEMO_FAN_EMAIL = "demo.fan@krikbuzz.live";
export const DEMO_FAN_PASSWORD = "DemoFan@1234";
export const DEMO_FAN_NAME = "Demo Fan";

export const SEEDED_MATCHES = [
  {
    id: "demo",
    title: "Krikbuzz Cup · Match 1",
    teamA: "IND",
    teamB: "AUS",
    status: "LIVE" as const,
    currentInnings: 1,
    totalOvers: 5,
  },
  {
    id: "eng-vs-sa",
    title: "T20 Night Clash · Match 2",
    teamA: "ENG",
    teamB: "SA",
    status: "LIVE" as const,
    currentInnings: 1,
    totalOvers: 5,
  },
  {
    id: "nz-vs-pak",
    title: "Classic 5-Over Thriller · Result",
    teamA: "NZ",
    teamB: "PAK",
    status: "COMPLETED" as const,
    currentInnings: 2,
    totalOvers: 5,
  },
] as const;

interface SeedBallSpec {
  readonly innings: number;
  readonly over: number;
  readonly ballInOver: number;
  readonly isLegal: boolean;
  readonly runs: number;
  readonly extras: number;
  readonly extraType: string | null;
  readonly isWicket: boolean;
  readonly wicketType: string | null;
  readonly batter: string;
  readonly bowler: string;
  readonly commentary: string;
}

const NZ_VS_PAK_SPECS: readonly SeedBallSpec[] = [
  { innings: 1, over: 0, ballInOver: 1, isLegal: true, runs: 4, extras: 0, extraType: null, isWicket: false, wicketType: null, batter: "F. Allen", bowler: "S. Afridi", commentary: "Driven crisply through extra cover for four" },
  { innings: 1, over: 0, ballInOver: 2, isLegal: true, runs: 1, extras: 0, extraType: null, isWicket: false, wicketType: null, batter: "F. Allen", bowler: "S. Afridi", commentary: "Tucked gently past square leg for one" },
  { innings: 1, over: 0, ballInOver: 3, isLegal: true, runs: 2, extras: 0, extraType: null, isWicket: false, wicketType: null, batter: "D. Conway", bowler: "S. Afridi", commentary: "Timed neatly into the deep mid-wicket gap" },
  { innings: 1, over: 0, ballInOver: 4, isLegal: true, runs: 0, extras: 0, extraType: null, isWicket: false, wicketType: null, batter: "D. Conway", bowler: "S. Afridi", commentary: "Hard length defended straight back to Afridi" },
  { innings: 1, over: 0, ballInOver: 5, isLegal: true, runs: 6, extras: 0, extraType: null, isWicket: false, wicketType: null, batter: "D. Conway", bowler: "S. Afridi", commentary: "Pulled fiercely over deep square for six" },
  { innings: 1, over: 0, ballInOver: 6, isLegal: true, runs: 1, extras: 0, extraType: null, isWicket: false, wicketType: null, batter: "D. Conway", bowler: "S. Afridi", commentary: "Guided softly to third man for one" },

  { innings: 1, over: 1, ballInOver: 1, isLegal: true, runs: 4, extras: 0, extraType: null, isWicket: false, wicketType: null, batter: "D. Conway", bowler: "N. Shah", commentary: "Waited well and cut cleanly past point" },
  { innings: 1, over: 1, ballInOver: 2, isLegal: true, runs: 0, extras: 0, extraType: null, isWicket: true, wicketType: "CAUGHT", batter: "D. Conway", bowler: "N. Shah", commentary: "Skied high toward mid-off and safely pouched" },
  { innings: 1, over: 1, ballInOver: 3, isLegal: true, runs: 2, extras: 0, extraType: null, isWicket: false, wicketType: null, batter: "K. Williamson", bowler: "N. Shah", commentary: "Worked off the hips for a sharp brace" },
  { innings: 1, over: 1, ballInOver: 4, isLegal: true, runs: 1, extras: 0, extraType: null, isWicket: false, wicketType: null, batter: "K. Williamson", bowler: "N. Shah", commentary: "Steered calmly down to short third" },
  { innings: 1, over: 1, ballInOver: 5, isLegal: true, runs: 4, extras: 0, extraType: null, isWicket: false, wicketType: null, batter: "F. Allen", bowler: "N. Shah", commentary: "Blazed straight down the ground for four" },
  { innings: 1, over: 1, ballInOver: 6, isLegal: true, runs: 1, extras: 0, extraType: null, isWicket: false, wicketType: null, batter: "F. Allen", bowler: "N. Shah", commentary: "Pushed into covers for a quick single" },

  { innings: 1, over: 2, ballInOver: 1, isLegal: true, runs: 1, extras: 0, extraType: null, isWicket: false, wicketType: null, batter: "F. Allen", bowler: "H. Rauf", commentary: "Bunted out to mid-on for one run" },
  { innings: 1, over: 2, ballInOver: 2, isLegal: true, runs: 4, extras: 0, extraType: null, isWicket: false, wicketType: null, batter: "K. Williamson", bowler: "H. Rauf", commentary: "Late cut races away to the fence" },
  { innings: 1, over: 2, ballInOver: 3, isLegal: true, runs: 2, extras: 0, extraType: null, isWicket: false, wicketType: null, batter: "K. Williamson", bowler: "H. Rauf", commentary: "Clipped stylishly through backward square leg" },
  { innings: 1, over: 2, ballInOver: 4, isLegal: true, runs: 0, extras: 0, extraType: null, isWicket: true, wicketType: "BOWLED", batter: "K. Williamson", bowler: "H. Rauf", commentary: "Thunderbolt yorker shatters the off stump" },
  { innings: 1, over: 2, ballInOver: 5, isLegal: true, runs: 6, extras: 0, extraType: null, isWicket: false, wicketType: null, batter: "D. Mitchell", bowler: "H. Rauf", commentary: "Launch over long-on lands deep in stands" },
  { innings: 1, over: 2, ballInOver: 6, isLegal: true, runs: 1, extras: 0, extraType: null, isWicket: false, wicketType: null, batter: "D. Mitchell", bowler: "H. Rauf", commentary: "Eased softly into the leg-side gap" },

  { innings: 1, over: 3, ballInOver: 1, isLegal: true, runs: 1, extras: 0, extraType: null, isWicket: false, wicketType: null, batter: "D. Mitchell", bowler: "M. Amir", commentary: "Chipped safely down to long-off for one" },
  { innings: 1, over: 3, ballInOver: 2, isLegal: true, runs: 0, extras: 1, extraType: "WD", isWicket: false, wicketType: null, batter: "F. Allen", bowler: "M. Amir", commentary: "Drifts wide outside off, umpire signals extra" },
  { innings: 1, over: 3, ballInOver: 2, isLegal: true, runs: 2, extras: 0, extraType: null, isWicket: false, wicketType: null, batter: "F. Allen", bowler: "M. Amir", commentary: "Slapped wide of cover for two hard runs" },
  { innings: 1, over: 3, ballInOver: 3, isLegal: true, runs: 4, extras: 0, extraType: null, isWicket: false, wicketType: null, batter: "F. Allen", bowler: "M. Amir", commentary: "Smashed fiercely through backward point boundary" },
  { innings: 1, over: 3, ballInOver: 4, isLegal: true, runs: 0, extras: 0, extraType: null, isWicket: false, wicketType: null, batter: "F. Allen", bowler: "M. Amir", commentary: "Clever slower cutter beats the outside edge" },
  { innings: 1, over: 3, ballInOver: 5, isLegal: true, runs: 1, extras: 0, extraType: null, isWicket: false, wicketType: null, batter: "F. Allen", bowler: "M. Amir", commentary: "Tucked away toward deep square leg" },
  { innings: 1, over: 3, ballInOver: 6, isLegal: true, runs: 2, extras: 0, extraType: null, isWicket: false, wicketType: null, batter: "D. Mitchell", bowler: "M. Amir", commentary: "Driven hard past mid-off for two" },

  { innings: 1, over: 4, ballInOver: 1, isLegal: true, runs: 6, extras: 0, extraType: null, isWicket: false, wicketType: null, batter: "F. Allen", bowler: "S. Afridi", commentary: "Clobbered flat over deep mid-wicket fence" },
  { innings: 1, over: 4, ballInOver: 2, isLegal: true, runs: 0, extras: 0, extraType: null, isWicket: true, wicketType: "LBW", batter: "F. Allen", bowler: "S. Afridi", commentary: "Pinpoint yorker traps Allen right in front" },
  { innings: 1, over: 4, ballInOver: 3, isLegal: true, runs: 4, extras: 0, extraType: null, isWicket: false, wicketType: null, batter: "G. Phillips", bowler: "S. Afridi", commentary: "Slashed deliberately over backward point for four" },
  { innings: 1, over: 4, ballInOver: 4, isLegal: true, runs: 1, extras: 0, extraType: null, isWicket: false, wicketType: null, batter: "G. Phillips", bowler: "S. Afridi", commentary: "Dug out cleanly to deep cover" },
  { innings: 1, over: 4, ballInOver: 5, isLegal: true, runs: 4, extras: 0, extraType: null, isWicket: false, wicketType: null, batter: "D. Mitchell", bowler: "S. Afridi", commentary: "Crunched straight past the bowler for four" },
  { innings: 1, over: 4, ballInOver: 6, isLegal: true, runs: 2, extras: 0, extraType: null, isWicket: false, wicketType: null, batter: "D. Mitchell", bowler: "S. Afridi", commentary: "Whipped deep into mid-wicket for two" },

  { innings: 2, over: 0, ballInOver: 1, isLegal: true, runs: 4, extras: 0, extraType: null, isWicket: false, wicketType: null, batter: "B. Azam", bowler: "T. Boult", commentary: "Classic cover drive races to the rope" },
  { innings: 2, over: 0, ballInOver: 2, isLegal: true, runs: 1, extras: 0, extraType: null, isWicket: false, wicketType: null, batter: "B. Azam", bowler: "T. Boult", commentary: "Soft hands into point for a single" },
  { innings: 2, over: 0, ballInOver: 3, isLegal: true, runs: 6, extras: 0, extraType: null, isWicket: false, wicketType: null, batter: "M. Rizwan", bowler: "T. Boult", commentary: "Slogged cleanly high over cow corner" },
  { innings: 2, over: 0, ballInOver: 4, isLegal: true, runs: 0, extras: 0, extraType: null, isWicket: false, wicketType: null, batter: "M. Rizwan", bowler: "T. Boult", commentary: "Swinging delivery hits the pads, no run" },
  { innings: 2, over: 0, ballInOver: 5, isLegal: true, runs: 2, extras: 0, extraType: null, isWicket: false, wicketType: null, batter: "M. Rizwan", bowler: "T. Boult", commentary: "Flicked gracefully past mid-wicket for two" },
  { innings: 2, over: 0, ballInOver: 6, isLegal: true, runs: 1, extras: 0, extraType: null, isWicket: false, wicketType: null, batter: "M. Rizwan", bowler: "T. Boult", commentary: "Pushed wide of mid-on for one" },

  { innings: 2, over: 1, ballInOver: 1, isLegal: true, runs: 0, extras: 0, extraType: null, isWicket: true, wicketType: "CAUGHT", batter: "M. Rizwan", bowler: "T. Southee", commentary: "Mistimed loft caught safely at deep point" },
  { innings: 2, over: 1, ballInOver: 2, isLegal: true, runs: 4, extras: 0, extraType: null, isWicket: false, wicketType: null, batter: "F. Zaman", bowler: "T. Southee", commentary: "Smoked cleanly through extra cover for four" },
  { innings: 2, over: 1, ballInOver: 3, isLegal: true, runs: 6, extras: 0, extraType: null, isWicket: false, wicketType: null, batter: "F. Zaman", bowler: "T. Southee", commentary: "Dispatched over long-on deep into crowd" },
  { innings: 2, over: 1, ballInOver: 4, isLegal: true, runs: 1, extras: 0, extraType: null, isWicket: false, wicketType: null, batter: "F. Zaman", bowler: "T. Southee", commentary: "Tapped into cover for brisk strike change" },
  { innings: 2, over: 1, ballInOver: 5, isLegal: true, runs: 2, extras: 0, extraType: null, isWicket: false, wicketType: null, batter: "B. Azam", bowler: "T. Southee", commentary: "Timed past extra cover for a couple" },
  { innings: 2, over: 1, ballInOver: 6, isLegal: true, runs: 1, extras: 0, extraType: null, isWicket: false, wicketType: null, batter: "B. Azam", bowler: "T. Southee", commentary: "Nudged straight to deep mid-wicket" },

  { innings: 2, over: 2, ballInOver: 1, isLegal: true, runs: 4, extras: 0, extraType: null, isWicket: false, wicketType: null, batter: "B. Azam", bowler: "M. Santner", commentary: "Lofted inside-out over cover for four" },
  { innings: 2, over: 2, ballInOver: 2, isLegal: true, runs: 0, extras: 0, extraType: null, isWicket: true, wicketType: "BOWLED", batter: "B. Azam", bowler: "M. Santner", commentary: "Turns sharply past bat and clips off" },
  { innings: 2, over: 2, ballInOver: 3, isLegal: true, runs: 1, extras: 0, extraType: null, isWicket: false, wicketType: null, batter: "S. Ayub", bowler: "M. Santner", commentary: "Guided softly to point for one run" },
  { innings: 2, over: 2, ballInOver: 4, isLegal: true, runs: 2, extras: 0, extraType: null, isWicket: false, wicketType: null, batter: "F. Zaman", bowler: "M. Santner", commentary: "Swept into the deep backward square gap" },
  { innings: 2, over: 2, ballInOver: 5, isLegal: true, runs: 4, extras: 0, extraType: null, isWicket: false, wicketType: null, batter: "F. Zaman", bowler: "M. Santner", commentary: "Reverse sweep clears short third for four" },
  { innings: 2, over: 2, ballInOver: 6, isLegal: true, runs: 1, extras: 0, extraType: null, isWicket: false, wicketType: null, batter: "F. Zaman", bowler: "M. Santner", commentary: "Punched cleanly down to long-off" },

  { innings: 2, over: 3, ballInOver: 1, isLegal: true, runs: 0, extras: 0, extraType: null, isWicket: true, wicketType: "CAUGHT", batter: "F. Zaman", bowler: "L. Ferguson", commentary: "Top-edge pulled high, keeper grabs comfortably" },
  { innings: 2, over: 3, ballInOver: 2, isLegal: true, runs: 2, extras: 0, extraType: null, isWicket: false, wicketType: null, batter: "I. Ahmed", bowler: "L. Ferguson", commentary: "Deflected firmly down to fine leg" },
  { innings: 2, over: 3, ballInOver: 3, isLegal: true, runs: 6, extras: 0, extraType: null, isWicket: false, wicketType: null, batter: "I. Ahmed", bowler: "L. Ferguson", commentary: "Huge pull sailed cleanly over deep square" },
  { innings: 2, over: 3, ballInOver: 4, isLegal: true, runs: 1, extras: 0, extraType: null, isWicket: false, wicketType: null, batter: "I. Ahmed", bowler: "L. Ferguson", commentary: "Dropped into mid-off for a rapid single" },
  { innings: 2, over: 3, ballInOver: 5, isLegal: true, runs: 0, extras: 1, extraType: "WD", isWicket: false, wicketType: null, batter: "S. Ayub", bowler: "L. Ferguson", commentary: "Sharp bouncer drifts down leg, wide called" },
  { innings: 2, over: 3, ballInOver: 5, isLegal: true, runs: 1, extras: 0, extraType: null, isWicket: false, wicketType: null, batter: "S. Ayub", bowler: "L. Ferguson", commentary: "Sliced down to deep third for one" },
  { innings: 2, over: 3, ballInOver: 6, isLegal: true, runs: 2, extras: 0, extraType: null, isWicket: false, wicketType: null, batter: "I. Ahmed", bowler: "L. Ferguson", commentary: "Muscled wide of long-on for two" },

  { innings: 2, over: 4, ballInOver: 1, isLegal: true, runs: 4, extras: 0, extraType: null, isWicket: false, wicketType: null, batter: "S. Ayub", bowler: "M. Henry", commentary: "Whipped past fine leg for crucial four" },
  { innings: 2, over: 4, ballInOver: 2, isLegal: true, runs: 2, extras: 0, extraType: null, isWicket: false, wicketType: null, batter: "S. Ayub", bowler: "M. Henry", commentary: "Driven into deep cover for a pair" },
  { innings: 2, over: 4, ballInOver: 3, isLegal: true, runs: 0, extras: 0, extraType: null, isWicket: true, wicketType: "BOWLED", batter: "S. Ayub", bowler: "M. Henry", commentary: "Crushing slower yorker knocks middle stump back" },
  { innings: 2, over: 4, ballInOver: 4, isLegal: true, runs: 4, extras: 0, extraType: null, isWicket: false, wicketType: null, batter: "S. Khan", bowler: "M. Henry", commentary: "Crunched flat through extra cover for four" },
  { innings: 2, over: 4, ballInOver: 5, isLegal: true, runs: 1, extras: 0, extraType: null, isWicket: false, wicketType: null, batter: "S. Khan", bowler: "M. Henry", commentary: "Yorker dug out firmly for one run" },
  { innings: 2, over: 4, ballInOver: 6, isLegal: true, runs: 1, extras: 0, extraType: null, isWicket: false, wicketType: null, batter: "I. Ahmed", bowler: "M. Henry", commentary: "Single only at deep mid-wicket, NZ seal thriller" },
];

function adjustWideLegality(spec: SeedBallSpec): boolean {
  return spec.extraType === "WD" || spec.extraType === "NB" ? false : spec.isLegal;
}

export function buildNzVsPakBalls(): readonly CreateBallInput[] {
  return NZ_VS_PAK_SPECS.map((spec, idx) => ({
    matchId: "nz-vs-pak",
    seq: idx + 1,
    innings: spec.innings,
    over: spec.over,
    ballInOver: spec.ballInOver,
    isLegal: adjustWideLegality(spec),
    runs: spec.runs,
    extras: spec.extras,
    extraType: spec.extraType,
    isWicket: spec.isWicket,
    wicketType: spec.wicketType,
    batter: spec.batter,
    bowler: spec.bowler,
    commentary: spec.commentary,
  }));
}
