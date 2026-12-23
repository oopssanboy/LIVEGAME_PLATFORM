import test from 'node:test';
import assert from 'node:assert/strict';
import { groupArmyForDisplay } from '../game-client/js/rendering/army-lod.js';

function item(id, team, type, x, y, extra = {}) {
  return {
    unit: { id, team, unitType: type, hp: extra.hp ?? 100, maxHp: 100, source: extra.source ?? 'free' },
    point: { x, y },
    attack: extra.attack ?? null,
    hit: extra.hit ?? null,
  };
}

test('small armies stay fully detailed without cluster markers', () => {
  const input = Array.from({ length: 40 }, (_, index) => item(`u${index}`, index % 2 ? 'blue' : 'red', 'basic', index * 20, 200));
  const plan = groupArmyForDisplay(input, 'portrait');
  assert.equal(plan.detailed.length, 40);
  assert.equal(plan.clusters.length, 0);
});

test('crowded formations collapse hidden troops into count markers and retain representative units', () => {
  const input = Array.from({ length: 18 }, (_, index) => item(`u${index}`, 'blue', index % 2 ? 'archer' : 'basic', 420 + (index % 3) * 8, 620 + Math.floor(index / 3) * 6));
  const plan = groupArmyForDisplay(input, 'portrait', 10);
  assert.equal(plan.total, 18);
  assert.ok(plan.detailed.length < input.length);
  assert.equal(plan.clusters.reduce((sum, cluster) => sum + cluster.count, 0) + plan.detailed.length, input.length);
  assert.ok(plan.clusters.every((cluster) => cluster.team === 'blue' && cluster.count > 0));
});

test('active gift units are preserved as detailed representatives inside crowded cells', () => {
  const input = Array.from({ length: 12 }, (_, index) => item(`u${index}`, 'red', 'basic', 500 + index, 400 + index, index === 9 ? { source: 'gift', attack: { type: 'attack' } } : {}));
  const plan = groupArmyForDisplay(input, 'landscape', 8);
  assert.ok(plan.detailed.some((entry) => entry.unit.id === 'u9'));
});

test('blue and red formations never merge into the same visual cluster', () => {
  const input = [
    ...Array.from({ length: 8 }, (_, index) => item(`b${index}`, 'blue', 'archer', 300 + index, 300 + index)),
    ...Array.from({ length: 8 }, (_, index) => item(`r${index}`, 'red', 'mage', 300 + index, 300 + index)),
  ];
  const plan = groupArmyForDisplay(input, 'portrait', 8);
  assert.ok(plan.clusters.length >= 2);
  assert.deepEqual(new Set(plan.clusters.map((cluster) => cluster.team)), new Set(['blue', 'red']));
});
