import type { Request, Response } from "express";
import type { RuntimeMetrics } from "../../services/RuntimeMetrics.js";

export interface HealthDependencies {
  readonly instanceId: string;
  readonly checkDatabase?: () => Promise<boolean>;
  readonly checkRedis?: () => Promise<boolean>;
  readonly isSimulatorLeader?: () => boolean;
  readonly getActiveWsConnections?: () => number;
  readonly metrics?: RuntimeMetrics;
}

export class HealthController {
  constructor(private readonly deps: HealthDependencies | string) {}

  handleHealth = (_req: Request, res: Response): void => {
    const instanceId =
      typeof this.deps === "string" ? this.deps : this.deps.instanceId;
    res.setHeader("X-Instance-Id", instanceId);
    res.status(200).json({ status: "ok" });
  };

  handleReady = async (_req: Request, res: Response): Promise<void> => {
    if (typeof this.deps === "string") {
      res.status(200).json({
        status: "ready",
        instanceId: this.deps,
        isSimulatorLeader: false,
      });
      return;
    }

    const [dbOk, redisOk] = await Promise.all([
      this.deps.checkDatabase ? this.deps.checkDatabase().catch(() => false) : true,
      this.deps.checkRedis ? this.deps.checkRedis().catch(() => false) : true,
    ]);

    const leader = this.deps.isSimulatorLeader?.() ?? false;
    res.setHeader("X-Instance-Id", this.deps.instanceId);

    if (!dbOk || !redisOk) {
      res.status(503).json({
        status: "not_ready",
        instanceId: this.deps.instanceId,
        database: dbOk,
        redis: redisOk,
        isSimulatorLeader: leader,
      });
      return;
    }

    res.status(200).json({
      status: "ready",
      instanceId: this.deps.instanceId,
      isSimulatorLeader: leader,
    });
  };

  handleMetrics = (_req: Request, res: Response): void => {
    if (typeof this.deps === "string" || !this.deps.metrics) {
      res.status(200).json({
        instanceId:
          typeof this.deps === "string" ? this.deps : this.deps.instanceId,
        isSimulatorLeader: false,
        activeWsConnections: 0,
        redisReplayHits: 0,
        postgresReplayFallbacks: 0,
        aiFallbackCount: 0,
        chatBlocked422Count: 0,
        chatRateLimited429Count: 0,
        uptimeSec: Math.floor(process.uptime()),
      });
      return;
    }

    const snapshot = this.deps.metrics.snapshot(
      this.deps.instanceId,
      this.deps.isSimulatorLeader?.() ?? false,
      this.deps.getActiveWsConnections?.() ?? 0,
    );
    res.setHeader("X-Instance-Id", this.deps.instanceId);
    res.status(200).json(snapshot);
  };
}
