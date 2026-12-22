export class FakeSource {
  constructor({ onEvent, intervalMs = 500, random = Math.random, balancedGifts = true }) {
    this.onEvent = onEvent;
    this.intervalMs = intervalMs;
    this.random = random;
    this.balancedGifts = Boolean(balancedGifts);
    this.timer = null;
    this.counter = 0;
    this.enabled = false;
    this.nextJoinTeam = 'blue';
    this.roleTestCoins = [5, 51, 101, 201, 501, 1001, 1501, 2001, 2501, 3001, 4001, 5001, 6001, 7001, 8001];
  }

  start() {
    if (this.timer) return;
    this.enabled = true;
    this.timer = setInterval(() => this.emitRandomEvent(), this.intervalMs);
    this.timer.unref?.();
  }

  stop() {
    this.enabled = false;
    if (this.timer) clearInterval(this.timer);
    this.timer = null;
  }

  emitRandomEvent() {
    if (!this.enabled) return;
    const team = this.nextJoinTeam;
    this.nextJoinTeam = team === 'blue' ? 'red' : 'blue';
    const viewerId = `sim-${team}-${Math.floor(this.random() * 20) + 1}`;
    const displayName = `Viewer ${viewerId.slice(-2)}`;
    this.counter += 1;

    if (this.random() < 0.6) {
      this.onEvent?.({
        type: 'comment', eventId: `sim-chat-${this.counter}`, viewerId, displayName,
        text: `!${team}`, receivedAt: Date.now(),
      });
      return;
    }

    const coins = this.roleTestCoins[Math.floor(this.random() * this.roleTestCoins.length)];
    if (this.balancedGifts) {
      // Balance tests should compare the same gift value on both sides. Unique
      // simulated viewers avoid per-viewer rate limits while keeping total
      // coin flow exactly symmetrical over each paired gift sample.
      const pairId = this.counter;
      this.sendGift('blue', { viewerId: `sim-blue-gift-${pairId}`, displayName: `Blue Supporter ${pairId}`, coins });
      this.sendGift('red', { viewerId: `sim-red-gift-${pairId}`, displayName: `Red Supporter ${pairId}`, coins });
      return;
    }

    this.sendGift(team, { viewerId, displayName, coins });
  }

  sendComment(team, viewerId = `manual-${Date.now()}`, displayName = 'OBS Simulator') {
    this.counter += 1;
    this.onEvent?.({
      type: 'comment', eventId: `manual-chat-${this.counter}`, viewerId, displayName,
      text: `!${team}`, receivedAt: Date.now(),
    });
  }

  sendGift(team, { viewerId = `manual-${Date.now()}`, displayName = 'OBS Simulator', coins = 51, count = 1 } = {}) {
    this.counter += 1;
    this.sendComment(team, viewerId, displayName);
    this.onEvent?.({
      type: 'gift', eventId: `manual-gift-${this.counter}`, viewerId, displayName,
      giftId: 'simulated', giftName: `Quà mô phỏng ${coins} coin`, coinsPerGift: coins,
      isStreak: false, repeatCount: count, repeatEnd: true, receivedAt: Date.now(),
    });
  }
}
