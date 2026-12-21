import type { Request, Response } from "express";
import { z } from "zod";
import { AppError } from "../../core/errors/AppError.js";
import type { AiMatchService } from "../../services/AiMatchService.js";

const askSchema = z.object({
  question: z.string().trim().min(1).max(500),
});

export class AiController {
  constructor(private readonly aiService: AiMatchService) {}

  handleAskMatch = async (req: Request, res: Response): Promise<void> => {
    const matchId = this.extractMatchId(req);
    const parsed = askSchema.parse(req.body);
    const answer = await this.aiService.askMatch(matchId, parsed.question);
    res.status(200).json({ answer });
  };

  private extractMatchId(req: Request): string {
    const raw = req.params["id"];
    if (typeof raw !== "string" || raw.trim() === "") {
      throw new AppError(400, "Match id is required");
    }
    return raw.trim();
  }
}
