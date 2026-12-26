import type { Request, Response } from "express";
import { z } from "zod";
import type { PushNotificationService } from "../../services/PushNotificationService.js";

const subscribeSchema = z.object({
  endpoint: z.string().url().min(1),
  keys: z.object({
    p256dh: z.string().min(1),
    auth: z.string().min(1),
  }),
  matchId: z.string().trim().min(1).max(64).optional(),
});

const unsubscribeSchema = z.object({
  endpoint: z.string().url().min(1),
});

export class PushController {
  constructor(private readonly pushService: PushNotificationService) {}

  handleGetVapidPublicKey = (_req: Request, res: Response): void => {
    res.status(200).json({
      enabled: this.pushService.isEnabled(),
      publicKey: this.pushService.getPublicKey(),
    });
  };

  handleSubscribe = async (req: Request, res: Response): Promise<void> => {
    const parsed = subscribeSchema.parse(req.body);
    await this.pushService.subscribe(parsed);
    res.status(201).json({
      ok: true,
      enabled: this.pushService.isEnabled(),
    });
  };

  handleUnsubscribe = async (req: Request, res: Response): Promise<void> => {
    const parsed = unsubscribeSchema.parse(req.body);
    await this.pushService.unsubscribe(parsed.endpoint);
    res.status(200).json({ ok: true });
  };
}
