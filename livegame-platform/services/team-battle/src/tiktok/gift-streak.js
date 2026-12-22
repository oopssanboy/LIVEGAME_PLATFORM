export class GiftStreakTracker {
  constructor({ ttlMs = 120000 } = {}) {
    this.ttlMs = ttlMs;
    this.streaks = new Map();
    this.seenEvents = new Map();
  }

  ingest(gift, now = Date.now()) {
    this.prune(now);
    if (gift.eventId && this.seenEvents.has(gift.eventId)) return { delta: 0, duplicate: true };
    if (gift.eventId) this.seenEvents.set(gift.eventId, now + this.ttlMs);

    if (!gift.isStreak) {
      return { delta: Math.max(1, Number(gift.repeatCount) || 1), duplicate: false, completed: true };
    }

    // Without groupId, only the final cumulative update is safe to count.
    if (!gift.streakId) {
      if (!gift.repeatEnd) return { delta: 0, duplicate: false, pending: true };
      return { delta: Math.max(1, Number(gift.repeatCount) || 1), duplicate: false, completed: true };
    }

    const key = `${gift.viewerId}:${gift.giftId}:${gift.streakId}`;
    const current = this.streaks.get(key) ?? { count: 0, completed: false, expiresAt: now + this.ttlMs };
    if (current.completed) return { delta: 0, duplicate: true, completed: true };

    const cumulative = Math.max(current.count, Number(gift.repeatCount) || 1);
    const delta = Math.max(0, cumulative - current.count);
    current.count = cumulative;
    current.expiresAt = now + this.ttlMs;
    current.completed = Boolean(gift.repeatEnd);
    this.streaks.set(key, current);
    return { delta, duplicate: delta === 0, completed: current.completed };
  }

  prune(now = Date.now()) {
    for (const [key, value] of this.streaks) if (value.expiresAt <= now) this.streaks.delete(key);
    for (const [key, expiresAt] of this.seenEvents) if (expiresAt <= now) this.seenEvents.delete(key);
  }
}
