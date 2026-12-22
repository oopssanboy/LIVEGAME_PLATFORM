import test from 'node:test';
import assert from 'node:assert/strict';
import { GAME_CONFIG } from '../src/config/game.js';
import { createUnit, processSpawnQueue } from '../src/engine/spawn-system.js';

function unit(team, source = 'gift', id = `${team}-${source}`) {
  return createUnit({
    team, unitType: 'basic', source,
    viewer: { viewerId: id, displayName: id, team },
    now: Date.now(), config: GAME_CONFIG,
  });
}

test('free unit cap does not discard remaining free units and does not block gift spawns', () => {
  const units = new Map();
  for (let index = 0; index < 59; index += 1) {
    const spawned = unit('blue', 'free', `free-${index}`);
    units.set(spawned.id, spawned);
  }
  const freeQueue = [{ team: 'blue', unitType: 'basic', source: 'free', viewer: { viewerId: 'new', displayName: 'New', team: 'blue' }, remaining: 2 }];
  const giftQueue = [{ team: 'red', unitType: 'archer', source: 'gift', viewer: { viewerId: 'donor', displayName: 'Donor', team: 'red' }, remaining: 1 }];
  const spawned = processSpawnQueue({
    giftQueue, freeQueue, units, config: GAME_CONFIG, now: Date.now(),
    getSpawnMultiplier: () => 1,
  });
  assert.equal(spawned.length, 2);
  assert.equal(freeQueue[0].remaining, 1);
  assert.equal(giftQueue.length, 0);
});

test('spawn system enforces 150 live units per team and 300 overall', () => {
  const units = new Map();
  for (let index = 0; index < 150; index += 1) {
    const spawned = unit('blue', 'gift', `blue-${index}`);
    units.set(spawned.id, spawned);
  }
  for (let index = 0; index < 149; index += 1) {
    const spawned = unit('red', 'gift', `red-${index}`);
    units.set(spawned.id, spawned);
  }
  const giftQueue = [{ team: 'red', unitType: 'basic', source: 'gift', viewer: { viewerId: 'last', displayName: 'Last', team: 'red' }, remaining: 2 }];
  const first = processSpawnQueue({ giftQueue, freeQueue: [], units, config: GAME_CONFIG, now: Date.now(), getSpawnMultiplier: () => 1 });
  assert.equal(first.length, 1);
  assert.equal(units.size, 300);
  const second = processSpawnQueue({ giftQueue, freeQueue: [], units, config: GAME_CONFIG, now: Date.now(), getSpawnMultiplier: () => 1 });
  assert.equal(second.length, 0);
  assert.equal(giftQueue[0].remaining, 1);
});


test('spawned Mage and Knight units expose their server-authoritative combat roles', () => {
  const mage = createUnit({
    team: 'blue', unitType: 'mage', source: 'gift',
    viewer: { viewerId: 'mage-role', displayName: 'Mage' }, now: 1, config: GAME_CONFIG,
  });
  const knight = createUnit({
    team: 'red', unitType: 'knight', source: 'gift',
    viewer: { viewerId: 'knight-role', displayName: 'Knight' }, now: 1, config: GAME_CONFIG,
  });
  assert.equal(mage.role, 'caster');
  assert.equal(mage.projectile, 'arcane');
  assert.ok(mage.splashRadius > 0);
  assert.equal(knight.role, 'bruiser');
  assert.ok(knight.cleaveRadius > 0);
});


test('new support and elemental classes receive complete combat skill data', () => {
  const druid = createUnit({ team: 'blue', unitType: 'druid', source: 'gift', viewer: { viewerId: 'd', displayName: 'Druid' }, now: 1, config: GAME_CONFIG });
  const necromancer = createUnit({ team: 'red', unitType: 'necromancer', source: 'gift', viewer: { viewerId: 'n', displayName: 'Necro' }, now: 1, config: GAME_CONFIG });
  const elementalist = createUnit({ team: 'red', unitType: 'elementalist', source: 'gift', viewer: { viewerId: 'e', displayName: 'Fire' }, now: 1, config: GAME_CONFIG });
  assert.equal(druid.healRadius > 0, true);
  assert.equal(druid.splashRadius > 0, true);
  assert.equal(necromancer.lifesteal, 0.34);
  assert.equal(elementalist.burnDurationMs, 1800);
  assert.equal(elementalist.burnDamagePerSecond, 9);
});


test('new Monk, Cryomancer and Engineer units expose their server-side skills', () => {
  const monk = createUnit({ team: 'blue', unitType: 'monk', source: 'gift', viewer: { viewerId: 'm', displayName: 'Monk' }, now: 1, config: GAME_CONFIG });
  const cryomancer = createUnit({ team: 'red', unitType: 'cryomancer', source: 'gift', viewer: { viewerId: 'c', displayName: 'Ice' }, now: 1, config: GAME_CONFIG });
  const engineer = createUnit({ team: 'red', unitType: 'engineer', source: 'gift', viewer: { viewerId: 'e', displayName: 'Gear' }, now: 1, config: GAME_CONFIG });
  assert.ok(monk.healRadius > 0 && monk.healAmount > 0);
  assert.equal(cryomancer.projectile, 'ice');
  assert.ok(cryomancer.slowDurationMs > 0 && cryomancer.slowMultiplier < 1);
  assert.equal(engineer.projectile, 'bomb');
  assert.ok(engineer.splashRadius > 0);
});

test('newly spawned units use stable class-aware formation lanes and staggered rows', () => {
  const units = new Map();
  const freeQueue = [];
  const giftQueue = Array.from({ length: 12 }, (_, index) => ({
    team: 'blue', unitType: index % 2 ? 'archer' : 'basic', source: 'gift',
    viewer: { viewerId: `formation-${index}`, displayName: `Viewer ${index}`, team: 'blue' }, remaining: 1,
  }));
  processSpawnQueue({
    giftQueue, freeQueue, units, config: { ...GAME_CONFIG, caps: { ...GAME_CONFIG.caps, maxSpawnPerTick: 12 } },
    now: Date.now(), getSpawnMultiplier: () => 1,
  });
  const spawned = [...units.values()];
  const basics = spawned.filter((unit) => unit.unitType === 'basic');
  const archers = spawned.filter((unit) => unit.unitType === 'archer');
  assert.ok(new Set(basics.map((unit) => unit.formationLane)).size > 1);
  assert.ok(new Set(archers.map((unit) => unit.formationLane)).size > 1);
  assert.ok(spawned.some((unit) => unit.formationRow > 0));
  assert.ok(spawned.every((unit) => unit.x >= GAME_CONFIG.world.minX + 24 && unit.x <= GAME_CONFIG.world.maxX - 24));
});
