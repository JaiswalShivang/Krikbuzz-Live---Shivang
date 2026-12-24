import type { Request, Response } from "express";
import { z } from "zod";
import { AppError } from "../../core/errors/AppError.js";
import type { ChatService } from "../../services/ChatService.js";

const chatSchema = z.object({
  text: z.string().trim().min(1).max(500),
  clientMsgId: z.string().trim().min(1).max(100).optional(),
});

export class ChatController {
  constructor(private readonly chatService: ChatService) {}

  handlePostMessage = async (req: Request, res: Response): Promise<void> => {
    const matchId = this.extractMatchId(req);
    if (!req.user) {
      throw new AppError(401, "Authentication required");
    }

    const parsed = chatSchema.parse(req.body);
    const message = await this.chatService.sendMessage({
      matchId,
      user: req.user,
      text: parsed.text,
      clientMsgId: parsed.clientMsgId,
    });

    res.status(201).json({ message });
  };

  handleGetMessages = async (req: Request, res: Response): Promise<void> => {
    const matchId = this.extractMatchId(req);
    const messages = await this.chatService.getRecentMessages(matchId, 100);
    res.status(200).json({ messages });
  };

  private extractMatchId(req: Request): string {
    const raw = req.params["id"];
    if (typeof raw !== "string" || raw.trim() === "") {
      throw new AppError(400, "Match id is required");
    }
    return raw.trim();
  }
}
