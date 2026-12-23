import { GAME_ASSETS } from './assets.js';
import { groupArmyForDisplay } from './army-lod.js';

const UNIT_SIZES = Object.freeze({
  basic: 28, archer: 31, tank: 38, knight: 35, mage: 34,
  assassin: 29, berserker: 37, paladin: 36, warlock: 35,
  druid: 34, necromancer: 35, elementalist: 34, monk: 32, cryomancer: 34, engineer: 36,
});

function rounded(ctx, x, y, width, height, radius) {
  ctx.beginPath();
  ctx.roundRect(x, y, width, height, radius);
  ctx.fill();
  ctx.stroke();
}

function drawPennant(ctx, teamColor, size, mirrored = false, now = 0) {
  const direction = mirrored ? -1 : 1;
  const poleX = direction * size * 0.66;
  ctx.save();
  ctx.lineCap = 'round';
  ctx.strokeStyle = '#362F27';
  ctx.lineWidth = 3;
  ctx.beginPath(); ctx.moveTo(poleX, -size * 1.2); ctx.lineTo(poleX, -size * 2.1); ctx.stroke();
  ctx.fillStyle = teamColor;
  ctx.strokeStyle = 'rgba(15,20,22,.9)';
  ctx.lineWidth = 2;
  const flutter = Math.sin(now / 115 + size * .13) * size * .12;
  ctx.beginPath();
  ctx.moveTo(poleX, -size * 2.04);
  ctx.quadraticCurveTo(poleX + direction * (size * .30 + flutter), -size * 2.08, poleX + direction * (size * .58 + flutter), -size * 1.89);
  ctx.quadraticCurveTo(poleX + direction * (size * .30 - flutter), -size * 1.78, poleX, -size * 1.70);
  ctx.closePath(); ctx.fill(); ctx.stroke();
  ctx.restore();
}

function drawKnightOverlay(ctx, size, teamColor) {
  ctx.save();
  ctx.lineJoin = 'round'; ctx.lineCap = 'round';
  ctx.fillStyle = '#C59B4C'; ctx.strokeStyle = '#202A31'; ctx.lineWidth = 3;
  ctx.beginPath();
  ctx.moveTo(-size * .54, -size * .12); ctx.lineTo(-size * 1.16, -size * .30);
  ctx.lineTo(-size * 1.13, size * .50); ctx.lineTo(-size * .84, size * .82);
  ctx.lineTo(-size * .52, size * .52); ctx.closePath(); ctx.fill(); ctx.stroke();
  ctx.fillStyle = teamColor;
  ctx.beginPath(); ctx.moveTo(-size * .82, -size * .05); ctx.lineTo(-size * .94, size * .36);
  ctx.lineTo(-size * .82, size * .56); ctx.lineTo(-size * .68, size * .37); ctx.closePath(); ctx.fill();
  ctx.strokeStyle = '#FFF1CE'; ctx.lineWidth = Math.max(4, size * .13);
  ctx.beginPath(); ctx.moveTo(size * .45, size * .26); ctx.lineTo(size * 1.02, -size * .98); ctx.stroke();
  ctx.strokeStyle = '#A77B3B'; ctx.lineWidth = Math.max(5, size * .18);
  ctx.beginPath(); ctx.moveTo(size * .46, size * .26); ctx.lineTo(size * .76, size * .39); ctx.stroke();
  ctx.fillStyle = '#F2D48B'; ctx.strokeStyle = '#28313A'; ctx.lineWidth = 2;
  ctx.beginPath(); ctx.moveTo(-size * .30, -size * 1.05); ctx.lineTo(0, -size * 1.55); ctx.lineTo(size * .30, -size * 1.05); ctx.closePath(); ctx.fill(); ctx.stroke();
  ctx.restore();
}

function drawMageOverlay(ctx, size, now, quality = 0) {
  const pulse = .82 + Math.sin(now / 150) * .18;
  ctx.save(); ctx.lineJoin = 'round'; ctx.lineCap = 'round';
  ctx.fillStyle = '#554078'; ctx.strokeStyle = '#211A32'; ctx.lineWidth = 3;
  ctx.beginPath(); ctx.moveTo(-size * .56, -size * 1.72);
  ctx.quadraticCurveTo(-size * .08, -size * 1.95, size * .52, -size * 1.70);
  ctx.lineTo(size * .36, -size * 1.42); ctx.lineTo(-size * .40, -size * 1.42); ctx.closePath(); ctx.fill(); ctx.stroke();
  ctx.beginPath(); ctx.moveTo(-size * .10, -size * 1.55);
  ctx.quadraticCurveTo(size * .28, -size * 2.52, size * .72, -size * 2.18);
  ctx.quadraticCurveTo(size * .32, -size * 2.08, size * .16, -size * 1.52); ctx.closePath(); ctx.fill(); ctx.stroke();
  ctx.strokeStyle = '#98764B'; ctx.lineWidth = Math.max(4, size * .13);
  ctx.beginPath(); ctx.moveTo(size * .72, -size * .06); ctx.lineTo(size * .94, -size * 2.18); ctx.stroke();
  ctx.strokeStyle = '#D6B77E'; ctx.lineWidth = 2;
  ctx.beginPath(); ctx.moveTo(size * .72, -size * .06); ctx.lineTo(size * .94, -size * 2.18); ctx.stroke();
  if (quality === 0) { ctx.shadowColor = '#B98BFF'; ctx.shadowBlur = 18 * pulse; }
  ctx.fillStyle = '#D7BCFF'; ctx.beginPath(); ctx.arc(size * .94, -size * 2.22, size * .20 * pulse, 0, Math.PI * 2); ctx.fill();
  ctx.shadowBlur = 0;
  ctx.strokeStyle = 'rgba(210,183,255,.8)'; ctx.lineWidth = 2;
  ctx.beginPath(); ctx.arc(size * .94, -size * 2.22, size * .31, now / 220, now / 220 + Math.PI * 1.5); ctx.stroke();
  ctx.restore();
}

function drawAssassinOverlay(ctx, size, now) {
  ctx.save(); ctx.lineJoin = 'round'; ctx.lineCap = 'round';
  // Dark hood and split scarf silhouette.
  ctx.fillStyle = '#20283C'; ctx.strokeStyle = '#0B111B'; ctx.lineWidth = 3;
  ctx.beginPath(); ctx.moveTo(-size * .48, -size * .48); ctx.lineTo(-size * .12, -size * 1.34);
  ctx.lineTo(size * .48, -size * .50); ctx.lineTo(size * .30, -size * .25); ctx.lineTo(-size * .34, -size * .25); ctx.closePath(); ctx.fill(); ctx.stroke();
  ctx.fillStyle = '#9DAED8'; ctx.beginPath(); ctx.moveTo(-size * .35, -size * .26); ctx.lineTo(size * .32, -size * .26); ctx.lineTo(size * .16, -size * .12); ctx.lineTo(-size * .20, -size * .12); ctx.closePath(); ctx.fill();
  const gleam = .7 + .3 * Math.sin(now / 90);
  ctx.shadowColor = '#A9B5D8'; ctx.shadowBlur = 8 * gleam;
  ctx.strokeStyle = '#E6EEFF'; ctx.lineWidth = Math.max(3, size * .12);
  ctx.beginPath(); ctx.moveTo(size * .44, size * .1); ctx.lineTo(size * .98, -size * .9); ctx.stroke();
  ctx.beginPath(); ctx.moveTo(-size * .42, size * .12); ctx.lineTo(-size * .91, -size * .72); ctx.stroke();
  ctx.shadowBlur = 0;
  ctx.strokeStyle = '#61729C'; ctx.lineWidth = 3;
  ctx.beginPath(); ctx.moveTo(size * .44, size * .1); ctx.lineTo(size * .22, size * .27); ctx.moveTo(-size * .42, size * .12); ctx.lineTo(-size * .20, size * .29); ctx.stroke();
  ctx.restore();
}

function drawBerserkerOverlay(ctx, size, now, raging) {
  ctx.save(); ctx.lineJoin = 'round'; ctx.lineCap = 'round';
  const heat = raging ? .75 + .25 * Math.sin(now / 65) : .5;
  ctx.strokeStyle = '#63352D'; ctx.lineWidth = Math.max(5, size * .18);
  ctx.beginPath(); ctx.moveTo(size * .50, size * .22); ctx.lineTo(size * 1.02, -size * .82); ctx.stroke();
  ctx.fillStyle = '#A7AEB2'; ctx.strokeStyle = '#27343A'; ctx.lineWidth = 3;
  ctx.beginPath(); ctx.moveTo(size * .78, -size * .84); ctx.lineTo(size * 1.27, -size * .98);
  ctx.lineTo(size * 1.18, -size * .55); ctx.lineTo(size * .84, -size * .44); ctx.closePath(); ctx.fill(); ctx.stroke();
  ctx.fillStyle = '#7D4638'; ctx.strokeStyle = '#2C2424';
  ctx.beginPath(); ctx.moveTo(-size * .46, -size * .55); ctx.lineTo(-size * .70, -size * 1.04);
  ctx.lineTo(-size * .18, -size * .90); ctx.closePath(); ctx.fill(); ctx.stroke();
  ctx.fillStyle = '#F18A5C'; ctx.globalAlpha = heat;
  ctx.beginPath(); ctx.arc(size * .38, -size * .30, size * .12, 0, Math.PI * 2); ctx.fill();
  ctx.beginPath(); ctx.arc(-size * .38, -size * .30, size * .12, 0, Math.PI * 2); ctx.fill();
  ctx.restore();
}

function drawPaladinOverlay(ctx, size, now, quality = 0) {
  ctx.save(); ctx.lineJoin = 'round'; ctx.lineCap = 'round';
  // Gold halo, white tabard cross and a luminous shield.
  ctx.strokeStyle = '#F6E5A7'; ctx.lineWidth = 4;
  ctx.beginPath(); ctx.ellipse(0, -size * 1.12, size * .42, size * .16, 0, 0, Math.PI * 2); ctx.stroke();
  ctx.fillStyle = '#E7DAB7'; ctx.strokeStyle = '#725C31'; ctx.lineWidth = 3;
  ctx.beginPath(); ctx.moveTo(-size * .12, -size * .90); ctx.lineTo(size * .12, -size * .90);
  ctx.lineTo(size * .12, -size * .48); ctx.lineTo(-size * .12, -size * .48); ctx.closePath(); ctx.fill(); ctx.stroke();
  ctx.fillStyle = '#D8B65D';
  ctx.fillRect(-size * .31, -size * .78, size * .62, size * .14);
  ctx.fillStyle = '#E7C86F'; ctx.strokeStyle = '#3C3326';
  ctx.beginPath(); ctx.moveTo(-size * .55, -size * .05); ctx.lineTo(-size * 1.02, -size * .26);
  ctx.lineTo(-size * 1.05, size * .48); ctx.lineTo(-size * .76, size * .76);
  ctx.lineTo(-size * .50, size * .48); ctx.closePath(); ctx.fill(); ctx.stroke();
  if (quality === 0) { ctx.shadowColor = '#FFE6A0'; ctx.shadowBlur = 12 + Math.sin(now / 160) * 4; }
  ctx.fillStyle = '#FFF7D6';
  ctx.fillRect(-size * .80, size * .02, size * .12, size * .43);
  ctx.fillRect(-size * .94, size * .16, size * .40, size * .12);
  ctx.restore();
}

function drawWarlockOverlay(ctx, size, now, quality = 0) {
  ctx.save(); ctx.lineJoin = 'round'; ctx.lineCap = 'round';
  ctx.fillStyle = '#352449'; ctx.strokeStyle = '#140D20'; ctx.lineWidth = 3;
  ctx.beginPath(); ctx.moveTo(-size * .52, -size * .52); ctx.lineTo(0, -size * 1.72);
  ctx.lineTo(size * .62, -size * .45); ctx.lineTo(size * .28, -size * .26); ctx.lineTo(-size * .30, -size * .26); ctx.closePath(); ctx.fill(); ctx.stroke();
  ctx.strokeStyle = '#4E3D61'; ctx.lineWidth = Math.max(4, size * .15);
  ctx.beginPath(); ctx.moveTo(size * .67, -size * .04); ctx.lineTo(size * .88, -size * 1.82); ctx.stroke();
  if (quality === 0) { ctx.shadowColor = '#9F5DCE'; ctx.shadowBlur = 18; }
  ctx.fillStyle = '#D4A5FF'; ctx.beginPath(); ctx.arc(size * .88, -size * 1.84, size * .23 * (.86 + .14 * Math.sin(now / 100)), 0, Math.PI * 2); ctx.fill();
  ctx.shadowBlur = 0;
  ctx.strokeStyle = '#C78BFF'; ctx.lineWidth = 2;
  for (let index = 0; index < 3; index += 1) {
    const angle = now / 260 + index * Math.PI * 2 / 3;
    ctx.beginPath(); ctx.arc(size * .88 + Math.cos(angle) * size * .34, -size * 1.84 + Math.sin(angle) * size * .34, 3, 0, Math.PI * 2); ctx.stroke();
  }
  ctx.restore();
}


function drawDruidOverlay(ctx, size, now, quality = 0) {
  ctx.save();
  ctx.lineJoin = 'round'; ctx.lineCap = 'round';
  ctx.fillStyle = '#34533B'; ctx.strokeStyle = '#1C3328'; ctx.lineWidth = 3;
  ctx.beginPath(); ctx.moveTo(-size * .48, -size * .48); ctx.lineTo(-size * .20, -size * 1.12);
  ctx.lineTo(0, -size * .88); ctx.lineTo(size * .23, -size * 1.2); ctx.lineTo(size * .52, -size * .42); ctx.closePath(); ctx.fill(); ctx.stroke();
  ctx.strokeStyle = '#795C35'; ctx.lineWidth = Math.max(4, size * .16);
  ctx.beginPath(); ctx.moveTo(size * .62, size * .12); ctx.quadraticCurveTo(size * .95, -size * .65, size * .76, -size * 1.65); ctx.stroke();
  if (quality === 0) { ctx.shadowColor = '#8BD99B'; ctx.shadowBlur = 12; }
  ctx.fillStyle = '#A5E6A8';
  for (let index = 0; index < 3; index += 1) {
    const angle = now / 450 + index * Math.PI * 2 / 3;
    ctx.beginPath(); ctx.ellipse(size * .76 + Math.cos(angle) * size * .22, -size * 1.70 + Math.sin(angle) * size * .22, size * .12, size * .21, angle, 0, Math.PI * 2); ctx.fill();
  }
  ctx.restore();
}

function drawNecromancerOverlay(ctx, size, now, quality = 0) {
  ctx.save(); ctx.lineJoin = 'round'; ctx.lineCap = 'round';
  ctx.fillStyle = '#292638'; ctx.strokeStyle = '#11101A'; ctx.lineWidth = 3;
  ctx.beginPath(); ctx.moveTo(-size * .56, -size * .40); ctx.lineTo(-size * .18, -size * 1.58);
  ctx.lineTo(size * .52, -size * .52); ctx.lineTo(size * .28, -size * .28); ctx.closePath(); ctx.fill(); ctx.stroke();
  ctx.strokeStyle = '#5F4B75'; ctx.lineWidth = Math.max(4, size * .16);
  ctx.beginPath(); ctx.moveTo(size * .66, size * .18); ctx.lineTo(size * .96, -size * 1.56); ctx.stroke();
  if (quality === 0) { ctx.shadowColor = '#B98BFF'; ctx.shadowBlur = 18; }
  ctx.fillStyle = '#E4D8FF'; ctx.beginPath(); ctx.arc(size * .96, -size * 1.62, size * .22 * (.86 + .14 * Math.sin(now / 90)), 0, Math.PI * 2); ctx.fill();
  ctx.shadowBlur = 0; ctx.strokeStyle = '#9D7BCF'; ctx.lineWidth = 2;
  ctx.beginPath(); ctx.arc(size * .96, -size * 1.62, size * .34, now / 260, now / 260 + Math.PI * 1.65); ctx.stroke();
  ctx.restore();
}

function drawElementalistOverlay(ctx, size, now, quality = 0) {
  ctx.save(); ctx.lineJoin = 'round'; ctx.lineCap = 'round';
  ctx.fillStyle = '#6D3D2D'; ctx.strokeStyle = '#291D1A'; ctx.lineWidth = 3;
  ctx.beginPath(); ctx.moveTo(-size * .48, -size * .43); ctx.lineTo(0, -size * 1.35);
  ctx.lineTo(size * .50, -size * .43); ctx.lineTo(size * .30, -size * .18); ctx.lineTo(-size * .30, -size * .18); ctx.closePath(); ctx.fill(); ctx.stroke();
  ctx.strokeStyle = '#7B563B'; ctx.lineWidth = Math.max(4, size * .15);
  ctx.beginPath(); ctx.moveTo(size * .58, size * .10); ctx.lineTo(size * .88, -size * 1.70); ctx.stroke();
  const pulse = .75 + .25 * Math.sin(now / 75);
  if (quality === 0) { ctx.shadowColor = '#FF8B50'; ctx.shadowBlur = 22 * pulse; }
  ctx.fillStyle = '#FFD08A'; ctx.beginPath(); ctx.arc(size * .88, -size * 1.74, size * .23 * pulse, 0, Math.PI * 2); ctx.fill();
  ctx.shadowBlur = 0; ctx.fillStyle = '#FF7847';
  for (let index = 0; index < 3; index += 1) {
    const angle = now / 180 + index * Math.PI * 2 / 3;
    ctx.beginPath(); ctx.arc(size * .88 + Math.cos(angle) * size * .39, -size * 1.74 + Math.sin(angle) * size * .39, 4, 0, Math.PI * 2); ctx.fill();
  }
  ctx.restore();
}


function drawMonkOverlay(ctx, size, now, quality = 0) {
  const pulse = .82 + Math.sin(now / 190) * .18;
  ctx.save(); ctx.lineJoin = 'round'; ctx.lineCap = 'round';
  ctx.fillStyle = '#D9C89C'; ctx.strokeStyle = '#51452F'; ctx.lineWidth = 3;
  ctx.beginPath(); ctx.moveTo(-size * .48, -size * .45); ctx.lineTo(size * .48, -size * .45);
  ctx.lineTo(size * .34, size * .58); ctx.lineTo(-size * .34, size * .58); ctx.closePath(); ctx.fill(); ctx.stroke();
  ctx.strokeStyle = '#F3E6BF'; ctx.lineWidth = 4;
  ctx.beginPath(); ctx.ellipse(0, -size * 1.24, size * .46, size * .14, 0, 0, Math.PI * 2); ctx.stroke();
  ctx.strokeStyle = '#9F8350'; ctx.lineWidth = 4;
  ctx.beginPath(); ctx.moveTo(size * .60, size * .10); ctx.lineTo(size * .75, -size * 1.74); ctx.stroke();
  if (quality === 0) { ctx.shadowColor = '#FFE7A4'; ctx.shadowBlur = 14 * pulse; }
  ctx.fillStyle = '#FFF0BD'; ctx.beginPath(); ctx.arc(size * .75, -size * 1.78, size * .18 * pulse, 0, Math.PI * 2); ctx.fill();
  ctx.shadowBlur = 0;
  ctx.strokeStyle = '#E9D49B'; ctx.lineWidth = 2;
  ctx.beginPath(); ctx.arc(size * .75, -size * 1.78, size * .32, now / 240, now / 240 + Math.PI * 1.3); ctx.stroke();
  ctx.restore();
}

function drawCryomancerOverlay(ctx, size, now, quality = 0) {
  const pulse = .8 + Math.sin(now / 130) * .2;
  ctx.save(); ctx.lineJoin = 'round'; ctx.lineCap = 'round';
  ctx.fillStyle = '#2C5267'; ctx.strokeStyle = '#142F42'; ctx.lineWidth = 3;
  ctx.beginPath(); ctx.moveTo(-size * .54, -size * 1.62); ctx.lineTo(-size * .18, -size * 2.16);
  ctx.lineTo(size * .52, -size * 1.65); ctx.lineTo(size * .35, -size * 1.35); ctx.lineTo(-size * .40, -size * 1.35); ctx.closePath(); ctx.fill(); ctx.stroke();
  ctx.strokeStyle = '#87E8FF'; ctx.lineWidth = 5;
  ctx.beginPath(); ctx.moveTo(size * .64, size * .12); ctx.lineTo(size * .95, -size * 2.05); ctx.stroke();
  if (quality === 0) { ctx.shadowColor = '#77E5FF'; ctx.shadowBlur = 18 * pulse; }
  ctx.fillStyle = '#E4FCFF'; ctx.beginPath(); ctx.moveTo(size * .95, -size * 2.42); ctx.lineTo(size * 1.20, -size * 2.04); ctx.lineTo(size * .95, -size * 1.66); ctx.lineTo(size * .70, -size * 2.04); ctx.closePath(); ctx.fill();
  ctx.shadowBlur = 0; ctx.strokeStyle = '#8DEBFF'; ctx.lineWidth = 2;
  ctx.beginPath(); ctx.arc(size * .95, -size * 2.04, size * .43, now / 170, now / 170 + Math.PI * 1.4); ctx.stroke();
  ctx.restore();
}

function drawEngineerOverlay(ctx, size, now, quality = 0) {
  const pulse = .5 + .5 * Math.sin(now / 105);
  ctx.save(); ctx.lineJoin = 'round'; ctx.lineCap = 'round';
  ctx.fillStyle = '#786044'; ctx.strokeStyle = '#342A20'; ctx.lineWidth = 3;
  ctx.beginPath(); ctx.roundRect(-size * .52, -size * .58, size * 1.04, size * .93, 7); ctx.fill(); ctx.stroke();
  ctx.fillStyle = '#D9B26D'; ctx.fillRect(-size * .36, -size * .42, size * .72, size * .16);
  ctx.strokeStyle = '#E8C47F'; ctx.lineWidth = 5;
  ctx.beginPath(); ctx.moveTo(size * .50, size * .10); ctx.lineTo(size * .98, -size * .70); ctx.stroke();
  ctx.strokeStyle = '#6B5840'; ctx.lineWidth = 8;
  ctx.beginPath(); ctx.moveTo(size * .86, -size * .62); ctx.lineTo(size * 1.16, -size * .85); ctx.stroke();
  ctx.fillStyle = '#F3C56D'; ctx.strokeStyle = '#5B472E'; ctx.lineWidth = 2;
  ctx.beginPath(); ctx.arc(-size * .13, -size * .88, size * .25, 0, Math.PI * 2); ctx.fill(); ctx.stroke();
  if (quality === 0) { ctx.shadowColor = '#FFC56D'; ctx.shadowBlur = 8 * pulse; }
  ctx.fillStyle = '#FFE4A8'; ctx.beginPath(); ctx.arc(size * .98, -size * .76, size * .10 + pulse * 2, 0, Math.PI * 2); ctx.fill();
  ctx.shadowBlur = 0; ctx.restore();
}

function drawRoleMarker(ctx, unitType, size, quality = 0) {
  const marker = {
    mage: ['M', '#C8A5FF'], knight: ['K', '#E9C36A'], assassin: ['A', '#A9B5D8'],
    berserker: ['B', '#F18A5C'], paladin: ['P', '#F2D98A'], warlock: ['W', '#B76CEB'],
    druid: ['D', '#82C889'], necromancer: ['N', '#A98CEB'], elementalist: ['E', '#FF9B5E'],
    monk: ['T', '#E9D49B'], cryomancer: ['C', '#8DEBFF'], engineer: ['G', '#E6B86D'],
  }[unitType];
  if (!marker) return;
  const [label, color] = marker;
  const x = size * .98;
  const y = -size * 1.34;
  ctx.save();
  if (quality === 0) { ctx.shadowColor = color; ctx.shadowBlur = 8; }
  ctx.fillStyle = 'rgba(8,15,22,.96)'; ctx.strokeStyle = color; ctx.lineWidth = 3;
  ctx.beginPath(); ctx.arc(x, y, size * .34, 0, Math.PI * 2); ctx.fill(); ctx.stroke();
  ctx.shadowBlur = 0; ctx.fillStyle = color;
  ctx.font = `900 ${Math.max(13, size * .36)}px Arial, sans-serif`;
  ctx.textAlign = 'center'; ctx.textBaseline = 'middle'; ctx.fillText(label, x, y + 1);
  ctx.restore();
}

function drawRoleAttackPose(ctx, unit, size, color, now, progress, quality = 0) {
  if (!(progress > 0 && progress < 1)) return;
  const pulse = Math.sin(progress * Math.PI);
  if (unit.unitType === 'archer' && quality < 2) {
    ctx.save();
    ctx.globalAlpha = pulse * .82;
    ctx.strokeStyle = '#FFF0C6'; ctx.lineWidth = 2;
    ctx.beginPath(); ctx.moveTo(size * .58, -size * .16); ctx.lineTo(size * .93, -size * .14); ctx.stroke();
    ctx.strokeStyle = color; ctx.lineWidth = 3;
    ctx.beginPath(); ctx.moveTo(size * .60, -size * .12); ctx.lineTo(size * .94, -size * .12); ctx.stroke();
    ctx.restore();
  } else if (unit.unitType === 'tank') {
    ctx.save();
    ctx.globalAlpha = pulse * .82;
    ctx.strokeStyle = '#E8F0F2'; ctx.lineWidth = 5;
    ctx.beginPath(); ctx.arc(0, size * .38, size * (1.05 + progress * .34), Math.PI * 1.08, Math.PI * 1.92); ctx.stroke();
    ctx.strokeStyle = color; ctx.lineWidth = 3;
    ctx.beginPath(); ctx.arc(0, size * .38, size * (1.22 + progress * .42), Math.PI * 1.08, Math.PI * 1.92); ctx.stroke();
    ctx.restore();
  } else if (unit.unitType === 'paladin') {
    ctx.save();
    ctx.globalAlpha = pulse * .9;
    ctx.strokeStyle = '#FFF0B8'; ctx.lineWidth = 4;
    ctx.beginPath(); ctx.arc(0, -size * .64, size * (1.12 + progress * .44), Math.PI * 1.08, Math.PI * 1.92); ctx.stroke();
    ctx.strokeStyle = '#E9C96F'; ctx.lineWidth = 2;
    ctx.beginPath(); ctx.moveTo(-size * .7, -size * .42); ctx.lineTo(size * .7, -size * .42); ctx.moveTo(0, -size * 1.1); ctx.lineTo(0, size * .12); ctx.stroke();
    ctx.restore();
  } else if (unit.unitType === 'assassin') {
    ctx.save();
    ctx.globalAlpha = pulse;
    ctx.strokeStyle = '#E8F0FF'; ctx.lineWidth = 4;
    ctx.beginPath(); ctx.arc(0, -size * .1, size * 1.15, -1.15 + progress * 1.7, .35 + progress * 1.7); ctx.stroke();
    ctx.restore();
  } else if (unit.unitType === 'berserker') {
    ctx.save();
    ctx.globalAlpha = pulse * .85;
    ctx.strokeStyle = '#FFB16C'; ctx.lineWidth = 7;
    ctx.beginPath(); ctx.arc(0, -size * .25, size * (1.1 + progress * .4), Math.PI * .1, Math.PI * 1.25); ctx.stroke();
    ctx.restore();
  } else if (unit.unitType === 'mage' || unit.unitType === 'warlock' || unit.unitType === 'necromancer' || unit.unitType === 'elementalist') {
    const orbColor = unit.unitType === 'elementalist' ? '#FF9B5E' : unit.unitType === 'necromancer' ? '#C9A5FF' : unit.unitType === 'warlock' ? '#B76CEB' : '#DCC6FF';
    ctx.save();
    ctx.globalAlpha = pulse * .9;
    if (quality === 0) { ctx.shadowColor = orbColor; ctx.shadowBlur = 16; }
    ctx.fillStyle = '#FFF2D2';
    ctx.beginPath(); ctx.arc(size * .94, -size * 1.9, size * (.12 + pulse * .10), 0, Math.PI * 2); ctx.fill();
    ctx.strokeStyle = orbColor; ctx.lineWidth = 3;
    ctx.beginPath(); ctx.arc(size * .94, -size * 1.9, size * (.28 + pulse * .18), now / 180, now / 180 + Math.PI * 1.45); ctx.stroke();
    ctx.restore();
  } else if (unit.unitType === 'druid') {
    ctx.save();
    ctx.globalAlpha = pulse * .9;
    ctx.strokeStyle = '#A9E9A5'; ctx.lineWidth = 3;
    for (let index = 0; index < 3; index += 1) {
      const angle = now / 130 + index * Math.PI * 2 / 3;
      const x = Math.cos(angle) * size * 1.08;
      const y = -size * .62 + Math.sin(angle) * size * .48;
      ctx.beginPath(); ctx.ellipse(x, y, size * .16, size * .34, angle, 0, Math.PI * 2); ctx.stroke();
    }
    ctx.restore();
  } else if (unit.unitType === 'monk') {
    ctx.save(); ctx.globalAlpha = pulse;
    ctx.strokeStyle = '#FFF0BD'; ctx.lineWidth = 4;
    ctx.beginPath(); ctx.arc(0, -size * .7, size * (1.0 + progress * .65), 0, Math.PI * 2); ctx.stroke();
    ctx.strokeStyle = '#E9D49B'; ctx.lineWidth = 2;
    ctx.beginPath(); ctx.arc(0, -size * .7, size * (1.3 + progress * .5), now / 100, now / 100 + Math.PI * 1.5); ctx.stroke(); ctx.restore();
  } else if (unit.unitType === 'cryomancer') {
    ctx.save(); ctx.globalAlpha = pulse;
    ctx.strokeStyle = '#D9FAFF'; ctx.lineWidth = 4;
    for (let index = 0; index < 4; index += 1) {
      const angle = now / 240 + index * Math.PI / 2;
      const x = Math.cos(angle) * size * 1.08;
      const y = -size * 1.8 + Math.sin(angle) * size * .42;
      ctx.beginPath(); ctx.moveTo(x - 6, y); ctx.lineTo(x + 6, y); ctx.moveTo(x, y - 6); ctx.lineTo(x, y + 6); ctx.stroke();
    }
    ctx.restore();
  } else if (unit.unitType === 'engineer') {
    ctx.save(); ctx.globalAlpha = pulse * .9;
    ctx.strokeStyle = '#FFE0A0'; ctx.lineWidth = 5;
    ctx.beginPath(); ctx.arc(size * .6, -size * .25, size * (1.05 + progress * .25), -1.8, .8); ctx.stroke();
    ctx.strokeStyle = '#B78B4E'; ctx.lineWidth = 2;
    ctx.beginPath(); ctx.arc(size * .6, -size * .25, size * (1.32 + progress * .25), -1.8, .8); ctx.stroke();
    ctx.restore();
  }
}

function drawFallbackUnit(ctx, unit, size, color, now) {
  const tank = unit.unitType === 'tank' || unit.unitType === 'berserker';
  const archer = unit.unitType === 'archer' || unit.unitType === 'assassin';
  const mage = ['mage', 'warlock', 'druid', 'necromancer', 'elementalist', 'cryomancer'].includes(unit.unitType);
  const knight = unit.unitType === 'knight' || unit.unitType === 'paladin' || unit.unitType === 'monk' || unit.unitType === 'engineer';
  const sway = Math.sin(now / 180 + String(unit.id).length) * 2.2;
  ctx.save(); ctx.translate(0, sway); ctx.lineJoin = 'round'; ctx.lineCap = 'round';
  ctx.fillStyle = 'rgba(0,0,0,.34)'; ctx.beginPath(); ctx.ellipse(0, size * .72, size * .8, size * .28, 0, 0, Math.PI * 2); ctx.fill();
  ctx.fillStyle = '#39454A'; ctx.strokeStyle = '#111B20'; ctx.lineWidth = 3;
  rounded(ctx, -size * .38, size * .22, size * .3, size * .52, 5);
  rounded(ctx, size * .08, size * .22, size * .3, size * .52, 5);
  ctx.fillStyle = '#1C2A30'; rounded(ctx, -size * .48, size * .55, size * .48, size * .2, 5); rounded(ctx, size * .02, size * .55, size * .48, size * .2, 5);
  ctx.fillStyle = mage ? '#51416F' : tank ? '#65747A' : knight ? '#A8ADB4' : '#D0C6A8';
  ctx.strokeStyle = '#1B2529'; ctx.lineWidth = 4;
  rounded(ctx, -size * .47, -size * .36, size * .94, size * .82, tank ? 12 : 8);
  ctx.fillStyle = color; ctx.beginPath();
  ctx.moveTo(-size * .39, -size * .28); ctx.lineTo(0, -size * .05); ctx.lineTo(size * .39, -size * .28);
  ctx.lineTo(size * .3, size * .23); ctx.lineTo(-size * .3, size * .23); ctx.closePath(); ctx.fill(); ctx.stroke();
  ctx.fillStyle = '#DCC58D'; ctx.fillRect(-size * .08, -size * .17, size * .16, size * .38);
  ctx.strokeStyle = '#26343A'; ctx.lineWidth = size * .22; ctx.beginPath();
  ctx.moveTo(-size * .36, -size * .18); ctx.lineTo(-size * .62, size * .23); ctx.moveTo(size * .36, -size * .18); ctx.lineTo(size * .62, size * .13); ctx.stroke();
  ctx.fillStyle = '#D3C9AE'; ctx.strokeStyle = '#1B2529'; ctx.lineWidth = 4;
  ctx.beginPath(); ctx.arc(0, -size * .62, size * .32, Math.PI, 0); ctx.lineTo(size * .29, -size * .47); ctx.lineTo(-size * .29, -size * .47); ctx.closePath(); ctx.fill(); ctx.stroke();
  ctx.fillStyle = '#34444A'; ctx.beginPath(); ctx.roundRect(-size * .23, -size * .66, size * .46, size * .17, 4); ctx.fill();
  if (mage) {
    ctx.fillStyle = unit.unitType === 'warlock' ? '#352449' : '#604B87'; ctx.strokeStyle = '#211A32'; ctx.lineWidth = 3;
    ctx.beginPath(); ctx.moveTo(-size * .38, -size * .6); ctx.lineTo(0, -size * 1.28); ctx.lineTo(size * .42, -size * .6); ctx.closePath(); ctx.fill(); ctx.stroke();
    ctx.strokeStyle = '#8B6A45'; ctx.lineWidth = 4; ctx.beginPath(); ctx.moveTo(size * .62, -size * .12); ctx.lineTo(size * .8, -size * 1.0); ctx.stroke();
    ctx.fillStyle = '#B98BFF'; ctx.beginPath(); ctx.arc(size * .8, -size * 1.04, size * .17, 0, Math.PI * 2); ctx.fill();
  } else if (knight) {
    ctx.fillStyle = unit.unitType === 'paladin' ? '#D8B65D' : '#D6B66A'; ctx.strokeStyle = '#29333A'; ctx.lineWidth = 3;
    ctx.beginPath(); ctx.moveTo(-size * .72, -size * .25); ctx.lineTo(-size * 1.08, -size * .08); ctx.lineTo(-size * .98, size * .48); ctx.lineTo(-size * .66, size * .68); ctx.lineTo(-size * .4, size * .4); ctx.closePath(); ctx.fill(); ctx.stroke();
    ctx.strokeStyle = '#F0E8D5'; ctx.lineWidth = 4; ctx.beginPath(); ctx.moveTo(size * .52, size * .18); ctx.lineTo(size * .92, -size * .78); ctx.stroke();
  } else if (archer) {
    ctx.strokeStyle = unit.unitType === 'assassin' ? '#A9B5D8' : '#8C6842'; ctx.lineWidth = 4;
    ctx.beginPath(); ctx.arc(size * .62, -size * .05, size * .55, -1.15, 1.15); ctx.stroke();
  } else if (tank) {
    ctx.fillStyle = '#6D7D83'; ctx.strokeStyle = '#1B2529'; ctx.lineWidth = 4;
    rounded(ctx, -size * .77, -size * .21, size * .3, size * .8, 7); rounded(ctx, size * .47, -size * .21, size * .3, size * .8, 7);
  } else {
    ctx.strokeStyle = '#D8DDE0'; ctx.lineWidth = 4; ctx.beginPath(); ctx.moveTo(size * .63, size * .12); ctx.lineTo(size * .95, -size * .62); ctx.stroke();
  }
  ctx.restore();
}

function unitScale(unitType, size) {
  if (unitType === 'tank' || unitType === 'berserker') return size * 4.0;
  if (unitType === 'mage' || unitType === 'warlock' || unitType === 'druid' || unitType === 'necromancer' || unitType === 'elementalist') return size * 3.85;
  if (unitType === 'knight' || unitType === 'paladin' || unitType === 'engineer') return size * 3.65;
  if (unitType === 'monk') return size * 3.5;
  if (unitType === 'cryomancer') return size * 3.85;
  if (unitType === 'archer' || unitType === 'assassin') return size * 3.55;
  return size * 3.35;
}

const ATTACK_EFFECTS = new Map();
const HIT_EFFECTS = new Map();
const UNIT_RENDER_CACHE = new Map();
const UNIT_ART_CACHE = new Map();
const NAME_WIDTH_CACHE = new Map();
const ROLE_RING_COLORS = Object.freeze({
  mage: '#B98BFF', warlock: '#B76CEB', knight: '#E9C36A', paladin: '#F2D98A',
  assassin: '#A9B5D8', berserker: '#F18A5C', druid: '#82C889', necromancer: '#A98CEB',
  elementalist: '#FF9B5E', monk: '#E9D49B', cryomancer: '#8DEBFF', engineer: '#E6B86D',
});
const MAGICAL_ROLES = new Set(['mage', 'warlock', 'druid', 'necromancer', 'elementalist', 'cryomancer']);
const MELEE_ROLES = new Set(['basic', 'tank', 'knight', 'assassin', 'berserker', 'paladin']);

function renderData(unit) {
  let value = UNIT_RENDER_CACHE.get(unit.id);
  if (value) return value;
  value = {
    size: UNIT_SIZES[unit.unitType] ?? 28,
    seed: ((unit.id?.charCodeAt?.(0) ?? 7) * .1) + ((unit.id?.charCodeAt?.(1) ?? 3) * .03),
    type: unit.unitType,
    point: { x: 0, y: 0 },
  };
  UNIT_RENDER_CACHE.set(unit.id, value);
  if (UNIT_RENDER_CACHE.size > 420) UNIT_RENDER_CACHE.delete(UNIT_RENDER_CACHE.keys().next().value);
  return value;
}

function measuredNameWidth(ctx, label) {
  let width = NAME_WIDTH_CACHE.get(label);
  if (width == null) {
    width = ctx.measureText(label).width;
    NAME_WIDTH_CACHE.set(label, width);
    if (NAME_WIDTH_CACHE.size > 160) NAME_WIDTH_CACHE.delete(NAME_WIDTH_CACHE.keys().next().value);
  }
  return width;
}

function buildUnitArt(unitType, teamColor, size, sprite, spriteReady) {
  const key = `${unitType}|${teamColor}|${spriteReady ? 'sprite' : 'fallback'}`;
  const cached = UNIT_ART_CACHE.get(key);
  if (cached) return cached;

  const canvas = document.createElement('canvas');
  const width = Math.ceil(size * 5.2);
  const height = Math.ceil(size * 5.5);
  canvas.width = width;
  canvas.height = height;
  const art = canvas.getContext('2d');
  art.translate(width / 2, size * 3.12);

  if (spriteReady) {
    const imageHeight = unitScale(unitType, size);
    const imageWidth = imageHeight * (sprite.naturalWidth / sprite.naturalHeight);
    art.drawImage(sprite, -imageWidth / 2, size * .43 - imageHeight * .86, imageWidth, imageHeight);
  } else {
    drawFallbackUnit(art, { unitType, id: `art-${unitType}` }, size, teamColor, 0);
  }

  // These details do not animate; rasterize them once per class/team instead
  // of rebuilding 12–20 paths and save/restore stacks for every unit every frame.
  switch (unitType) {
    case 'knight': drawKnightOverlay(art, size, teamColor); break;
    case 'mage': drawMageOverlay(art, size, 0, 2); break;
    case 'assassin': drawAssassinOverlay(art, size, 0); break;
    case 'berserker': drawBerserkerOverlay(art, size, 0, false); break;
    case 'paladin': drawPaladinOverlay(art, size, 0, 2); break;
    case 'warlock': drawWarlockOverlay(art, size, 0, 2); break;
    case 'druid': drawDruidOverlay(art, size, 0, 2); break;
    case 'necromancer': drawNecromancerOverlay(art, size, 0, 2); break;
    case 'elementalist': drawElementalistOverlay(art, size, 0, 2); break;
    case 'monk': drawMonkOverlay(art, size, 0, 2); break;
    case 'cryomancer': drawCryomancerOverlay(art, size, 0, 2); break;
    case 'engineer': drawEngineerOverlay(art, size, 0, 2); break;
    default: break;
  }
  drawPennant(art, teamColor, size, false, 0);
  drawRoleMarker(art, unitType, size, 2);

  const result = { canvas, originX: width / 2, originY: size * 3.12 };
  UNIT_ART_CACHE.set(key, result);
  // Each of the 15 classes has at most two team variants and two sprite states.
  if (UNIT_ART_CACHE.size > 80) UNIT_ART_CACHE.delete(UNIT_ART_CACHE.keys().next().value);
  return result;
}

const ATTACK_TYPES = new Set([
  'unit_attack', 'knight_cleave', 'magic_cast', 'base_hit', 'assassin_dash', 'berserker_rage',
  'paladin_strike', 'warlock_chain', 'druid_thorns', 'necromancer_drain', 'fireball_explosion',
  'monk_bolt', 'ice_lance', 'siege_bomb', 'unit_dodged',
]);
const ATTACK_DURATIONS = Object.freeze({
  archer: 470, mage: 760, warlock: 760, druid: 760, necromancer: 760, elementalist: 760,
  knight: 460, tank: 460, berserker: 460, assassin: 420, paladin: 440, monk: 520,
  cryomancer: 820, engineer: 720,
});

function drawDodgeTrail(ctx, size, direction, remainingMs, teamColor, now) {
  if (!(remainingMs > 0)) return;
  const progress = Math.max(0, Math.min(1, remainingMs / 360));
  ctx.save();
  ctx.globalAlpha = .72 * progress;
  ctx.strokeStyle = '#E8F7FF';
  ctx.lineWidth = 3;
  ctx.lineCap = 'round';
  for (let index = 0; index < 3; index += 1) {
    const y = -size * .28 + index * size * .30;
    const offset = direction * (size * (1.0 + index * .24) + (1 - progress) * size * .7);
    ctx.beginPath();
    ctx.moveTo(-direction * size * .25 + offset, y);
    ctx.lineTo(-direction * size * .92 + offset, y - size * .08);
    ctx.stroke();
  }
  ctx.globalAlpha = .45 * progress;
  ctx.strokeStyle = teamColor;
  ctx.lineWidth = 2;
  ctx.beginPath(); ctx.ellipse(0, size * .5, size * (1.1 + (1 - progress) * .5), size * .28, now / 90, 0, Math.PI * 2); ctx.stroke();
  ctx.restore();
}

function drawArmyCluster(ctx, cluster, visual, now) {
  const { x, y, count, team, types } = cluster;
  const teamColor = team === 'blue' ? visual.blue : visual.red;
  const width = count >= 100 ? 64 : count >= 10 ? 58 : 48;
  const height = 31;
  const left = x - width / 2;
  const top = y - height / 2;

  ctx.save();
  ctx.fillStyle = 'rgba(5,13,19,.92)';
  ctx.strokeStyle = `${teamColor}D9`;
  ctx.lineWidth = 2.4;
  ctx.beginPath(); ctx.roundRect(left, top, width, height, 12); ctx.fill(); ctx.stroke();
  ctx.fillStyle = teamColor;
  ctx.font = '900 17px Arial, sans-serif';
  ctx.textAlign = 'center'; ctx.textBaseline = 'middle';
  ctx.fillText(`+${count}`, x + 4, y + 1);

  // Small role-color pips communicate that the cluster contains mixed troops.
  const pipColors = types.slice(0, 3).map((type) => ROLE_RING_COLORS[type] ?? teamColor);
  pipColors.forEach((color, index) => {
    ctx.fillStyle = color;
    ctx.beginPath(); ctx.arc(left + 9 + index * 8, top + 8, 2.5, 0, Math.PI * 2); ctx.fill();
  });
  ctx.globalAlpha = .55 + Math.sin(now / 240 + count) * .08;
  ctx.strokeStyle = teamColor; ctx.lineWidth = 1;
  ctx.beginPath(); ctx.moveTo(x - width * .25, top + height - 3); ctx.lineTo(x + width * .25, top + height - 3); ctx.stroke();
  ctx.restore();
}

function buildArmyRenderPlan(units, mapper, attacks, hits, layout) {
  const prepared = [];
  for (const unit of units ?? []) {
    if (unit.hp <= 0) continue;
    const cached = renderData(unit);
    const point = mapper.worldToScreen(unit, cached.point);
    prepared.push({ unit, cached, point, attack: attacks.get(unit.id), hit: hits.get(unit.id) });
  }
  return groupArmyForDisplay(prepared, layout);
}

export function drawUnits(ctx, units, mapper, visual, now, hideNames = false, effects = [], quality = 0, layout = 'portrait') {
  const attacks = ATTACK_EFFECTS;
  const hits = HIT_EFFECTS;
  attacks.clear();
  hits.clear();
  for (const effect of effects) {
    if (!ATTACK_TYPES.has(effect.type) || now - effect.createdAt > 900) continue;
    const id = effect.data.attacker?.id;
    const targetId = effect.data.target?.id;
    if (id) attacks.set(id, effect);
    if (targetId && effect.data.target?.type === 'unit') hits.set(targetId, effect);
  }

  const plan = buildArmyRenderPlan(units, mapper, attacks, hits, layout);
  const crowded = plan.total > 60;
  for (const cluster of plan.clusters) drawArmyCluster(ctx, cluster, visual, now);

  let visibleNameBudget = plan.total > 180 ? 0 : plan.total > 110 ? 2 : plan.total > 60 ? 4 : 10;
  for (const item of plan.detailed) {
    const { unit, cached, point, attack: attackEffect, hit: hitEffect } = item;
    const size = cached.size;
    const isBlue = unit.team === 'blue';
    const teamColor = isBlue ? visual.blue : visual.red;
    const sprite = GAME_ASSETS.unit(unit.unitType);
    const spriteReady = Boolean(sprite?.complete && sprite.naturalWidth > 0);
    const art = buildUnitArt(unit.unitType, teamColor, size, sprite, spriteReady);
    const attackAge = attackEffect ? Math.max(0, now - attackEffect.createdAt) : 9999;
    const attackDuration = ATTACK_DURATIONS[unit.unitType] ?? 360;
    const attackProgress = Math.max(0, Math.min(1, attackAge / attackDuration));
    const attackPower = attackEffect ? Math.sin(attackProgress * Math.PI) : 0;
    const hitAge = hitEffect ? Math.max(0, now - hitEffect.createdAt - (MAGICAL_ROLES.has(unit.unitType) ? 390 : 110)) : 9999;
    const hitPulse = hitAge >= 0 && hitAge < 260 ? 1 - hitAge / 260 : 0;
    const direction = Number.isFinite(unit.direction) && unit.direction !== 0 ? Math.sign(unit.direction) : (isBlue ? 1 : -1);
    const bobSpeed = unit.unitType === 'assassin' ? 145 : unit.unitType === 'paladin' || unit.unitType === 'druid' ? 265 : 205;
    const stride = Math.sin(now / 92 + cached.seed) * (attackEffect ? 2.4 : 1.3);
    const bob = Math.sin(now / bobSpeed + cached.seed) * (unit.unitType === 'assassin' ? 2.2 : 1.5)
      + stride * .35 + (attackEffect ? Math.sin(attackProgress * Math.PI * 2) * 1.8 : 0);
    const nudge = direction * attackPower * (unit.unitType === 'tank' || unit.unitType === 'berserker' ? 8 : 4.5);

    ctx.fillStyle = crowded ? 'rgba(4,10,13,.34)' : 'rgba(4,10,13,.48)';
    ctx.beginPath(); ctx.ellipse(point.x + nudge, point.y + size * .56 + bob, size * .88, size * .28, 0, 0, Math.PI * 2); ctx.fill();
    const roleRing = ROLE_RING_COLORS[unit.unitType] ?? teamColor;
    ctx.strokeStyle = crowded ? `${roleRing}A0` : roleRing;
    ctx.lineWidth = crowded ? 1.5 : 2.5;
    ctx.beginPath(); ctx.ellipse(point.x + nudge, point.y + size * .51 + bob, size * .75, size * .28, 0, 0, Math.PI * 2); ctx.stroke();

    ctx.save();
    ctx.translate(point.x + nudge + (hitPulse ? Math.sin(hitAge * .11) * 2 * hitPulse : 0), point.y + bob);
    if (direction < 0) ctx.scale(-1, 1);
    if (attackEffect && MELEE_ROLES.has(unit.unitType)) {
      const swing = Math.sin(attackProgress * Math.PI) * (unit.unitType === 'tank' || unit.unitType === 'berserker' ? .20 : .14);
      ctx.rotate(swing);
    } else if (attackEffect) ctx.rotate(-Math.sin(attackProgress * Math.PI) * .055);
    ctx.drawImage(art.canvas, -art.originX, -art.originY);
    if (attackEffect) drawRoleAttackPose(ctx, unit, size, roleRing, now, attackProgress, quality);
    ctx.restore();

    if (hitPulse > 0) {
      ctx.save(); ctx.globalAlpha = hitPulse * .72; ctx.strokeStyle = '#FFF0D6'; ctx.lineWidth = 3;
      ctx.beginPath(); ctx.arc(point.x, point.y - size * .45 + bob, size * (1.02 + (1 - hitPulse) * .35), -Math.PI * .8, Math.PI * .8); ctx.stroke(); ctx.restore();
    }
    if ((unit.dodgingMs ?? 0) > 0) {
      ctx.save(); ctx.translate(point.x, point.y + bob); drawDodgeTrail(ctx, size, direction, unit.dodgingMs, teamColor, now); ctx.restore();
    }
    if ((unit.burningMs ?? 0) > 0) {
      const flamePulse = .7 + .3 * Math.sin(now / 70);
      ctx.strokeStyle = `rgba(255,111,62,${.30 + flamePulse * .30})`; ctx.lineWidth = 2.5;
      ctx.beginPath(); ctx.arc(point.x, point.y - size * .38, size * 1.18 + flamePulse * 3, Math.PI * 1.08, Math.PI * 1.92); ctx.stroke();
    }
    if ((unit.rootedMs ?? 0) > 0) {
      ctx.strokeStyle = 'rgba(137,209,137,.8)'; ctx.lineWidth = 2.5;
      ctx.beginPath(); ctx.ellipse(point.x, point.y + size * .55, size * 1.02, size * .38, 0, 0, Math.PI * 2); ctx.stroke();
    }
    if (unit.rage && quality === 0) {
      ctx.strokeStyle = 'rgba(255,111,70,.78)'; ctx.lineWidth = 2.5;
      ctx.beginPath(); ctx.arc(point.x, point.y - size * .6, size * 1.38, Math.PI * 1.05, Math.PI * 1.95); ctx.stroke();
    }

    const hpRatio = Math.max(0, Math.min(1, unit.hp / Math.max(1, unit.maxHp)));
    const showHealth = !crowded || hpRatio < .86 || Boolean(hitEffect);
    if (showHealth) {
      const barWidth = size * (crowded ? 1.55 : 1.9);
      const barY = point.y - size * 3.25;
      ctx.fillStyle = 'rgba(4,10,13,.82)';
      if (!crowded && quality === 0) { ctx.beginPath(); ctx.roundRect(point.x - barWidth / 2, barY, barWidth, 7, 3); ctx.fill(); }
      else ctx.fillRect(point.x - barWidth / 2, barY, barWidth, 6);
      ctx.fillStyle = hpRatio > .55 ? '#8BC69B' : hpRatio > .25 ? '#E7C477' : '#FF685D';
      ctx.fillRect(point.x - barWidth / 2, barY, barWidth * hpRatio, crowded ? 6 : 7);
    }

    if (!hideNames && visibleNameBudget > 0 && unit.source === 'gift' && unit.ownerName && unit.labelExpiresAt > now) {
      const label = String(unit.ownerName).slice(0, 12);
      ctx.font = `700 26px ${visual.bodyFont}`;
      const labelWidth = Math.min(190, measuredNameWidth(ctx, label) + 26);
      const barY = point.y - size * 3.25;
      ctx.fillStyle = 'rgba(9,18,23,.94)'; ctx.beginPath(); ctx.roundRect(point.x - labelWidth / 2, barY - 39, labelWidth, 30, 9); ctx.fill();
      ctx.strokeStyle = `${teamColor}88`; ctx.lineWidth = 1.5; ctx.stroke();
      ctx.fillStyle = visual.text; ctx.textAlign = 'center'; ctx.textBaseline = 'middle'; ctx.fillText(label, point.x, barY - 24);
      visibleNameBudget -= 1;
    }
  }
}
