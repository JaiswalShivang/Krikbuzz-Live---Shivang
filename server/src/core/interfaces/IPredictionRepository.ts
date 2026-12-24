import type {
  PredictionBucketCode,
  PredictionRecord,
} from "../types/domain.js";

export interface CreatePredictionInput {
  readonly matchId: string;
  readonly userId: string;
  readonly innings: number;
  readonly over: number;
  readonly bucket: PredictionBucketCode;
}

export interface PredictionScoreUpdate {
  readonly id: string;
  readonly points: number;
}

export interface PredictionWithUser {
  readonly id: string;
  readonly userId: string;
  readonly userName: string;
  readonly points: number | null;
  readonly scored: boolean;
}

export interface IPredictionRepository {
  findByUniqueKey(
    matchId: string,
    userId: string,
    innings: number,
    over: number,
  ): Promise<PredictionRecord | null>;
  create(input: CreatePredictionInput): Promise<PredictionRecord>;
  findUnscoredForOver(
    matchId: string,
    innings: number,
    over: number,
  ): Promise<readonly PredictionRecord[]>;
  applyScores(updates: readonly PredictionScoreUpdate[]): Promise<void>;
  findAllWithUsersByMatch(
    matchId: string,
  ): Promise<readonly PredictionWithUser[]>;
  findByUserAndMatch(
    matchId: string,
    userId: string,
  ): Promise<readonly PredictionRecord[]>;
}
