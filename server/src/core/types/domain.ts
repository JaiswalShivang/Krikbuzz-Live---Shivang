export type UserRole = "FAN" | "ADMIN";
export type MatchStatusType = "LIVE" | "COMPLETED" | "UPCOMING";
export type PredictionBucketCode = "B_0_5" | "B_6_10" | "B_11_PLUS";
export type PredictionBucketLabel = "0-5" | "6-10" | "11+";

export interface PublicUser {
  readonly id: string;
  readonly email: string;
  readonly name: string;
  readonly role: UserRole;
}

export interface StoredUser extends PublicUser {
  readonly passwordHash: string;
}

export interface AuthTokenPayload {
  readonly sub: string;
  readonly email: string;
  readonly name: string;
  readonly role: UserRole;
}

export interface MatchRecord {
  readonly id: string;
  readonly title: string;
  readonly teamA: string;
  readonly teamB: string;
  readonly status: MatchStatusType;
  readonly currentInnings: number;
  readonly totalOvers: number;
  readonly lastSeq?: number;
  readonly cycleStartSeq?: number;
}

export interface SimulatedDeliveryOverride {
  readonly runs?: number;
  readonly extras?: number;
  readonly isLegal?: boolean;
  readonly isWide?: boolean;
  readonly isNoBall?: boolean;
  readonly extraType?: "WD" | "NB" | null;
  readonly isWicket?: boolean;
  readonly wicketType?: string | null;
  readonly batter?: string;
  readonly bowler?: string;
  readonly commentary?: string | null;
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
  readonly createdAt: Date;
}

export interface CreateBallInput {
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
  readonly status: MatchStatusType;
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

export interface MatchWithScorecard extends MatchRecord {
  readonly scorecard: MatchScorecard;
  readonly statusText: string;
  readonly recentBalls: readonly BallRecord[];
  readonly updatedAt: string;
}

export interface PredictionRecord {
  readonly id: string;
  readonly matchId: string;
  readonly userId: string;
  readonly innings: number;
  readonly over: number;
  readonly bucket: PredictionBucketCode;
  readonly points: number | null;
  readonly scored: boolean;
}

export interface PublicPrediction {
  readonly id: string;
  readonly matchId: string;
  readonly userId: string;
  readonly innings: number;
  readonly over: number;
  readonly bucket: PredictionBucketLabel;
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

export interface ChatMessageRecord {
  readonly id: string;
  readonly matchId: string;
  readonly userId: string;
  readonly userName: string;
  readonly text: string;
  readonly createdAt: Date;
}

export interface InningsSummaryRecord {
  readonly id: string;
  readonly matchId: string;
  readonly innings: number;
  readonly highlights: readonly string[];
  readonly createdAt: Date;
}

export interface BatterStats {
  readonly batter: string;
  readonly runs: number;
  readonly balls: number;
  readonly fours: number;
  readonly sixes: number;
  readonly strikeRate: number;
  readonly dismissal: string | null;
}

export interface BowlerStats {
  readonly bowler: string;
  readonly legalBalls: number;
  readonly overs: string;
  readonly runsConceded: number;
  readonly wickets: number;
  readonly economy: number;
  readonly wides: number;
  readonly noBalls: number;
}

export interface OverSummary {
  readonly over: number;
  readonly runs: number;
  readonly wickets: number;
  readonly legalBalls: number;
  readonly extras: number;
}

export interface FallOfWicket {
  readonly wicketNumber: number;
  readonly score: string;
  readonly overs: string;
  readonly batter: string;
  readonly bowler: string;
  readonly wicketType: string;
}

export interface InningsGroundingContext {
  readonly innings: number;
  readonly battingTeam: string;
  readonly bowlingTeam: string;
  readonly runs: number;
  readonly wickets: number;
  readonly overs: string;
  readonly runRate: number;
  readonly isCompleted: boolean;
  readonly battingStats: readonly BatterStats[];
  readonly bowlingStats: readonly BowlerStats[];
  readonly overByOver: readonly OverSummary[];
  readonly fallOfWickets: readonly FallOfWicket[];
}

export interface MatchGroundingContext {
  readonly match: {
    readonly id: string;
    readonly title: string;
    readonly teamA: string;
    readonly teamB: string;
    readonly status: MatchStatusType;
    readonly currentInnings: number;
    readonly totalOvers: number;
  };
  readonly scorecard: {
    readonly runs: number;
    readonly wickets: number;
    readonly overs: string;
    readonly runRate: number;
    readonly target: number | null;
    readonly requiredRuns: number | null;
    readonly ballsRemaining: number;
    readonly resultText: string | null;
  };
  readonly innings: readonly InningsGroundingContext[];
}

export interface BallPersistedEvent {
  readonly match: MatchRecord;
  readonly ball: BallRecord;
  readonly allBalls: readonly BallRecord[];
  readonly scorecard: MatchScorecard;
  readonly wasReset: boolean;
  readonly overCompleted: boolean;
  readonly inningsCompleted: boolean;
  readonly triggerSource?: "simulator" | "admin";
}
