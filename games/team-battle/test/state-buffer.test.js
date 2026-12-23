import test from 'node:test';
import assert from 'node:assert/strict';
import { StateBuffer } from '../game-client/js/network/state-buffer.js';

function snapshot(seq, x, hp, count, coins, remainingMs = 30000, gameId = 'match-1') {
  return {
    seq,
    gameId,
    serverTime: seq * 50,
    phase: 'BATTLE',
    remainingMs,
    units: [{ id: 'unit-1', team: 'blue', unitType: 'basic', x, lane: 0, hp, maxHp: 100, direction: 1 }],
    bases: {
      blue: { hp: 900, maxHp: 1000, criticalUntil: 0 },
      red: { hp: hp + 800, maxHp: 1000, criticalUntil: 0 },
    },
    teamCounts: { blue: count, red: 2 },
    leaderboard: [{ viewerId: 'viewer-1', displayName: 'Viewer', team: 'blue', coins, damage: coins * 2 }],
    leaderboardDamage: [{ viewerId: 'viewer-1', displayName: 'Viewer', team: 'blue', coins, damage: coins * 2 }],
    leaderboardTotals: { blue: { coins, gifts: 1, damage: coins * 2, units: 1 }, red: { coins: 0, gifts: 0, damage: 0, units: 0 } },
    balance: { giftCoinsByTeam: { blue: coins, red: 0 }, multipliers: { blue: 1, red: 1 } },
  };
}

test('interpolates unit positions, base HP, timer, team counts and leaderboard without snapping', () => {
  let clock = 1000;
  const buffer = new StateBuffer({ interpolationDelayMs: 100, clock: () => clock });
  buffer.push(snapshot(1, 0, 100, 2, 100, 30000));
  clock = 1100;
  buffer.push(snapshot(2, 100, 80, 4, 200, 29900));

  const state = buffer.getInterpolatedState(1150); // target time 1050, halfway between packets
  assert.equal(state.units[0].x, 50);
  assert.equal(state.units[0].hp, 90);
  assert.equal(state.bases.red.hp, 890);
  assert.equal(state.remainingMs, 29950);
  assert.equal(state.teamCounts.blue, 3);
  assert.equal(state.leaderboard[0].coins, 150);
  assert.equal(state.leaderboard[0].damage, 300);
});

test('short packet gaps extrapolate movement for a bounded interval', () => {
  let clock = 1000;
  const buffer = new StateBuffer({ interpolationDelayMs: 100, maxExtrapolationMs: 70, clock: () => clock });
  buffer.push(snapshot(1, 0, 100, 1, 0));
  clock = 1050;
  buffer.push(snapshot(2, 50, 100, 1, 0));

  const smooth = buffer.getInterpolatedState(1180); // target is 30ms beyond latest
  assert.equal(smooth.units[0].x, 80);
  const bounded = buffer.getInterpolatedState(1230); // target is 80ms beyond latest
  assert.equal(bounded.units[0].x, 50);
});

test('same-match full-state resync is appended; duplicate sequence is ignored', () => {
  let clock = 1000;
  const buffer = new StateBuffer({ interpolationDelayMs: 100, clock: () => clock });
  buffer.reset(snapshot(10, 10, 100, 1, 0));
  clock = 1050;
  assert.equal(buffer.push(snapshot(11, 20, 100, 1, 0)), true);
  clock = 1100;
  assert.equal(buffer.push(snapshot(11, 999, 0, 0, 999)), false);
  assert.equal(buffer.frames.length, 2);
  assert.equal(buffer.latestGameId, 'match-1');
});

test('new match reset discards the old match interpolation history', () => {
  let clock = 1000;
  const buffer = new StateBuffer({ clock: () => clock });
  buffer.reset(snapshot(1, 100, 100, 1, 0, 30000, 'match-1'));
  clock = 1100;
  buffer.reset(snapshot(1, 500, 100, 1, 0, 30000, 'match-2'));
  assert.equal(buffer.frames.length, 1);
  assert.equal(buffer.latestGameId, 'match-2');
  assert.equal(buffer.getInterpolatedState(1200).units[0].x, 500);
});


test('reuses unit and leaderboard output objects between snapshot pairs', () => {
  let clock = 2000;
  const buffer = new StateBuffer({ interpolationDelayMs: 50, clock: () => clock });
  buffer.push(snapshot(1, 0, 100, 1, 10));
  clock = 2050;
  buffer.push(snapshot(2, 50, 90, 2, 20));
  const first = buffer.getInterpolatedState(2080);
  const unitRef = first.units[0];
  const leaderboardRef = first.leaderboard[0];

  clock = 2100;
  buffer.push(snapshot(3, 100, 80, 3, 30));
  const second = buffer.getInterpolatedState(2130);
  assert.equal(second.units[0], unitRef);
  assert.equal(second.leaderboard[0], leaderboardRef);
  assert.equal(second.units[0].x, 80);
});
