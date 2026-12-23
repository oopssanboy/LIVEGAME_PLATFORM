export function drawTikTokStatus(ctx, state, dimensions, layout, visual) {
  const status = state?.statuses?.tiktok;
  if (!status) return;
  const simulator = status.state === 'simulator';
  const connected = Boolean(status.connected);
  const isError = !connected && !simulator;
  const message = simulator
    ? 'MÔ PHỎNG  ·  ĐANG KIỂM THỬ'
    : connected
      ? 'TIKTOK LIVE  ·  ĐÃ KẾT NỐI'
      : status.state === 'reconnecting'
        ? 'TIKTOK LIVE  ·  ĐANG KẾT NỐI LẠI'
        : 'CHƯA KẾT NỐI TIKTOK LIVE';
  const portrait = layout === 'portrait';
  const boxWidth = portrait ? 350 : 370;
  // Place the small source badge on the arena's upper rail, not in the timer slot.
  const boxX = portrait ? 87 : 230;
  const y = portrait ? 566 : 197;
  const color = isError ? visual.danger : simulator ? visual.gold : visual.green;

  ctx.save();
  ctx.fillStyle = isError ? 'rgba(43,17,19,.94)' : 'rgba(7,18,21,.94)';
  ctx.strokeStyle = `${color}88`;
  ctx.lineWidth = 2;
  ctx.beginPath(); ctx.roundRect(boxX, y, boxWidth, 34, 11); ctx.fill(); ctx.stroke();
  ctx.fillStyle = color;
  ctx.textAlign = 'center';
  ctx.textBaseline = 'middle';
  ctx.font = `900 ${portrait ? 15 : 14}px ${visual.bodyFont}`;
  ctx.fillText(message, boxX + boxWidth / 2, y + 18, boxWidth - 18);
  ctx.restore();
}
