export interface IRateLimiter {
  connect(): Promise<void>;
  allow(key: string, maxRequests: number, windowMs: number): Promise<boolean>;
  disconnect(): Promise<void>;
}
