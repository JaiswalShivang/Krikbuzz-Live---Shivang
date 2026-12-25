import type { ILogger } from "../core/interfaces/ILogger.js";
import type { ISimulator } from "../core/interfaces/ISimulator.js";
import type { MatchSimulationService } from "../services/MatchSimulationService.js";

export interface LeaderElector {
  isLeader(): boolean;
  tryAcquireOrRenew(): Promise<boolean>;
}

export class MatchSimulator implements ISimulator {
  private timer: NodeJS.Timeout | null = null;
  private running = false;
  private ticking = false;

  constructor(
    private readonly simulationService: MatchSimulationService,
    private readonly matchId: string,
    private readonly intervalMs: number,
    private readonly logger: ILogger,
    private readonly leaderElector?: LeaderElector,
  ) {}

  async start(): Promise<void> {
    if (this.running) {
      return;
    }
    this.running = true;

    this.timer = setInterval(() => {
      void this.tick();
    }, this.intervalMs);
    this.timer.unref();

    this.logger.info("match simulator started", {
      matchId: this.matchId,
      intervalMs: this.intervalMs,
    });

    void this.tick();
  }

  async stop(): Promise<void> {
    if (!this.running) {
      return;
    }
    this.running = false;
    if (this.timer) {
      clearInterval(this.timer);
      this.timer = null;
    }
    this.logger.info("match simulator stopped", { matchId: this.matchId });
  }

  isRunning(): boolean {
    return this.running;
  }

  private async tick(): Promise<void> {
    if (!this.running || this.ticking) {
      return;
    }
    this.ticking = true;
    try {
      if (this.leaderElector) {
        const elected = this.leaderElector.isLeader()
          ? true
          : await this.leaderElector.tryAcquireOrRenew();
        if (!elected) {
          return;
        }
      }
      const result = await this.simulationService.simulateNextBall(
        this.matchId,
        undefined,
        { triggerSource: "simulator" },
      );
      this.logger.info("simulated ball emitted", {
        matchId: this.matchId,
        seq: result.ball.seq,
        innings: result.ball.innings,
        overs: result.scorecard.overs,
        score: `${result.scorecard.runs}/${result.scorecard.wickets}`,
      });
    } catch (err) {
      const message = err instanceof Error ? err.message : "Unknown error";
      this.logger.error("simulator tick failed", {
        matchId: this.matchId,
        error: message,
      });
    } finally {
      this.ticking = false;
    }
  }
}
