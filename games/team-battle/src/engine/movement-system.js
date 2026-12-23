const LANE_DISTANCE_SCALE = 180;
const DEFAULT_LANE_SPEED = 1.15;

const BACKLINE_ROLES = new Set([
  'ranged', 'caster', 'chain-caster', 'nature-support', 'soul-drain',
  'fire-caster', 'battle-medic', 'ice-controller', 'siege-artificer',
]);
const CLUSTER_ATTACKERS = new Set(['mage', 'warlock', 'druid', 'elementalist', 'cryomancer', 'engineer']);
const ASSASSIN_TARGET_ROLES = new Set([
  'ranged', 'caster', 'chain-caster', 'nature-support', 'soul-drain',
  'fire-caster', 'battle-medic', 'ice-controller', 'siege-artificer', 'support',
]);
const PROTECTOR_TYPES = new Set(['tank', 'knight', 'paladin']);
const FRONTLINE_ROLES = new Set(['frontline', 'heavy', 'bruiser', 'berserker', 'assassin']);

function clamp(value, min, max) { return Math.max(min, Math.min(max, value)); }

export function getUnitDistance(first, second) {
  const dx = second.x - first.x;
  const laneDistance = (second.lane - first.lane) * LANE_DISTANCE_SCALE;
  return Math.hypot(dx, laneDistance);
}

function distanceSq(first, second) {
  const dx = second.x - first.x;
  const laneDistance = (second.lane - first.lane) * LANE_DISTANCE_SCALE;
  return dx * dx + laneDistance * laneDistance;
}

/**
 * Units only acquire enemies inside a local engagement bubble. This avoids
 * long cross-map pursuits when an enemy is fighting another squad elsewhere.
 */
export function getEngagementRange(unit) {
  if (unit.unitType === 'assassin') return 430;
  if (BACKLINE_ROLES.has(unit.role)) return clamp(Math.max(330, (unit.range || 180) * 1.24), 330, 470);
  return clamp(Math.max(270, (unit.range || 60) + 210), 270, 390);
}

/** Select the nearest living enemy. Kept for the combat fallback when already in attack range. */
export function findNearestEnemy(unit, candidates) {
  let target = null;
  let distance = Infinity;
  for (const candidate of candidates) {
    if (candidate.hp <= 0 || candidate.team === unit.team || candidate.id === unit.id) continue;
    const current = getUnitDistance(unit, candidate);
    if (current < distance) { distance = current; target = candidate; }
  }
  return { target, distance };
}

function targetScore(unit, candidate, candidateDistanceSq, clusterCounts, assignedCounts) {
  let score = candidateDistanceSq;
  const assigned = assignedCounts.get(candidate.id) ?? 0;

  // Soft focus-fire control: a few units can focus one target, then the AI
  // naturally spreads to another nearby enemy rather than chasing one unit.
  score += Math.min(assigned, 7) * 34_000;

  if (unit.unitType === 'assassin') {
    score *= ASSASSIN_TARGET_ROLES.has(candidate.role) ? 0.34 : 1.42;
  } else if (PROTECTOR_TYPES.has(unit.unitType)) {
    if (FRONTLINE_ROLES.has(candidate.role)) score *= 0.90;
  } else if (BACKLINE_ROLES.has(unit.role)) {
    // Ranged attackers prefer threats they can safely hit from the current line.
    if (candidate.unitType === 'assassin' || candidate.unitType === 'berserker') score *= 0.94;
  }

  if (CLUSTER_ATTACKERS.has(unit.unitType)) {
    score -= Math.min(3, clusterCounts.get(candidate.id) ?? 0) * 11_000;
  }

  const hpRatio = candidate.hp / Math.max(1, candidate.maxHp);
  if (hpRatio <= 0.2) score *= 0.92;
  return Math.max(1, score);
}

function findThreatForProtectedBackline(snapshot, allies, enemies) {
  if (!PROTECTOR_TYPES.has(snapshot.unit.unitType)) return null;

  let protectedUnit = null;
  let protectedDistanceSq = Infinity;
  for (const ally of allies) {
    if (!BACKLINE_ROLES.has(ally.unit.role) || ally.unit.hp <= 0) continue;
    const distance = distanceSq(snapshot, ally);
    if (distance < protectedDistanceSq) { protectedUnit = ally; protectedDistanceSq = distance; }
  }
  if (!protectedUnit) return null;

  let threat = null;
  let threatDistanceSq = Infinity;
  for (const enemy of enemies) {
    if (enemy.unit.hp <= 0) continue;
    const isFlanker = enemy.unit.unitType === 'assassin' || enemy.unit.unitType === 'berserker';
    if (!isFlanker) continue;
    const fromProtected = distanceSq(protectedUnit, enemy);
    const fromProtector = distanceSq(snapshot, enemy);
    // Do not send a protector on a map-wide rescue mission. It intercepts
    // flankers only when both the ally and protector are in the local fight.
    if (fromProtected <= 250 * 250 && fromProtector <= 340 * 340 && fromProtected < threatDistanceSq) {
      threat = enemy;
      threatDistanceSq = fromProtected;
    }
  }
  return threat;
}

function buildEngagementClusters(teamUnits) {
  const counts = new Map();
  for (let index = 0; index < teamUnits.length; index += 1) {
    const current = teamUnits[index];
    let nearby = 0;
    for (let otherIndex = 0; otherIndex < teamUnits.length; otherIndex += 1) {
      if (otherIndex === index) continue;
      if (distanceSq(current, teamUnits[otherIndex]) <= 145 * 145) nearby += 1;
    }
    counts.set(current.id, nearby);
  }
  return counts;
}

function selectLocalTarget(snapshot, enemies, allies, clusterCounts, assignedCounts, dtMs) {
  const unit = snapshot.unit;
  const acquireRange = getEngagementRange(unit);
  const acquireRangeSq = acquireRange * acquireRange;
  const protectorThreat = findThreatForProtectedBackline(snapshot, allies, enemies);
  if (protectorThreat) {
    unit.targetId = protectorThreat.id;
    unit.targetLockMs = 550;
    assignedCounts.set(protectorThreat.id, (assignedCounts.get(protectorThreat.id) ?? 0) + 1);
    return protectorThreat;
  }

  // Retain a target briefly to stop units oscillating between two equally
  // attractive enemies every tick. The lock breaks immediately when the
  // target leaves the local engagement bubble or dies.
  unit.targetLockMs = Math.max(0, (unit.targetLockMs ?? 0) - dtMs);
  const locked = unit.targetId
    ? enemies.find((enemy) => enemy.id === unit.targetId && enemy.unit.hp > 0)
    : null;
  if (locked && unit.targetLockMs > 0 && distanceSq(snapshot, locked) <= acquireRangeSq * 1.18) {
    assignedCounts.set(locked.id, (assignedCounts.get(locked.id) ?? 0) + 1);
    return locked;
  }

  let target = null;
  let bestScore = Infinity;
  for (const candidate of enemies) {
    const rawDistanceSq = distanceSq(snapshot, candidate);
    if (rawDistanceSq > acquireRangeSq) continue;
    const score = targetScore(unit, candidate.unit, rawDistanceSq, clusterCounts, assignedCounts);
    if (score < bestScore) { bestScore = score; target = candidate; }
  }
  if (target) {
    unit.targetId = target.id;
    unit.targetLockMs = 550;
    assignedCounts.set(target.id, (assignedCounts.get(target.id) ?? 0) + 1);
  } else {
    unit.targetId = null;
    unit.targetLockMs = 0;
  }
  return target;
}

function moveOnVector(unit, targetX, targetLane, desiredDistance, maxStep, world, directionFallback) {
  const dx = targetX - unit.x;
  const laneDelta = targetLane - unit.lane;
  const dy = laneDelta * LANE_DISTANCE_SCALE;
  const distance = Math.hypot(dx, dy);
  if (distance < 0.001) return;

  const amount = Math.min(Math.max(0, distance - desiredDistance), maxStep);
  if (amount <= 0) return;
  const xDirection = dx / distance;
  const laneDirection = dy / distance;
  if (Math.abs(dx) > 0.5) unit.direction = Math.sign(dx);
  else if (!unit.direction) unit.direction = directionFallback;
  unit.x = clamp(unit.x + xDirection * amount, world.minX + 24, world.maxX - 24);
  unit.lane = clamp(unit.lane + (laneDirection * amount) / LANE_DISTANCE_SCALE, world.minLane, world.maxLane);
}

function moveBackline(unit, targetSnapshot, distance, effectiveSpeed, dtSeconds, world) {
  const range = Math.max(1, unit.range || 180);
  const preferred = range * clamp(unit.preferredRangeRatio ?? 0.86, 0.78, 0.94);
  const minimum = range * 0.62;
  const dx = targetSnapshot.x - unit.x;
  const laneDelta = targetSnapshot.lane - unit.lane;

  if (distance > preferred + 7) {
    moveOnVector(unit, targetSnapshot.x, targetSnapshot.lane, preferred, effectiveSpeed * dtSeconds, world, unit.team === 'blue' ? 1 : -1);
    return;
  }

  if (distance < minimum && (unit.rootedMs ?? 0) <= 0) {
    // Create space from enemies that have reached the backline. Retreat is
    // deliberately slower than normal movement so ranged units do not kite
    // across the entire map or repeatedly reverse direction.
    const retreatDistance = Math.min(preferred - distance, effectiveSpeed * dtSeconds * 0.68);
    const vectorLength = Math.max(1, Math.hypot(dx, laneDelta * LANE_DISTANCE_SCALE));
    const awayX = -dx / vectorLength;
    const awayLane = -(laneDelta * LANE_DISTANCE_SCALE) / vectorLength;
    unit.x = clamp(unit.x + awayX * retreatDistance, world.minX + 24, world.maxX - 24);
    unit.lane = clamp(unit.lane + (awayLane * retreatDistance) / LANE_DISTANCE_SCALE, world.minLane, world.maxLane);
  }
}

function easeToFormationLane(unit, dtSeconds, world, strength = 0.30) {
  if (!Number.isFinite(unit.formationLane)) return;
  const desired = clamp(unit.formationLane, world.minLane, world.maxLane);
  const delta = desired - unit.lane;
  unit.lane = clamp(unit.lane + clamp(delta, -DEFAULT_LANE_SPEED * dtSeconds * strength, DEFAULT_LANE_SPEED * dtSeconds * strength), world.minLane, world.maxLane);
}

/**
 * Local engagement AI with class-specific spacing and stable formation lanes.
 * Units do not pursue an enemy outside their engagement radius; instead they
 * advance toward the front in formation until the battle reaches them.
 */
export function moveUnits(units, dtSeconds, world) {
  const blue = [];
  const red = [];
  const snapshots = [];
  for (const unit of units.values()) {
    if (unit.hp <= 0) continue;
    const snapshot = { id: unit.id, unit, team: unit.team, x: unit.x, lane: unit.lane, hp: unit.hp };
    snapshots.push(snapshot);
    (unit.team === 'blue' ? blue : red).push(snapshot);
  }

  const clusterCounts = new Map([
    ...buildEngagementClusters(blue),
    ...buildEngagementClusters(red),
  ]);
  const assignedCounts = new Map();
  const targetByUnit = new Map();

  // Melee first: frontliners establish the contact line before ranged units
  // select targets and keep their distance behind it.
  snapshots.sort((a, b) => {
    const aBack = BACKLINE_ROLES.has(a.unit.role) ? 1 : 0;
    const bBack = BACKLINE_ROLES.has(b.unit.role) ? 1 : 0;
    return aBack - bBack;
  });

  for (const snapshot of snapshots) {
    const unit = snapshot.unit;
    const enemies = unit.team === 'blue' ? red : blue;
    const allies = unit.team === 'blue' ? blue : red;
    const targetSnapshot = selectLocalTarget(snapshot, enemies, allies, clusterCounts, assignedCounts, dtSeconds * 1000);

    const rooted = (unit.rootedMs ?? 0) > 0;
    const slowed = (unit.slowedMs ?? 0) > 0;
    const slowMultiplier = slowed ? clamp(unit.slowMultiplier ?? 0.6, 0.2, 1) : 1;
    const lowHp = unit.maxHp > 0 && unit.hp / unit.maxHp <= (unit.rageThreshold || 0);
    const rageSpeed = unit.unitType === 'berserker' && lowHp ? (unit.rageSpeedMultiplier || 1) : 1;
    const effectiveSpeed = unit.speed * rageSpeed * slowMultiplier * (rooted ? 0.12 : 1);

    if (targetSnapshot) {
      const target = targetSnapshot.unit;
      targetByUnit.set(unit.id, target);
      const targetLane = targetSnapshot.lane;
      const lane = Number.isFinite(unit.formationLane) ? unit.formationLane : snapshot.lane;
      const formationBlend = BACKLINE_ROLES.has(unit.role) ? 0.62 : unit.unitType === 'assassin' ? 0.12 : 0.28;
      let desiredLane = clamp(targetLane * (1 - formationBlend) + lane * formationBlend, world.minLane, world.maxLane);
      if (unit.unitType === 'assassin') {
        const flank = Math.sign(lane || (unit.team === 'blue' ? 1 : -1));
        desiredLane = clamp(targetLane + flank * 0.16, world.minLane, world.maxLane);
      }

      const dx = targetSnapshot.x - snapshot.x;
      const laneDistance = (desiredLane - snapshot.lane) * LANE_DISTANCE_SCALE;
      const distance = Math.hypot(dx, laneDistance);
      const isBackline = BACKLINE_ROLES.has(unit.role);
      if (isBackline) {
        moveBackline(unit, { x: targetSnapshot.x, lane: desiredLane }, distance, effectiveSpeed, dtSeconds, world);
      } else {
        const preferredRange = Math.max(12, (unit.range || 60) * 0.70);
        const maxStep = effectiveSpeed * dtSeconds * (unit.unitType === 'assassin' ? 1.0 : 0.92);
        if (distance > preferredRange + 3) {
          moveOnVector(unit, targetSnapshot.x, desiredLane, preferredRange, maxStep, world, unit.team === 'blue' ? 1 : -1);
        } else {
          // Once in melee range, do not keep orbiting a target's exact lane.
          easeToFormationLane(unit, dtSeconds, world, 0.16);
        }
      }
      if (Math.abs(dx) > 0.5) unit.direction = Math.sign(dx);
      continue;
    }

    // No enemy in local range: reform and advance in a disciplined line.
    unit.targetId = null;
    easeToFormationLane(unit, dtSeconds, world, 0.52);
    const direction = unit.team === 'blue' ? 1 : -1;
    unit.direction = direction;
    const advanceSpeed = effectiveSpeed * (BACKLINE_ROLES.has(unit.role) ? 0.68 : 0.82);
    unit.x = clamp(unit.x + direction * advanceSpeed * dtSeconds, world.minX + 24, world.maxX - 24);
  }

  return targetByUnit;
}
