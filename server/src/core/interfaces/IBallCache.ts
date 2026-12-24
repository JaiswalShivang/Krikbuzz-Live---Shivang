import type { BallRecord, MatchScorecard } from "../types/domain.js";

export interface CachedBallsRange {
  readonly balls: readonly BallRecord[];
  readonly minSeq: number | null;
  readonly maxSeq: number | null;
  readonly cycleStartSeq?: number | null;
}

export interface IBallCache {
  connect(): Promise<void>;
  appendBall(matchId: string, ball: BallRecord): Promise<void>;
  getRecentBalls(matchId: string, count: number): Promise<readonly BallRecord[]>;
  getBallsSince(matchId: string, sinceSeq: number): Promise<CachedBallsRange>;
  setLatestScorecard(matchId: string, scorecard: MatchScorecard): Promise<void>;
  getLatestScorecard(matchId: string): Promise<MatchScorecard | null>;
  setCycleStartSeq(matchId: string, cycleStartSeq: number): Promise<void>;
  clearMatch(matchId: string): Promise<void>;
  disconnect(): Promise<void>;
}
