// Optional exact giftId overrides. Verify IDs and coin values against the LIVE room catalog.
export const GIFT_ID_REWARDS = Object.freeze({
  // 'gift-id-from-live-room': { unitType: 'warlock', count: 1 },
});

/**
 * Simulator/test fallback only. These are not official TikTok gift prices.
 * Configure exact giftId overrides after checking the target LIVE room catalog.
 */
export const GIFT_COIN_TIERS = Object.freeze([
  { maxCoins: 10, unitType: 'basic', count: 1 },
  { maxCoins: 50, unitType: 'basic', count: 2 },
  { maxCoins: 100, unitType: 'archer', count: 1 },
  { maxCoins: 200, unitType: 'knight', count: 1 },
  { maxCoins: 500, unitType: 'tank', count: 1 },
  { maxCoins: 999, unitType: 'mage', count: 1 },
  { maxCoins: 1499, unitType: 'assassin', count: 2 },
  { maxCoins: 1999, unitType: 'berserker', count: 1 },
  { maxCoins: 2499, unitType: 'paladin', count: 1 },
  { maxCoins: 2999, unitType: 'warlock', count: 1 },
  { maxCoins: 3999, unitType: 'druid', count: 1 },
  { maxCoins: 4999, unitType: 'necromancer', count: 1 },
  { maxCoins: 5999, unitType: 'elementalist', count: 1 },
  { maxCoins: 6999, unitType: 'monk', count: 1 },
  { maxCoins: 7999, unitType: 'cryomancer', count: 1 },
  { maxCoins: Infinity, unitType: 'engineer', count: 1 },
]);

export function resolveGiftReward({ giftId, coins }) {
  const exact = giftId == null ? null : GIFT_ID_REWARDS[String(giftId)];
  if (exact) return { ...exact, source: 'giftId' };
  const value = Math.max(0, Number(coins) || 0);
  if (value <= 0) return null;
  const tier = GIFT_COIN_TIERS.find((item) => value <= item.maxCoins);
  return tier ? { unitType: tier.unitType, count: tier.count, source: 'coinFallback' } : null;
}
