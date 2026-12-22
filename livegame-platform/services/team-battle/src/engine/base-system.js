export function createBase(team, config) {
  return { team, hp: config.base.maxHp, maxHp: config.base.maxHp, armor: config.base.armor, criticalAnnounced: false };
}

export function regenerateBases(bases, dtSeconds, config, enabled = true) {
  if (!enabled || config.base.regenPerSecond <= 0) return;
  for (const base of Object.values(bases)) {
    base.hp = Math.min(base.maxHp, base.hp + config.base.regenPerSecond * dtSeconds);
  }
}

export function applySuddenDeathDamage(bases, damagePerSecond, dtSeconds) {
  for (const base of Object.values(bases)) {
    base.hp = Math.max(0, base.hp - damagePerSecond * dtSeconds);
  }
}

export function resolveBaseWinner(bases) {
  if (bases.blue.hp <= 0 && bases.red.hp <= 0) return 'draw';
  if (bases.blue.hp <= 0) return 'red';
  if (bases.red.hp <= 0) return 'blue';
  if (bases.blue.hp > bases.red.hp) return 'blue';
  if (bases.red.hp > bases.blue.hp) return 'red';
  return 'draw';
}
