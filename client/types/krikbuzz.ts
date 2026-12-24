export type UserRole = "FAN" | "ADMIN";
export type MatchStatus = "LIVE" | "COMPLETED" | "UPCOMING";
export type ConnectionStatus = "LIVE" | "RECONNECTING" | "OFFLINE";
export type PredictionBucket = "0-5" | "6-10" | "11+";
export type ActiveTab = "HOME" | "LIVE FEED" | "PREDICT" | "CHAT" | "ASK AI";
export type EventFlashKind = "WICKET" | "BOUNDARY" | null;

export interface User {
  readonly id: string;
  readonly email: string;
  readonly name: string;
  readonly role: UserRole;
}

export interface AuthResponse {
  readonly token: string;
  readonly user: User;
}

export interface BallRecord {
  readonly id: string;
  readonly matchId: string;
  readonly seq: number;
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
  readonly commentary: string | null;
  readonly createdAt: string;
  readonly commentaryPending?: boolean;
}

export interface InningsScorecard {
  readonly innings: number;
  readonly battingTeam: string;
  readonly bowlingTeam: string;
  readonly runs: number;
  readonly wickets: number;
  readonly legalBalls: number;
  readonly overs: string;
  readonly oversDecimal: number;
  readonly runRate: number;
  readonly isCompleted: boolean;
}

export interface MatchScorecard {
  readonly matchId: string;
  readonly status: MatchStatus;
  readonly currentInnings: number;
  readonly totalOvers: number;
  readonly lastSeq: number;
  readonly battingTeam: string;
  readonly bowlingTeam: string;
  readonly runs: number;
  readonly wickets: number;
  readonly legalBalls: number;
  readonly overs: string;
  readonly runRate: number;
  readonly target: number | null;
  readonly requiredRuns: number | null;
  readonly ballsRemaining: number;
  readonly lastBallLabel: string | null;
  readonly currentBatter: string | null;
  readonly currentBowler: string | null;
  readonly resultText: string | null;
  readonly innings: readonly InningsScorecard[];
}

export interface MatchSummary {
  readonly id: string;
  readonly title: string;
  readonly teamA: string;
  readonly teamB: string;
  readonly status: MatchStatus;
  readonly currentInnings: number;
  readonly totalOvers: number;
  readonly scorecard: MatchScorecard;
  readonly statusText?: string;
  readonly recentBalls?: readonly BallRecord[];
  readonly updatedAt?: string;
}

export interface PredictionRecord {
  readonly id: string;
  readonly matchId: string;
  readonly userId: string;
  readonly innings: number;
  readonly over: number;
  readonly bucket: PredictionBucket;
  readonly points: number | null;
  readonly scored: boolean;
}

export interface LeaderboardEntry {
  readonly rank: number;
  readonly userId: string;
  readonly userName: string;
  readonly points: number;
  readonly predictionsScored: number;
  readonly exactHits: number;
}

export interface ChatMessage {
  readonly id: string;
  readonly matchId: string;
  readonly userId: string;
  readonly userName: string;
  readonly text: string;
  readonly createdAt: string;
}

export interface InningsSummary {
  readonly innings: number;
  readonly highlights: readonly string[];
  readonly receivedAt: string;
}

export interface AskExchange {
  readonly id: string;
  readonly question: string;
  readonly answer: string;
  readonly isRefusal: boolean;
  readonly createdAt: string;
}

export interface WsEnvelope {
  readonly type: string;
  readonly matchId?: string;
  readonly seq?: number;
  readonly instanceId?: string;
  readonly timestamp?: string;
  readonly payload?: unknown;
}
