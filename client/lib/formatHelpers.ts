import type { BallRecord, MatchScorecard } from "@/types/krikbuzz";

export interface RecapSummary {
  readonly id: number;
  readonly ballCount: number;
  readonly runs: number;
  readonly sixes: number;
  readonly fours: number;
  readonly wickets: number;
  readonly scoreLabel: string;
  readonly latestSeq: number;
}

export function pluralize(
  count: number,
  singular: string,
  plural?: string,
): string {
  const word = count === 1 ? singular : (plural ?? `${singular}s`);
  return `${count} ${word}`;
}

let userInteracted = false;
let trackerUsers = 0;

function markInteracted(): void {
  userInteracted = true;
}

export function installUserInteractionTracker(): () => void {
  if (typeof window === "undefined") {
    return () => {};
  }
  trackerUsers += 1;
  if (trackerUsers === 1) {
    window.addEventListener("pointerdown", markInteracted, {
      capture: true,
      passive: true,
      once: true,
    });
    window.addEventListener("keydown", markInteracted, {
      capture: true,
      passive: true,
      once: true,
    });
  }
  return () => {
    trackerUsers = Math.max(0, trackerUsers - 1);
    if (trackerUsers === 0) {
      window.removeEventListener("pointerdown", markInteracted, true);
      window.removeEventListener("keydown", markInteracted, true);
    }
  };
}

export function hasUserInteracted(): boolean {
  return userInteracted;
}

export function safeVibrate(pattern: number | number[]): void {
  if (
    !userInteracted ||
    typeof navigator === "undefined" ||
    typeof navigator.vibrate !== "function"
  ) {
    return;
  }
  try {
    navigator.vibrate(pattern);
  } catch {
    return;
  }
}

export function summarizeMissedBalls(
  missedBalls: readonly BallRecord[],
  scorecard: MatchScorecard | null,
  id: number,
): RecapSummary | null {
  if (missedBalls.length < 2) {
    return null;
  }

  let runs = 0;
  let sixes = 0;
  let fours = 0;
  let wickets = 0;
  let latestSeq = 0;

  for (const ball of missedBalls) {
    runs += ball.runs + ball.extras;
    if (ball.runs === 6) {
      sixes += 1;
    } else if (ball.runs === 4) {
      fours += 1;
    }
    if (ball.isWicket) {
      wickets += 1;
    }
    if (ball.seq > latestSeq) {
      latestSeq = ball.seq;
    }
  }

  const scoreLabel = scorecard
    ? `${scorecard.battingTeam} ${scorecard.runs}/${scorecard.wickets} (${scorecard.overs} ov)`
    : `SEQ #${latestSeq}`;

  return {
    id,
    ballCount: missedBalls.length,
    runs,
    sixes,
    fours,
    wickets,
    scoreLabel,
    latestSeq,
  };
}
