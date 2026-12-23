import { logger } from '../utils/logger.js';

export const giftQueueMethods = {
  async init() {
    const queues = await this.matchLog?.loadGiftQueues?.();
    if (queues) {
      this.giftQueue = queues.giftQueue;
      this.deferredGiftQueue = queues.deferredGiftQueue;
      this.nextMatchGiftHistory = queues.pendingGiftHistory ?? [];
      this.recentGifts = this.nextMatchGiftHistory.slice(-5).reverse();
      this.giftHistory.push(...this.nextMatchGiftHistory);
      for (const gift of this.nextMatchGiftHistory) {
        this.leaderboard.addGift({ viewerId: gift.viewerId, displayName: gift.displayName, team: gift.team }, gift.coins, gift.quantity, 0);
      }
      this.nextMatchGiftHistory = [];
    }
    this.promoteDeferredGifts();
    return this;
  },

  persistGiftQueues() {
    const snapshot = {
      giftQueue: structuredClone(this.giftQueue),
      deferredGiftQueue: structuredClone(this.deferredGiftQueue),
      pendingGiftHistory: structuredClone(this.nextMatchGiftHistory),
    };
    this.queuePersistence = this.queuePersistence.then(async () => {
      await this.matchLog?.saveGiftQueues?.(snapshot);
    }).catch((error) => {
      logger.error('Cannot persist gift queues', { message: error.message });
    });
    return this.queuePersistence;
  },

  promoteDeferredGifts() {
    let changed = false;
    for (let index = 0; index < this.deferredGiftQueue.length;) {
      const job = this.deferredGiftQueue[index];
      const queued = this.giftQueue
        .filter((item) => item.team === job.team)
        .reduce((sum, item) => sum + item.remaining, 0);
      const capacity = Math.max(0, this.config.caps.maxQueuedPerTeam - queued);
      if (capacity <= 0) { index += 1; continue; }
      const moved = Math.min(capacity, job.remaining);
      this.giftQueue.push({ ...job, remaining: moved });
      job.remaining -= moved;
      changed = true;
      if (job.remaining <= 0) this.deferredGiftQueue.splice(index, 1);
      else index += 1;
    }
    return changed;
  }
};
