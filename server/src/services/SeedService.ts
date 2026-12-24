import type { AppConfig } from "../config/env.js";
import type { IInningsSummaryRepository } from "../core/interfaces/IInningsSummaryRepository.js";
import type { ILogger } from "../core/interfaces/ILogger.js";
import type { IMatchRepository } from "../core/interfaces/IMatchRepository.js";
import type { IPasswordHasher } from "../core/interfaces/IPasswordHasher.js";
import type { IUserRepository } from "../core/interfaces/IUserRepository.js";
import type { BallRecord, InningsGroundingContext } from "../core/types/domain.js";
import type { MatchContextBuilder } from "./MatchContextBuilder.js";
import {
  DEMO_FAN_EMAIL,
  DEMO_FAN_NAME,
  DEMO_FAN_PASSWORD,
  SEEDED_MATCHES,
  buildNzVsPakBalls,
} from "./MatchFixtures.js";

function pluralize(count: number, singular: string, plural: string): string {
  return `${count} ${count === 1 ? singular : plural}`;
}

function summarizeInnings(
  context: InningsGroundingContext,
  resultText: string | null,
): readonly string[] {
  const topBatter = [...context.battingStats].sort((a, b) => b.runs - a.runs)[0];
  const bestBowler = [...context.bowlingStats].sort((a, b) => {
    if (b.wickets !== a.wickets) {
      return b.wickets - a.wickets;
    }
    return a.economy - b.economy;
  })[0];
  const biggestOver = [...context.overByOver].sort((a, b) => b.runs - a.runs)[0];

  const suffix = resultText ? ` ${resultText}.` : "";
  return [
    `${context.battingTeam} finished innings ${context.innings} at ${context.runs}/${context.wickets} in ${context.overs} overs (RR ${context.runRate}).${suffix}`,
    topBatter
      ? `Top scorer: ${topBatter.batter} with ${topBatter.runs} off ${topBatter.balls} balls (${pluralize(topBatter.fours, "four", "fours")}, ${pluralize(topBatter.sixes, "six", "sixes")}).`
      : `No batting contributions recorded in innings ${context.innings}.`,
    bestBowler
      ? `Best bowler: ${bestBowler.bowler} (${bestBowler.wickets}/${bestBowler.runsConceded} in ${bestBowler.overs} overs)${biggestOver ? `; biggest over was over ${biggestOver.over + 1} (${pluralize(biggestOver.runs, "run", "runs")}).` : "."}`
      : `No bowling figures recorded in innings ${context.innings}.`,
  ];
}

export class SeedService {
  constructor(
    private readonly config: AppConfig,
    private readonly users: IUserRepository,
    private readonly matches: IMatchRepository,
    private readonly hasher: IPasswordHasher,
    private readonly logger: ILogger,
    private readonly summaries?: IInningsSummaryRepository,
    private readonly contextBuilder?: MatchContextBuilder,
  ) {}

  async seed(): Promise<void> {
    const adminHash = await this.hasher.hash(this.config.adminPassword);
    await this.users.upsertSeedUser({
      email: this.config.adminEmail,
      passwordHash: adminHash,
      name: this.config.adminName,
      role: "ADMIN",
    });

    const demoFanHash = await this.hasher.hash(DEMO_FAN_PASSWORD);
    await this.users.upsertSeedUser({
      email: DEMO_FAN_EMAIL,
      passwordHash: demoFanHash,
      name: DEMO_FAN_NAME,
      role: "FAN",
    });

    for (const match of SEEDED_MATCHES) {
      await this.matches.upsertSeedMatch(match);
    }

    await this.seedCompletedNzVsPak();

    this.logger.info("seed data verified", {
      adminEmail: this.config.adminEmail,
      demoFanEmail: DEMO_FAN_EMAIL,
      seededMatches: SEEDED_MATCHES.map((m) => m.id),
    });
  }

  private async seedCompletedNzVsPak(): Promise<void> {
    const existing = await this.matches.getBallsByMatch("nz-vs-pak");
    if (existing.length > 0) {
      return;
    }

    const specs = buildNzVsPakBalls();
    for (const spec of specs) {
      await this.matches.persistNextBall("nz-vs-pak", false, () => ({
        ball: spec,
        nextInnings: spec.innings,
        nextStatus: "COMPLETED",
        resetFirst: false,
      }));
    }

    if (this.summaries && this.contextBuilder) {
      const match = await this.matches.findById("nz-vs-pak");
      const allBalls: readonly BallRecord[] =
        await this.matches.getBallsByMatch("nz-vs-pak");
      if (match && allBalls.length > 0) {
        const full = this.contextBuilder.build(match, allBalls);
        for (const inn of [1, 2]) {
          const ctx = this.contextBuilder.buildSingleInnings(match, inn, allBalls);
          const highlights = summarizeInnings(
            ctx,
            inn === 2 ? full.scorecard.resultText : null,
          );
          await this.summaries.upsert("nz-vs-pak", inn, highlights);
        }
      }
    }
  }
}
