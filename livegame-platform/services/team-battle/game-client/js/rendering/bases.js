import { GAME_ASSETS } from './assets.js';

function stoneBlock(ctx, x, y, w, h, fill = '#B8B39E') {
  ctx.fillStyle = fill;
  ctx.strokeStyle = '#514D43';
  ctx.lineWidth = 4;
  ctx.beginPath(); ctx.roundRect(x, y, w, h, 7); ctx.fill(); ctx.stroke();
  ctx.strokeStyle = 'rgba(62,58,49,.28)';
  ctx.lineWidth = 2;
  ctx.beginPath(); ctx.moveTo(x + 7, y + h * .52); ctx.lineTo(x + w - 7, y + h * .52); ctx.stroke();
}

function drawBanner(ctx, x, y, color, scale) {
  ctx.save();
  ctx.scale(scale, scale);
  ctx.strokeStyle = '#453D30'; ctx.lineWidth = 5;
  ctx.beginPath(); ctx.moveTo(x, y); ctx.lineTo(x, y - 86); ctx.stroke();
  ctx.fillStyle = color; ctx.strokeStyle = 'rgba(21,24,24,.84)'; ctx.lineWidth = 2;
  ctx.beginPath(); ctx.moveTo(x + 2, y - 82); ctx.lineTo(x + 45, y - 69); ctx.lineTo(x + 2, y - 54); ctx.closePath(); ctx.fill(); ctx.stroke();
  ctx.fillStyle = '#F0D89B';
  ctx.beginPath(); ctx.arc(x + 14, y - 69, 4, 0, Math.PI * 2); ctx.fill();
  ctx.restore();
}

function drawCastle(ctx, team, x, y, scale, visual, critical, now) {
  const color = team === 'blue' ? visual.blue : visual.red;
  const dark = team === 'blue' ? visual.blueDark : visual.redDark;
  ctx.save();
  ctx.translate(x, y);
  ctx.scale(scale, scale);

  ctx.fillStyle = 'rgba(0,0,0,.38)';
  ctx.beginPath(); ctx.ellipse(0, 67, 110, 26, 0, 0, Math.PI * 2); ctx.fill();
  ctx.fillStyle = '#746F5E'; ctx.strokeStyle = '#3D3C36'; ctx.lineWidth = 6;
  ctx.beginPath(); ctx.roundRect(-104, -16, 208, 88, 10); ctx.fill(); ctx.stroke();

  stoneBlock(ctx, -91, -24, 56, 96, '#C8C1AA');
  stoneBlock(ctx, 35, -24, 56, 96, '#C8C1AA');
  stoneBlock(ctx, -62, -52, 124, 100, '#BDB69F');

  // Crenellations and tower roofs.
  ctx.fillStyle = '#8F8872'; ctx.strokeStyle = '#4C493F'; ctx.lineWidth = 4;
  for (const cx of [-89, -61, -33, -5, 23, 51, 79]) {
    ctx.beginPath(); ctx.roundRect(cx, -64, 20, 17, 3); ctx.fill(); ctx.stroke();
  }
  ctx.fillStyle = '#555A55';
  for (const tx of [-63, 63]) {
    ctx.beginPath(); ctx.moveTo(tx - 34, -24); ctx.lineTo(tx, -77); ctx.lineTo(tx + 34, -24); ctx.closePath(); ctx.fill(); ctx.stroke();
  }

  // Main gate, portcullis and warm window light.
  ctx.fillStyle = '#342D26'; ctx.strokeStyle = '#5B4937'; ctx.lineWidth = 5;
  ctx.beginPath(); ctx.roundRect(-24, 14, 48, 58, 22); ctx.fill(); ctx.stroke();
  ctx.fillStyle = '#D0A65A';
  ctx.fillRect(-19, 27, 38, 4);
  ctx.fillStyle = '#E7C477';
  for (const wx of [-75, -47, 47, 75]) {
    ctx.beginPath(); ctx.roundRect(wx - 5, -5, 10, 22, 4); ctx.fill();
  }
  ctx.strokeStyle = '#514A3D'; ctx.lineWidth = 3;
  ctx.beginPath(); ctx.moveTo(-19, 42); ctx.lineTo(19, 42); ctx.moveTo(-13, 28); ctx.lineTo(-13, 68); ctx.moveTo(0, 28); ctx.lineTo(0, 68); ctx.moveTo(13, 28); ctx.lineTo(13, 68); ctx.stroke();

  drawBanner(ctx, -65, -75, color, 1);
  drawBanner(ctx, 65, -75, color, 1);
  ctx.fillStyle = dark;
  ctx.strokeStyle = '#252A2A'; ctx.lineWidth = 3;
  ctx.beginPath(); ctx.roundRect(-52, 48, 104, 26, 9); ctx.fill(); ctx.stroke();
  ctx.fillStyle = '#F4EAD0';
  ctx.textAlign = 'center'; ctx.textBaseline = 'middle';
  ctx.font = '900 15px "Segoe UI", Arial, sans-serif';
  ctx.fillText(team === 'blue' ? 'XANH' : 'ĐỎ', 0, 61);

  if (critical) {
    const glow = 0.25 + (Math.sin(now / 170) + 1) * 0.2;
    ctx.globalAlpha = glow;
    ctx.fillStyle = '#FF574D';
    ctx.beginPath(); ctx.arc(0, 8, 112, 0, Math.PI * 2); ctx.fill();
  }
  ctx.restore();
}

export function drawBase(ctx, team, base, position, visual, critical = false, now = 0, layout = 'portrait') {
  if (!base || !position) return;
  const pulse = critical ? 0.88 + (Math.sin(now / 180) + 1) * 0.06 : 1;
  const scale = layout === 'portrait' ? 0.72 : 0.98;
  ctx.save();
  ctx.globalAlpha = pulse;
  const sprite = GAME_ASSETS.structure(team);
  const modelSize = layout === 'portrait' ? 190 : 320;
  const groundY = position.y + (layout === 'portrait' ? 35 : 56);

  if (sprite?.complete && sprite.naturalWidth > 0) {
    // Model image is a square transparent render of the GLB. Its visible castle
    // occupies the middle of that square, so align its feet to the arena floor.
    ctx.save();
    ctx.shadowColor = 'rgba(0,0,0,.44)';
    ctx.shadowBlur = 18;
    ctx.shadowOffsetY = 10;
    ctx.filter = team === 'blue' ? 'hue-rotate(220deg) saturate(1.08)' : 'none';
    ctx.drawImage(sprite, position.x - modelSize / 2, groundY - modelSize * .82, modelSize, modelSize);
    ctx.restore();
  } else {
    drawCastle(ctx, team, position.x, position.y, scale, visual, critical, now);
  }

  const teamColor = team === 'blue' ? visual.blue : visual.red;
  ctx.strokeStyle = teamColor;
  ctx.lineWidth = critical ? 8 : 4;
  ctx.globalAlpha = critical ? pulse : .86;
  ctx.beginPath(); ctx.ellipse(position.x, groundY, modelSize * .34, 13 * scale, 0, 0, Math.PI * 2); ctx.stroke();
  if (critical) {
    ctx.globalAlpha = .24 + (Math.sin(now / 170) + 1) * .08;
    ctx.fillStyle = visual.danger;
    ctx.beginPath(); ctx.ellipse(position.x, groundY, modelSize * .42, 22 * scale, 0, 0, Math.PI * 2); ctx.fill();
  }
  ctx.restore();
}
