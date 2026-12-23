export const GAME_CONFIG = Object.freeze({
  phaseSeconds: {
    WAITING: 20,
    BATTLE: 180,
    SUDDEN_DEATH: 60,
    RESULT: 10,
  },
  tickRate: 20,
  stateRate: 20,
  world: { minX: 0, maxX: 1600, minLane: -1, maxLane: 1 },
  base: {
    maxHp: 3000,
    armor: 0.1,
    regenPerSecond: 2,
    suddenDeathDamagePerSecond: 10,
    criticalThreshold: 0.25,
  },
  caps: {
    maxUnitsPerTeam: 150,
    maxUnitsTotal: 300,
    maxUnitsPerGift: 20,
    maxQueuedPerTeam: 500,
    maxSpawnPerTick: 8,
    maxFreeAlivePerTeam: 60,
  },
  spawnStreak: {
    resetAfterMs: 10000,
    penaltyStep: 0.05,
    maxPenalty: 0.3,
  },
  balance: {
    // Adaptive correction is intentionally modest: it creates a chance to recover,
    // but never turns a gift deficit into an automatic win.
    minUnitDifference: 3,
    unitPowerExponent: 0.14,
    minUnitMultiplier: 0.94,
    maxUnitMultiplier: 1.08,
    giftCoinThreshold: 500,
    giftCoinExponent: 0.08,
    minGiftMultiplier: 0.96,
    maxGiftMultiplier: 1.06,
    minCombinedMultiplier: 0.92,
    maxCombinedMultiplier: 1.12,
  },
  comeback: [
    { minHpGap: 0.15, multiplier: 1.15 },
    { minHpGap: 0.10, multiplier: 1.10 },
    { minHpGap: 0.05, multiplier: 1.05 },
  ],
  nameLabel: { maxVisible: 10, maxCharacters: 12, durationMs: 4000 },
  joinNotice: { groupWindowMs: 2000 },
  series: { streakDisplayFrom: 2 },
  snapshotIntervalMs: 5000,
  resultRetryIntervalMs: 30000,
  // The plan does not specify a battle duration or exact combat stats.
  // These values are starting points and should be balanced with simulator runs.
});
