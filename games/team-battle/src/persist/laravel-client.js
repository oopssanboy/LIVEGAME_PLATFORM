import { logger } from '../utils/logger.js';

export class LaravelClient {
  constructor({ baseUrl, path, token, timeoutMs, matchLog }) {
    this.baseUrl = String(baseUrl || '').replace(/\/$/, '');
    this.path = path || '/api/internal/game-results';
    this.token = token || '';
    this.timeoutMs = timeoutMs || 5000;
    this.matchLog = matchLog;
    this.retryTimer = null;
    this.sending = false;
  }

  get enabled() { return Boolean(this.baseUrl && this.token); }

  async submit(result) {
    if (!this.enabled) {
      logger.warn('Laravel result ingestion chưa bật; lưu kết quả vào hàng đợi local.');
      await this.matchLog.enqueueResult(result);
      return false;
    }
    const success = await this.send(result);
    if (!success) await this.matchLog.enqueueResult(result);
    return success;
  }

  async send(result) {
    const controller = new AbortController();
    const timer = setTimeout(() => controller.abort(), this.timeoutMs);
    try {
      const response = await fetch(`${this.baseUrl}${this.path}`, {
        method: 'POST',
        headers: {
          'Content-Type': 'application/json',
          Accept: 'application/json',
          Authorization: `Bearer ${this.token}`,
          'Idempotency-Key': result.gameId,
        },
        body: JSON.stringify(result),
        signal: controller.signal,
      });
      if (!response.ok) throw new Error(`Laravel returned HTTP ${response.status}`);
      logger.info('Game result delivered to Laravel', { gameId: result.gameId });
      return true;
    } catch (error) {
      logger.warn('Laravel result delivery failed; result queued locally', { gameId: result.gameId, message: error.message });
      return false;
    } finally {
      clearTimeout(timer);
    }
  }

  startRetryLoop(intervalMs = 30000) {
    if (this.retryTimer) return;
    this.retryTimer = setInterval(() => this.retryPending(), intervalMs);
    this.retryTimer.unref?.();
    void this.retryPending();
  }

  async retryPending() {
    if (this.sending || !this.enabled) return;
    this.sending = true;
    try {
      const pending = await this.matchLog.readPending();
      if (!pending.length) return;
      const remaining = [];
      for (const result of pending) {
        if (!(await this.send(result))) remaining.push(result);
      }
      await this.matchLog.replacePending(remaining);
    } finally {
      this.sending = false;
    }
  }

  stop() {
    if (this.retryTimer) clearInterval(this.retryTimer);
    this.retryTimer = null;
  }
}
