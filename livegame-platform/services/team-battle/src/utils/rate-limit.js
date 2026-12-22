export class RateLimiter {
  constructor({ intervalMs = 1000, burst = 1 } = {}) {
    this.intervalMs = intervalMs;
    this.burst = burst;
    this.entries = new Map();
  }

  allow(key, now = Date.now()) {
    const id = String(key || 'unknown');
    const current = this.entries.get(id) ?? { tokens: this.burst, updatedAt: now };
    const elapsed = Math.max(0, now - current.updatedAt);
    current.tokens = Math.min(this.burst, current.tokens + elapsed / this.intervalMs);
    current.updatedAt = now;
    if (current.tokens < 1) {
      this.entries.set(id, current);
      return false;
    }
    current.tokens -= 1;
    this.entries.set(id, current);
    if (this.entries.size > 5000) {
      this.prune(now);
      while (this.entries.size > 5000) this.entries.delete(this.entries.keys().next().value);
    }
    return true;
  }

  prune(now = Date.now()) {
    for (const [key, entry] of this.entries) {
      if (now - entry.updatedAt > this.intervalMs * 10) this.entries.delete(key);
    }
  }
}
