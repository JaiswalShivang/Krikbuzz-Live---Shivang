import { AppError } from "../core/errors/AppError.js";
import type {
  IMatchRepository,
  NextBallTransactionResult,
  UpsertMatchInput,
} from "../core/interfaces/IMatchRepository.js";
import type {
  BallRecord,
  CreateBallInput,
  MatchRecord,
  MatchStatusType,
} from "../core/types/domain.js";
import type { PrismaClient } from "../generated/prisma/client.js";

const MAX_CONFLICT_RETRIES = 5;

function isUniqueConstraintError(err: unknown): boolean {
  return (
    typeof err === "object" &&
    err !== null &&
    "code" in err &&
    (err as { code?: unknown }).code === "P2002"
  );
}

export class PrismaMatchRepository implements IMatchRepository {
  constructor(private readonly prisma: PrismaClient) {}

  async findAll(): Promise<readonly MatchRecord[]> {
    return this.prisma.match.findMany({
      orderBy: { id: "asc" },
    });
  }

  async findById(id: string): Promise<MatchRecord | null> {
    return this.prisma.match.findUnique({
      where: { id },
    });
  }

  async upsertSeedMatch(input: UpsertMatchInput): Promise<MatchRecord> {
    return this.prisma.match.upsert({
      where: { id: input.id },
      update: {},
      create: {
        id: input.id,
        title: input.title,
        teamA: input.teamA,
        teamB: input.teamB,
        status: input.status,
        currentInnings: input.currentInnings,
        totalOvers: input.totalOvers,
      },
    });
  }

  async getBallsByMatch(matchId: string): Promise<readonly BallRecord[]> {
    return this.prisma.ball.findMany({
      where: { matchId },
      orderBy: { seq: "asc" },
    });
  }

  async getBallsSince(
    matchId: string,
    sinceSeq: number,
  ): Promise<readonly BallRecord[]> {
    return this.prisma.ball.findMany({
      where: {
        matchId,
        seq: { gt: sinceSeq },
      },
      orderBy: { seq: "asc" },
    });
  }

  async updateBallCommentary(
    ballId: string,
    commentary: string,
  ): Promise<BallRecord> {
    return this.prisma.ball.update({
      where: { id: ballId },
      data: { commentary },
    });
  }

  async persistNextBall(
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
  ): Promise<NextBallTransactionResult> {
    for (let attempt = 0; attempt < MAX_CONFLICT_RETRIES; attempt += 1) {
      try {
        return await this.prisma.$transaction(async (tx) => {
          const match = await tx.match.findUnique({ where: { id: matchId } });
          if (!match) {
            throw new AppError(404, `Match not found: ${matchId}`);
          }

          const existingBalls = await tx.ball.findMany({
            where: { matchId },
            orderBy: { seq: "asc" },
          });

          const lastSeq = Math.max(
            match.lastSeq ?? 0,
            existingBalls.at(-1)?.seq ?? 0,
          );
          const plan = buildNextBall(match, existingBalls, lastSeq + 1);

          let baseBalls = existingBalls;
          let wasReset = false;

          if (plan.resetFirst) {
            if (!allowAutoReset) {
              throw new AppError(409, `Match ${matchId} is already completed`);
            }
            await tx.ball.deleteMany({ where: { matchId } });
            await tx.prediction.deleteMany({ where: { matchId } });
            await tx.chatMessage.deleteMany({ where: { matchId } });
            await tx.inningsSummary.deleteMany({ where: { matchId } });
            baseBalls = [];
            wasReset = true;
          }

          const seq = plan.ball.seq;
          const createdBall = await tx.ball.create({
            data: {
              ...plan.ball,
              seq,
            },
          });

          const updatedMatch = await tx.match.update({
            where: { id: matchId },
            data: {
              currentInnings: plan.nextInnings,
              status: plan.nextStatus,
              lastSeq: seq,
              ...(wasReset ? { cycleStartSeq: seq } : {}),
            },
          });

          return {
            ball: createdBall,
            allBalls: [...baseBalls, createdBall],
            updatedMatch,
            wasReset,
          };
        });
      } catch (err) {
        if (isUniqueConstraintError(err) && attempt < MAX_CONFLICT_RETRIES - 1) {
          continue;
        }
        throw err;
      }
    }

    throw new AppError(500, "Failed to persist next ball due to contention");
  }
}
