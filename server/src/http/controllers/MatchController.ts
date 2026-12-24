import type { Request, Response } from "express";
import { AppError } from "../../core/errors/AppError.js";
import type { MatchService } from "../../services/MatchService.js";
import type { MatchSimulationService } from "../../services/MatchSimulationService.js";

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

    if (rawSince !== undefined) {
      if (typeof rawSince !== "string" || !/^\d+$/.test(rawSince)) {
        throw new AppError(400, "Query parameter 'since' must be a non-negative integer");
      }
      sinceSeq = Number.parseInt(rawSince, 10);
    }

    const balls = await this.matchService.getBallsSince(matchId, sinceSeq);
    res.status(200).json({ balls });
  };

  handleSimulateNextBall = async (
    req: Request,
    res: Response,
  ): Promise<void> => {
    const matchId = this.extractMatchId(req);
    const result = await this.simulationService.simulateNextBall(matchId);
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
