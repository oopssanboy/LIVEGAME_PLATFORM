import test from 'node:test';
import assert from 'node:assert/strict';
import os from 'node:os';
import path from 'node:path';
import fs from 'node:fs/promises';
import { MatchLog } from '../src/persist/match-log.js';

test('gift normal and deferred queues persist and restore after restart', async () => {
  const dir = await fs.mkdtemp(path.join(os.tmpdir(), 'team-battle-queue-'));
  try {
    const log = new MatchLog(dir);
    const payload = {
      giftQueue: [{ team: 'blue', unitType: 'basic', source: 'gift', viewer: { viewerId: 'u1', displayName: 'A', team: 'blue' }, remaining: 3 }],
      deferredGiftQueue: [{ team: 'red', unitType: 'mage', source: 'gift', viewer: { viewerId: 'u2', displayName: 'B', team: 'red' }, remaining: 9 }],
      pendingGiftHistory: [{ viewerId: 'viewer-1', displayName: 'A', team: 'blue', coins: 50, quantity: 1 }],
    };
    await log.saveGiftQueues(payload);
    assert.deepEqual(await log.loadGiftQueues(), payload);

    const knightPayload = { giftQueue: [{ team: 'blue', unitType: 'knight', source: 'gift', viewer: { viewerId: 'u3', displayName: 'K', team: 'blue' }, remaining: 1 }], deferredGiftQueue: [], pendingGiftHistory: [] };
    await log.saveGiftQueues(knightPayload);
    assert.deepEqual(await log.loadGiftQueues(), knightPayload);
  } finally {
    await fs.rm(dir, { recursive: true, force: true });
  }
});
