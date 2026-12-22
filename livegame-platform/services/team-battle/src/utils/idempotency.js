export class IdempotencyGuard {
  constructor({ ttlMs = 24 * 60 * 60 * 1000, maxEntries = 50000 } = {}) {
    this.ttlMs = ttlMs;
    this.maxEntries = maxEntries;
    this.seen = new Map();
  }

  first(key, now = Date.now()) {
    if (!key) return true;
    const id = String(key);
    const expiresAt = this.seen.get(id);
    if (expiresAt && expiresAt > now) return false;
    this.seen.set(id, now + this.ttlMs);
    if (this.seen.size > this.maxEntries) {
      this.prune(now);
      while (this.seen.size > this.maxEntries) this.seen.delete(this.seen.keys().next().value);
    }
    return true;
  }

  prune(now = Date.now()) {
    for (const [key, expiresAt] of this.seen) {
      if (expiresAt <= now) this.seen.delete(key);
    }
  }
}
