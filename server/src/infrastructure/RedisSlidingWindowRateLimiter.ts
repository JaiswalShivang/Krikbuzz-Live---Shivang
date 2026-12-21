import { randomUUID } from "node:crypto";
import { Redis } from "ioredis";
import type { ILogger } from "../core/interfaces/ILogger.js";
import type { IRateLimiter } from "../core/interfaces/IRateLimiter.js";

const SLIDING_WINDOW_SCRIPT = `
local key = KEYS[1]
local now = tonumber(ARGV[1])
local window = tonumber(ARGV[2])
local maxRequests = tonumber(ARGV[3])
local member = ARGV[4]
local windowStart = now - window

redis.call('ZREMRANGEBYSCORE', key, '-inf', windowStart)
local count = redis.call('ZCARD', key)
if count >= maxRequests then
  return 0
end

redis.call('ZADD', key, now, member)
redis.call('PEXPIRE', key, window)
return 1
`;

export class RedisSlidingWindowRateLimiter implements IRateLimiter {
  private readonly client: Redis;
  private connected = false;

  constructor(
    redisUrl: string,
    private readonly logger: ILogger,
  ) {
    this.client = new Redis(redisUrl, {
      lazyConnect: true,
      maxRetriesPerRequest: null,
    });
    this.client.on("error", (err) => {
      this.logger.error("redis rate limiter error", { error: err.message });
    });
  }

  async connect(): Promise<void> {
    if (this.connected) {
      return;
    }
    await this.client.connect();
    this.connected = true;
    this.logger.info("redis rate limiter connected");
  }

  async allow(
    key: string,
    maxRequests: number,
    windowMs: number,
  ): Promise<boolean> {
    const now = Date.now();
    const member = `${now}:${randomUUID()}`;
    const result = await this.client.eval(
      SLIDING_WINDOW_SCRIPT,
      1,
      key,
      String(now),
      String(windowMs),
      String(maxRequests),
      member,
    );
    return Number(result) === 1;
  }

  async disconnect(): Promise<void> {
    if (!this.connected) {
      return;
    }
    await this.client.quit();
    this.connected = false;
    this.logger.info("redis rate limiter disconnected");
  }
}
