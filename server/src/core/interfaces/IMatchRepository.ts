import type {
  BallRecord,
  CreateBallInput,
  MatchRecord,
  MatchStatusType,
} from "../types/domain.js";

export interface UpsertMatchInput {
  readonly id: string;
  readonly title: string;
  readonly teamA: string;
  readonly teamB: string;
  readonly status: MatchStatusType;
  readonly currentInnings: number;
  readonly totalOvers: number;
}

export interface NextBallTransactionResult {
  readonly ball: BallRecord;
  readonly allBalls: readonly BallRecord[];
  readonly updatedMatch: MatchRecord;
  readonly wasReset: boolean;
}

export interface IMatchRepository {
  findAll(): Promise<readonly MatchRecord[]>;
  findById(id: string): Promise<MatchRecord | null>;
  upsertSeedMatch(input: UpsertMatchInput): Promise<MatchRecord>;
  getBallsByMatch(matchId: string): Promise<readonly BallRecord[]>;
  getBallsSince(matchId: string, sinceSeq: number): Promise<readonly BallRecord[]>;
  updateBallCommentary(ballId: string, commentary: string): Promise<BallRecord>;
  persistNextBall(
    matchId: string,
    allowAutoReset: boolean,
    buildNextBall: (
      match: MatchRecord,
      existingBalls: readonly BallRecord[],
      nextSeq: number,
    ) => {
      ball: CreateBallInput;
      nextInnings: number;
      nextStatus: MatchStatusType;
      resetFirst: boolean;
    },
  ): Promise<NextBallTransactionResult>;
}
