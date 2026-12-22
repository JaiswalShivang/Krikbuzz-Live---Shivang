import type { MatchScorecard } from "@/types/krikbuzz";

export interface WinProbabilityResult {
  readonly battingTeam: string;
  readonly bowlingTeam: string;
  readonly battingPct: number;
  readonly bowlingPct: number;
  readonly projectedScore: number;
  readonly parScore: number;
  readonly ballsRemaining: number;
  readonly runsNeeded: number | null;
  readonly requiredRate: number | null;
}

function clamp(value: number, min: number, max: number): number {
  return Math.max(min, Math.min(max, value));
}

function countLegalBallsFromOvers(oversText: string): number {
  const parts = oversText.split(".");
  const whole = Number.parseInt(parts[0] ?? "0", 10);
  const rem = Number.parseInt(parts[1] ?? "0", 10);
  if (Number.isNaN(whole) || Number.isNaN(rem)) {
    return 0;
  }
  return whole * 6 + rem;
}

export function computeWinProbability(
  scorecard: MatchScorecard | null,
  fallbackTeamA: string,
  fallbackTeamB: string,
  fallbackTotalOvers: number,
): WinProbabilityResult {
  const battingTeam = scorecard?.battingTeam ?? fallbackTeamA;
  const bowlingTeam = scorecard?.bowlingTeam ?? fallbackTeamB;
  const totalOvers = scorecard?.totalOvers ?? fallbackTotalOvers;
  const totalBalls = Math.max(6, totalOvers * 6);
  const parScore = Math.round(totalOvers * 9.6);

  if (!scorecard) {
    return {
      battingTeam,
      bowlingTeam,
      battingPct: 50,
      bowlingPct: 50,
      projectedScore: parScore,
      parScore,
      ballsRemaining: totalBalls,
      runsNeeded: null,
      requiredRate: null,
    };
  }

  const legalBalls = Math.min(
    totalBalls,
    countLegalBallsFromOvers(scorecard.overs),
  );
  const ballsRemaining = Math.max(0, totalBalls - legalBalls);
  const wicketsInHand = Math.max(0, 10 - scorecard.wickets);
  const projectedScore =
    legalBalls > 0
      ? Math.round((scorecard.runs / legalBalls) * totalBalls)
      : parScore;

  if (scorecard.currentInnings === 2 && scorecard.target !== null) {
    const runsNeeded = Math.max(0, scorecard.target - scorecard.runs);
    const requiredRate =
      ballsRemaining > 0 ? (runsNeeded / ballsRemaining) * 6 : null;

    if (runsNeeded <= 0) {
      return {
        battingTeam,
        bowlingTeam,
        battingPct: 100,
        bowlingPct: 0,
        projectedScore,
        parScore: scorecard.target,
        ballsRemaining,
        runsNeeded: 0,
        requiredRate: 0,
      };
    }

    if (ballsRemaining === 0 || wicketsInHand === 0) {
      return {
        battingTeam,
        bowlingTeam,
        battingPct: 0,
        bowlingPct: 100,
        projectedScore,
        parScore: scorecard.target,
        ballsRemaining,
        runsNeeded,
        requiredRate: null,
      };
    }

    const expectedRate = scorecard.target / totalOvers;
    const rrr = requiredRate ?? expectedRate;
    const rateEdge = (scorecard.runRate - rrr) * 0.22;
    const expectedProgress = (legalBalls / totalBalls) * scorecard.target;
    const paceEdge = ((scorecard.runs - expectedProgress) / Math.max(8, scorecard.target * 0.25)) * 1.15;
    const wicketEdge = ((wicketsInHand - 6) / 6) * 0.55;
    const raw = 1 / (1 + Math.exp(-(rateEdge + paceEdge + wicketEdge)));
    const battingPct = Math.round(clamp(raw * 100, 6, 94));

    return {
      battingTeam,
      bowlingTeam,
      battingPct,
      bowlingPct: 100 - battingPct,
      projectedScore,
      parScore: scorecard.target,
      ballsRemaining,
      runsNeeded,
      requiredRate,
    };
  }

  const paceDelta = (projectedScore - parScore) / 14;
  const wicketBonus = (wicketsInHand - 8) * 0.16;
  const raw = 1 / (1 + Math.exp(-(paceDelta + wicketBonus)));
  const confidence = Math.min(1, legalBalls / 12);
  const blended = 0.5 + (raw - 0.5) * confidence;
  const battingPct = Math.round(clamp(blended * 100, 18, 82));

  return {
    battingTeam,
    bowlingTeam,
    battingPct,
    bowlingPct: 100 - battingPct,
    projectedScore,
    parScore,
    ballsRemaining,
    runsNeeded: null,
    requiredRate: null,
  };
}
