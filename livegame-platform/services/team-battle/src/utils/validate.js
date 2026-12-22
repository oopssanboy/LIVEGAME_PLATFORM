export function cleanDisplayName(value, maxLength = 24) {
  const text = String(value ?? '')
    .replace(/[\u0000-\u001F\u007F]/g, '')
    .replace(/[<>]/g, '')
    .replace(/\s+/g, ' ')
    .trim();
  const blockedTerms = String(process.env.DISPLAY_NAME_BLOCKLIST || '')
    .split(',').map((term) => term.trim().toLocaleLowerCase('vi')).filter(Boolean);
  const normalized = text.toLocaleLowerCase('vi');
  if (blockedTerms.some((term) => normalized.includes(term))) return 'Viewer';
  return Array.from(text).slice(0, maxLength).join('');
}

export function safeInteger(value, fallback = 0, min = 0, max = Number.MAX_SAFE_INTEGER) {
  const parsed = Number(value);
  if (!Number.isFinite(parsed)) return fallback;
  return Math.min(max, Math.max(min, Math.floor(parsed)));
}

export function normalizeTeam(value) {
  const team = String(value ?? '').toLowerCase();
  return team === 'blue' || team === 'red' ? team : null;
}

export function normalizeComment(value) {
  return String(value ?? '').normalize('NFKC').trim().toLowerCase();
}
