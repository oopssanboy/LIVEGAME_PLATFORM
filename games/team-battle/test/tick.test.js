import test from 'node:test';
import assert from 'node:assert/strict';
import { GAME_CONFIG } from '../src/config/game.js';
import { createUnit } from '../src/engine/spawn-system.js';
import { updateCombat } from '../src/engine/tick.js';
import { createBase } from '../src/engine/base-system.js';

test('unit damages the enemy base after reaching its attack range', () => {
  const units = new Map();
  const attacker = createUnit({
    team: 'blue', unitType: 'basic', source: 'gift',
    viewer: { viewerId: 'u1', displayName: 'Attacker' }, now: Date.now(), config: GAME_CONFIG,
  });
  attacker.x = GAME_CONFIG.world.maxX - attacker.range - 24;
  attacker.attackCooldownMs = 0;
  units.set(attacker.id, attacker);
  const bases = { blue: createBase('blue', GAME_CONFIG), red: createBase('red', GAME_CONFIG) };
  updateCombat({ units, bases, dtSeconds: 0.05, now: Date.now(), config: GAME_CONFIG });
  assert.equal(bases.red.hp, 3000 - 18 * (1 - GAME_CONFIG.base.armor));
});

test('unit damages an enemy unit instead of mutating the wrong target', () => {
  const units = new Map();
  const attacker = createUnit({
    team: 'blue', unitType: 'basic', source: 'gift',
    viewer: { viewerId: 'a', displayName: 'A' }, now: Date.now(), config: GAME_CONFIG,
  });
  const defender = createUnit({
    team: 'red', unitType: 'basic', source: 'gift',
    viewer: { viewerId: 'd', displayName: 'D' }, now: Date.now(), config: GAME_CONFIG,
  });
  attacker.x = 790;
  defender.x = 800;
  attacker.lane = defender.lane = 0;
  attacker.range = 30;
  defender.attackCooldownMs = 10000;
  units.set(attacker.id, attacker);
  units.set(defender.id, defender);
  const bases = { blue: createBase('blue', GAME_CONFIG), red: createBase('red', GAME_CONFIG) };
  updateCombat({ units, bases, dtSeconds: 0.05, now: Date.now(), config: GAME_CONFIG });
  assert.equal(defender.hp, defender.maxHp - attacker.damage);
});

test('combat returns visual attack events for unit hits and base hits', () => {
  const units = new Map();
  const attacker = createUnit({
    team: 'blue', unitType: 'basic', source: 'gift',
    viewer: { viewerId: 'fx-a', displayName: 'FX A' }, now: Date.now(), config: GAME_CONFIG,
  });
  const defender = createUnit({
    team: 'red', unitType: 'basic', source: 'gift',
    viewer: { viewerId: 'fx-d', displayName: 'FX D' }, now: Date.now(), config: GAME_CONFIG,
  });
  attacker.x = 790;
  defender.x = 800;
  attacker.lane = defender.lane = 0;
  attacker.range = 30;
  defender.attackCooldownMs = 10000;
  units.set(attacker.id, attacker);
  units.set(defender.id, defender);
  const bases = { blue: createBase('blue', GAME_CONFIG), red: createBase('red', GAME_CONFIG) };

  const unitCombat = updateCombat({ units, bases, dtSeconds: 0.05, now: 123456, config: GAME_CONFIG });
  assert.equal(unitCombat.combatEvents.length, 1);
  assert.equal(unitCombat.combatEvents[0].type, 'unit_attack');
  assert.equal(unitCombat.combatEvents[0].attacker.id, attacker.id);
  assert.equal(unitCombat.combatEvents[0].target.id, defender.id);
  assert.ok(unitCombat.combatEvents[0].damage > 0);

  units.clear();
  attacker.x = GAME_CONFIG.world.maxX - attacker.range - 24;
  attacker.attackCooldownMs = 0;
  units.set(attacker.id, attacker);
  const baseCombat = updateCombat({ units, bases, dtSeconds: 0.05, now: 123500, config: GAME_CONFIG });
  assert.equal(baseCombat.combatEvents.length, 1);
  assert.equal(baseCombat.combatEvents[0].type, 'base_hit');
  assert.equal(baseCombat.combatEvents[0].target.team, 'red');
});


test('units turn around and engage an enemy behind them instead of attacking the nearby base', () => {
  const units = new Map();
  const blue = createUnit({
    team: 'blue', unitType: 'basic', source: 'gift',
    viewer: { viewerId: 'blue', displayName: 'Blue' }, now: 1, config: GAME_CONFIG,
  });
  const red = createUnit({
    team: 'red', unitType: 'basic', source: 'gift',
    viewer: { viewerId: 'red', displayName: 'Red' }, now: 1, config: GAME_CONFIG,
  });

  // Blue has already reached the red base area, but red troops are behind it.
  blue.x = 1530;
  red.x = 1450;
  blue.lane = red.lane = 0;
  blue.attackCooldownMs = 0;
  red.attackCooldownMs = 10_000;
  units.set(blue.id, blue);
  units.set(red.id, red);

  const bases = { blue: createBase('blue', GAME_CONFIG), red: createBase('red', GAME_CONFIG) };
  const previousBlueX = blue.x;
  updateCombat({ units, bases, dtSeconds: 0.05, now: 100, config: GAME_CONFIG });

  assert.equal(bases.red.hp, bases.red.maxHp, 'base must not be hit while enemy troops remain');
  assert.ok(blue.x < previousBlueX, 'blue unit should move back toward the red unit');
  assert.equal(blue.direction, -1, 'blue unit should face backward toward its enemy');
  assert.equal(red.direction, 1, 'red unit should turn toward the blue unit');
  assert.equal(blue.targetId, red.id);
});

test('units do not bypass enemy troops to attack a base even when the enemy is far away', () => {
  const units = new Map();
  const blue = createUnit({
    team: 'blue', unitType: 'basic', source: 'gift',
    viewer: { viewerId: 'blue-far', displayName: 'Blue' }, now: 1, config: GAME_CONFIG,
  });
  const red = createUnit({
    team: 'red', unitType: 'basic', source: 'gift',
    viewer: { viewerId: 'red-far', displayName: 'Red' }, now: 1, config: GAME_CONFIG,
  });
  blue.x = 1520;
  red.x = 300;
  blue.lane = red.lane = 0;
  blue.attackCooldownMs = 0;
  units.set(blue.id, blue);
  units.set(red.id, red);

  const bases = { blue: createBase('blue', GAME_CONFIG), red: createBase('red', GAME_CONFIG) };
  const previousBlueX = blue.x;
  updateCombat({ units, bases, dtSeconds: 0.05, now: 200, config: GAME_CONFIG });

  assert.equal(bases.red.hp, bases.red.maxHp);
  assert.ok(blue.x > previousBlueX, 'blue should maintain its local advance rather than chase an enemy across the map');
  assert.equal(blue.targetId, null, 'a distant enemy must not be acquired across the full map');
});

test('unit chooses the closest enemy troop as its combat target', () => {
  const units = new Map();
  const blue = createUnit({
    team: 'blue', unitType: 'basic', source: 'gift',
    viewer: { viewerId: 'blue-near', displayName: 'Blue' }, now: 1, config: GAME_CONFIG,
  });
  const farRed = createUnit({
    team: 'red', unitType: 'basic', source: 'gift',
    viewer: { viewerId: 'red-farther', displayName: 'Far Red' }, now: 1, config: GAME_CONFIG,
  });
  const nearRed = createUnit({
    team: 'red', unitType: 'basic', source: 'gift',
    viewer: { viewerId: 'red-nearer', displayName: 'Near Red' }, now: 1, config: GAME_CONFIG,
  });
  blue.x = 700;
  farRed.x = 850;
  nearRed.x = 730;
  blue.lane = farRed.lane = nearRed.lane = 0;
  blue.range = 100;
  blue.attackCooldownMs = 0;
  farRed.attackCooldownMs = nearRed.attackCooldownMs = 10_000;
  units.set(blue.id, blue);
  units.set(farRed.id, farRed);
  units.set(nearRed.id, nearRed);

  const bases = { blue: createBase('blue', GAME_CONFIG), red: createBase('red', GAME_CONFIG) };
  const result = updateCombat({ units, bases, dtSeconds: 0.05, now: 300, config: GAME_CONFIG });

  assert.equal(blue.targetId, nearRed.id);
  assert.equal(result.combatEvents[0].target.id, nearRed.id);
  assert.equal(nearRed.hp, nearRed.maxHp - blue.damage);
  assert.equal(farRed.hp, farRed.maxHp);
});

test('a unit retargets another enemy immediately when its selected target dies earlier in the same tick', () => {
  const units = new Map();
  const blueFirst = createUnit({
    team: 'blue', unitType: 'basic', source: 'gift',
    viewer: { viewerId: 'blue-first', displayName: 'Blue First' }, now: 1, config: GAME_CONFIG,
  });
  const blueSecond = createUnit({
    team: 'blue', unitType: 'basic', source: 'gift',
    viewer: { viewerId: 'blue-second', displayName: 'Blue Second' }, now: 1, config: GAME_CONFIG,
  });
  const redNear = createUnit({
    team: 'red', unitType: 'basic', source: 'gift',
    viewer: { viewerId: 'red-near', displayName: 'Red Near' }, now: 1, config: GAME_CONFIG,
  });
  const redFar = createUnit({
    team: 'red', unitType: 'basic', source: 'gift',
    viewer: { viewerId: 'red-far', displayName: 'Red Far' }, now: 1, config: GAME_CONFIG,
  });

  blueFirst.x = 100;
  blueSecond.x = 110;
  redNear.x = 120;
  redFar.x = 160;
  for (const unit of [blueFirst, blueSecond, redNear, redFar]) unit.lane = 0;
  redNear.hp = 1;
  redNear.attackCooldownMs = 10_000;
  redFar.attackCooldownMs = 10_000;
  blueFirst.attackCooldownMs = 0;
  blueSecond.attackCooldownMs = 0;
  units.set(blueFirst.id, blueFirst);
  units.set(blueSecond.id, blueSecond);
  units.set(redNear.id, redNear);
  units.set(redFar.id, redFar);

  const bases = { blue: createBase('blue', GAME_CONFIG), red: createBase('red', GAME_CONFIG) };
  const result = updateCombat({ units, bases, dtSeconds: 0.05, now: 400, config: GAME_CONFIG });

  assert.equal(units.has(redNear.id), false);
  assert.equal(redFar.hp, redFar.maxHp - blueSecond.damage);
  assert.equal(bases.red.hp, bases.red.maxHp);
  assert.ok(result.combatEvents.some((event) => event.attacker.id === blueSecond.id && event.target.id === redFar.id));
});


test('Mage casts an arcane projectile and damages nearby enemies with splash damage', () => {
  const units = new Map();
  const mage = createUnit({
    team: 'blue', unitType: 'mage', source: 'gift',
    viewer: { viewerId: 'mage-owner', displayName: 'Mage' }, now: 1, config: GAME_CONFIG,
  });
  const primary = createUnit({
    team: 'red', unitType: 'basic', source: 'gift',
    viewer: { viewerId: 'primary', displayName: 'Primary' }, now: 1, config: GAME_CONFIG,
  });
  const splash = createUnit({
    team: 'red', unitType: 'basic', source: 'gift',
    viewer: { viewerId: 'splash', displayName: 'Splash' }, now: 1, config: GAME_CONFIG,
  });
  mage.x = 700; primary.x = 800; splash.x = 850;
  mage.lane = primary.lane = splash.lane = 0;
  mage.attackCooldownMs = 0;
  primary.attackCooldownMs = splash.attackCooldownMs = 10_000;
  units.set(mage.id, mage); units.set(primary.id, primary); units.set(splash.id, splash);
  const bases = { blue: createBase('blue', GAME_CONFIG), red: createBase('red', GAME_CONFIG) };

  const result = updateCombat({ units, bases, dtSeconds: 0.05, now: 900, config: GAME_CONFIG });
  const event = result.combatEvents.find((item) => item.type === 'magic_cast');
  assert.ok(event, 'Mage should emit a magic_cast visual event');
  assert.equal(event.target.id, primary.id);
  assert.ok(primary.hp < primary.maxHp);
  assert.ok(splash.hp < splash.maxHp, 'nearby enemy should receive splash damage');
  assert.ok(splash.hp > primary.hp, 'splash target receives less damage than the primary target');
});

test('Knight cleave hits the nearest target and a limited number of nearby enemies', () => {
  const units = new Map();
  const knight = createUnit({
    team: 'blue', unitType: 'knight', source: 'gift',
    viewer: { viewerId: 'knight-owner', displayName: 'Knight' }, now: 1, config: GAME_CONFIG,
  });
  const primary = createUnit({
    team: 'red', unitType: 'basic', source: 'gift',
    viewer: { viewerId: 'knight-primary', displayName: 'Primary' }, now: 1, config: GAME_CONFIG,
  });
  const secondary = createUnit({
    team: 'red', unitType: 'basic', source: 'gift',
    viewer: { viewerId: 'knight-secondary', displayName: 'Secondary' }, now: 1, config: GAME_CONFIG,
  });
  knight.x = 700; primary.x = 750; secondary.x = 820;
  knight.lane = primary.lane = secondary.lane = 0;
  knight.attackCooldownMs = 0;
  primary.attackCooldownMs = secondary.attackCooldownMs = 10_000;
  units.set(knight.id, knight); units.set(primary.id, primary); units.set(secondary.id, secondary);
  const bases = { blue: createBase('blue', GAME_CONFIG), red: createBase('red', GAME_CONFIG) };

  const result = updateCombat({ units, bases, dtSeconds: 0.05, now: 1000, config: GAME_CONFIG });
  const event = result.combatEvents.find((item) => item.type === 'knight_cleave');
  assert.ok(event, 'Knight should emit a knight_cleave visual event');
  assert.equal(event.target.id, primary.id);
  assert.equal(event.splashTargets.length, 1);
  assert.ok(primary.hp < primary.maxHp);
  assert.ok(secondary.hp < secondary.maxHp);
});


test('Druid heals an injured ally and roots the closest enemy with thorn magic', () => {
  const units = new Map();
  const druid = createUnit({ team: 'blue', unitType: 'druid', source: 'gift', viewer: { viewerId: 'druid-owner', displayName: 'Druid' }, now: 1, config: GAME_CONFIG });
  const ally = createUnit({ team: 'blue', unitType: 'basic', source: 'gift', viewer: { viewerId: 'ally', displayName: 'Ally' }, now: 1, config: GAME_CONFIG });
  const enemy = createUnit({ team: 'red', unitType: 'basic', source: 'gift', viewer: { viewerId: 'enemy', displayName: 'Enemy' }, now: 1, config: GAME_CONFIG });
  druid.x = 700; ally.x = 680; enemy.x = 750;
  druid.lane = ally.lane = enemy.lane = 0;
  druid.attackCooldownMs = 0; druid.healCooldownMs = 0;
  ally.hp -= 40;
  enemy.attackCooldownMs = 10000;
  units.set(druid.id, druid); units.set(ally.id, ally); units.set(enemy.id, enemy);
  const bases = { blue: createBase('blue', GAME_CONFIG), red: createBase('red', GAME_CONFIG) };
  const result = updateCombat({ units, bases, dtSeconds: 0.05, now: 1400, config: GAME_CONFIG });
  assert.ok(ally.hp > ally.maxHp - 40, 'Druid should heal the most injured nearby ally');
  assert.ok(enemy.hp < enemy.maxHp, 'Druid thorn burst should damage the primary enemy');
  assert.ok(enemy.rootedMs > 0, 'Druid thorn magic should root the enemy');
  assert.ok(result.combatEvents.some((event) => event.type === 'druid_bloom'));
  assert.ok(result.combatEvents.some((event) => event.type === 'druid_thorns'));
});

test('Necromancer converts part of dealt damage into health', () => {
  const units = new Map();
  const necromancer = createUnit({ team: 'blue', unitType: 'necromancer', source: 'gift', viewer: { viewerId: 'necro-owner', displayName: 'Necro' }, now: 1, config: GAME_CONFIG });
  const enemy = createUnit({ team: 'red', unitType: 'basic', source: 'gift', viewer: { viewerId: 'enemy', displayName: 'Enemy' }, now: 1, config: GAME_CONFIG });
  necromancer.x = 700; enemy.x = 750; necromancer.lane = enemy.lane = 0;
  necromancer.hp -= 35; necromancer.attackCooldownMs = 0; enemy.attackCooldownMs = 10000;
  const before = necromancer.hp;
  units.set(necromancer.id, necromancer); units.set(enemy.id, enemy);
  const bases = { blue: createBase('blue', GAME_CONFIG), red: createBase('red', GAME_CONFIG) };
  const result = updateCombat({ units, bases, dtSeconds: 0.05, now: 1500, config: GAME_CONFIG });
  const event = result.combatEvents.find((item) => item.type === 'necromancer_drain');
  assert.ok(event?.healed > 0);
  assert.ok(necromancer.hp > before);
  assert.ok(enemy.hp < enemy.maxHp);
});

test('Elementalist fireball burns primary and splash targets; burn ticks damage is server authoritative', () => {
  const units = new Map();
  const elementalist = createUnit({ team: 'blue', unitType: 'elementalist', source: 'gift', viewer: { viewerId: 'fire-owner', displayName: 'Fire' }, now: 1, config: GAME_CONFIG });
  const primary = createUnit({ team: 'red', unitType: 'basic', source: 'gift', viewer: { viewerId: 'primary', displayName: 'Primary' }, now: 1, config: GAME_CONFIG });
  const secondary = createUnit({ team: 'red', unitType: 'basic', source: 'gift', viewer: { viewerId: 'secondary', displayName: 'Secondary' }, now: 1, config: GAME_CONFIG });
  elementalist.x = 700; primary.x = 760; secondary.x = 820;
  elementalist.lane = primary.lane = secondary.lane = 0;
  elementalist.attackCooldownMs = 0; primary.attackCooldownMs = secondary.attackCooldownMs = 10000;
  units.set(elementalist.id, elementalist); units.set(primary.id, primary); units.set(secondary.id, secondary);
  const bases = { blue: createBase('blue', GAME_CONFIG), red: createBase('red', GAME_CONFIG) };
  const first = updateCombat({ units, bases, dtSeconds: 0.05, now: 1600, config: GAME_CONFIG });
  assert.ok(first.combatEvents.some((event) => event.type === 'fireball_explosion'));
  assert.ok(primary.burningMs > 0);
  assert.ok(secondary.burningMs > 0);
  const beforeBurn = primary.hp;
  const second = updateCombat({ units, bases, dtSeconds: 0.5, now: 2100, config: GAME_CONFIG });
  assert.ok(primary.hp < beforeBurn, 'Burn DOT should reduce HP on the server tick');
  assert.ok(second.combatEvents.some((event) => event.type === 'burn_tick'));
});


test('Monk emits a visible healing skill and restores an injured ally', () => {
  const units = new Map();
  const monk = createUnit({ team: 'blue', unitType: 'monk', source: 'gift', viewer: { viewerId: 'monk', displayName: 'Monk' }, now: 1, config: GAME_CONFIG });
  const ally = createUnit({ team: 'blue', unitType: 'basic', source: 'free', viewer: { viewerId: 'ally', displayName: 'Ally' }, now: 1, config: GAME_CONFIG });
  monk.x = 700; ally.x = 710; monk.lane = ally.lane = 0; ally.hp = 40; monk.healCooldownMs = 0; monk.attackCooldownMs = 10000;
  units.set(monk.id, monk); units.set(ally.id, ally);
  const bases = { blue: createBase('blue', GAME_CONFIG), red: createBase('red', GAME_CONFIG) };
  const result = updateCombat({ units, bases, dtSeconds: 0.05, now: 900, config: GAME_CONFIG });
  assert.ok(ally.hp > 40);
  assert.ok(result.combatEvents.some((event) => event.type === 'monk_mend' && event.healed > 0));
});

test('Cryomancer launches an ice skill, splashes nearby enemies and slows them', () => {
  const units = new Map();
  const caster = createUnit({ team: 'blue', unitType: 'cryomancer', source: 'gift', viewer: { viewerId: 'ice', displayName: 'Ice' }, now: 1, config: GAME_CONFIG });
  const primary = createUnit({ team: 'red', unitType: 'basic', source: 'free', viewer: { viewerId: 'ice-primary', displayName: 'Primary' }, now: 1, config: GAME_CONFIG });
  const secondary = createUnit({ team: 'red', unitType: 'basic', source: 'free', viewer: { viewerId: 'ice-secondary', displayName: 'Secondary' }, now: 1, config: GAME_CONFIG });
  caster.x = 700; primary.x = 730; secondary.x = 770; caster.lane = primary.lane = secondary.lane = 0;
  caster.attackCooldownMs = 0; primary.attackCooldownMs = secondary.attackCooldownMs = 10000;
  units.set(caster.id, caster); units.set(primary.id, primary); units.set(secondary.id, secondary);
  const bases = { blue: createBase('blue', GAME_CONFIG), red: createBase('red', GAME_CONFIG) };
  const result = updateCombat({ units, bases, dtSeconds: 0.05, now: 901, config: GAME_CONFIG });
  const event = result.combatEvents.find((item) => item.type === 'ice_lance');
  assert.ok(event);
  assert.ok(event.splashTargets.length > 0);
  assert.ok(primary.slowedMs > 0 && secondary.slowedMs > 0);
  assert.ok(primary.hp < primary.maxHp && secondary.hp < secondary.maxHp);
});

test('Engineer bomb deals splash damage with a distinct siege event', () => {
  const units = new Map();
  const engineer = createUnit({ team: 'blue', unitType: 'engineer', source: 'gift', viewer: { viewerId: 'engineer', displayName: 'Engineer' }, now: 1, config: GAME_CONFIG });
  const primary = createUnit({ team: 'red', unitType: 'basic', source: 'free', viewer: { viewerId: 'bomb-primary', displayName: 'Primary' }, now: 1, config: GAME_CONFIG });
  const secondary = createUnit({ team: 'red', unitType: 'basic', source: 'free', viewer: { viewerId: 'bomb-secondary', displayName: 'Secondary' }, now: 1, config: GAME_CONFIG });
  engineer.x = 700; primary.x = 730; secondary.x = 770; engineer.lane = primary.lane = secondary.lane = 0;
  engineer.attackCooldownMs = 0; primary.attackCooldownMs = secondary.attackCooldownMs = 10000;
  units.set(engineer.id, engineer); units.set(primary.id, primary); units.set(secondary.id, secondary);
  const bases = { blue: createBase('blue', GAME_CONFIG), red: createBase('red', GAME_CONFIG) };
  const result = updateCombat({ units, bases, dtSeconds: 0.05, now: 902, config: GAME_CONFIG });
  const event = result.combatEvents.find((item) => item.type === 'siege_bomb');
  assert.ok(event);
  assert.ok(event.splashTargets.length > 0);
  assert.ok(primary.hp < primary.maxHp && secondary.hp < secondary.maxHp);
});

test('Assassin prioritizes a backline Archer over a closer frontline unit', () => {
  const units = new Map();
  const assassin = createUnit({ team: 'blue', unitType: 'assassin', source: 'gift', viewer: { viewerId: 'assassin-ai' }, now: 1, config: GAME_CONFIG });
  const frontline = createUnit({ team: 'red', unitType: 'basic', source: 'gift', viewer: { viewerId: 'frontline-ai' }, now: 1, config: GAME_CONFIG });
  const archer = createUnit({ team: 'red', unitType: 'archer', source: 'gift', viewer: { viewerId: 'archer-ai' }, now: 1, config: GAME_CONFIG });
  assassin.x = 500; frontline.x = 590; archer.x = 640;
  assassin.lane = frontline.lane = archer.lane = 0;
  units.set(assassin.id, assassin); units.set(frontline.id, frontline); units.set(archer.id, archer);
  const bases = { blue: createBase('blue', GAME_CONFIG), red: createBase('red', GAME_CONFIG) };
  updateCombat({ units, bases, dtSeconds: 0.05, now: 1000, config: GAME_CONFIG });
  assert.equal(assassin.targetId, archer.id);
});

test('Tank intercepts an Assassin threatening an allied backline unit', () => {
  const units = new Map();
  const tank = createUnit({ team: 'blue', unitType: 'tank', source: 'gift', viewer: { viewerId: 'tank-guard' }, now: 1, config: GAME_CONFIG });
  const mage = createUnit({ team: 'blue', unitType: 'mage', source: 'gift', viewer: { viewerId: 'mage-protected' }, now: 1, config: GAME_CONFIG });
  const assassin = createUnit({ team: 'red', unitType: 'assassin', source: 'gift', viewer: { viewerId: 'red-assassin' }, now: 1, config: GAME_CONFIG });
  const basic = createUnit({ team: 'red', unitType: 'basic', source: 'gift', viewer: { viewerId: 'red-basic' }, now: 1, config: GAME_CONFIG });
  tank.x = 500; mage.x = 560; assassin.x = 620; basic.x = 520;
  tank.lane = mage.lane = assassin.lane = basic.lane = 0;
  units.set(tank.id, tank); units.set(mage.id, mage); units.set(assassin.id, assassin); units.set(basic.id, basic);
  const bases = { blue: createBase('blue', GAME_CONFIG), red: createBase('red', GAME_CONFIG) };
  updateCombat({ units, bases, dtSeconds: 0.05, now: 1200, config: GAME_CONFIG });
  assert.equal(tank.targetId, assassin.id);
});

test('ranged units retreat to preserve firing distance when an enemy closes in', () => {
  const units = new Map();
  const archer = createUnit({ team: 'blue', unitType: 'archer', source: 'gift', viewer: { viewerId: 'retreat-archer' }, now: 1, config: GAME_CONFIG });
  const enemy = createUnit({ team: 'red', unitType: 'basic', source: 'gift', viewer: { viewerId: 'close-enemy' }, now: 1, config: GAME_CONFIG });
  archer.x = 500; enemy.x = 550; archer.lane = enemy.lane = 0;
  units.set(archer.id, archer); units.set(enemy.id, enemy);
  const bases = { blue: createBase('blue', GAME_CONFIG), red: createBase('red', GAME_CONFIG) };
  updateCombat({ units, bases, dtSeconds: 0.05, now: 1300, config: GAME_CONFIG });
  assert.ok(archer.x < 500, 'Archer should backstep instead of allowing melee contact');
});

test('projectile target can evade a skill, and dodge cooldown prevents repeated evasions', () => {
  const units = new Map();
  const mage = createUnit({ team: 'blue', unitType: 'mage', source: 'gift', viewer: { viewerId: 'dodge-mage' }, now: 1, config: GAME_CONFIG });
  const target = createUnit({ team: 'red', unitType: 'basic', source: 'gift', viewer: { viewerId: 'dodge-target' }, now: 1, config: GAME_CONFIG });
  mage.x = 700; target.x = 810; mage.lane = target.lane = 0;
  mage.attackCooldownMs = 0; target.attackCooldownMs = 10000; target.dodgeChance = 1;
  units.set(mage.id, mage); units.set(target.id, target);
  const bases = { blue: createBase('blue', GAME_CONFIG), red: createBase('red', GAME_CONFIG) };
  const beforeHp = target.hp;
  const first = updateCombat({ units, bases, dtSeconds: 0.05, now: 1400, config: GAME_CONFIG, random: () => 0 });
  assert.ok(first.combatEvents.some((event) => event.type === 'unit_dodged'));
  assert.equal(target.hp, beforeHp);
  assert.ok(target.dodgingMs > 0);
  assert.ok(target.dodgeCooldownMs > 0);

  mage.attackCooldownMs = 0;
  const second = updateCombat({ units, bases, dtSeconds: 0.05, now: 1450, config: GAME_CONFIG, random: () => 0 });
  assert.equal(second.combatEvents.some((event) => event.type === 'unit_dodged'), false);
  assert.ok(target.hp < beforeHp, 'the second attack lands while the dodge is cooling down');
});
