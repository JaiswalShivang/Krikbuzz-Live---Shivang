import { PrismaPg } from "@prisma/adapter-pg";
import type { IDatabaseClient } from "../core/interfaces/IDatabaseClient.js";
import type { ILogger } from "../core/interfaces/ILogger.js";
import { PrismaClient } from "../generated/prisma/client.js";

export class PrismaDatabase implements IDatabaseClient {
  public readonly client: PrismaClient;

  constructor(
    connectionString: string,
    private readonly logger: ILogger,
  ) {
    const adapter = new PrismaPg({ connectionString });
    this.client = new PrismaClient({ adapter });
  }

  async connect(): Promise<void> {
    await this.client.$connect();
    this.logger.info("database connected");
  }

  async disconnect(): Promise<void> {
    await this.client.$disconnect();
    this.logger.info("database disconnected");
  }

  async isHealthy(): Promise<boolean> {
    try {
      await this.client.$queryRaw`SELECT 1`;
      return true;
    } catch {
      return false;
    }
  }
}
