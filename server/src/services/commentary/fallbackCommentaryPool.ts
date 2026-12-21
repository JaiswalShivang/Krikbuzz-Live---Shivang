import type { BallRecord } from "../../core/types/domain.js";

export type CommentaryOutcomeKey =
  | "0"
  | "1"
  | "2"
  | "3"
  | "4"
  | "6"
  | "W"
  | "WD"
  | "NB";

export const FALLBACK_COMMENTARY_TEMPLATES: Record<
  CommentaryOutcomeKey,
  readonly string[]
> = {
  "0": [
    "Dot ball, {bowler} beats {batter} cleanly",
    "Right on the money from {bowler}",
    "Watchful block from {batter} against {bowler}",
    "No run, {batter} defends {bowler} solidly",
    "Tight channel bowling from {bowler} today",
    "Sharp pace, {batter} plays and misses",
    "Straight to point, {bowler} keeps pressure",
    "Left alone safely outside off stump",
  ],
  "1": [
    "{batter} nudges {bowler} for a single",
    "Quick single taken by {batter} here",
    "Tapped into space, easy single taken",
    "Smart strike rotation from {batter} now",
    "Pushed into cover for one run",
    "Guided softly away, {batter} steals one",
    "Worked off pads, brisk single completed",
    "Dropped at feet, {batter} sprints through",
  ],
  "2": [
    "{batter} punches {bowler} for quick two",
    "Soft hands, {batter} comes back twice",
    "Placed into deep gap for two",
    "Crisp calling, {batter} grabs a brace",
    "Worked behind square for two runs",
    "Driven wide of cover, easy couple",
    "Alert running turns one into two",
    "Two more added by {batter} comfortably",
  ],
  "3": [
    "{batter} drives {bowler} deep for three",
    "Threaded past cover, three runs taken",
    "Brilliant running, {batter} collects three runs",
    "Chased to the rope, three scored",
    "Timed cleanly away for three runs",
    "Superb gap finding, three more added",
    "Cut off inside cushion, three taken",
    "{batter} sprints hard, taking three runs",
  ],
  "4": [
    "Cracked through covers by {batter}, four",
    "Tracer bullet from {batter} for four",
    "{batter} punishes {bowler} to the rope",
    "Races across outfield, crisp four runs",
    "Pure timing from {batter}, four more",
    "Pierced past mid-off for four runs",
    "Slashed square by {batter}, smashing four",
    "Glorious drive off {bowler} for four",
  ],
  "6": [
    "{batter} launches {bowler} into the stands",
    "High and handsome, massive six runs",
    "Clean swing from {batter}, maximum six",
    "Sailing far over long-on for six",
    "Picked up effortlessly, straight into crowd",
    "Pure power from {batter}, towering six",
    "Smoked miles back off {bowler}, six",
    "Sent orbiting into night sky, six",
  ],
  W: [
    "{bowler} shatters the stumps, {batter} gone",
    "Huge breakthrough, {bowler} removes {batter} now",
    "Timber rattled, {batter} walks back gutted",
    "Edged and gone, {bowler} strikes decisively",
    "Massive scalp, {batter} departs right now",
    "Unplayable delivery from {bowler}, wicket falls",
    "Out, {bowler} celebrates claiming {batter} cleanly",
    "Stumps disturbed, electric strike from {bowler}",
  ],
  WD: [
    "Wide ball, {bowler} drifts outside off",
    "Loose line from {bowler}, umpire signals",
    "Strays down leg, bonus run gifted",
    "Too wide outside off from {bowler}",
    "Extra run added, {bowler} loses radar",
    "Wayward delivery, wide called by umpire",
    "Off the tramlines, free extra conceded",
    "Costly wide ball bowled by {bowler}",
  ],
  NB: [
    "No ball, {bowler} oversteps the crease",
    "Siren sounds, front-foot mistake from {bowler}",
    "Costly overstep, extra delivery awarded now",
    "Free hit coming, {bowler} steps over",
    "Umpire calls no ball against {bowler}",
    "Sloppy footwork costs {bowler} a run",
    "Back again, {bowler} misses the line",
    "Overstepped badly, bonus run awarded immediately",
  ],
};

export function resolveCommentaryOutcome(
  ball: Pick<BallRecord, "isWicket" | "extraType" | "runs">,
): CommentaryOutcomeKey {
  if (ball.isWicket) {
    return "W";
  }
  if (ball.extraType === "WD") {
    return "WD";
  }
  if (ball.extraType === "NB") {
    return "NB";
  }
  if (ball.runs === 6) {
    return "6";
  }
  if (ball.runs === 4) {
    return "4";
  }
  if (ball.runs === 3) {
    return "3";
  }
  if (ball.runs === 2) {
    return "2";
  }
  if (ball.runs === 1) {
    return "1";
  }
  return "0";
}

export function interpolateTemplate(
  template: string,
  batter: string,
  bowler: string,
): string {
  return template
    .replaceAll("{batter}", batter.trim())
    .replaceAll("{bowler}", bowler.trim())
    .replace(/\s+/g, " ")
    .trim();
}

export class FallbackCommentarySelector {
  private readonly lastIndexByKey = new Map<string, number>();

  constructor(private readonly random: () => number = Math.random) {}

  pick(
    matchId: string,
    ball: Pick<BallRecord, "batter" | "bowler" | "runs" | "isWicket" | "extraType">,
  ): string {
    const outcome = resolveCommentaryOutcome(ball);
    const templates = FALLBACK_COMMENTARY_TEMPLATES[outcome];
    const key = `${matchId}:${outcome}`;
    const lastIndex = this.lastIndexByKey.get(key);

    let index = Math.floor(this.random() * templates.length);
    if (index >= templates.length) {
      index = templates.length - 1;
    }
    if (index < 0) {
      index = 0;
    }

    if (templates.length > 1 && lastIndex !== undefined && index === lastIndex) {
      index = (index + 1) % templates.length;
    }

    this.lastIndexByKey.set(key, index);
    return interpolateTemplate(templates[index]!, ball.batter, ball.bowler);
  }

  resetMatch(matchId: string): void {
    const prefix = `${matchId}:`;
    for (const key of this.lastIndexByKey.keys()) {
      if (key.startsWith(prefix)) {
        this.lastIndexByKey.delete(key);
      }
    }
  }
}
