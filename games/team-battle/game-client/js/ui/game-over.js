export function drawGameOver(ctx, state, width, height, visual, layout = 'portrait') {
  if (state?.phase !== 'RESULT') return;
  const winner = state.winner;
  const label = winner === 'draw' || !winner ? 'TRẬN ĐẤU KẾT THÚC' : winner === 'blue' ? 'TEAM XANH CHIẾN THẮNG' : 'TEAM ĐỎ CHIẾN THẮNG';
  const color = winner === 'red' ? visual.red : winner === 'blue' ? visual.blue : visual.gold;
  const boxW = layout === 'portrait' ? width * .84 : width * .52;
  const boxH = layout === 'portrait' ? 180 : 170;
  const x = (width - boxW) / 2;
  const y = layout === 'portrait' ? height * .43 : height * .39;
  ctx.save();
  ctx.fillStyle = 'rgba(6,14,19,.94)';
  ctx.strokeStyle = color;
  ctx.lineWidth = 4;
  ctx.beginPath(); ctx.roundRect(x, y, boxW, boxH, 28); ctx.fill(); ctx.stroke();
  ctx.textAlign = 'center';
  ctx.fillStyle = color;
  ctx.font = `400 ${layout === 'portrait' ? 48 : 54}px ${visual.displayFont ?? visual.titleFont}`;
  ctx.fillText(label, width / 2, y + 78);
  ctx.fillStyle = visual.text;
  ctx.font = `600 ${layout === 'portrait' ? 25 : 24}px ${visual.bodyFont}`;
  ctx.fillText('Trận tiếp theo sẽ bắt đầu tự động', width / 2, y + 126);
  ctx.restore();
}
