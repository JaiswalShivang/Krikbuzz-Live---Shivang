import type { Request, Response } from "express";
import { z } from "zod";
import { AppError } from "../../core/errors/AppError.js";
import type { PredictionService } from "../../services/PredictionService.js";

const predictionSchema = z.object({
  innings: z.number().int().min(1).max(2),
  over: z.number().int().min(0),
  bucket: z.enum(["0-5", "6-10", "11+"]),
});

export class PredictionController {
  constructor(private readonly predictionService: PredictionService) {}

  handleSubmitPrediction = async (
    req: Request,
    res: Response,
  ): Promise<void> => {
    const matchId = this.extractMatchId(req);
    if (!req.user) {
      throw new AppError(401, "Authentication required");
    }

    const parsed = predictionSchema.parse(req.body);
    const prediction = await this.predictionService.submitPrediction({
      matchId,
      userId: req.user.id,
      innings: parsed.innings,
      over: parsed.over,
      bucket: parsed.bucket,
    });

    res.status(201).json({ prediction });
  };

  handleGetLeaderboard = async (req: Request, res: Response): Promise<void> => {
    const matchId = this.extractMatchId(req);
    const leaderboard = await this.predictionService.getLeaderboard(matchId);
    res.status(200).json({ leaderboard });
  };

  handleGetMyPredictions = async (
    req: Request,
    res: Response,
  ): Promise<void> => {
    const matchId = this.extractMatchId(req);
    if (!req.user) {
      throw new AppError(401, "Authentication required");
    }
    const predictions = await this.predictionService.getUserPredictions(
      matchId,
      req.user.id,
    );
    res.status(200).json({ predictions });
  };

  private extractMatchId(req: Request): string {
    const raw = req.params["id"];
    if (typeof raw !== "string" || raw.trim() === "") {
      throw new AppError(400, "Match id is required");
    }
    return raw.trim();
  }
}
