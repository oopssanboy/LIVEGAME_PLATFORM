import test from 'node:test';
import assert from 'node:assert/strict';
import { normalizeChat, normalizeGift } from '../src/tiktok/event-normalizer.js';

test('chat normalizer accepts the provider content field and sanitizes display name', () => {
  const result = normalizeChat({
    common: { msgId: 'chat-1' },
    user: { id: 'u-1', nickname: 'A <Admin>' },
    content: '!blue',
  });
  assert.equal(result.type, 'comment');
  assert.equal(result.eventId, 'chat-1');
  assert.equal(result.viewerId, 'u-1');
  assert.equal(result.displayName, 'A Admin');
  assert.equal(result.text, '!blue');
});

test('gift normalizer carries streak group, repeatEnd, gift id and coin value', () => {
  const result = normalizeGift({
    common: { msgId: 'gift-1' },
    user: { id: 'u-2', nickname: 'Gift User' },
    giftId: 5655,
    gift: { id: 5655, name: 'Rose', diamondCount: 10, type: 1 },
    groupId: 'streak-1',
    repeatCount: 5,
    repeatEnd: true,
  });
  assert.equal(result.eventId, 'gift-1');
  assert.equal(result.giftId, '5655');
  assert.equal(result.coinsPerGift, 10);
  assert.equal(result.streakId, 'streak-1');
  assert.equal(result.repeatCount, 5);
  assert.equal(result.repeatEnd, true);
  assert.equal(result.isStreak, true);
});


test('gift normalizer carries TikTok CDN gift art when extended gift metadata is available', () => {
  const result = normalizeGift({
    common: { msgId: 'gift-image-1' },
    user: { id: 'u-image', nickname: 'Image Gift' },
    giftId: 123,
    gift: { id: 123, name: 'Galaxy', diamondCount: 100, type: 0 },
    extendedGiftInfo: { image: { urlList: ['https://p16-sign-va.tiktokcdn.com/gift.png'] } },
    repeatCount: 1,
    repeatEnd: true,
  });
  assert.equal(result.giftImageUrl, 'https://p16-sign-va.tiktokcdn.com/gift.png');
});

test('gift image normalizer rejects insecure and non-TikTok image URLs', () => {
  const insecure = normalizeGift({ gift: { name: 'Rose', diamondCount: 1, image: { urlList: ['http://p16-sign-va.tiktokcdn.com/rose.png'] } } });
  const foreign = normalizeGift({ gift: { name: 'Rose', diamondCount: 1, image: { urlList: ['https://example.com/rose.png'] } } });
  assert.equal(insecure.giftImageUrl, null);
  assert.equal(foreign.giftImageUrl, null);
});
