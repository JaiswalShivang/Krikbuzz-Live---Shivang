import type { Request, Response } from "express";
import { z } from "zod";
import { AppError } from "../../core/errors/AppError.js";
import type { SimulatedDeliveryOverride } from "../../core/types/domain.js";
import type { MatchService } from "../../services/MatchService.js";
import type { MatchSimulationService } from "../../services/MatchSimulationService.js";

const simulateBodySchema = z
  .object({
    runs: z.number().int().min(0).max(7).optional(),
    extras: z.number().int().min(0).max(5).optional(),
    isLegal: z.boolean().optional(),
    isWide: z.boolean().optional(),
    wide: z.boolean().optional(),
    isNoBall: z.boolean().optional(),
    noBall: z.boolean().optional(),
    extraType: z.enum(["WD", "NB"]).nullable().optional(),
    isWicket: z.boolean().optional(),
    wicket: z.boolean().optional(),
    wicketType: z.string().trim().min(1).max(32).nullable().optional(),
    batter: z.string().trim().min(1).max(60).optional(),
    bowler: z.string().trim().min(1).max(60).optional(),
    commentary: z.string().trim().min(1).max(300).nullable().optional(),
  })
  .optional();

export class MatchController {
  constructor(
    private readonly matchService: MatchService,
    private readonly simulationService: MatchSimulationService,
  ) {}

  handleListMatches = async (_req: Request, res: Response): Promise<void> => {
    const matches = await this.matchService.listMatches();
    res.status(200).json({ matches });
  };

  handleGetBalls = async (req: Request, res: Response): Promise<void> => {
    const matchId = this.extractMatchId(req);
    const rawSince = req.query["since"];
    let sinceSeq = 0;

    if (typeof rawSince === "string") {
      const trimmed = rawSince.trim();
      if (/^\d+$/.test(trimmed)) {
        const parsed = Number.parseInt(trimmed, 10);
        if (Number.isSafeInteger(parsed) && parsed >= 0) {
          sinceSeq = parsed;
        }
      }
    }

    const balls = await this.matchService.getBallsSince(matchId, sinceSeq);
    res.status(200).json({ balls });
  };

  handleSimulateNextBall = async (
    req: Request,
    res: Response,
  ): Promise<void> => {
    const matchId = this.extractMatchId(req);
    const parsedBody = simulateBodySchema.parse(req.body ?? {});
    const override: SimulatedDeliveryOverride | undefined =
      parsedBody && Object.keys(parsedBody).length > 0
        ? {
            ...(parsedBody.runs !== undefined ? { runs: parsedBody.runs } : {}),
            ...(parsedBody.extras !== undefined
              ? { extras: parsedBody.extras }
              : {}),
            ...(parsedBody.isLegal !== undefined
              ? { isLegal: parsedBody.isLegal }
              : {}),
            ...(parsedBody.isWide ?? parsedBody.wide ? { isWide: true } : {}),
            ...(parsedBody.isNoBall ?? parsedBody.noBall
              ? { isNoBall: true }
              : {}),
            ...(parsedBody.extraType !== undefined
              ? { extraType: parsedBody.extraType }
              : {}),
            ...(parsedBody.isWicket !== undefined ||
            parsedBody.wicket !== undefined
              ? { isWicket: parsedBody.isWicket ?? parsedBody.wicket }
              : {}),
            ...(parsedBody.wicketType !== undefined
              ? { wicketType: parsedBody.wicketType }
              : {}),
            ...(parsedBody.batter !== undefined
              ? { batter: parsedBody.batter }
              : {}),
            ...(parsedBody.bowler !== undefined
              ? { bowler: parsedBody.bowler }
              : {}),
            ...(parsedBody.commentary !== undefined
              ? { commentary: parsedBody.commentary }
              : {}),
          }
        : undefined;
    const result = await this.simulationService.simulateNextBall(
      matchId,
      override,
      { triggerSource: "admin" },
    );
    res.status(200).json({
      ball: result.ball,
      scorecard: result.scorecard,
      wasReset: result.wasReset,
    });
  };

  handleGetSummaries = async (req: Request, res: Response): Promise<void> => {
    const matchId = this.extractMatchId(req);
    const summaries = await this.matchService.getSummariesByMatch(matchId);
    res.status(200).json({ summaries });
  };

  private extractMatchId(req: Request): string {
    const raw = req.params["id"];
    if (typeof raw !== "string" || raw.trim() === "") {
      throw new AppError(400, "Match id is required");
    }
    return raw.trim();
  }
}
