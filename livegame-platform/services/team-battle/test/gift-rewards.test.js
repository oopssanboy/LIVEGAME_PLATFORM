import test from 'node:test';
import assert from 'node:assert/strict';
import { resolveGiftReward } from '../src/config/gifts.js';

test('coin fallback handles the specified boundary values', () => {
  const expected = new Map([
    [10, ['basic', 1]], [11, ['basic', 2]],
    [50, ['basic', 2]], [51, ['archer', 1]],
    [100, ['archer', 1]], [101, ['knight', 1]],
    [200, ['knight', 1]], [201, ['tank', 1]],
    [500, ['tank', 1]], [501, ['mage', 1]], [1000, ['assassin', 2]],
    [1001, ['assassin', 2]], [1500, ['berserker', 1]],
    [2000, ['paladin', 1]], [2001, ['paladin', 1]],
    [2500, ['warlock', 1]], [2501, ['warlock', 1]],
    [2999, ['warlock', 1]], [3000, ['druid', 1]], [3001, ['druid', 1]],
    [3999, ['druid', 1]], [4000, ['necromancer', 1]],
    [4999, ['necromancer', 1]], [5000, ['elementalist', 1]],
    [5999, ['elementalist', 1]], [6000, ['monk', 1]], [6001, ['monk', 1]],
    [6999, ['monk', 1]], [7000, ['cryomancer', 1]], [7001, ['cryomancer', 1]],
    [7999, ['cryomancer', 1]], [8000, ['engineer', 1]], [8001, ['engineer', 1]],
  ]);
  for (const [coins, [unitType, count]] of expected) {
    assert.deepEqual(resolveGiftReward({ giftId: 'not-mapped', coins }), {
      unitType, count, source: 'coinFallback',
    });
  }
});

test('zero coin or invalid values do not create units', () => {
  assert.equal(resolveGiftReward({ giftId: 'unknown', coins: 0 }), null);
  assert.equal(resolveGiftReward({ giftId: 'unknown', coins: -5 }), null);
  assert.equal(resolveGiftReward({ giftId: 'unknown', coins: 'NaN' }), null);
});
