import test from 'node:test';
import assert from 'node:assert/strict';
import os from 'node:os';
import path from 'node:path';
import fs from 'node:fs/promises';
import { SeriesTracker } from '../src/domain/series-tracker.js';

test('series score and winning streak survive a process restart', async () => {
  const dir = await fs.mkdtemp(path.join(os.tmpdir(), 'team-battle-series-'));
  const file = path.join(dir, 'series.json');
  try {
    const tracker = new SeriesTracker(file);
    await tracker.load();
    await tracker.record('blue');
    await tracker.record('blue');
    await tracker.record('red');
    const restored = new SeriesTracker(file);
    await restored.load();
    assert.deepEqual(restored.snapshot(), {
      blueWins: 2, redWins: 1, blueStreak: 0, redStreak: 1, matches: 3,
    });
  } finally {
    await fs.rm(dir, { recursive: true, force: true });
  }
});
