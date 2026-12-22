import test from 'node:test';
import assert from 'node:assert/strict';
import { GameEngine } from '../src/engine/game-state.js';
import { GAME_CONFIG } from '../src/config/game.js';

function createEngine(overrides = {}) {
  const events = [];
  const engine = new GameEngine({
    config: GAME_CONFIG,
    onEvent: (event, payload) => events.push({ event, payload }),
    seriesTracker: { snapshot: () => ({ blueWins: 0, redWins: 0, blueStreak: 0, redStreak: 0, matches: 0 }), record: async () => null },
    matchLog: { appendOperationalEvent: async () => {}, saveGiftQueues: async () => {}, loadGiftQueues: async () => ({ giftQueue: [], deferredGiftQueue: [] }), appendMatch: async () => {} },
    laravelClient: { submit: async () => true },
    blocklist: { has: () => false, add: async () => {} },
    ...overrides,
  });
  return { engine, events };
}

test('commenting a team once grants one free Basic and repeat choice does not grant another', async () => {
  const { engine } = createEngine();
  await engine.handleEvent({ type: 'comment', eventId: 'c1', viewerId: 'u1', displayName: 'Viewer 1', text: '!blue' });
  assert.equal(engine.freeQueue.reduce((sum, job) => sum + job.remaining, 0), 1);
  assert.equal(engine.teams.get('u1').team, 'blue');
  engine.joinViewer({ viewerId: 'u1', displayName: 'Viewer 1' }, 'red');
  assert.equal(engine.freeQueue.reduce((sum, job) => sum + job.remaining, 0), 1);
});

test('gift received during WAITING is queued and does not spawn before BATTLE', async () => {
  const { engine } = createEngine();
  await engine.handleEvent({
    type: 'gift', eventId: 'g1', viewerId: 'u1', displayName: 'Gift Viewer',
    giftId: 'unknown-gift', giftName: 'Gift', coinsPerGift: 51,
    isStreak: false, repeatCount: 1, repeatEnd: true,
  });
  assert.equal(engine.phase, 'WAITING');
  assert.equal(engine.units.size, 0);
  assert.equal(engine.giftQueue.reduce((sum, job) => sum + job.remaining, 0), 1);
  engine.enterBattle(Date.now());
  engine.step(0.05, Date.now());
  assert.equal(engine.units.size, 2); // free Basic + one gift Archer
  assert.equal(engine.spawnedFreeUnits, 1);
  assert.equal(engine.spawnedGiftUnits, 1);
});

test('gift quantities beyond immediate queue caps are retained in deferred queue', async () => {
  const { engine } = createEngine();
  engine.handleGift({
    eventId: 'large-gift', viewerId: 'u2', displayName: 'Viewer 2', giftId: 'unknown',
    giftName: 'Large gift', coinsPerGift: 1001, isStreak: false, repeatCount: 400, repeatEnd: true,
  });
  const normal = engine.giftQueue.reduce((sum, job) => sum + job.remaining, 0);
  const deferred = engine.deferredGiftQueue.reduce((sum, job) => sum + job.remaining, 0);
  assert.equal(normal, 20);
  assert.equal(deferred, 780);
  assert.equal(normal + deferred, 800);
});

test('deferred gifts are promoted when normal queue capacity becomes available', () => {
  const { engine } = createEngine();
  engine.giftQueue = [{ team: 'blue', unitType: 'basic', source: 'gift', viewer: { viewerId: 'u1', displayName: 'A', team: 'blue' }, remaining: 499 }];
  engine.deferredGiftQueue = [{ team: 'blue', unitType: 'tank', source: 'gift', viewer: { viewerId: 'u2', displayName: 'B', team: 'blue' }, remaining: 50 }];
  assert.equal(engine.promoteDeferredGifts(), true);
  assert.equal(engine.giftQueue.reduce((sum, job) => sum + job.remaining, 0), 500);
  assert.equal(engine.deferredGiftQueue.reduce((sum, job) => sum + job.remaining, 0), 49);
});

test('result transitions to the next WAITING match and retains queued gifts', () => {
  const { engine } = createEngine();
  engine.giftQueue.push({ team: 'blue', unitType: 'basic', source: 'gift', viewer: { viewerId: 'u1', displayName: 'A', team: 'blue' }, remaining: 3 });
  engine.phase = 'RESULT';
  engine.phaseRemainingMs = 1;
  engine.step(0.01, Date.now());
  assert.equal(engine.phase, 'WAITING');
  assert.equal(engine.giftQueue.reduce((sum, job) => sum + job.remaining, 0), 3);
});


test('gift spawn streak applies no penalty to the first unit, then resets after 10 seconds', () => {
  const { engine } = createEngine();
  assert.equal(engine.getSpawnMultiplier('blue', 'basic', 1000), 1);
  assert.equal(engine.getSpawnMultiplier('blue', 'basic', 2000), 0.95);
  assert.equal(engine.getSpawnMultiplier('blue', 'basic', 13001), 1);
});

test('gift name labels are capped at ten visible units and twelve characters', () => {
  const { engine } = createEngine();
  engine.enterBattle(Date.now());
  for (let index = 0; index < 12; index += 1) {
    engine.handleGift({
      eventId: `gift-${index}`, viewerId: `viewer-${index}`, displayName: 'Viewer Name Longer Than Twelve',
      giftId: 'gift-coin-51', giftName: 'Gift', coinsPerGift: 51, isStreak: false, repeatCount: 1, repeatEnd: true,
    });
  }
  engine.freeQueue = [];
  engine.step(0.05, Date.now());
  engine.step(0.05, Date.now() + 50);
  const visibleLabels = [...engine.units.values()].filter((unit) => unit.source === 'gift' && unit.labelExpiresAt > Date.now() && unit.ownerName);
  assert.equal(visibleLabels.length, 10);
  assert.ok(visibleLabels.every((unit) => Array.from(engine.publicUnit(unit).ownerName).length <= 12));
});

test('base critical warning is emitted once per side and match', () => {
  const { engine, events } = createEngine();
  engine.bases.blue.hp = engine.bases.blue.maxHp * 0.25;
  engine.checkBaseCritical('blue', 1000);
  engine.checkBaseCritical('blue', 2000);
  const warnings = events.filter((item) => item.event === 'game:base_critical' && item.payload.team === 'blue');
  assert.equal(warnings.length, 1);
  assert.equal(engine.bases.blue.criticalUntil, 4000);
});


test('gift received during RESULT is carried into the next match and counted there', () => {
  const { engine } = createEngine();
  engine.phase = 'RESULT';
  engine.handleGift({
    eventId: 'result-gift', viewerId: 'viewer-result', displayName: 'Result Viewer',
    giftId: 'gift-51', giftName: 'Gift', coinsPerGift: 51, isStreak: false, repeatCount: 1, repeatEnd: true,
  });
  assert.equal(engine.giftHistory.length, 0);
  assert.equal(engine.nextMatchGiftHistory.length, 1);
  assert.equal(engine.giftQueue.reduce((sum, job) => sum + job.remaining, 0), 1);
  engine.startNewMatch({ preserveQueues: true });
  assert.equal(engine.phase, 'WAITING');
  assert.equal(engine.giftHistory.length, 1);
  assert.equal(engine.nextMatchGiftHistory.length, 0);
  assert.equal(engine.leaderboard.all()[0].coins, 51);
  assert.equal(engine.freeQueue.length, 0);
});

test('public unit snapshots include facing direction so the renderer can show units turning around', () => {
  const { engine } = createEngine();
  engine.units.set('turning-unit', {
    id: 'turning-unit', team: 'blue', unitType: 'basic', source: 'gift',
    x: 1200, lane: 0.2, direction: -1,
    hp: 80, maxHp: 100, ownerName: 'Viewer', giftName: 'Gift', labelExpiresAt: 0,
  });

  const unit = engine.snapshot().units[0];
  assert.equal(unit.direction, -1);
});


test('gift events are retained for the LIVE gift feed and include the spawned class', async () => {
  const { engine, events } = createEngine();
  engine.phase = 'BATTLE';
  engine.handleGift({
    eventId: 'mage-feed-1', viewerId: 'gift-viewer', displayName: 'Mage Supporter',
    giftId: 'unknown', giftName: 'Galaxy', giftImageUrl: 'https://p16-sign-va.tiktokcdn.com/galaxy.png', coinsPerGift: 501,
    isStreak: false, repeatCount: 1, repeatEnd: true,
  });
  const snapshot = engine.snapshot();
  assert.equal(snapshot.recentGifts.length, 1);
  assert.equal(snapshot.recentGifts[0].giftName, 'Galaxy');
  assert.equal(snapshot.recentGifts[0].unitType, 'mage');
  assert.equal(snapshot.recentGifts[0].coins, 501);
  assert.equal(snapshot.recentGifts[0].giftImageUrl, 'https://p16-sign-va.tiktokcdn.com/galaxy.png');
  const event = events.find((item) => item.event === 'game:gift_received');
  assert.equal(event.payload.reward.unitType, 'mage');
});


test('gift coin totals are tracked per team and reset at the next match boundary', () => {
  const { engine } = createEngine();
  engine.phase = 'BATTLE';
  engine.handleGift({
    type: 'gift', eventId: 'blue-balance-gift', viewerId: 'blue-donor', displayName: 'Blue Donor',
    giftId: 'coin-51', giftName: 'Gift', coinsPerGift: 51, isStreak: false, repeatCount: 1, repeatEnd: true,
  });
  assert.equal(engine.giftCoinsByTeam.blue, 51);
  assert.equal(engine.giftCoinsByTeam.red, 0);

  engine.startNewMatch({ preserveQueues: false });
  assert.deepEqual(engine.giftCoinsByTeam, { blue: 0, red: 0 });
});

test('gift received during RESULT is not included in the active match coin balance until next match', () => {
  const { engine } = createEngine();
  engine.phase = 'RESULT';
  engine.handleGift({
    type: 'gift', eventId: 'deferred-result-gift', viewerId: 'result-donor', displayName: 'Result Donor',
    giftId: 'coin-501', giftName: 'Gift', coinsPerGift: 501, isStreak: false, repeatCount: 1, repeatEnd: true,
  });
  assert.deepEqual(engine.giftCoinsByTeam, { blue: 0, red: 0 });
  engine.startNewMatch({ preserveQueues: true });
  assert.equal(engine.giftCoinsByTeam[engine.giftHistory[0].team], 501);
});
