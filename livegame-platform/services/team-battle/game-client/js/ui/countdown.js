export function drawCountdown(ctx, state, width, y, visual) {
  if (state?.phase !== 'WAITING') return;
  const seconds = Math.max(0, Math.ceil((state?.remainingMs ?? 0) / 1000));
  const boxW = 500;
  const boxH = 136;
  ctx.save();
  ctx.fillStyle = 'rgba(8,18,23,.94)';
  ctx.strokeStyle = 'rgba(231,196,119,.62)';
  ctx.lineWidth = 3;
  ctx.beginPath(); ctx.roundRect((width - boxW) / 2, y - 72, boxW, boxH, 24); ctx.fill(); ctx.stroke();
  ctx.textAlign = 'center';
  ctx.fillStyle = visual.gold;
  ctx.font = `400 24px ${visual.displayFont ?? visual.titleFont}`;
  ctx.fillText('TRẬN ĐẤU BẮT ĐẦU SAU', width / 2, y - 22);
  ctx.fillStyle = visual.text;
  ctx.font = `800 82px ${visual.numberFont ?? visual.bodyFont}`;
  ctx.fillText(String(seconds), width / 2, y + 55);
  ctx.restore();
}
