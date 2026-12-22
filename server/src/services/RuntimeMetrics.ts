export interface MetricsSnapshot {
  readonly instanceId: string;
  readonly isSimulatorLeader: boolean;
  readonly activeWsConnections: number;
  readonly redisReplayHits: number;
  readonly postgresReplayFallbacks: number;
  readonly aiFallbackCount: number;
  readonly chatBlocked422Count: number;
  readonly chatRateLimited429Count: number;
  readonly uptimeSec: number;
}

export class RuntimeMetrics {
  private readonly startedAtMs = Date.now();
  private redisReplayHits = 0;
  private postgresReplayFallbacks = 0;
  private aiFallbackCount = 0;
  private chatBlocked422Count = 0;
  private chatRateLimited429Count = 0;

  incRedisReplayHit(): void {
    this.redisReplayHits += 1;
  }

  incPostgresReplayFallback(): void {
    this.postgresReplayFallbacks += 1;
  }

  incAiFallback(): void {
    this.aiFallbackCount += 1;
  }

  incChatBlocked(): void {
    this.chatBlocked422Count += 1;
  }

  incChatRateLimited(): void {
    this.chatRateLimited429Count += 1;
  }

  snapshot(
    instanceId: string,
    isSimulatorLeader: boolean,
    activeWsConnections: number,
  ): MetricsSnapshot {
    return {
      instanceId,
      isSimulatorLeader,
      activeWsConnections,
      redisReplayHits: this.redisReplayHits,
      postgresReplayFallbacks: this.postgresReplayFallbacks,
      aiFallbackCount: this.aiFallbackCount,
      chatBlocked422Count: this.chatBlocked422Count,
      chatRateLimited429Count: this.chatRateLimited429Count,
      uptimeSec: Math.floor((Date.now() - this.startedAtMs) / 1000),
    };
  }
}
