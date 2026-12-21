export interface LruCacheEntry<T> {
  readonly value: T;
  readonly expiresAt: number;
}

export class LruTtsCache {
  private readonly entries = new Map<string, LruCacheEntry<Buffer>>();

  constructor(
    private readonly maxEntries = 40,
    private readonly ttlMs = 5 * 60 * 1000,
    private readonly now: () => number = Date.now,
  ) {}

  get(key: string): Buffer | null {
    const entry = this.entries.get(key);
    if (!entry) {
      return null;
    }

    if (this.now() >= entry.expiresAt) {
      this.entries.delete(key);
      return null;
    }

    this.entries.delete(key);
    this.entries.set(key, entry);
    return entry.value;
  }

  set(key: string, value: Buffer): void {
    if (this.entries.has(key)) {
      this.entries.delete(key);
    }

    this.entries.set(key, {
      value,
      expiresAt: this.now() + this.ttlMs,
    });

    while (this.entries.size > this.maxEntries) {
      const oldestKey = this.entries.keys().next().value;
      if (oldestKey === undefined) {
        break;
      }
      this.entries.delete(oldestKey);
    }
  }

  size(): number {
    return this.entries.size;
  }

  clear(): void {
    this.entries.clear();
  }
}
