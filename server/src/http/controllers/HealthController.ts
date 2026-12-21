import type { Request, Response } from "express";

export class HealthController {
  constructor(private readonly instanceId: string) {}

  handleHealth = (_req: Request, res: Response): void => {
    res.setHeader("X-Instance-Id", this.instanceId);
    res.status(200).json({ status: "ok" });
  };
}
