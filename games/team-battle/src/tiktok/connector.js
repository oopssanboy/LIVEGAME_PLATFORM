import { logger } from '../utils/logger.js';
import { normalizeChat, normalizeGift } from './event-normalizer.js';

export class TikTokConnector {
  constructor({ username, apiKey, onEvent, onStatus, minRetryMs = 2000, maxRetryMs = 30000 }) {
    this.username = String(username || '').replace(/^@/, '').trim();
    this.apiKey = apiKey || undefined;
    this.onEvent = onEvent;
    this.onStatus = onStatus;
    this.minRetryMs = minRetryMs;
    this.maxRetryMs = maxRetryMs;
    this.connection = null;
    this.stopped = true;
    this.retryTimer = null;
    this.retryAttempt = 0;
  }

  async start() {
    if (!this.username) throw new Error('TIKTOK_USERNAME chưa được cấu hình.');
    this.stopped = false;
    await this.connect();
  }

  async connect() {
    if (this.stopped || this.connection) return;
    this.onStatus?.({ connected: false, state: 'connecting' });
    try {
      const { TikTokLiveConnection, WebcastEvent } = await import('tiktok-live-connector');
      const options = { enableExtendedGiftInfo: true };
      if (this.apiKey) options.apiKey = this.apiKey;
      const connection = new TikTokLiveConnection(this.username, options);
      this.connection = connection;

      const eventNames = WebcastEvent ?? {};
      connection.on(eventNames.CHAT ?? 'chat', (data) => this.onEvent?.(normalizeChat(data)));
      connection.on(eventNames.GIFT ?? 'gift', (data) => this.onEvent?.(normalizeGift(data)));
      connection.on('connected', (data) => {
        this.retryAttempt = 0;
        this.onStatus?.({ connected: true, state: 'connected', roomId: data?.roomId ?? null });
        logger.info('TikTok LIVE connected', { username: this.username });
      });
      connection.on('disconnected', () => this.scheduleReconnect('disconnected'));
      connection.on('error', (error) => {
        logger.warn('TikTok connector error', { message: error?.message ?? String(error) });
        this.scheduleReconnect('error');
      });

      await connection.connect();
      this.retryAttempt = 0;
      this.onStatus?.({ connected: true, state: 'connected' });
    } catch (error) {
      this.connection = null;
      this.onStatus?.({ connected: false, state: 'offline', error: error.message });
      logger.warn('TikTok connection failed', { message: error.message });
      this.scheduleReconnect('connect-failed');
    }
  }

  scheduleReconnect(reason) {
    if (this.stopped || this.retryTimer) return;
    const delay = Math.min(this.maxRetryMs, this.minRetryMs * (2 ** this.retryAttempt));
    this.retryAttempt += 1;
    this.onStatus?.({ connected: false, state: 'reconnecting', reason, retryInMs: delay });
    this.retryTimer = setTimeout(async () => {
      this.retryTimer = null;
      const oldConnection = this.connection;
      this.connection = null;
      try { await oldConnection?.disconnect(); } catch { /* no-op */ }
      await this.connect();
    }, delay);
    this.retryTimer.unref?.();
  }

  async stop() {
    this.stopped = true;
    if (this.retryTimer) clearTimeout(this.retryTimer);
    this.retryTimer = null;
    const connection = this.connection;
    this.connection = null;
    try { await connection?.disconnect(); } catch (error) {
      logger.warn('TikTok disconnect failed', { message: error.message });
    }
    this.onStatus?.({ connected: false, state: 'stopped' });
  }
}
