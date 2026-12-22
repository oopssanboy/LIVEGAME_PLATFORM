export class Leaderboard {
  constructor() {
    this.entries = new Map();
  }

  touch(viewerId, displayName, team) {
    const id = String(viewerId || 'anonymous');
    if (!this.entries.has(id)) {
      this.entries.set(id, {
        viewerId: id,
        displayName: displayName || 'Viewer',
        team,
        coins: 0,
        gifts: 0,
        giftUnits: 0,
        freeUnits: 0,
        damage: 0,
        lastContributionAt: Date.now(),
      });
    }
    const entry = this.entries.get(id);
    if (displayName) entry.displayName = displayName;
    if (team) entry.team = team;
    entry.lastContributionAt = Date.now();
    return entry;
  }

  addGift(viewer, coins, gifts, units) {
    const entry = this.touch(viewer.viewerId, viewer.displayName, viewer.team);
    entry.coins += Math.max(0, Number(coins) || 0);
    entry.gifts += Math.max(0, Number(gifts) || 0);
    entry.giftUnits += Math.max(0, Number(units) || 0);
    return entry;
  }

  addUnits(viewer, source, count) {
    const entry = this.touch(viewer.viewerId, viewer.displayName, viewer.team);
    if (source === 'free') entry.freeUnits += count;
    else entry.giftUnits += count;
    return entry;
  }

  addDamage(viewerId, damage) {
    const entry = this.entries.get(String(viewerId));
    if (entry) entry.damage += Math.max(0, Number(damage) || 0);
  }

  top(limit = 5) {
    return [...this.entries.values()]
      .sort((a, b) => b.coins - a.coins || b.damage - a.damage || b.giftUnits - a.giftUnits)
      .slice(0, limit)
      .map((entry, index) => ({ rank: index + 1, ...entry }));
  }

  topByDamage(limit = 3) {
    return [...this.entries.values()]
      .sort((a, b) => b.damage - a.damage || b.coins - a.coins)
      .slice(0, limit)
      .map((entry, index) => ({ rank: index + 1, ...entry }));
  }

  totals() {
    const totals = { blue: { coins: 0, gifts: 0, damage: 0, units: 0 }, red: { coins: 0, gifts: 0, damage: 0, units: 0 } };
    for (const entry of this.entries.values()) {
      const side = totals[entry.team];
      if (!side) continue;
      side.coins += entry.coins;
      side.gifts += entry.gifts;
      side.damage += entry.damage;
      side.units += entry.giftUnits + entry.freeUnits;
    }
    return totals;
  }

  all() {
    return [...this.entries.values()];
  }
}
