import type { Request, Response } from "express";

export class HealthController {
  handleHealth = (_req: Request, res: Response): void => {
    res.status(200).json({ status: "ok" });
  };
}
