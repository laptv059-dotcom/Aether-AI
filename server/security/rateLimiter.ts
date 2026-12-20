export interface RateLimitDecision {
  allowed: boolean;
  remaining: number;
  resetMs: number;
}

export interface RateLimitStore {
  getTimestamps(key: string): number[];
  setTimestamps(key: string, timestamps: number[]): void;
  deleteKey(key: string): void;
  keys(): IterableIterator<string>;
  size(): number;
}

export class BoundedMemoryRateLimitStore implements RateLimitStore {
  private readonly hits = new Map<string, number[]>();
  private readonly maxKeys: number;

  constructor(maxKeys = 10_000) {
    this.maxKeys = maxKeys;
  }

  getTimestamps(key: string): number[] {
    const val = this.hits.get(key);
    if (!val) return [];
    // Refresh insertion order for lightweight LRU behavior
    this.hits.delete(key);
    this.hits.set(key, val);
    return val;
  }

  setTimestamps(key: string, timestamps: number[]): void {
    if (this.hits.has(key)) {
      this.hits.delete(key);
    } else if (this.hits.size >= this.maxKeys) {
      const oldestKey = this.hits.keys().next().value;
      if (oldestKey !== undefined) {
        this.hits.delete(oldestKey);
      }
    }
    this.hits.set(key, timestamps);
  }

  deleteKey(key: string): void {
    this.hits.delete(key);
  }

  keys(): IterableIterator<string> {
    return this.hits.keys();
  }

  size(): number {
    return this.hits.size;
  }
}

export class SlidingWindowRateLimiter {
  private readonly maxRequests: number;
  private readonly windowMs: number;
  private readonly store: RateLimitStore;

  constructor(
    maxRequests: number,
    windowMs: number,
    options?: { maxKeys?: number; store?: RateLimitStore },
  ) {
    this.maxRequests = maxRequests;
    this.windowMs = windowMs;
    this.store = options?.store ?? new BoundedMemoryRateLimitStore(options?.maxKeys ?? 10_000);
  }

  check(key: string, nowMs: number = Date.now()): RateLimitDecision {
    const cutoff = nowMs - this.windowMs;
    const existing = this.store.getTimestamps(key);
    const active = existing.filter((ts) => ts > cutoff);

    if (active.length >= this.maxRequests) {
      const oldest = active[0];
      this.store.setTimestamps(key, active);
      return {
        allowed: false,
        remaining: 0,
        resetMs: Math.max(0, oldest + this.windowMs - nowMs),
      };
    }

    active.push(nowMs);
    this.store.setTimestamps(key, active);

    return {
      allowed: true,
      remaining: Math.max(0, this.maxRequests - active.length),
      resetMs: this.windowMs,
    };
  }

  prune(nowMs: number = Date.now()): number {
    const cutoff = nowMs - this.windowMs;
    const allKeys = Array.from(this.store.keys());
    let removed = 0;
    for (const key of allKeys) {
      const active = this.store.getTimestamps(key).filter((ts) => ts > cutoff);
      if (active.length === 0) {
        this.store.deleteKey(key);
        removed += 1;
      } else {
        this.store.setTimestamps(key, active);
      }
    }
    return removed;
  }

  size(): number {
    return this.store.size();
  }
}
