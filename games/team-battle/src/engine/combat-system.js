export function calculateComebackMultiplier(team, bases, config) {
  const own = bases[team].hp / bases[team].maxHp;
  const enemy = bases[team === 'blue' ? 'red' : 'blue'].hp / bases[team === 'blue' ? 'red' : 'blue'].maxHp;
  const gap = enemy - own;
  const rule = config.comeback.find((item) => gap >= item.minHpGap);
  return rule?.multiplier ?? 1;
}

export function calculateDamage(rawDamage, target, bases, config) {
  let damage = Math.max(0, Number(rawDamage) || 0);
  if (target.kind === 'unit' && target.damageTakenMultiplier) {
    damage *= target.damageTakenMultiplier;
  }
  if (target.kind === 'base') {
    damage *= 1 - config.base.armor;
  }
  return Math.max(0, damage);
}

export function applyDamage(target, rawDamage, bases, config) {
  const damage = calculateDamage(rawDamage, target, bases, config);
  target.hp = Math.max(0, target.hp - damage);
  return damage;
}

/**
 * Estimate team strength from the army currently on the field. The square-root
 * weighting makes durable classes valuable without allowing one Tank to count
 * as dozens of Basic units. Utility classes receive a small role premium.
 */
const COMBAT_ROLE_WEIGHT = Object.freeze({
    frontline: 1,
    ranged: 1.08,
    heavy: 1.08,
    bruiser: 1.06,
    caster: 1.10,
    assassin: 1.08,
    berserker: 1.06,
    support: 1.10,
    'chain-caster': 1.08,
    'nature-support': 1.12,
    'soul-drain': 1.08,
    'fire-caster': 1.10,
    'battle-medic': 1.12,
    'ice-controller': 1.10,
    'siege-artificer': 1.06,
});

export function getTeamCombatPower(units, team) {
  let power = 0;
  for (const unit of units.values()) {
    if (unit.hp <= 0 || unit.team !== team) continue;
    // damageTakenMultiplier is the fraction of incoming damage received.
    // A Tank taking 50% damage therefore has roughly double its nominal EHP.
    const damageTakenMultiplier = Math.max(0.1, Math.min(2, Number(unit.damageTakenMultiplier) || 1));
    const effectiveHp = Math.max(1, unit.maxHp / damageTakenMultiplier);
    const dps = Math.max(1, unit.damage * 1000 / Math.max(500, unit.attackIntervalMs || 1000));
    const durabilityFactor = Math.sqrt(effectiveHp / 100);
    const damageFactor = Math.sqrt(dps / 18);
    power += durabilityFactor * damageFactor * (COMBAT_ROLE_WEIGHT[unit.role] ?? 1);
  }
  return power;
}

/**
 * Small, bounded underdog modifiers. A team with no opposing army receives no
 * artificial handicap. Gift-spend correction is applied only when the coin
 * difference is meaningful, and the total damage modifier remains capped.
 */
export function calculateTeamBalanceMultiplier(team, units, giftCoinsByTeam = { blue: 0, red: 0 }, config = {}) {
  const balance = config.balance ?? {};
  const opponent = team === 'blue' ? 'red' : 'blue';
  const ownPower = getTeamCombatPower(units, team);
  const enemyPower = getTeamCombatPower(units, opponent);
  let unitMultiplier = 1;

  if (ownPower > 0 && enemyPower > 0) {
    const powerGap = Math.abs(ownPower - enemyPower) / Math.max(ownPower, enemyPower);
    const activeCounts = { blue: 0, red: 0 };
    for (const unit of units.values()) {
      if (unit.hp > 0 && activeCounts[unit.team] !== undefined) activeCounts[unit.team] += 1;
    }
    const countDifference = Math.abs(activeCounts.blue - activeCounts.red);
    const minimumDifference = Math.max(1, balance.minUnitDifference ?? 3);
    if (powerGap >= 0.18 && countDifference >= minimumDifference) {
      const ratio = enemyPower / ownPower;
      const exponent = Math.max(0, balance.unitPowerExponent ?? 0.14);
      unitMultiplier = clamp(Math.pow(ratio, exponent), balance.minUnitMultiplier ?? 0.94, balance.maxUnitMultiplier ?? 1.08);
    }
  }

  const ownCoins = Math.max(0, Number(giftCoinsByTeam?.[team]) || 0);
  const enemyCoins = Math.max(0, Number(giftCoinsByTeam?.[opponent]) || 0);
  const coinThreshold = Math.max(1, balance.giftCoinThreshold ?? 500);
  let giftMultiplier = 1;
  const coinGap = Math.abs(ownCoins - enemyCoins);
  if (coinGap >= coinThreshold) {
    const ratio = (enemyCoins + coinThreshold) / (ownCoins + coinThreshold);
    const exponent = Math.max(0, balance.giftCoinExponent ?? 0.08);
    giftMultiplier = clamp(Math.pow(ratio, exponent), balance.minGiftMultiplier ?? 0.96, balance.maxGiftMultiplier ?? 1.06);
  }

  return clamp(
    unitMultiplier * giftMultiplier,
    balance.minCombinedMultiplier ?? 0.92,
    balance.maxCombinedMultiplier ?? 1.12,
  );
}

function clamp(value, min, max) {
  return Math.max(min, Math.min(max, value));
}
