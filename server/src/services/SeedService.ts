import type { AppConfig } from "../config/env.js";
import type { ILogger } from "../core/interfaces/ILogger.js";
import type { IMatchRepository } from "../core/interfaces/IMatchRepository.js";
import type { IPasswordHasher } from "../core/interfaces/IPasswordHasher.js";
import type { IUserRepository } from "../core/interfaces/IUserRepository.js";

export class SeedService {
  constructor(
    private readonly config: AppConfig,
    private readonly users: IUserRepository,
    private readonly matches: IMatchRepository,
    private readonly hasher: IPasswordHasher,
    private readonly logger: ILogger,
  ) {}

  async seed(): Promise<void> {
    const passwordHash = await this.hasher.hash(this.config.adminPassword);

    await this.users.upsertSeedUser({
      email: this.config.adminEmail,
      passwordHash,
      name: this.config.adminName,
      role: "ADMIN",
    });

    await this.matches.upsertSeedMatch({
      id: "demo",
      title: "IND vs AUS - Live T5",
      teamA: "IND",
      teamB: "AUS",
      status: "LIVE",
      currentInnings: 1,
      totalOvers: 5,
    });

    this.logger.info("seed data verified", {
      adminEmail: this.config.adminEmail,
      demoMatchId: "demo",
    });
  }
}
