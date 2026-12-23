function panel(ctx, x, y, w, h) {
  ctx.fillStyle = 'rgba(7,16,21,.94)';
  ctx.strokeStyle = 'rgba(231,196,119,.28)';
  ctx.lineWidth = 2;
  ctx.beginPath(); ctx.roundRect(x, y, w, h, 18); ctx.fill(); ctx.stroke();
}

function shortName(value, max = 18) {
  const chars = Array.from(String(value || 'Viewer'));
  return chars.length > max ? `${chars.slice(0, max - 1).join('')}…` : chars.join('');
}

export function drawLeaderboard(ctx, entries, width, y, visual, layout = 'portrait', damageEntries = []) {
  const portrait = layout === 'portrait';
  const items = entries ?? [];
  const w = portrait ? 952 : 1120;
  const x = (width - w) / 2;
  const h = portrait ? 260 : 104;
  panel(ctx, x, y, w, h);
  ctx.save();
  ctx.textAlign = 'center';
  ctx.fillStyle = visual.gold;
  ctx.font = `400 ${portrait ? 25 : 18}px ${visual.displayFont ?? visual.titleFont}`;
  ctx.fillText(portrait ? 'BẢNG XẾP HẠNG CỔ ĐỘNG VIÊN' : 'TOP CỔ ĐỘNG VIÊN', width / 2, y + (portrait ? 31 : 26));

  if (portrait) {
    const rowTop = y + 51;
    const rowHeight = 31;
    for (let index = 0; index < 5; index += 1) {
      const entry = items[index];
      const rowY = rowTop + index * rowHeight;
      const rank = index + 1;
      const teamColor = entry?.team === 'red' ? visual.red : entry?.team === 'blue' ? visual.blue : visual.muted;
      if (index === 0) {
        ctx.fillStyle = 'rgba(231,196,119,.08)';
        ctx.beginPath(); ctx.roundRect(x + 12, rowY - 21, w - 24, 28, 9); ctx.fill();
      }
      ctx.textAlign = 'left';
      ctx.fillStyle = index === 0 ? visual.gold : visual.muted;
      ctx.font = `800 19px ${visual.numberFont ?? visual.bodyFont}`;
      ctx.fillText(String(rank).padStart(2, '0'), x + 26, rowY);
      ctx.fillStyle = teamColor;
      ctx.beginPath(); ctx.arc(x + 72, rowY - 6, 6, 0, Math.PI * 2); ctx.fill();
      ctx.fillStyle = entry ? visual.text : visual.muted;
      ctx.font = `700 22px ${visual.bodyFont}`;
      ctx.fillText(entry ? shortName(entry.displayName, 22) : 'CHỜ NGƯỜI THAM GIA', x + 92, rowY);
      ctx.textAlign = 'right';
      ctx.fillStyle = entry ? visual.gold : visual.muted;
      ctx.font = `800 19px ${visual.numberFont ?? visual.bodyFont}`;
      ctx.fillText(entry ? `${Math.round(Number(entry.coins ?? 0)).toLocaleString('vi-VN')} COIN` : '—', x + w - 180, rowY);
      ctx.fillStyle = visual.muted;
      ctx.font = `700 16px ${visual.numberFont ?? visual.bodyFont}`;
      ctx.fillText(entry ? `${Math.round(entry.damage ?? 0)} DMG` : '', x + w - 26, rowY);
    }
    const damageTop = damageEntries ?? [];
    if (damageTop.length) {
      ctx.textAlign = 'center';
      ctx.fillStyle = visual.muted;
      ctx.font = `800 14px ${visual.bodyFont}`;
      ctx.fillText('TOP SÁT THƯƠNG', width / 2, y + 226);
      ctx.fillStyle = visual.gold;
      ctx.font = `700 15px ${visual.numberFont ?? visual.bodyFont}`;
      const colWidth = (w - 48) / 3;
      for (let index = 0; index < Math.min(3, damageTop.length); index += 1) {
        const entry = damageTop[index];
        const summary = `${index + 1}. ${shortName(entry.displayName, 12)} · ${Math.round(entry.damage)} DMG`;
        ctx.fillText(summary, x + 24 + colWidth * (index + .5), y + 247, colWidth - 6);
      }
    }
  } else {
    const colWidth = w / 3;
    for (let index = 0; index < 3; index += 1) {
      const entry = items[index];
      const cx = x + colWidth * index + colWidth / 2;
      const color = index === 0 ? visual.gold : entry?.team === 'red' ? visual.red : entry?.team === 'blue' ? visual.blue : visual.muted;
      ctx.fillStyle = color;
      ctx.font = `700 23px ${visual.bodyFont}`;
      ctx.fillText(entry ? `${index + 1}. ${shortName(entry.displayName, 16)}` : `${index + 1}. ĐANG CHỜ`, cx, y + 61);
      ctx.fillStyle = entry ? visual.text : visual.muted;
      ctx.font = `800 17px ${visual.numberFont ?? visual.bodyFont}`;
      ctx.fillText(entry ? `${Math.round(entry.coins ?? 0)} COIN · ${Math.round(entry.damage ?? 0)} DMG` : '—', cx, y + 85);
    }
  }
  ctx.restore();
}
