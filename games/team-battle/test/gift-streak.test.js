import test from 'node:test';
import assert from 'node:assert/strict';
import { GiftStreakTracker } from '../src/tiktok/gift-streak.js';

test('cumulative gift streak 1, 2, 5, repeatEnd produces exactly five gifts', () => {
  const tracker = new GiftStreakTracker();
  const base = { viewerId: 'viewer-1', giftId: 'rose', streakId: 'group-1', isStreak: true };
  const values = [
    tracker.ingest({ ...base, eventId: 'e1', repeatCount: 1, repeatEnd: false }, 1000).delta,
    tracker.ingest({ ...base, eventId: 'e2', repeatCount: 2, repeatEnd: false }, 1100).delta,
    tracker.ingest({ ...base, eventId: 'e3', repeatCount: 5, repeatEnd: false }, 1200).delta,
    tracker.ingest({ ...base, eventId: 'e4', repeatCount: 5, repeatEnd: true }, 1300).delta,
  ];
  assert.deepEqual(values, [1, 1, 3, 0]);
  assert.equal(values.reduce((sum, value) => sum + value, 0), 5);
});

test('gift streak ignores duplicate event ids and late updates after completion', () => {
  const tracker = new GiftStreakTracker();
  const base = { viewerId: 'viewer-1', giftId: 'rose', streakId: 'group-1', isStreak: true };
  assert.equal(tracker.ingest({ ...base, eventId: 'e1', repeatCount: 2, repeatEnd: false }, 1000).delta, 2);
  assert.equal(tracker.ingest({ ...base, eventId: 'e1', repeatCount: 2, repeatEnd: false }, 1001).delta, 0);
  assert.equal(tracker.ingest({ ...base, eventId: 'e2', repeatCount: 2, repeatEnd: true }, 1002).delta, 0);
  assert.equal(tracker.ingest({ ...base, eventId: 'e3', repeatCount: 3, repeatEnd: false }, 1003).delta, 0);
});

test('streak without a group id only counts the final cumulative update', () => {
  const tracker = new GiftStreakTracker();
  const base = { viewerId: 'viewer-1', giftId: 'rose', isStreak: true, streakId: null };
  assert.equal(tracker.ingest({ ...base, eventId: 'e1', repeatCount: 2, repeatEnd: false }, 1000).delta, 0);
  assert.equal(tracker.ingest({ ...base, eventId: 'e2', repeatCount: 5, repeatEnd: true }, 1001).delta, 5);
});
