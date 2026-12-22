import test from 'node:test';
import assert from 'node:assert/strict';
import { GAME_CONFIG } from '../src/config/game.js';
import { UNIT_CONFIG } from '../src/config/units.js';
import { calculateComebackMultiplier, calculateDamage, getTeamCombatPower } from '../src/engine/combat-system.js';
import { createBase, applySuddenDeathDamage, resolveBaseWinner, regenerateBases } from '../src/engine/base-system.js';

test('Tank receives 50% incoming damage', () => {
  const tank = { kind: 'unit', damageTakenMultiplier: UNIT_CONFIG.tank.damageTakenMultiplier };
  assert.equal(calculateDamage(100, tank, {}, GAME_CONFIG), 50);
});

test('base armour reduces incoming damage by the configured percentage', () => {
  const base = { kind: 'base' };
  assert.equal(calculateDamage(100, base, {}, GAME_CONFIG), 90);
});

test('comeback multiplier follows the 5%, 10%, and 15% HP-gap levels', () => {
  const bases = {
    blue: { hp: 800, maxHp: 1000 },
    red: { hp: 1000, maxHp: 1000 },
  };
  assert.equal(calculateComebackMultiplier('blue', bases, GAME_CONFIG), 1.15);
  bases.blue.hp = 880;
  assert.equal(calculateComebackMultiplier('blue', bases, GAME_CONFIG), 1.10);
  bases.blue.hp = 930;
  assert.equal(calculateComebackMultiplier('blue', bases, GAME_CONFIG), 1.05);
  bases.blue.hp = 970;
  assert.equal(calculateComebackMultiplier('blue', bases, GAME_CONFIG), 1);
});

test('sudden death damages both bases and normal regeneration remains disabled', () => {
  const bases = { blue: createBase('blue', GAME_CONFIG), red: createBase('red', GAME_CONFIG) };
  bases.blue.hp = 1000;
  bases.red.hp = 1200;
  applySuddenDeathDamage(bases, 10, 6);
  regenerateBases(bases, 6, GAME_CONFIG, false);
  assert.equal(bases.blue.hp, 940);
  assert.equal(bases.red.hp, 1140);
});

test('sudden death result is determined by remaining HP, including a draw', () => {
  const bases = {
    blue: { hp: 500, maxHp: 1000 },
    red: { hp: 600, maxHp: 1000 },
  };
  assert.equal(resolveBaseWinner(bases), 'red');
  bases.blue.hp = 600;
  assert.equal(resolveBaseWinner(bases), 'draw');
});

import { calculateTeamBalanceMultiplier } from '../src/engine/combat-system.js';

test('team balancing stays neutral when one side has no army yet', () => {
  const units = new Map([
    ['blue-1', { id: 'blue-1', team: 'blue', hp: 100, maxHp: 100, damage: 18, attackIntervalMs: 1000, role: 'frontline' }],
  ]);
  assert.equal(calculateTeamBalanceMultiplier('blue', units, { blue: 0, red: 0 }, GAME_CONFIG), 1);
  assert.equal(calculateTeamBalanceMultiplier('red', units, { blue: 0, red: 0 }, GAME_CONFIG), 1);
});

test('team balancing gives a bounded recovery modifier to the weaker army', () => {
  const units = new Map();
  for (let index = 0; index < 5; index += 1) {
    units.set(`blue-${index}`, { id: `blue-${index}`, team: 'blue', hp: 100, maxHp: 100, damage: 18, attackIntervalMs: 1000, role: 'frontline' });
  }
  for (let index = 0; index < 12; index += 1) {
    units.set(`red-${index}`, { id: `red-${index}`, team: 'red', hp: 100, maxHp: 100, damage: 18, attackIntervalMs: 1000, role: 'frontline' });
  }
  const blue = calculateTeamBalanceMultiplier('blue', units, { blue: 300, red: 2500 }, GAME_CONFIG);
  const red = calculateTeamBalanceMultiplier('red', units, { blue: 300, red: 2500 }, GAME_CONFIG);
  assert.ok(blue > 1, `underdog should receive a small modifier, got ${blue}`);
  assert.ok(red < 1, `leading side should receive a small correction, got ${red}`);
  assert.ok(blue <= GAME_CONFIG.balance.maxCombinedMultiplier);
  assert.ok(blue - red < 0.25, 'bounded modifier must not decide the match by itself');
});

test('small team-count differences do not trigger artificial handicaps', () => {
  const units = new Map([
    ['blue-1', { id: 'blue-1', team: 'blue', hp: 100, maxHp: 100, damage: 18, attackIntervalMs: 1000, role: 'frontline' }],
    ['red-1', { id: 'red-1', team: 'red', hp: 100, maxHp: 100, damage: 18, attackIntervalMs: 1000, role: 'frontline' }],
    ['red-2', { id: 'red-2', team: 'red', hp: 100, maxHp: 100, damage: 18, attackIntervalMs: 1000, role: 'frontline' }],
  ]);
  assert.equal(calculateTeamBalanceMultiplier('blue', units, { blue: 0, red: 0 }, GAME_CONFIG), 1);
  assert.equal(calculateTeamBalanceMultiplier('red', units, { blue: 0, red: 0 }, GAME_CONFIG), 1);
});


test('effective combat power accounts for Tank damage reduction as extra durability', () => {
  const tank = {
    id: 'tank', team: 'blue', hp: 320, maxHp: 320,
    damage: 38, attackIntervalMs: 1800, damageTakenMultiplier: 0.5, role: 'heavy',
  };
  const basic = {
    id: 'basic', team: 'blue', hp: 100, maxHp: 100,
    damage: 18, attackIntervalMs: 1000, damageTakenMultiplier: 1, role: 'frontline',
  };
  assert.ok(
    getTeamCombatPower(new Map([[tank.id, tank]]), 'blue') > getTeamCombatPower(new Map([[basic.id, basic]]), 'blue') * 2,
    'Tank EHP should reflect that it receives only half incoming damage',
  );
});

test('equal armies with equal gifts receive mirrored neutral balance', () => {
  const units = new Map();
  for (let index = 0; index < 6; index += 1) {
    for (const team of ['blue', 'red']) {
      const id = `${team}-${index}`;
      units.set(id, {
        id, team, hp: 100, maxHp: 100, damage: 18,
        attackIntervalMs: 1000, role: 'frontline', damageTakenMultiplier: 1,
      });
    }
  }
  const gifts = { blue: 1200, red: 1200 };
  assert.equal(calculateTeamBalanceMultiplier('blue', units, gifts, GAME_CONFIG), 1);
  assert.equal(calculateTeamBalanceMultiplier('red', units, gifts, GAME_CONFIG), 1);
});
