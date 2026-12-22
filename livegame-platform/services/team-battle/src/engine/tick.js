import { applyDamage, calculateComebackMultiplier, calculateTeamBalanceMultiplier } from './combat-system.js';
import { regenerateBases } from './base-system.js';
import { findNearestEnemy, getUnitDistance, moveUnits } from './movement-system.js';

function publicTarget(unit) {
  return { id: unit.id, type: 'unit', team: unit.team, unitType: unit.unitType, x: unit.x, lane: unit.lane };
}

function publicAttacker(unit) {
  return { id: unit.id, team: unit.team, unitType: unit.unitType, x: unit.x, lane: unit.lane, direction: unit.direction };
}

function markDead(unit, dead, deadIds) {
  if (unit.hp <= 0 && !deadIds.has(unit.id)) {
    deadIds.add(unit.id);
    dead.push(unit);
  }
}

function findSplashTargets(attacker, primary, units, radius, excludedIds = new Set()) {
  if (!radius) return [];
  const nearby = [];
  for (const candidate of units.values()) {
    if (candidate.hp <= 0 || candidate.team === attacker.team || candidate.id === primary.id || excludedIds.has(candidate.id)) continue;
    const distance = getUnitDistance(primary, candidate);
    if (distance <= radius) nearby.push({ unit: candidate, distance });
  }
  nearby.sort((a, b) => a.distance - b.distance);
  return nearby.map((item) => item.unit);
}

function findSupportTarget(supporter, units) {
  let target = null;
  let targetRatio = 1;
  for (const candidate of units.values()) {
    if (candidate.hp <= 0 || candidate.team !== supporter.team || candidate.id === supporter.id) continue;
    if (candidate.hp >= candidate.maxHp) continue;
    if (getUnitDistance(supporter, candidate) > supporter.healRadius) continue;
    const ratio = candidate.hp / Math.max(1, candidate.maxHp);
    if (ratio < targetRatio) { target = candidate; targetRatio = ratio; }
  }
  return target;
}

function findWarlockChainTargets(attacker, primary, units, excludedIds) {
  const chain = [];
  let previous = primary;
  const maxTargets = Math.max(0, Number(attacker.chainTargets) || 0);
  for (let index = 0; index < maxTargets; index += 1) {
    let closest = null;
    let closestDistance = Infinity;
    for (const candidate of units.values()) {
      if (candidate.hp <= 0 || candidate.team === attacker.team || excludedIds.has(candidate.id)) continue;
      const distance = getUnitDistance(previous, candidate);
      if (distance <= attacker.chainRange && distance < closestDistance) {
        closest = candidate;
        closestDistance = distance;
      }
    }
    if (!closest) break;
    chain.push(closest);
    excludedIds.add(closest.id);
    previous = closest;
  }
  return chain;
}

function applyBurning(unit, dtMs, dead, deadIds, damageByOwner, combatEvents, now) {
  if (!(unit.burningMs > 0)) return;
  unit.burningMs = Math.max(0, unit.burningMs - dtMs);
  unit.burningAccumulatorMs = (unit.burningAccumulatorMs ?? 0) + dtMs;
  while (unit.burningAccumulatorMs >= 500 && unit.hp > 0) {
    unit.burningAccumulatorMs -= 500;
    const damage = applyDamage(unit, (unit.burnDamagePerSecond ?? 0) * 0.5, {}, {});
    if (unit.burningOwnerId && damage > 0) damageByOwner.push({ viewerId: unit.burningOwnerId, damage });
    combatEvents.push({ type: 'burn_tick', target: publicTarget(unit), damage, at: now });
    markDead(unit, dead, deadIds);
  }
  if (unit.burningMs <= 0) {
    unit.burningOwnerId = null;
    unit.burnDamagePerSecond = 0;
  }
}

function tryDodge(unit, attacker, impactPoint, now, config, random, dodgeEvents) {
  if (!unit || unit.hp <= 0 || (unit.rootedMs ?? 0) > 0 || (unit.dodgeCooldownMs ?? 0) > 0) return false;
  // Defensive AI reacts more reliably when a low-health unit is threatened
  // by a telegraphed projectile or an area skill, but cooldown prevents spam.
  let chance = Math.max(0, Math.min(0.68, Number(unit.dodgeChance) || 0));
  const hpRatio = unit.hp / Math.max(1, unit.maxHp);
  if (hpRatio <= 0.35) chance += 0.12;
  if ((attacker.splashRadius ?? 0) > 0 || (attacker.cleaveRadius ?? 0) > 0) chance += 0.08;
  if ((attacker.damage ?? 0) >= unit.hp * 0.35) chance += 0.06;
  chance = Math.min(0.82, chance);
  if (chance <= 0 || random() >= chance) return false;

  const laneAway = Math.sign(unit.lane - impactPoint.lane) || (unit.team === 'blue' ? 1 : -1);
  const xAway = Math.sign(unit.x - impactPoint.x) || (unit.team === 'blue' ? -1 : 1);
  const laneStep = Math.max(0.28, Math.min(0.68, Number(unit.dodgeLaneStep) || 0.48));
  const xStep = Math.max(12, Math.min(34, Number(unit.dodgeDistance) || 22));
  unit.lane = Math.max(config.world.minLane, Math.min(config.world.maxLane, unit.lane + laneAway * laneStep));
  unit.x = Math.max(config.world.minX + 24, Math.min(config.world.maxX - 24, unit.x + xAway * xStep));
  unit.direction = xAway;
  unit.dodgeCooldownMs = unit.dodgeCooldownDurationMs || 2000;
  unit.dodgingMs = 360;
  dodgeEvents.push({
    type: 'unit_dodged',
    attacker: publicAttacker(attacker),
    target: publicTarget(unit),
    at: now,
  });
  return true;
}

export function updateCombat({
  units, bases, dtSeconds, now, config, allowRegen = true,
  onUnitDied, onBaseHit, giftCoinsByTeam = { blue: 0, red: 0 }, random = () => 1,
}) {
  const dead = [];
  const deadIds = new Set();
  const damageByOwner = [];
  const combatEvents = [];
  const dtMs = dtSeconds * 1000;
  regenerateBases(bases, dtSeconds, config, allowRegen);

  // Compute bounded underdog modifiers once per tick, not once per unit.
  const balanceMultipliers = {
    blue: calculateTeamBalanceMultiplier('blue', units, giftCoinsByTeam, config),
    red: calculateTeamBalanceMultiplier('red', units, giftCoinsByTeam, config),
  };

  // Status effects and defensive cooldowns tick before movement.
  for (const unit of units.values()) {
    if (unit.hp <= 0) continue;
    unit.rootedMs = Math.max(0, (unit.rootedMs ?? 0) - dtMs);
    unit.slowedMs = Math.max(0, (unit.slowedMs ?? 0) - dtMs);
    unit.dodgeCooldownMs = Math.max(0, (unit.dodgeCooldownMs ?? 0) - dtMs);
    unit.dodgingMs = Math.max(0, (unit.dodgingMs ?? 0) - dtMs);
    applyBurning(unit, dtMs, dead, deadIds, damageByOwner, combatEvents, now);
  }

  const targetByUnit = moveUnits(units, dtSeconds, config.world);

  for (const unit of units.values()) {
    if (unit.hp <= 0 || deadIds.has(unit.id)) continue;
    unit.attackCooldownMs = Math.max(0, unit.attackCooldownMs - dtMs);
    unit.healCooldownMs = Math.max(0, (unit.healCooldownMs ?? 0) - dtMs);

    // Support roles heal the most injured nearby ally before spending an attack.
    if ((unit.unitType === 'paladin' || unit.unitType === 'druid' || unit.unitType === 'monk') && unit.healCooldownMs <= 0) {
      const ally = findSupportTarget(unit, units);
      if (ally) {
        const healed = Math.min(ally.maxHp - ally.hp, unit.healAmount);
        if (healed > 0) {
          ally.hp += healed;
          unit.healCooldownMs = unit.healIntervalMs;
          combatEvents.push({
            type: unit.unitType === 'druid' ? 'druid_bloom' : unit.unitType === 'monk' ? 'monk_mend' : 'paladin_heal',
            attacker: publicAttacker(unit), target: publicTarget(ally), healed, at: now,
          });
        }
      }
    }

    if (unit.attackCooldownMs > 0) continue;

    const enemyTeam = unit.team === 'blue' ? 'red' : 'blue';
    let target = targetByUnit.get(unit.id);
    if (!target || target.hp <= 0) target = findNearestEnemy(unit, units.values()).target;
    const comeback = calculateComebackMultiplier(unit.team, bases, config);
    const teamBalance = balanceMultipliers[unit.team] ?? 1;
    const effectiveDamageMultiplier = Math.min(1.32, comeback * teamBalance);

    if (target && target.hp > 0) {
      if (getUnitDistance(unit, target) > unit.range) continue;

      let damageMultiplier = 1;
      let eventType = unit.unitType === 'mage' ? 'magic_cast' : unit.unitType === 'monk' ? 'monk_bolt' : unit.unitType === 'cryomancer' ? 'ice_lance' : unit.unitType === 'engineer' ? 'siege_bomb' : 'unit_attack';
      if (unit.unitType === 'assassin') {
        unit.specialCounter = (unit.specialCounter ?? 0) + 1;
        if (unit.specialEvery > 0 && unit.specialCounter % unit.specialEvery === 0) {
          damageMultiplier = unit.specialDamageMultiplier;
          eventType = 'assassin_dash';
          const dx = target.x - unit.x;
          if (Math.abs(dx) > 1) unit.x += Math.sign(dx) * Math.min(unit.dashDistance, Math.abs(dx) * 0.45);
        }
      } else if (unit.unitType === 'berserker' && unit.hp / Math.max(1, unit.maxHp) <= unit.rageThreshold) {
        damageMultiplier = unit.rageDamageMultiplier;
        eventType = 'berserker_rage';
      } else if (unit.unitType === 'paladin') eventType = 'paladin_strike';
      else if (unit.unitType === 'druid') eventType = 'druid_thorns';
      else if (unit.unitType === 'necromancer') eventType = 'necromancer_drain';
      else if (unit.unitType === 'elementalist') eventType = 'fireball_explosion';
      else if (unit.unitType === 'cryomancer') eventType = 'ice_lance';
      else if (unit.unitType === 'engineer') eventType = 'siege_bomb';
      else if (unit.unitType === 'monk') eventType = 'monk_bolt';

      unit.attackCooldownMs = unit.attackIntervalMs;
      const impactPoint = { id: target.id, x: target.x, lane: target.lane };
      const hasAreaSkill = unit.splashRadius > 0 || unit.cleaveRadius > 0;
      const canDodgePrimary = Boolean(unit.projectile || hasAreaSkill || unit.chainRange > 0);
      const dodgeEvents = [];
      const primaryDodged = canDodgePrimary
        ? tryDodge(target, unit, impactPoint, now, config, random, dodgeEvents)
        : false;

      const primaryDamage = primaryDodged
        ? 0
        : applyDamage(target, unit.damage * damageMultiplier * effectiveDamageMultiplier, bases, config);
      if (!primaryDodged && unit.unitType === 'druid') target.rootedMs = Math.max(target.rootedMs ?? 0, 650);
      if (!primaryDodged && unit.unitType === 'cryomancer') {
        target.slowedMs = Math.max(target.slowedMs ?? 0, unit.slowDurationMs);
        target.slowMultiplier = unit.slowMultiplier;
      }
      markDead(target, dead, deadIds);
      const splashTargets = [];

      if (unit.splashRadius > 0 && ['mage', 'elementalist', 'druid', 'cryomancer', 'engineer'].includes(unit.unitType)) {
        const candidates = findSplashTargets(unit, impactPoint, units, unit.splashRadius, new Set([target.id])).slice(0, unit.unitType === 'druid' || unit.unitType === 'cryomancer' ? 3 : 4);
        for (const secondary of candidates) {
          const dodged = tryDodge(secondary, unit, impactPoint, now, config, random, dodgeEvents);
          if (dodged) continue;
          const damage = applyDamage(secondary, unit.damage * effectiveDamageMultiplier * unit.splashDamageMultiplier, bases, config);
          splashTargets.push({ ...publicTarget(secondary), damage });
          if (unit.unitType === 'elementalist') {
            secondary.burningMs = Math.max(secondary.burningMs ?? 0, unit.burnDurationMs);
            secondary.burnDamagePerSecond = unit.burnDamagePerSecond;
            secondary.burningOwnerId = unit.ownerId;
          }
          if (unit.unitType === 'druid') secondary.rootedMs = Math.max(secondary.rootedMs ?? 0, 650);
          if (unit.unitType === 'cryomancer') {
            secondary.slowedMs = Math.max(secondary.slowedMs ?? 0, unit.slowDurationMs);
            secondary.slowMultiplier = unit.slowMultiplier;
          }
          markDead(secondary, dead, deadIds);
          if (unit.ownerId && damage > 0) damageByOwner.push({ viewerId: unit.ownerId, damage });
        }
      } else if (unit.unitType === 'knight' && unit.cleaveRadius > 0) {
        const candidates = findSplashTargets(unit, impactPoint, units, unit.cleaveRadius, new Set([target.id])).slice(0, 2);
        for (const secondary of candidates) {
          if (tryDodge(secondary, unit, impactPoint, now, config, random, dodgeEvents)) continue;
          const damage = applyDamage(secondary, unit.damage * effectiveDamageMultiplier * unit.cleaveDamageMultiplier, bases, config);
          splashTargets.push({ ...publicTarget(secondary), damage });
          markDead(secondary, dead, deadIds);
          if (unit.ownerId && damage > 0) damageByOwner.push({ viewerId: unit.ownerId, damage });
        }
        eventType = 'knight_cleave';
      } else if (unit.unitType === 'warlock' && unit.chainRange > 0) {
        const excluded = new Set([target.id]);
        for (const secondary of findWarlockChainTargets(unit, target, units, excluded)) {
          if (tryDodge(secondary, unit, impactPoint, now, config, random, dodgeEvents)) continue;
          const damage = applyDamage(secondary, unit.damage * effectiveDamageMultiplier * unit.chainDamageMultiplier, bases, config);
          splashTargets.push({ ...publicTarget(secondary), damage });
          markDead(secondary, dead, deadIds);
          if (unit.ownerId && damage > 0) damageByOwner.push({ viewerId: unit.ownerId, damage });
        }
        eventType = 'warlock_chain';
      }

      // Apply status effects only when the primary target was actually hit.
      if (!primaryDodged && unit.unitType === 'elementalist') {
        target.burningMs = Math.max(target.burningMs ?? 0, unit.burnDurationMs);
        target.burnDamagePerSecond = unit.burnDamagePerSecond;
        target.burningOwnerId = unit.ownerId;
      }

      // Necromancer heals only from damage that landed.
      let healed = 0;
      if (unit.unitType === 'necromancer') {
        healed = Math.min(unit.maxHp - unit.hp, primaryDamage * unit.lifesteal);
        if (healed > 0) unit.hp += healed;
      }

      combatEvents.push({
        type: eventType,
        attacker: publicAttacker(unit),
        target: publicTarget(target),
        damage: primaryDamage,
        splashTargets,
        dodgedTargets: dodgeEvents.map((item) => item.target),
        healed,
        at: now,
      });
      for (const dodgeEvent of dodgeEvents) combatEvents.push(dodgeEvent);
      if (unit.ownerId && primaryDamage > 0) damageByOwner.push({ viewerId: unit.ownerId, damage: primaryDamage });
      continue;
    }

    const base = bases[enemyTeam];
    const baseDistance = unit.team === 'blue' ? config.world.maxX - unit.x : unit.x - config.world.minX;
    if (baseDistance <= unit.range + 24) {
      const targetBase = { kind: 'base', hp: base.hp };
      const damage = applyDamage(targetBase, unit.damage * effectiveDamageMultiplier, bases, config);
      base.hp = Math.max(0, base.hp - damage);
      unit.attackCooldownMs = unit.attackIntervalMs;
      const hit = {
        type: 'base_hit', attacker: publicAttacker(unit),
        target: { type: 'base', team: enemyTeam, x: enemyTeam === 'red' ? config.world.maxX : config.world.minX, lane: 0 },
        damage, at: now,
      };
      combatEvents.push(hit);
      onBaseHit?.({ team: enemyTeam, damage, unit, event: hit });
      if (unit.ownerId) damageByOwner.push({ viewerId: unit.ownerId, damage });
    }
  }

  for (const unit of dead) {
    units.delete(unit.id);
    onUnitDied?.(unit);
  }
  return { damageByOwner, combatEvents, balanceMultipliers };
}
