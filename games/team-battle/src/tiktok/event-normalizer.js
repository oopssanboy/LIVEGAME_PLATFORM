import { cleanDisplayName } from '../utils/validate.js';

function firstGiftImageUrl(data) {
  const extended = data?.extendedGiftInfo ?? {};
  const gift = data?.gift ?? {};
  const candidates = [
    extended?.image?.urlList?.[0],
    extended?.image?.url_list?.[0],
    extended?.giftImage?.urlList?.[0],
    extended?.icon?.urlList?.[0],
    gift?.image?.urlList?.[0],
    gift?.icon?.urlList?.[0],
    data?.giftImageUrl,
  ];
  for (const candidate of candidates) {
    if (typeof candidate !== 'string' || !candidate.trim()) continue;
    try {
      const url = new URL(candidate);
      if (url.protocol !== 'https:') continue;
      if (!/(^|\.)tiktokcdn(-us|-eu)?\.com$|(^|\.)byteoversea\.com$|(^|\.)ibyteimg\.com$/.test(url.hostname)) continue;
      return url.href;
    } catch { /* Ignore malformed provider metadata. */ }
  }
  return null;
}

function userFields(data) {
  const user = data?.user ?? data?.sender ?? {};
  const id = user.id ?? user.userId ?? user.uid ?? user.displayId ?? user.uniqueId ?? 'anonymous';
  const displayValue = [user.nickname, user.displayId, user.uniqueId, user.unique_id]
    .find((value) => String(value ?? '').trim().length > 0) ?? 'Viewer';
  const displayName = cleanDisplayName(displayValue, 24);
  return { viewerId: String(id), displayName };
}

export function normalizeChat(data) {
  const { viewerId, displayName } = userFields(data);
  return {
    type: 'comment',
    eventId: String(data?.common?.msgId ?? data?.msgId ?? data?.eventId ?? `${viewerId}:${Date.now()}`),
    viewerId,
    displayName,
    text: String(data?.content ?? data?.comment ?? data?.text ?? '').slice(0, 300),
    receivedAt: Date.now(),
  };
}

export function normalizeGift(data) {
  const { viewerId, displayName } = userFields(data);
  const gift = data?.gift ?? {};
  const giftId = String(data?.giftId ?? data?.gift_id ?? gift.id ?? 'unknown');
  const eventId = String(data?.common?.msgId ?? data?.msgId ?? data?.eventId ?? `${viewerId}:${giftId}:${Date.now()}`);
  const giftType = Number(gift.type ?? data?.giftType ?? 0);
  const rawRepeatEnd = data?.repeatEnd;
  const repeatEnd = rawRepeatEnd === true || rawRepeatEnd === 1 || rawRepeatEnd === '1';
  const repeatCount = Math.max(1, Number(data?.repeatCount ?? data?.quantity ?? 1) || 1);
  const groupId = data?.groupId ?? data?.group_id ?? data?.gift?.groupId ?? null;
  const isStreak = giftType === 1 || rawRepeatEnd !== undefined;
  return {
    type: 'gift',
    eventId,
    streakId: groupId == null ? null : String(groupId),
    isStreak,
    repeatEnd,
    repeatCount,
    viewerId,
    displayName,
    giftId,
    giftName: cleanDisplayName(gift.name ?? data?.giftName ?? 'Gift', 32),
    giftImageUrl: firstGiftImageUrl(data),
    coinsPerGift: Math.max(0, Number(gift.diamondCount ?? data?.diamondCount ?? data?.coins ?? 0) || 0),
    receivedAt: Date.now(),
  };
}
