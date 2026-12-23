import test from 'node:test';
import assert from 'node:assert/strict';
import { FakeSource } from '../src/sim/fake-source.js';

test('simulator can emit a Mage-tier gift so every role can be exercised', () => {
  const events = [];
  const values = [0.9, 0.9, 0.28];
  let index = 0;
  const source = new FakeSource({ onEvent: (event) => events.push(event), random: () => values[index++] ?? 0.99 });
  source.enabled = true;
  source.emitRandomEvent();
  const gift = events.find((event) => event.type === 'gift');
  assert.ok(gift);
  assert.equal(gift.coinsPerGift, 501);
  assert.match(gift.giftName, /501 coin/);
});

test('manual simulator gift preserves requested role-tier coin value', () => {
  const events = [];
  const source = new FakeSource({ onEvent: (event) => events.push(event) });
  source.sendGift('red', { viewerId: 'mage-viewer', displayName: 'Mage Viewer', coins: 501 });
  const gift = events.find((event) => event.type === 'gift');
  assert.equal(gift.coinsPerGift, 501);
  assert.equal(gift.viewerId, 'mage-viewer');
});


test('balanced simulator sends the same gift value to both teams', () => {
  const events = [];
  const values = [0.9, 0.9, 0.28];
  let index = 0;
  const source = new FakeSource({ onEvent: (event) => events.push(event), random: () => values[index++] ?? 0.99, balancedGifts: true });
  source.enabled = true;
  source.emitRandomEvent();
  const gifts = events.filter((event) => event.type === 'gift');
  assert.equal(gifts.length, 2);
  assert.deepEqual(gifts.map((event) => event.coinsPerGift), [501, 501]);
  assert.deepEqual(gifts.map((event) => event.viewerId.startsWith('sim-blue') ? 'blue' : 'red'), ['blue', 'red']);
});

test('simulator can disable paired gifts for intentionally asymmetric test cases', () => {
  const events = [];
  const values = [0.9, 0.9, 0.28];
  let index = 0;
  const source = new FakeSource({ onEvent: (event) => events.push(event), random: () => values[index++] ?? 0.99, balancedGifts: false });
  source.enabled = true;
  source.emitRandomEvent();
  assert.equal(events.filter((event) => event.type === 'gift').length, 1);
});
