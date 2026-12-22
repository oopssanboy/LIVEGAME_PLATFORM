import { randomUUID } from 'node:crypto';
import { UNIT_CONFIG } from '../config/units.js';

export function countAlive(units, team, source = null) {
  let count = 0;
  for (const unit of units.values()) {
    if (unit.hp > 0 && unit.team === team && (!source || unit.source === source)) count += 1;
  }
  return count;
}

export function createUnit({ team, unitType, source, viewer, giftName, now, multiplier = 1, config, formationIndex = 0 }) {
  const base = UNIT_CONFIG[unitType];
  if (!base) throw new Error(`Unknown unit type: ${unitType}`);
  const direction = team === 'blue' ? 1 : -1;
  const lanePattern = base.role === 'ranged' || ['caster', 'chain-caster', 'nature-support', 'soul-drain', 'fire-caster', 'battle-medic', 'ice-controller', 'siege-artificer'].includes(base.role)
    ? [-0.70, -0.48, -0.26, 0.26, 0.48, 0.70]
    : base.role === 'assassin'
      ? [-0.82, 0.82, -0.58, 0.58, -0.34, 0.34]
      : [-0.34, -0.17, 0, 0.17, 0.34];
  const slot = Math.max(0, formationIndex);
  const lane = lanePattern[slot % lanePattern.length];
  const row = Math.floor(slot / lanePattern.length);
  const baseX = team === 'blue' ? config.world.minX + 70 : config.world.maxX - 70;
  const x = Math.max(config.world.minX + 24, Math.min(config.world.maxX - 24, baseX + direction * row * 26));
  return {
    id: randomUUID(), kind: 'unit', team, unitType, source,
    x, lane, direction, formationLane: lane, formationRow: row,
    hp: Math.max(1, base.hp * multiplier),
    maxHp: Math.max(1, base.hp * multiplier),
    damage: base.damage * multiplier,
    speed: base.speed,
    range: base.range,
    attackIntervalMs: base.attackIntervalMs,
    attackCooldownMs: 0,
    damageTakenMultiplier: base.damageTakenMultiplier ?? 1,
    role: base.role ?? 'frontline',
    projectile: base.projectile ?? null,
    splashRadius: base.splashRadius ?? 0,
    splashDamageMultiplier: base.splashDamageMultiplier ?? 0,
    cleaveRadius: base.cleaveRadius ?? 0,
    cleaveDamageMultiplier: base.cleaveDamageMultiplier ?? 0,
    specialEvery: base.specialEvery ?? 0,
    specialCounter: 0,
    specialDamageMultiplier: base.specialDamageMultiplier ?? 1,
    dashDistance: base.dashDistance ?? 0,
    rageThreshold: base.rageThreshold ?? 0,
    rageDamageMultiplier: base.rageDamageMultiplier ?? 1,
    rageSpeedMultiplier: base.rageSpeedMultiplier ?? 1,
    healRadius: base.healRadius ?? 0,
    healAmount: base.healAmount ?? 0,
    healIntervalMs: base.healIntervalMs ?? 0,
    healCooldownMs: 0,
    chainRange: base.chainRange ?? 0,
    chainTargets: base.chainTargets ?? 0,
    chainDamageMultiplier: base.chainDamageMultiplier ?? 0,
    lifesteal: base.lifesteal ?? 0,
    burnDurationMs: base.burnDurationMs ?? 0,
    burnDamagePerSecond: base.burnDamagePerSecond ?? 0,
    slowDurationMs: base.slowDurationMs ?? 0,
    slowMultiplier: base.slowMultiplier ?? 1,
    preferredRangeRatio: base.preferredRangeRatio ?? 0.78,
    dodgeChance: base.dodgeChance ?? 0.12,
    dodgeCooldownDurationMs: base.dodgeCooldownMs ?? 2200,
    dodgeCooldownMs: 0,
    dodgingMs: 0,
    slowedMs: 0,
    burningMs: 0,
    burningAccumulatorMs: 0,
    burningOwnerId: null,
    ownerId: viewer?.viewerId ?? null,
    ownerName: source === 'gift' ? viewer?.displayName ?? '' : '',
    giftName: source === 'gift' ? giftName ?? '' : '',
    labelExpiresAt: source === 'gift' ? now + config.nameLabel.durationMs : 0,
    createdAt: now,
  };
}

export function processSpawnQueue({ giftQueue, freeQueue, units, config, now, getSpawnMultiplier, onSpawn }) {
  const spawned = [];
  let remaining = config.caps.maxSpawnPerTick;

  // Count alive units once per tick. The old implementation rescanned the
  // complete Map for every queued spawn, multiplying work during gift bursts.
  const aliveByTeam = { blue: 0, red: 0 };
  const freeAliveByTeam = { blue: 0, red: 0 };
  let aliveTotal = 0;
  for (const unit of units.values()) {
    if (unit.hp <= 0) continue;
    aliveTotal += 1;
    aliveByTeam[unit.team] += 1;
    if (unit.source === 'free') freeAliveByTeam[unit.team] += 1;
  }

  while (remaining > 0 && (freeQueue.length || giftQueue.length)) {
    const freeHead = freeQueue[0];
    const freeCanSpawn = Boolean(freeHead)
      && aliveByTeam[freeHead.team] < config.caps.maxUnitsPerTeam
      && freeAliveByTeam[freeHead.team] < config.caps.maxFreeAlivePerTeam;
    const queue = freeCanSpawn ? freeQueue : giftQueue;
    if (!queue.length) break;

    const job = queue[0];
    if (aliveByTeam[job.team] >= config.caps.maxUnitsPerTeam || aliveTotal >= config.caps.maxUnitsTotal) break;

    const multiplier = job.source === 'gift' ? getSpawnMultiplier(job.team, job.unitType, now) : 1;
    const unit = createUnit({ ...job, now, multiplier, config, formationIndex: aliveByTeam[job.team] });
    units.set(unit.id, unit);
    spawned.push(unit);
    onSpawn?.(unit);

    aliveByTeam[job.team] += 1;
    aliveTotal += 1;
    if (job.source === 'free') freeAliveByTeam[job.team] += 1;
    job.remaining -= 1;
    remaining -= 1;
    if (job.remaining <= 0) queue.shift();
  }
  return spawned;
}
