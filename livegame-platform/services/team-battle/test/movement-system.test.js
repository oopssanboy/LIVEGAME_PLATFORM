import test from 'node:test';
import assert from 'node:assert/strict';
import { moveUnits, getEngagementRange } from '../src/engine/movement-system.js';

function makeUnit(id, team, unitType, x, lane = 0, extra = {}) {
  const ranged = ['archer', 'mage', 'warlock', 'druid', 'necromancer', 'elementalist', 'monk', 'cryomancer', 'engineer'].includes(unitType);
  const stats = {
    basic: { role: 'frontline', speed: 120, range: 58 },
    tank: { role: 'heavy', speed: 58, range: 68 },
    archer: { role: 'ranged', speed: 90, range: 280, preferredRangeRatio: 0.82 },
    mage: { role: 'caster', speed: 64, range: 260, preferredRangeRatio: 0.84 },
    assassin: { role: 'assassin', speed: 158, range: 54 },
    warlock: { role: 'chain-caster', speed: 72, range: 245, preferredRangeRatio: 0.86 },
  }[unitType];
  return {
    id, team, unitType, x, lane, hp: 100, maxHp: 100,
    damage: 20, attackIntervalMs: 1000,
    formationLane: lane, direction: team === 'blue' ? 1 : -1,
    ...stats, ...extra,
  };
}

const WORLD = { minX: 0, maxX: 1600, minLane: -1, maxLane: 1 };

test('melee units do not chase enemies outside their local engagement radius', () => {
  const basic = makeUnit('blue-basic', 'blue', 'basic', 150, 0);
  const farEnemy = makeUnit('red-far', 'red', 'basic', 1050, 0);
  const units = new Map([[basic.id, basic], [farEnemy.id, farEnemy]]);

  const targets = moveUnits(units, 0.05, WORLD);

  assert.equal(targets.has(basic.id), false);
  assert.equal(basic.targetId, null);
  assert.ok(basic.x > 150, 'unit should advance with its formation, not chase a remote target');
  assert.ok(basic.x - 150 < basic.speed * 0.05);
});

test('ranged units hold a firing distance instead of running into melee range', () => {
  const archer = makeUnit('blue-archer', 'blue', 'archer', 500, 0);
  const enemy = makeUnit('red-front', 'red', 'basic', 710, 0);
  const units = new Map([[archer.id, archer], [enemy.id, enemy]]);

  const targets = moveUnits(units, 0.05, WORLD);

  assert.equal(targets.get(archer.id), enemy);
  assert.equal(archer.x, 500, '210 world units is already inside the archer hold band');
});

test('ranged units retreat when an enemy breaches their minimum spacing', () => {
  const archer = makeUnit('blue-archer-close', 'blue', 'archer', 500, 0);
  const enemy = makeUnit('red-front-close', 'red', 'basic', 610, 0);
  const units = new Map([[archer.id, archer], [enemy.id, enemy]]);

  moveUnits(units, 0.05, WORLD);

  assert.ok(archer.x < 500, 'blue archer should move away from an enemy that is too close');
  assert.ok(archer.x > 490, 'retreat should be a short reposition, not a map-wide escape');
});

test('mages do not abandon their spell range to chase a nearby frontline target', () => {
  const mage = makeUnit('blue-mage', 'blue', 'mage', 500, 0);
  const enemy = makeUnit('red-front', 'red', 'basic', 715, 0);
  const units = new Map([[mage.id, mage], [enemy.id, enemy]]);

  moveUnits(units, 0.05, WORLD);

  assert.equal(mage.x, 500);
  assert.equal(mage.targetId, enemy.id);
});

test('a target lock prevents unnecessary switching between equally close enemies', () => {
  const basic = makeUnit('blue-basic', 'blue', 'basic', 500, 0, { targetId: 'red-locked', targetLockMs: 400 });
  const locked = makeUnit('red-locked', 'red', 'basic', 760, 0);
  const alternative = makeUnit('red-alternative', 'red', 'basic', 510, 0.2);
  const units = new Map([[basic.id, basic], [locked.id, locked], [alternative.id, alternative]]);

  const targets = moveUnits(units, 0.05, WORLD);

  assert.equal(targets.get(basic.id), locked);
});

test('target assignment spreads a large frontline across multiple nearby enemies', () => {
  const units = new Map();
  for (let index = 0; index < 8; index += 1) {
    const ally = makeUnit(`blue-${index}`, 'blue', 'basic', 500 + (index % 2) * 8, (index % 3) * 0.03);
    units.set(ally.id, ally);
  }
  const enemyA = makeUnit('red-a', 'red', 'basic', 770, -0.1);
  const enemyB = makeUnit('red-b', 'red', 'basic', 735, 0.40);
  const enemyC = makeUnit('red-c', 'red', 'basic', 740, -0.40);
  units.set(enemyA.id, enemyA); units.set(enemyB.id, enemyB); units.set(enemyC.id, enemyC);

  const targets = moveUnits(units, 0.05, WORLD);
  const assigned = [...targets.entries()].filter(([id]) => id.startsWith('blue-')).map(([, target]) => target.id);
  assert.ok(new Set(assigned).size >= 2, `expected at least two target groups, got ${assigned.join(', ')}`);
});

test('engagement radius is local and ranged units receive enough room to acquire targets', () => {
  const basic = makeUnit('basic', 'blue', 'basic', 100);
  const archer = makeUnit('archer', 'blue', 'archer', 100);
  assert.ok(getEngagementRange(basic) <= 390);
  assert.ok(getEngagementRange(archer) > basic.range + 100);
  assert.ok(getEngagementRange(archer) < 500);
});
