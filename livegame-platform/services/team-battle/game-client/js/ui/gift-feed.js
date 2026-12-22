const giftImageCache = new Map();

const ROLE_META = Object.freeze({
  basic: { label: 'TÂN BINH', color: '#D5DEE2' },
  archer: { label: 'CUNG THỦ', color: '#F4D27A' },
  tank: { label: 'TANK', color: '#B8C4CC' },
  knight: { label: 'HIỆP SĨ', color: '#E9C36A' },
  mage: { label: 'PHÁP SƯ', color: '#C8A5FF' },
  assassin: { label: 'SÁT THỦ', color: '#A9B5D8' },
  berserker: { label: 'CUỒNG CHIẾN', color: '#F18A5C' },
  paladin: { label: 'THÁNH KỴ', color: '#F2D98A' },
  warlock: { label: 'HẮC PHÁP', color: '#B76CEB' },
  druid: { label: 'DRUID', color: '#82C889' },
  necromancer: { label: 'TỬ LINH', color: '#A98CEB' },
  elementalist: { label: 'NGUYÊN TỐ', color: '#FF9B5E' },
  monk: { label: 'TU SĨ', color: '#E9D49B' },
  cryomancer: { label: 'BĂNG PHÁP', color: '#8DEBFF' },
  engineer: { label: 'KỸ SƯ', color: '#E6B86D' },
});

function giftImage(url) {
  if (!url || typeof url !== 'string' || !url.startsWith('https://')) return null;
  if (!giftImageCache.has(url)) {
    const image = new Image();
    image.crossOrigin = 'anonymous';
    image.decoding = 'async';
    image.src = url;
    giftImageCache.set(url, image);
  }
  return giftImageCache.get(url);
}

function rounded(ctx, x, y, width, height, radius = 12) {
  ctx.beginPath();
  ctx.roundRect(x, y, width, height, radius);
  ctx.fill();
  ctx.stroke();
}

function fitText(ctx, value, maxWidth) {
  const chars = Array.from(String(value ?? ''));
  if (ctx.measureText(chars.join('')).width <= maxWidth) return chars.join('');
  while (chars.length > 1 && ctx.measureText(`${chars.join('')}…`).width > maxWidth) chars.pop();
  return `${chars.join('')}…`;
}

function drawGiftSeal(ctx, x, y, accent, pulse) {
  ctx.save();
  ctx.translate(x, y);
  ctx.rotate(pulse * 0.12);
  ctx.fillStyle = 'rgba(237,190,95,.16)';
  ctx.strokeStyle = accent;
  ctx.lineWidth = 2;
  ctx.beginPath();
  ctx.arc(0, 0, 16 + pulse * 2, 0, Math.PI * 2);
  ctx.fill(); ctx.stroke();
  ctx.fillStyle = '#F3D58D';
  ctx.fillRect(-7, -5, 14, 12);
  ctx.fillRect(-2, -9, 4, 18);
  ctx.strokeStyle = '#FFF0C7';
  ctx.lineWidth = 2;
  ctx.beginPath();
  ctx.arc(-3, -7, 5, Math.PI, 0);
  ctx.arc(3, -7, 5, Math.PI, 0);
  ctx.stroke();
  ctx.restore();
}

function drawRolePill(ctx, label, color, xRight, y, compact = false) {
  const fontSize = compact ? 11 : 13;
  ctx.font = `800 ${fontSize}px Arial, sans-serif`;
  const width = Math.ceil(ctx.measureText(label).width) + (compact ? 14 : 18);
  const height = compact ? 20 : 23;
  const x = xRight - width;
  ctx.fillStyle = `${color}20`;
  ctx.strokeStyle = `${color}99`;
  ctx.lineWidth = 1;
  rounded(ctx, x, y, width, height, 8);
  ctx.fillStyle = color;
  ctx.textAlign = 'center';
  ctx.textBaseline = 'middle';
  ctx.fillText(label, x + width / 2, y + height / 2 + .5);
  return x;
}

function drawGiftCard(ctx, gift, x, y, width, height, portrait, now, visual) {
  const accent = gift.team === 'red' ? visual.red : visual.blue;
  const age = Math.max(0, now - Number(gift.receivedAt || now));
  const pulse = Math.max(0, 1 - age / 1200);
  const role = ROLE_META[gift.unitType] ?? { label: 'VIỆN BINH', color: visual.gold };
  const roleX = x + width - 12;
  const iconSize = portrait ? 42 : 38;
  const iconX = x + 9;
  const textX = x + (portrait ? 61 : 55);
  const topY = y + (portrait ? 25 : 21);
  const bottomY = y + (portrait ? 53 : 44);

  ctx.save();
  ctx.beginPath();
  ctx.roundRect(x, y, width, height, 11);
  ctx.clip();
  ctx.fillStyle = 'rgba(13,24,29,.97)';
  ctx.fillRect(x, y, width, height);
  ctx.fillStyle = `rgba(${gift.team === 'red' ? '255,128,109' : '98,184,255'},.07)`;
  ctx.fillRect(x, y, 4, height);

  const icon = giftImage(gift.giftImageUrl);
  if (icon?.complete && icon.naturalWidth > 0) {
    ctx.save();
    ctx.shadowColor = accent;
    ctx.shadowBlur = 10;
    ctx.drawImage(icon, iconX, y + (height - iconSize) / 2, iconSize, iconSize);
    ctx.restore();
  } else {
    drawGiftSeal(ctx, iconX + iconSize / 2, y + height / 2, accent, pulse);
  }

  const quantity = Math.max(1, Number(gift.quantity) || 1);
  const coinLabel = `${Number(gift.coins || 0).toLocaleString('vi-VN')} COIN`;
  ctx.textBaseline = 'middle';
  ctx.textAlign = 'left';
  ctx.font = `800 ${portrait ? 16 : 15}px Arial, sans-serif`;
  ctx.fillStyle = accent;
  const coinWidth = ctx.measureText(coinLabel).width;
  const nameMaxWidth = Math.max(70, roleX - textX - coinWidth - 28);
  ctx.fillText(fitText(ctx, gift.displayName || 'Viewer', nameMaxWidth), textX, topY);

  ctx.textAlign = 'right';
  ctx.font = `800 ${portrait ? 14 : 13}px Arial, sans-serif`;
  ctx.fillStyle = visual.gold;
  ctx.fillText(coinLabel, roleX, topY);

  ctx.textAlign = 'left';
  ctx.font = `700 ${portrait ? 14 : 13}px Arial, sans-serif`;
  ctx.fillStyle = visual.text;
  const rolePillX = roleX - (portrait ? 112 : 104);
  const giftTextMaxWidth = Math.max(65, rolePillX - textX - 10);
  const giftLabel = `${gift.giftName || 'Quà tặng'} ×${quantity}`;
  ctx.fillText(fitText(ctx, giftLabel, giftTextMaxWidth), textX, bottomY);
  drawRolePill(ctx, `${role.label} ×${Math.max(1, Number(gift.unitCount) || 1)}`, role.color, roleX, y + (portrait ? 43 : 34), !portrait);
  ctx.restore();
}

export function drawGiftFeed(ctx, gifts, dimensions, layout, visual, now = Date.now()) {
  const portrait = layout === 'portrait';
  const visibleCount = portrait ? 2 : 3;
  // Game snapshots already keep recentGifts newest-first. Avoid filter/sort/
  // Array.from allocations on every animation frame.
  const source = Array.isArray(gifts) ? gifts : [];
  let freshCount = 0;
  for (const gift of source) {
    if (now - Number(gift.receivedAt || now) >= 18000) break;
    freshCount += 1;
  }
  const count = Math.min(visibleCount, freshCount);
  const start = freshCount > count && count > 0
    ? (Math.floor(now / 3200) * count) % freshCount
    : 0;

  const x = portrait ? 64 : 180;
  const y = portrait ? 1248 : 792;
  const w = portrait ? 952 : 1560;
  const h = portrait ? 84 : 68;
  const gap = portrait ? 12 : 14;
  const cardW = (w - 20 - gap * (visibleCount - 1)) / visibleCount;

  ctx.save();
  ctx.fillStyle = 'rgba(5,13,18,.96)';
  ctx.strokeStyle = 'rgba(231,196,119,.64)';
  ctx.lineWidth = 2;
  rounded(ctx, x, y, w, h, 15);

  if (count === 0) {
    ctx.textAlign = 'center';
    ctx.textBaseline = 'middle';
    ctx.fillStyle = visual.muted;
    ctx.font = `800 ${portrait ? 17 : 15}px Arial, sans-serif`;
    ctx.fillText('QUÀ TẶNG TIKTOK LIVE SẼ HIỂN THỊ TẠI ĐÂY', x + w / 2, y + h / 2);
    ctx.restore();
    return;
  }

  for (let index = 0; index < count; index += 1) {
    const gift = source[(start + index) % freshCount];
    const cardX = x + 10 + index * (cardW + gap);
    drawGiftCard(ctx, gift, cardX, y + 7, cardW, h - 14, portrait, now, visual);
  }
  ctx.restore();
}
