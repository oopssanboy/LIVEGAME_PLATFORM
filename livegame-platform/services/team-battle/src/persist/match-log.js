import fs from 'node:fs/promises';
import path from 'node:path';
import { logger } from '../utils/logger.js';
import { UNIT_TYPES } from '../config/units.js';

export class MatchLog {
  constructor(dataDir) {
    this.dataDir = dataDir;
    this.matchesPath = path.join(dataDir, 'matches.jsonl');
    this.pendingPath = path.join(dataDir, 'pending-game-results.jsonl');
    this.giftQueuePath = path.join(dataDir, 'gift-queue.json');
  }

  async init() {
    await fs.mkdir(this.dataDir, { recursive: true });
  }

  async appendMatch(result) {
    await this.init();
    await fs.appendFile(this.matchesPath, `${JSON.stringify(result)}\n`, 'utf8');
  }

  async enqueueResult(result) {
    await this.init();
    await fs.appendFile(this.pendingPath, `${JSON.stringify(result)}\n`, 'utf8');
  }

  async readPending() {
    try {
      const raw = await fs.readFile(this.pendingPath, 'utf8');
      return raw.split(/\r?\n/).filter(Boolean).map((line) => JSON.parse(line));
    } catch (error) {
      if (error.code === 'ENOENT') return [];
      logger.error('Cannot read pending result queue', { message: error.message });
      return [];
    }
  }

  async replacePending(items) {
    await this.init();
    const temporary = `${this.pendingPath}.tmp`;
    const body = items.map((item) => JSON.stringify(item)).join('\n');
    await fs.writeFile(temporary, body ? `${body}\n` : '', 'utf8');
    await fs.rename(temporary, this.pendingPath);
  }

  async loadGiftQueues() {
    try {
      const saved = JSON.parse(await fs.readFile(this.giftQueuePath, 'utf8'));
      const validJobs = (items) => (Array.isArray(items) ? items : []).filter((job) =>
        job && ['blue', 'red'].includes(job.team) && UNIT_TYPES.includes(job.unitType)
        && job.source === 'gift' && Number.isInteger(job.remaining) && job.remaining > 0
        && job.viewer && typeof job.viewer.viewerId === 'string'
      );
      const pendingGiftHistory = Array.isArray(saved.pendingGiftHistory)
        ? saved.pendingGiftHistory.filter((gift) => gift && typeof gift.viewerId === 'string' && ['blue', 'red'].includes(gift.team))
        : [];
      return {
        giftQueue: validJobs(saved.giftQueue),
        deferredGiftQueue: validJobs(saved.deferredGiftQueue),
        pendingGiftHistory,
      };
    } catch (error) {
      if (error.code === 'ENOENT') return { giftQueue: [], deferredGiftQueue: [], pendingGiftHistory: [] };
      logger.error('Cannot load saved gift queues', { message: error.message });
      return { giftQueue: [], deferredGiftQueue: [], pendingGiftHistory: [] };
    }
  }

  async saveGiftQueues({ giftQueue, deferredGiftQueue, pendingGiftHistory = [] }) {
    await this.init();
    const temporary = `${this.giftQueuePath}.tmp`;
    const payload = JSON.stringify({
      version: 2,
      savedAt: new Date().toISOString(),
      giftQueue,
      deferredGiftQueue,
      pendingGiftHistory,
    });
    await fs.writeFile(temporary, payload, 'utf8');
    await fs.rename(temporary, this.giftQueuePath);
  }

  async appendOperationalEvent(event) {
    await this.init();
    await fs.appendFile(path.join(this.dataDir, 'events.jsonl'), `${JSON.stringify(event)}\n`, 'utf8');
  }
}
