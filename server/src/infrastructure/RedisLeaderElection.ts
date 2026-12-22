import { Redis } from "ioredis";
import type { ILogger } from "../core/interfaces/ILogger.js";

const ACQUIRE_OR_RENEW_SCRIPT = `
local current = redis.call('GET', KEYS[1])
if not current then
  redis.call('SET', KEYS[1], ARGV[1], 'PX', tonumber(ARGV[2]))
  return 1
end
if current == ARGV[1] then
  redis.call('PEXPIRE', KEYS[1], tonumber(ARGV[2]))
  return 1
end
return 0
`;

const RELEASE_SCRIPT = `
if redis.call('GET', KEYS[1]) == ARGV[1] then
  return redis.call('DEL', KEYS[1])
end
return 0
`;

export class RedisLeaderElection {
  private readonly client: Redis;
  private connected = false;
  private leader = false;
  private timer: NodeJS.Timeout | null = null;
  private readonly ttlMs: number;
  private readonly renewIntervalMs: number;

  constructor(
    redisUrl: string,
    private readonly lockKey: string,
    private readonly instanceId: string,
    private readonly logger: ILogger,
    ttlMs = 9000,
    renewIntervalMs = 3000,
  ) {
    this.ttlMs = ttlMs;
    this.renewIntervalMs = renewIntervalMs;
    this.client = new Redis(redisUrl, {
      lazyConnect: true,
      maxRetriesPerRequest: null,
    });
    this.client.on("error", (err) => {
      this.leader = false;
      this.logger.warn("redis leader election error", { error: err.message });
    });
  }

  async connect(): Promise<void> {
    if (this.connected) {
      return;
    }
    await this.client.connect();
    this.connected = true;
  }

  async start(): Promise<void> {
    await this.tryAcquireOrRenew();
    if (this.timer) {
      return;
    }
    this.timer = setInterval(() => {
      void this.tryAcquireOrRenew();
    }, this.renewIntervalMs);
    this.timer.unref();
  }

  async tryAcquireOrRenew(): Promise<boolean> {
    try {
      const result = await this.client.eval(
        ACQUIRE_OR_RENEW_SCRIPT,
        1,
        this.lockKey,
        this.instanceId,
        String(this.ttlMs),
      );
      const nextLeader = Number(result) === 1;
      if (nextLeader !== this.leader) {
        this.logger.info(
          nextLeader
            ? "simulator leadership acquired"
            : "simulator leadership lost",
          { instanceId: this.instanceId, lockKey: this.lockKey },
        );
      }
      this.leader = nextLeader;
      return nextLeader;
    } catch {
      this.leader = false;
      return false;
    }
  }

  isLeader(): boolean {
    return this.leader;
  }

  async release(): Promise<void> {
    if (this.timer) {
      clearInterval(this.timer);
      this.timer = null;
    }
    if (!this.connected) {
      this.leader = false;
      return;
    }
    try {
      await this.client.eval(RELEASE_SCRIPT, 1, this.lockKey, this.instanceId);
    } catch {
      this.leader = false;
    }
    this.leader = false;
  }

  async disconnect(): Promise<void> {
    await this.release();
    if (this.connected) {
      await this.client.quit();
      this.connected = false;
    }
  }
}
