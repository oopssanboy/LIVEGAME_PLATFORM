import test from 'node:test';
import assert from 'node:assert/strict';
import { Leaderboard } from '../src/domain/leaderboard.js';

test('supporter leaderboard sorts by coins and includes five entries', () => {
  const board = new Leaderboard();
  for (let index = 1; index <= 6; index += 1) {
    const viewer = { viewerId: `v${index}`, displayName: `Viewer ${index}`, team: index % 2 ? 'blue' : 'red' };
    board.addGift(viewer, index * 10, index, index);
    board.addDamage(viewer.viewerId, index * 100);
  }
  const top = board.top(5);
  assert.equal(top.length, 5);
  assert.equal(top[0].displayName, 'Viewer 6');
  assert.equal(top[4].displayName, 'Viewer 2');
});

test('damage leaderboard and team totals are calculated independently of coin ranking', () => {
  const board = new Leaderboard();
  board.addGift({ viewerId: 'g', displayName: 'Gift', team: 'blue' }, 500, 1, 0);
  board.addGift({ viewerId: 'd', displayName: 'Damage', team: 'red' }, 10, 1, 0);
  board.addDamage('d', 900);
  const totals = board.totals();
  assert.equal(board.top(1)[0].viewerId, 'g');
  assert.equal(board.topByDamage(1)[0].viewerId, 'd');
  assert.equal(totals.blue.coins, 500);
  assert.equal(totals.red.damage, 900);
});
