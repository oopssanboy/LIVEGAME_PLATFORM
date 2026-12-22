function teamColor(team, visual) {
  return team === 'red' ? visual.red : visual.blue;
}

function roundedBanner(ctx, x, y, width, height, color) {
  ctx.fillStyle = 'rgba(7,15,19,.93)';
  ctx.strokeStyle = `${color}B8`;
  ctx.lineWidth = 2;
  ctx.beginPath();
  ctx.roundRect(x, y, width, height, 16);
  ctx.fill();
  ctx.stroke();
}

function worldPoint(mapper, item) {
  if (!item || !Number.isFinite(Number(item.x))) return null;
  return mapper.worldToScreen({ x: Number(item.x), lane: Number(item.lane) || 0 });
}

function drawParticles(ctx, x, y, color, age, duration, count = 9, force = 1, quality = 0) {
  count = quality >= 2 ? Math.max(2, Math.ceil(count * .28)) : quality === 1 ? Math.max(3, Math.ceil(count * .55)) : count;
  const progress = Math.max(0, Math.min(1, age / duration));
  const alpha = 1 - progress;
  ctx.save();
  ctx.globalAlpha = alpha;
  ctx.strokeStyle = color;
  ctx.fillStyle = color;
  for (let index = 0; index < count; index += 1) {
    const angle = (Math.PI * 2 * index) / count + index * .27;
    const speed = (22 + (index % 4) * 13) * force;
    const distance = speed * progress;
    const px = x + Math.cos(angle) * distance;
    const py = y + Math.sin(angle) * distance + progress * progress * 22;
    const radius = Math.max(1.5, 5 * (1 - progress));
    ctx.beginPath();
    ctx.arc(px, py, radius, 0, Math.PI * 2);
    ctx.fill();
  }
  ctx.restore();
}

function drawArrow(ctx, start, end, progress, color) {
  const eased = 1 - Math.pow(1 - progress, 2);
  const x = start.x + (end.x - start.x) * eased;
  const y = start.y + (end.y - start.y) * eased;
  const angle = Math.atan2(end.y - start.y, end.x - start.x);
  ctx.save();
  ctx.globalAlpha = Math.max(0, 1 - progress * .78);
  ctx.strokeStyle = `${color}66`;
  ctx.lineWidth = 5;
  ctx.lineCap = 'round';
  ctx.beginPath();
  ctx.moveTo(start.x, start.y);
  ctx.lineTo(x, y);
  ctx.stroke();
  ctx.translate(x, y);
  ctx.rotate(angle);
  ctx.fillStyle = '#F4E7C4';
  ctx.strokeStyle = '#66513A';
  ctx.lineWidth = 2;
  ctx.beginPath();
  ctx.moveTo(13, 0);
  ctx.lineTo(-9, -4);
  ctx.lineTo(-5, 0);
  ctx.lineTo(-9, 4);
  ctx.closePath();
  ctx.fill();
  ctx.stroke();
  ctx.restore();
}

function drawMeleeSlash(ctx, x, y, color, progress, heavy = false) {
  const direction = heavy ? Math.PI * .8 : Math.PI * .62;
  const rotation = progress * Math.PI * 1.6 - Math.PI * .8;
  ctx.save();
  ctx.globalAlpha = Math.max(0, 1 - progress);
  ctx.translate(x, y - (heavy ? 12 : 5));
  ctx.rotate(rotation);
  ctx.strokeStyle = '#FFF4D9';
  ctx.lineWidth = heavy ? 13 : 8;
  ctx.lineCap = 'round';
  ctx.beginPath();
  ctx.arc(0, 0, heavy ? 66 : 42, -direction, direction * .12);
  ctx.stroke();
  ctx.strokeStyle = color;
  ctx.lineWidth = heavy ? 6 : 3;
  ctx.beginPath();
  ctx.arc(0, 0, heavy ? 78 : 53, -direction, direction * .12);
  ctx.stroke();
  ctx.restore();
}

function drawMagicProjectile(ctx, start, end, progress, color, age, quality = 0) {
  const eased = 1 - Math.pow(1 - progress, 2);
  const x = start.x + (end.x - start.x) * eased;
  const y = start.y + (end.y - start.y) * eased - Math.sin(progress * Math.PI) * 72;
  ctx.save();
  ctx.globalAlpha = Math.max(0, 1 - progress * .62);
  if (quality === 0) { ctx.shadowColor = color; ctx.shadowBlur = 28; }
  ctx.strokeStyle = `${color}99`;
  ctx.lineWidth = 8;
  ctx.beginPath();
  ctx.moveTo(start.x, start.y - 22);
  ctx.quadraticCurveTo((start.x + x) / 2, Math.min(start.y, y) - 82, x, y);
  ctx.stroke();
  ctx.fillStyle = '#F2E8FF';
  ctx.beginPath(); ctx.arc(x, y, 13 + Math.sin(age / 45) * 3, 0, Math.PI * 2); ctx.fill();
  ctx.shadowBlur = 0;
  ctx.strokeStyle = color;
  ctx.lineWidth = 4;
  for (let index = 0; index < 3; index += 1) {
    const angle = age / 85 + (Math.PI * 2 * index) / 3;
    ctx.beginPath();
    ctx.arc(x + Math.cos(angle) * 19, y + Math.sin(angle) * 19, 4, 0, Math.PI * 2);
    ctx.stroke();
  }
  ctx.restore();
}

function drawMagicImpact(ctx, x, y, color, progress, quality = 0) {
  const radius = 18 + progress * 92;
  ctx.save();
  ctx.globalAlpha = Math.max(0, 1 - progress);
  if (quality === 0) { ctx.shadowColor = color; ctx.shadowBlur = 25; }
  ctx.strokeStyle = '#F5E9FF';
  ctx.lineWidth = 8 * (1 - progress) + 1;
  ctx.beginPath(); ctx.arc(x, y - 20, radius, 0, Math.PI * 2); ctx.stroke();
  ctx.strokeStyle = color;
  ctx.lineWidth = 4;
  ctx.beginPath(); ctx.arc(x, y - 20, radius * .68, progress * 3, progress * 3 + Math.PI * 1.65); ctx.stroke();
  ctx.fillStyle = color;
  for (let index = 0; index < 8; index += 1) {
    const angle = (Math.PI * 2 * index) / 8 + progress * 1.4;
    ctx.beginPath();
    ctx.arc(x + Math.cos(angle) * radius, y - 20 + Math.sin(angle) * radius, 4 * (1 - progress) + 1, 0, Math.PI * 2);
    ctx.fill();
  }
  ctx.restore();
}

function drawArcaneSigil(ctx, x, y, color, progress, age, quality = 0) {
  const radius = 38 + progress * 74;
  ctx.save();
  ctx.translate(x, y - 22);
  ctx.rotate(-progress * 1.8 + age / 1600);
  ctx.globalAlpha = Math.max(0, 1 - progress) * .92;
  ctx.strokeStyle = color;
  ctx.lineWidth = 3;
  if (quality === 0) { ctx.shadowColor = color; ctx.shadowBlur = 17; }
  ctx.beginPath(); ctx.arc(0, 0, radius, 0, Math.PI * 2); ctx.stroke();
  ctx.setLineDash([7, 8]);
  ctx.beginPath(); ctx.arc(0, 0, radius * .72, 0, Math.PI * 2); ctx.stroke();
  ctx.setLineDash([]);
  ctx.beginPath();
  for (let point = 0; point < 6; point += 1) {
    const angle = (Math.PI * 2 * point) / 6 - Math.PI / 2;
    const px = Math.cos(angle) * radius * .9;
    const py = Math.sin(angle) * radius * .9;
    if (point === 0) ctx.moveTo(px, py); else ctx.lineTo(px, py);
  }
  ctx.closePath(); ctx.stroke();
  ctx.shadowBlur = 0;
  ctx.fillStyle = '#F7EDFF';
  ctx.font = '700 18px Georgia, serif';
  ctx.textAlign = 'center';
  ctx.textBaseline = 'middle';
  ctx.fillText('✦', 0, 0);
  ctx.restore();
}

function drawGiftBurst(ctx, x, y, color, progress, tier, quality = 0) {
  const radius = 34 + progress * (tier >= 3 ? 230 : 145);
  ctx.save();
  ctx.globalAlpha = Math.max(0, 1 - progress);
  ctx.translate(x, y);
  ctx.strokeStyle = tier >= 3 ? '#FFE6A8' : color;
  ctx.lineWidth = tier >= 3 ? 7 : 4;
  if (quality === 0) { ctx.shadowColor = color; ctx.shadowBlur = tier >= 3 ? 34 : 18; }
  ctx.beginPath(); ctx.arc(0, 0, radius, 0, Math.PI * 2); ctx.stroke();
  ctx.rotate(progress * 2.4);
  ctx.strokeStyle = color;
  ctx.lineWidth = 3;
  ctx.beginPath(); ctx.arc(0, 0, radius * .78, .4, Math.PI * 1.65); ctx.stroke();
  const count = quality >= 2 ? 6 : quality === 1 ? 9 : tier >= 3 ? 22 : 12;
  for (let index = 0; index < count; index += 1) {
    const angle = (Math.PI * 2 * index) / count;
    const inner = radius * .72;
    const outer = radius * (1.02 + (index % 3) * .1);
    ctx.beginPath();
    ctx.moveTo(Math.cos(angle) * inner, Math.sin(angle) * inner);
    ctx.lineTo(Math.cos(angle) * outer, Math.sin(angle) * outer);
    ctx.stroke();
  }
  ctx.restore();
}

function drawKnightShockwave(ctx, x, y, color, progress) {
  ctx.save();
  ctx.globalAlpha = Math.max(0, 1 - progress);
  ctx.strokeStyle = '#FFF0C5';
  ctx.lineWidth = 9 * (1 - progress) + 1;
  ctx.beginPath(); ctx.ellipse(x, y, 24 + progress * 105, 12 + progress * 42, 0, 0, Math.PI * 2); ctx.stroke();
  ctx.strokeStyle = color;
  ctx.lineWidth = 4;
  ctx.beginPath(); ctx.ellipse(x, y, 40 + progress * 128, 17 + progress * 52, 0, Math.PI, Math.PI * 2); ctx.stroke();
  ctx.restore();
}

function drawAssassinDash(ctx, attacker, target, color, progress, quality = 0) {
  const x = attacker.x + (target.x - attacker.x) * progress;
  const y = attacker.y + (target.y - attacker.y) * progress;
  ctx.save();
  ctx.globalAlpha = Math.max(0, 1 - progress) * .9;
  for (let trail = 0; trail < (quality >= 2 ? 2 : 4); trail += 1) {
    const offset = (trail + 1) * 13;
    ctx.strokeStyle = trail % 2 ? '#E6EEFF' : color;
    ctx.lineWidth = 7 - trail;
    ctx.beginPath();
    ctx.moveTo(x - offset, y + offset * .22 - 22);
    ctx.lineTo(x + 18 - offset, y - offset * .22 + 18);
    ctx.stroke();
  }
  ctx.strokeStyle = '#F7F0D6';
  ctx.lineWidth = 4;
  ctx.beginPath(); ctx.arc(x, y - 20, 25 + progress * 24, -.8, 1.2); ctx.stroke();
  ctx.restore();
}

function drawBerserkerRage(ctx, point, color, age, quality = 0) {
  const progress = Math.max(0, Math.min(1, age / 520));
  ctx.save();
  ctx.globalAlpha = Math.max(0, 1 - progress);
  ctx.strokeStyle = '#FFB06D';
  ctx.lineWidth = 9 * (1 - progress) + 2;
  ctx.beginPath(); ctx.ellipse(point.x, point.y + 2, 28 + progress * 100, 12 + progress * 42, 0, 0, Math.PI * 2); ctx.stroke();
  ctx.strokeStyle = color; ctx.lineWidth = 4;
  ctx.beginPath(); ctx.arc(point.x, point.y - 22, 24 + progress * 64, Math.PI * .1, Math.PI * 1.7); ctx.stroke();
  ctx.restore();
  if (age < 260) drawParticles(ctx, point.x, point.y - 24, '#FF8C59', age, 260, 12, 1.2, quality);
}

function drawPaladinHeal(ctx, target, color, age, healed, quality = 0) {
  const progress = Math.max(0, Math.min(1, age / 900));
  ctx.save();
  ctx.globalAlpha = Math.max(0, 1 - progress);
  ctx.strokeStyle = '#FFF0B4'; ctx.lineWidth = 7 * (1 - progress) + 1;
  ctx.beginPath(); ctx.arc(target.x, target.y - 28, 20 + progress * 74, 0, Math.PI * 2); ctx.stroke();
  ctx.strokeStyle = color; ctx.lineWidth = 3;
  ctx.beginPath(); ctx.arc(target.x, target.y - 28, 12 + progress * 54, progress * 5, progress * 5 + Math.PI * 1.4); ctx.stroke();
  ctx.fillStyle = '#D9F5C9'; ctx.font = '900 27px Arial, sans-serif'; ctx.textAlign = 'center';
  ctx.fillText(`+${Math.round(healed || 0)}`, target.x + 18, target.y - 54 - progress * 38);
  ctx.restore();
  if (age < 360) drawParticles(ctx, target.x, target.y - 28, '#BDE8A2', age, 360, 8, .7, quality);
}

function drawWarlockChain(ctx, points, color, progress, quality = 0) {
  if (!points || points.length < 2) return;
  ctx.save();
  ctx.globalAlpha = Math.max(0, 1 - progress) * .95;
  ctx.lineCap = 'round';
  ctx.strokeStyle = '#F1D5FF'; ctx.lineWidth = quality >= 2 ? 3 : 5;
  ctx.shadowColor = color; ctx.shadowBlur = quality === 0 ? 18 : 0;
  ctx.beginPath();
  ctx.moveTo(points[0].x, points[0].y - 20);
  for (let index = 1; index < points.length; index += 1) {
    const point = points[index];
    const previous = points[index - 1];
    const midX = (previous.x + point.x) / 2;
    const midY = (previous.y + point.y) / 2 - (index % 2 ? 28 : -24);
    ctx.lineTo(midX, midY);
    ctx.lineTo(point.x, point.y - 20);
  }
  ctx.stroke();
  ctx.strokeStyle = color; ctx.lineWidth = 2;
  ctx.beginPath();
  for (const point of points) { ctx.moveTo(point.x - 7, point.y - 20); ctx.lineTo(point.x + 7, point.y - 20); }
  ctx.stroke();
  ctx.restore();
}


function drawDruidThorns(ctx, attacker, target, splashPoints, color, progress, age, quality = 0) {
  const x = attacker.x + (target.x - attacker.x) * Math.min(1, progress * 1.12);
  const y = attacker.y + (target.y - attacker.y) * Math.min(1, progress * 1.12);
  ctx.save();
  ctx.globalAlpha = Math.max(0, 1 - progress * .78);
  ctx.strokeStyle = '#B9F0B3'; ctx.lineWidth = quality >= 2 ? 3 : 6;
  ctx.beginPath(); ctx.moveTo(attacker.x, attacker.y - 20); ctx.quadraticCurveTo(x - 40, y - 90, x, y - 24); ctx.stroke();
  ctx.strokeStyle = color; ctx.lineWidth = 3;
  for (let index = 0; index < 5; index += 1) {
    const offset = index * 16 - 32;
    ctx.beginPath(); ctx.moveTo(x + offset, y - 8); ctx.lineTo(x + offset - 8, y - 30 - (index % 2) * 12); ctx.stroke();
  }
  ctx.restore();
  if (progress > .65 && age < 650) {
    drawMagicImpact(ctx, target.x, target.y, '#82C889', Math.max(0, (age - 280) / 420), quality);
    for (const point of splashPoints) {
      ctx.save(); ctx.globalAlpha = Math.max(0, 1 - (age - 260) / 420);
      ctx.strokeStyle = '#9BE39A'; ctx.lineWidth = 4;
      ctx.beginPath(); ctx.arc(point.x, point.y - 18, 18 + Math.max(0, age - 260) * .12, 0, Math.PI * 1.6); ctx.stroke(); ctx.restore();
    }
  }
}

function drawNecromancerDrain(ctx, attacker, target, color, progress, age, healed, quality = 0) {
  const pulse = .75 + .25 * Math.sin(age / 55);
  ctx.save();
  ctx.globalAlpha = Math.max(0, 1 - progress * .62);
  ctx.strokeStyle = '#E5D8FF'; ctx.lineWidth = quality >= 2 ? 3 : 6;
  ctx.shadowColor = color; ctx.shadowBlur = quality === 0 ? 18 : 0;
  ctx.beginPath();
  ctx.moveTo(target.x, target.y - 25);
  ctx.bezierCurveTo(target.x + (attacker.x - target.x) * .2, target.y - 110, attacker.x + (target.x - attacker.x) * .7, attacker.y - 70, attacker.x, attacker.y - 30);
  ctx.stroke();
  ctx.shadowBlur = 0; ctx.fillStyle = '#EBDFFF';
  ctx.beginPath(); ctx.arc(target.x, target.y - 25, 10 * pulse, 0, Math.PI * 2); ctx.fill();
  if (healed > 0) {
    ctx.fillStyle = '#D9F5C9'; ctx.font = '900 22px Arial, sans-serif'; ctx.textAlign = 'center';
    ctx.fillText(`+${Math.round(healed)}`, attacker.x + 20, attacker.y - 65 - progress * 28);
  }
  ctx.restore();
}

function drawFireballExplosion(ctx, attacker, target, color, progress, age, quality = 0) {
  if (progress < .62) {
    drawMagicProjectile(ctx, attacker, target, Math.min(1, progress / .62), '#FF9B5E', age, quality);
    return;
  }
  const impact = Math.max(0, Math.min(1, (progress - .62) / .38));
  ctx.save();
  ctx.globalAlpha = 1 - impact * .9;
  if (quality === 0) { ctx.shadowColor = '#FF713B'; ctx.shadowBlur = 25; }
  ctx.strokeStyle = '#FFE1A2'; ctx.lineWidth = 8 * (1 - impact) + 1;
  ctx.beginPath(); ctx.arc(target.x, target.y - 24, 24 + impact * 102, 0, Math.PI * 2); ctx.stroke();
  ctx.strokeStyle = '#FF713B'; ctx.lineWidth = 5;
  ctx.beginPath(); ctx.arc(target.x, target.y - 24, 18 + impact * 70, impact * 5, impact * 5 + Math.PI * 1.7); ctx.stroke();
  ctx.fillStyle = '#FFB05F';
  const particles = quality >= 2 ? 5 : quality === 1 ? 8 : 14;
  for (let index = 0; index < particles; index += 1) {
    const angle = index * Math.PI * 2 / particles + impact * .7;
    const radius = 24 + impact * 95;
    ctx.beginPath(); ctx.arc(target.x + Math.cos(angle) * radius, target.y - 24 + Math.sin(angle) * radius, 5 * (1 - impact) + 1, 0, Math.PI * 2); ctx.fill();
  }
  ctx.restore();
  if (age < 650) drawParticles(ctx, target.x, target.y - 24, '#FF8B50', Math.max(0, age - 360), 290, 14, 1.35, quality);
}

function drawBurnTick(ctx, target, damage, age, quality = 0) {
  const pulse = .65 + .35 * Math.sin(age / 35);
  ctx.save();
  ctx.globalAlpha = .9;
  ctx.strokeStyle = '#FF8B50'; ctx.lineWidth = 4;
  ctx.beginPath(); ctx.ellipse(target.x, target.y - 22, 18 + pulse * 5, 30 + pulse * 6, 0, Math.PI, Math.PI * 2); ctx.stroke();
  ctx.fillStyle = '#FFD08A';
  ctx.beginPath(); ctx.arc(target.x, target.y - 42 - pulse * 5, 5, 0, Math.PI * 2); ctx.fill();
  ctx.fillStyle = '#FFE0A0'; ctx.font = '900 19px Arial, sans-serif'; ctx.textAlign = 'center';
  ctx.fillText(`-${Math.round(damage || 0)}`, target.x + 18, target.y - 62 - pulse * 8);
  ctx.restore();
  if (quality === 0 && age < 160) drawParticles(ctx, target.x, target.y - 24, '#FFAE6A', age, 160, 4, .55, quality);
}

function drawTankSlam(ctx, target, color, progress, quality = 0) {
  const radius = 22 + progress * 138;
  ctx.save();
  ctx.globalAlpha = Math.max(0, 1 - progress);
  ctx.strokeStyle = '#FFF0C8'; ctx.lineWidth = quality >= 2 ? 4 : 8;
  ctx.beginPath(); ctx.ellipse(target.x, target.y + 2, radius, 15 + progress * 44, 0, 0, Math.PI * 2); ctx.stroke();
  ctx.strokeStyle = color; ctx.lineWidth = 3;
  for (let index = 0; index < 5; index += 1) {
    const angle = index * Math.PI * 2 / 5 + .15;
    const x1 = target.x + Math.cos(angle) * radius * .45;
    const y1 = target.y + Math.sin(angle) * (12 + progress * 16);
    const x2 = target.x + Math.cos(angle) * radius;
    const y2 = target.y + Math.sin(angle) * (20 + progress * 58);
    ctx.beginPath(); ctx.moveTo(x1, y1); ctx.lineTo(x2, y2); ctx.stroke();
  }
  ctx.restore();
}

function drawPaladinStrike(ctx, attacker, target, color, progress, quality = 0) {
  const x = attacker.x + (target.x - attacker.x) * Math.min(1, progress * 1.2);
  const y = attacker.y + (target.y - attacker.y) * Math.min(1, progress * 1.2);
  ctx.save();
  ctx.globalAlpha = Math.max(0, 1 - progress * .75);
  ctx.strokeStyle = '#FFF4C4'; ctx.lineWidth = quality >= 2 ? 4 : 7;
  ctx.beginPath(); ctx.moveTo(attacker.x, attacker.y - 26); ctx.lineTo(x, y - 34); ctx.stroke();
  ctx.strokeStyle = color; ctx.lineWidth = 3;
  ctx.beginPath(); ctx.arc(target.x, target.y - 28, 22 + progress * 92, Math.PI * 1.08, Math.PI * 1.9); ctx.stroke();
  ctx.beginPath(); ctx.arc(target.x, target.y - 28, 16 + progress * 64, -Math.PI * .1, Math.PI * .88); ctx.stroke();
  ctx.fillStyle = '#FFF5CB';
  ctx.beginPath(); ctx.moveTo(target.x, target.y - 62); ctx.lineTo(target.x + 8, target.y - 36); ctx.lineTo(target.x, target.y - 10); ctx.lineTo(target.x - 8, target.y - 36); ctx.closePath(); ctx.fill();
  ctx.restore();
}


function drawIceLance(ctx, attacker, target, progress, age, quality = 0) {
  if (progress < .62) {
    drawMagicProjectile(ctx, attacker, target, Math.min(1, progress / .62), '#8DEBFF', age, quality);
    return;
  }
  const impact = Math.max(0, Math.min(1, (progress - .62) / .38));
  ctx.save();
  ctx.globalAlpha = Math.max(0, 1 - impact);
  ctx.strokeStyle = '#E7FCFF'; ctx.lineWidth = 6 * (1 - impact) + 1;
  ctx.beginPath(); ctx.arc(target.x, target.y - 24, 20 + impact * 96, 0, Math.PI * 2); ctx.stroke();
  ctx.strokeStyle = '#71DDF5'; ctx.lineWidth = 3;
  for (let index = 0; index < 6; index += 1) {
    const angle = index * Math.PI / 3 + impact * .45;
    const inner = 20 + impact * 24;
    const outer = 34 + impact * 108;
    ctx.beginPath();
    ctx.moveTo(target.x + Math.cos(angle) * inner, target.y - 24 + Math.sin(angle) * inner);
    ctx.lineTo(target.x + Math.cos(angle) * outer, target.y - 24 + Math.sin(angle) * outer);
    ctx.stroke();
  }
  ctx.restore();
  if (age < 700) drawParticles(ctx, target.x, target.y - 24, '#A5F1FF', age, 700, 16, 1.15, quality);
}

function drawEngineerBomb(ctx, attacker, target, progress, age, quality = 0) {
  if (progress < .68) {
    const t = Math.min(1, progress / .68);
    const eased = 1 - Math.pow(1 - t, 2);
    const x = attacker.x + (target.x - attacker.x) * eased;
    const y = attacker.y + (target.y - attacker.y) * eased - Math.sin(t * Math.PI) * 92;
    ctx.save();
    ctx.globalAlpha = 1 - t * .25;
    ctx.strokeStyle = '#E7B96C'; ctx.lineWidth = 5;
    ctx.beginPath(); ctx.moveTo(attacker.x, attacker.y - 28); ctx.quadraticCurveTo((attacker.x + x) / 2, Math.min(attacker.y, y) - 70, x, y); ctx.stroke();
    ctx.fillStyle = '#FFE0A1'; ctx.strokeStyle = '#74512C'; ctx.lineWidth = 3;
    ctx.beginPath(); ctx.arc(x, y, 12 + Math.sin(age / 45) * 2, 0, Math.PI * 2); ctx.fill(); ctx.stroke();
    ctx.strokeStyle = '#8B6A3F'; ctx.lineWidth = 3;
    ctx.beginPath(); ctx.moveTo(x - 15, y); ctx.lineTo(x + 15, y); ctx.moveTo(x, y - 15); ctx.lineTo(x, y + 15); ctx.stroke();
    ctx.restore();
    return;
  }
  const impact = Math.max(0, Math.min(1, (progress - .68) / .32));
  ctx.save();
  ctx.globalAlpha = 1 - impact;
  ctx.strokeStyle = '#FFF0BF'; ctx.lineWidth = 9 * (1 - impact) + 1;
  ctx.beginPath(); ctx.arc(target.x, target.y - 22, 22 + impact * 118, 0, Math.PI * 2); ctx.stroke();
  ctx.strokeStyle = '#D89E4F'; ctx.lineWidth = 4;
  ctx.beginPath(); ctx.arc(target.x, target.y - 22, 12 + impact * 82, impact * 4, impact * 4 + Math.PI * 1.7); ctx.stroke();
  const spokes = quality >= 2 ? 5 : 8;
  for (let index = 0; index < spokes; index += 1) {
    const angle = index * Math.PI * 2 / spokes + impact * .4;
    const radius = 26 + impact * 96;
    ctx.fillStyle = index % 2 ? '#E6B86D' : '#FFF0C4';
    ctx.beginPath(); ctx.arc(target.x + Math.cos(angle) * radius, target.y - 22 + Math.sin(angle) * radius, 4 * (1 - impact) + 1, 0, Math.PI * 2); ctx.fill();
  }
  ctx.restore();
  if (age < 780) drawParticles(ctx, target.x, target.y - 22, '#E6B86D', age, 780, 18, 1.4, quality);
}

function drawMonkBolt(ctx, attacker, target, progress, age, quality = 0) {
  drawMagicProjectile(ctx, attacker, target, progress, '#F0DDA8', age, quality);
  if (progress > .58 && progress < 1) {
    const impact = (progress - .58) / .42;
    ctx.save(); ctx.globalAlpha = 1 - impact;
    ctx.strokeStyle = '#FFF0C5'; ctx.lineWidth = 4;
    ctx.beginPath(); ctx.arc(target.x, target.y - 24, 20 + impact * 70, 0, Math.PI * 2); ctx.stroke();
    ctx.strokeStyle = '#E9D49B'; ctx.lineWidth = 2;
    ctx.beginPath(); ctx.arc(target.x, target.y - 24, 34 + impact * 90, impact * 3, impact * 3 + Math.PI * 1.4); ctx.stroke();
    ctx.restore();
  }
}

function drawCombatEvent(ctx, effect, mapper, visual, now, quality = 0) {
  const { data } = effect;
  const age = now - effect.createdAt;
  const attacker = worldPoint(mapper, data.attacker);
  const target = data.target?.type === 'base'
    ? mapper.getBases()[data.target.team]
    : worldPoint(mapper, data.target);
  if (!attacker || !target) return;
  const color = teamColor(data.attacker?.team, visual);
  const archer = data.attacker?.unitType === 'archer';
  const heavy = data.attacker?.unitType === 'tank';
  const knight = data.attacker?.unitType === 'knight';
  const paladin = data.attacker?.unitType === 'paladin';
  const mage = data.attacker?.unitType === 'mage';
  const assassin = data.attacker?.unitType === 'assassin';
  const berserker = data.attacker?.unitType === 'berserker';
  const warlock = data.attacker?.unitType === 'warlock';
  const druid = data.attacker?.unitType === 'druid';
  const necromancer = data.attacker?.unitType === 'necromancer';
  const elementalist = data.attacker?.unitType === 'elementalist';
  const monk = data.attacker?.unitType === 'monk';
  const cryomancer = data.attacker?.unitType === 'cryomancer';
  const engineer = data.attacker?.unitType === 'engineer';
  const spellcaster = mage || warlock || druid || necromancer || elementalist || monk || cryomancer || engineer;
  const attackDuration = cryomancer ? 820 : engineer ? 720 : monk ? 520 : spellcaster ? 760 : archer ? 470 : (heavy || knight || berserker) ? 460 : 340;
  const progress = Math.max(0, Math.min(1, age / attackDuration));
  const impactAge = Math.max(0, age - (spellcaster ? 390 : archer ? 270 : 110));

  if (effect.type === 'base_hit') {
    const wave = Math.max(0, Math.min(1, age / 620));
    ctx.save();
    ctx.globalAlpha = 1 - wave;
    ctx.strokeStyle = '#FFE5A5';
    ctx.lineWidth = 9 * (1 - wave) + 2;
    ctx.beginPath();
    ctx.ellipse(target.x, target.y - 18, 32 + wave * 145, 18 + wave * 74, 0, 0, Math.PI * 2);
    ctx.stroke();
    ctx.strokeStyle = color;
    ctx.lineWidth = 4;
    ctx.beginPath();
    ctx.arc(target.x, target.y - 25, 24 + wave * 110, -.3, Math.PI * 1.55);
    ctx.stroke();
    ctx.restore();
    if (age < 260) drawParticles(ctx, target.x, target.y - 30, '#F4D58B', age, 260, 12, 1.35, quality);
  }

  if (druid) {
    drawDruidThorns(ctx, attacker, target, (data.splashTargets ?? []).map((item) => worldPoint(mapper, item)).filter(Boolean), '#82C889', progress, age, quality);
  } else if (paladin) {
    drawPaladinStrike(ctx, attacker, target, '#F2D98A', progress, quality);
  } else if (elementalist) {
    drawFireballExplosion(ctx, attacker, target, '#FF9B5E', progress, age, quality);
  } else if (cryomancer) {
    drawIceLance(ctx, attacker, target, progress, age, quality);
  } else if (engineer) {
    drawEngineerBomb(ctx, attacker, target, progress, age, quality);
  } else if (monk) {
    drawMonkBolt(ctx, attacker, target, progress, age, quality);
  } else if (necromancer) {
    drawMagicProjectile(ctx, attacker, target, progress, '#A98CEB', age, quality);
    if (age > 250 && age < 1050) drawNecromancerDrain(ctx, attacker, target, '#A98CEB', Math.min(1, (age - 250) / 800), age, data.healed, quality);
  } else if (mage || warlock) {
    const spellColor = warlock ? '#B76CEB' : '#B98BFF';
    if (age <= attackDuration) drawMagicProjectile(ctx, attacker, target, progress, spellColor, age, quality);
    if (impactAge >= 0 && impactAge <= 620) {
      drawMagicImpact(ctx, target.x, target.y, spellColor, impactAge / 620, quality);
      drawArcaneSigil(ctx, target.x, target.y, warlock ? '#E6B5FF' : '#D7B7FF', impactAge / 620, age, quality);
    }
    if (warlock && impactAge >= 0 && impactAge <= 620) {
      const chainPoints = [target, ...(data.splashTargets ?? []).map((item) => worldPoint(mapper, item)).filter(Boolean)];
      drawWarlockChain(ctx, chainPoints, '#C887FF', impactAge / 620, quality);
    }
  } else if (assassin) {
    if (age <= 420) drawAssassinDash(ctx, attacker, target, '#A9B5D8', progress, quality);
  } else if (archer) {
    if (age <= attackDuration) drawArrow(ctx, attacker, target, progress, color);
  } else if (age <= 380) {
    const slashX = attacker.x + (target.x - attacker.x) * .68;
    const slashY = attacker.y + (target.y - attacker.y) * .68;
    drawMeleeSlash(ctx, slashX, slashY, berserker ? '#FF9B62' : color, progress, heavy || knight || berserker);
    if (heavy && impactAge >= 0 && impactAge <= 520) drawTankSlam(ctx, target, color, impactAge / 520, quality);
    if (knight && impactAge >= 0 && impactAge <= 360) drawKnightShockwave(ctx, target.x, target.y + 7, color, impactAge / 360);
    if (berserker && impactAge >= 0 && impactAge <= 520) drawBerserkerRage(ctx, target, '#F18A5C', impactAge, quality);
  }

  // Impact flash and combat sparks at the target. These are purely visual;
  // all HP and combat decisions remain server-authoritative.
  if (impactAge >= 0 && impactAge <= 260 && data.target?.type !== 'base') {
    const flash = 1 - impactAge / 260;
    ctx.save();
    ctx.globalAlpha = flash * .82;
    ctx.fillStyle = '#FFF0C8';
    ctx.beginPath();
    ctx.arc(target.x, target.y - 30, 10 + (1 - flash) * 15, 0, Math.PI * 2);
    ctx.fill();
    ctx.restore();
    drawParticles(ctx, target.x, target.y - 25, heavy ? '#F6C56A' : '#EDE8DA', impactAge, 260, heavy ? 13 : 7, heavy ? 1.5 : .85, quality);
  }

  if (age < 720 && data.damage > 0) {
    const rise = Math.min(age / 720, 1) * 44;
    ctx.save();
    ctx.globalAlpha = Math.max(0, 1 - age / 720);
    ctx.textAlign = 'center';
    ctx.font = `900 ${heavy || knight ? 30 : 24}px Arial, sans-serif`;
    ctx.lineWidth = 5;
    ctx.strokeStyle = 'rgba(12,17,18,.8)';
    const labelX = target.x + (data.attacker?.team === 'blue' ? 24 : -24);
    const labelY = target.y - 52 - rise;
    ctx.strokeText(`-${Math.round(data.damage)}`, labelX, labelY);
    ctx.fillStyle = cryomancer ? '#C9F8FF' : engineer ? '#F5D39A' : monk ? '#FFF0C5' : mage || warlock || necromancer ? '#E6D2FF' : elementalist ? '#FFB36B' : druid ? '#B9EAB5' : paladin || berserker || heavy || knight ? '#FFE0A0' : '#F5F0DB';
    ctx.fillText(`-${Math.round(data.damage)}`, labelX, labelY);
    ctx.restore();
  }

  if ((mage || knight || warlock || druid || elementalist || cryomancer || engineer) && age < 650) {
    for (const splash of (data.splashTargets ?? [])) {
      const splashPoint = worldPoint(mapper, splash);
      if (!splashPoint) continue;
      const progress = Math.max(0, Math.min(1, (age - 100) / 550));
      ctx.save();
      ctx.globalAlpha = Math.max(0, 1 - progress);
      ctx.fillStyle = cryomancer ? '#B5F5FF' : engineer ? '#E6B86D' : mage || warlock || necromancer ? '#E4C8FF' : druid ? '#A9E9A5' : elementalist ? '#FFB36B' : '#FFE3A4';
      ctx.font = '800 18px Arial, sans-serif';
      ctx.textAlign = 'center';
      ctx.fillText(`-${Math.round(splash.damage)}`, splashPoint.x + 14, splashPoint.y - 50 - progress * 30);
      ctx.restore();
      if (age < 380) drawParticles(ctx, splashPoint.x, splashPoint.y - 20, cryomancer ? '#8DEBFF' : engineer ? '#E6B86D' : mage || warlock || necromancer ? '#C6A0FF' : druid ? '#82C889' : elementalist ? '#FF9B5E' : '#E9C36A', Math.max(0, age - 90), 290, 6, .8, quality);
    }
  }
}

export function drawEffects(ctx, effects, layout, dimensions, visual, now, mapper, quality = 0) {
  const effectBudget = quality >= 2 ? 18 : quality === 1 ? 30 : effects.length;
  const firstEffect = Math.max(0, effects.length - effectBudget);
  for (let effectIndex = firstEffect; effectIndex < effects.length; effectIndex += 1) {
    const effect = effects[effectIndex];
    const age = now - effect.createdAt;
    if (age > 3200) continue;

    if (['unit_attack', 'knight_cleave', 'magic_cast', 'base_hit', 'assassin_dash', 'berserker_rage', 'paladin_strike', 'warlock_chain', 'druid_thorns', 'necromancer_drain', 'fireball_explosion', 'monk_bolt', 'ice_lance', 'siege_bomb'].includes(effect.type)) {
      drawCombatEvent(ctx, effect, mapper, visual, now, quality);
      continue;
    }

    if ((effect.type === 'paladin_heal' || effect.type === 'druid_bloom' || effect.type === 'monk_mend') && age < 950) {
      const target = worldPoint(mapper, effect.data.target);
      const healColor = effect.type === 'druid_bloom' ? '#82C889' : effect.type === 'monk_mend' ? '#E9D49B' : '#F2D98A';
      if (target) drawPaladinHeal(ctx, target, healColor, age, effect.data.healed, quality);
      continue;
    }

    if (effect.type === 'burn_tick' && age < 460) {
      const target = worldPoint(mapper, effect.data.target);
      if (target) drawBurnTick(ctx, target, effect.data.damage, age, quality);
      continue;
    }

    if (effect.type === 'death') {
      const point = worldPoint(mapper, effect.data);
      if (!point || age > 620) continue;
      const progress = age / 620;
      const color = teamColor(effect.data.team, visual);
      ctx.save();
      ctx.globalAlpha = 1 - progress;
      ctx.strokeStyle = color;
      ctx.lineWidth = 5 * (1 - progress) + 1;
      ctx.beginPath();
      ctx.arc(point.x, point.y - 12, 12 + progress * 58, 0, Math.PI * 2);
      ctx.stroke();
      ctx.restore();
      drawParticles(ctx, point.x, point.y - 12, color, age, 620, 12, 1.15, quality);
      continue;
    }

    if (effect.type === 'spawn') {
      const units = effect.data.units ?? [];
      const progress = Math.max(0, age / 650);
      if (age < 650) {
        for (const unit of units.slice(0, 12)) {
          const point = worldPoint(mapper, unit);
          if (!point) continue;
          const color = teamColor(unit.team, visual);
          const radius = 18 + progress * 46;
          ctx.save();
          ctx.globalAlpha = Math.max(0, 1 - progress);
          ctx.strokeStyle = color;
          ctx.lineWidth = 4 * (1 - progress) + 1;
          ctx.beginPath();
          ctx.ellipse(point.x, point.y + 8, radius * .8, radius * .35, 0, 0, Math.PI * 2);
          ctx.stroke();
          ctx.restore();
          if (unit.source === 'gift') drawParticles(ctx, point.x, point.y, '#F2D18C', age, 650, 6, .65, quality);
        }
      }
      continue;
    }

    if (effect.type === 'critical') {
      const team = effect.data.team;
      const color = teamColor(team, visual);
      const bounds = mapper.getArenaBounds();
      ctx.save();
      // Pulse only the arena frame; avoid covering the timer, units or leaderboard.
      ctx.strokeStyle = color;
      ctx.lineWidth = 8;
      ctx.globalAlpha = Math.max(0, 1 - age / 3000) * (.48 + Math.sin(now / 130) * .28);
      ctx.beginPath();
      ctx.roundRect(bounds.x - 6, bounds.y - 6, bounds.width + 12, bounds.height + 12, 28);
      ctx.stroke();
      ctx.restore();
      continue;
    }

    if (effect.type === 'notice' && age < 2200) {
      const message = effect.data.team
        ? `${effect.data.count ?? 1} NGƯỜI VÀO TEAM ${effect.data.team === 'blue' ? 'XANH' : 'ĐỎ'}`
        : `QUÀ TỪ ${effect.data.gift?.displayName ?? 'VIEWER'}`;
      const bannerY = layout === 'portrait' ? 606 : 790;
      const bannerW = dimensions.width * (layout === 'portrait' ? .48 : .42);
      ctx.save();
      ctx.globalAlpha = Math.min(1, age / 180) * Math.max(0, 1 - age / 2600);
      roundedBanner(ctx, (dimensions.width - bannerW) / 2, bannerY, bannerW, layout === 'portrait' ? 48 : 62, visual.gold);
      ctx.fillStyle = visual.text;
      ctx.textAlign = 'center';
      ctx.font = `700 ${layout === 'portrait' ? 18 : 26}px ${visual.bodyFont}`;
      ctx.fillText(message, dimensions.width / 2, bannerY + (layout === 'portrait' ? 30 : 39));
      ctx.restore();
      continue;
    }


    if (effect.type === 'finished' && age < 1800) {
      const alpha = Math.max(0, 1 - age / 1800);
      const centerY = layout === 'portrait' ? dimensions.height * .46 : dimensions.height * .5;
      ctx.save();
      ctx.globalAlpha = alpha;
      for (let i = 0; i < (quality >= 2 ? 6 : quality === 1 ? 10 : 16); i += 1) {
        const angle = i / 16 * Math.PI * 2;
        const radius = 80 + (age / 1800) * 260;
        const x = dimensions.width / 2 + Math.cos(angle) * radius;
        const y = centerY + Math.sin(angle) * radius * .55;
        ctx.fillStyle = i % 2 ? visual.gold : '#F4E7C4';
        ctx.beginPath();
        ctx.arc(x, y, 4 + (i % 3), 0, Math.PI * 2);
        ctx.fill();
      }
      ctx.restore();
    }
  }
}

export function drawGiftAlert(ctx, effects, layout, dimensions, visual, now, mapper, quality = 0) {
  let active = null;
  for (const effect of effects ?? []) {
    if (effect.type !== 'gift') continue;
    const age = now - effect.createdAt;
    if (age >= 1650 || age < 0) continue;
    if (!active || effect.createdAt > active.createdAt) active = effect;
  }
  if (!active) return;

  const age = now - active.createdAt;
  const progress = age / 1650;
  const centerX = dimensions.width / 2;
  // This occupies the old timer display band. The actual timer is now placed
  // in the former simulator/status band, so alert cards never collide with it.
  const centerY = layout === 'portrait' ? 550 : 345;
  const gift = active.data.gift ?? {};
  const coinValue = Math.max(0, Number(gift.coins) || 0);
  const tier = coinValue >= 2500 ? 4 : coinValue >= 1000 ? 3 : coinValue >= 200 ? 2 : coinValue >= 50 ? 1 : 0;
  const accent = teamColor(gift.team, visual);
  const roleLabels = {
    basic: 'TÂN BINH', archer: 'CUNG THỦ', knight: 'HIỆP SĨ', tank: 'TANK', mage: 'PHÁP SƯ',
    assassin: 'SÁT THỦ', berserker: 'CUỒNG CHIẾN', paladin: 'THÁNH KỴ', warlock: 'HẮC PHÁP',
    druid: 'DRUID', necromancer: 'TỬ LINH', elementalist: 'NGUYÊN TỐ',
    monk: 'TU SĨ', cryomancer: 'BĂNG PHÁP', engineer: 'KỸ SƯ',
  };
  const role = roleLabels[gift.unitType] ?? 'VIỆN BINH';
  const arena = mapper.getArenaBounds();
  if (tier >= 1) {
    drawGiftBurst(ctx, arena.x + arena.width / 2, arena.y + arena.height / 2, accent, progress, tier, quality);
    if (tier >= 2 && age < 900) {
      drawParticles(ctx, arena.x + arena.width / 2, arena.y + arena.height / 2, '#F5D58A', age, 900, 20 + tier * 6, 2.1, quality);
    }
  }

  ctx.save();
  ctx.globalAlpha = Math.min(1, age / 90) * Math.max(0, 1 - progress);
  const scale = .72 + Math.sin(progress * Math.PI) * (tier >= 3 ? .22 : .12);
  ctx.translate(centerX, centerY - progress * 16);
  ctx.scale(scale, scale);
  const boxWidth = layout === 'portrait' ? 420 : 500;
  const boxHeight = 96;
  if (quality === 0) { ctx.shadowColor = tier >= 2 ? '#F7CF79' : accent; ctx.shadowBlur = tier >= 2 ? 26 : 12; }
  ctx.fillStyle = 'rgba(8,17,22,.98)';
  ctx.strokeStyle = tier >= 3 ? '#FFE0A1' : accent;
  ctx.lineWidth = tier >= 2 ? 5 : 3;
  ctx.beginPath(); ctx.roundRect(-boxWidth / 2, -boxHeight / 2, boxWidth, boxHeight, 18); ctx.fill(); ctx.stroke();
  ctx.shadowBlur = 0;
  ctx.fillStyle = tier >= 3 ? '#FFE1A0' : accent;
  ctx.font = `900 ${tier >= 3 ? 26 : 23}px Arial, sans-serif`;
  ctx.textAlign = 'center'; ctx.textBaseline = 'middle';
  ctx.fillText(tier >= 4 ? '✦ QUÀ HUYỀN THOẠI ✦' : tier >= 3 ? '✦ QUÀ SỬ THI ✦' : tier >= 2 ? '✦ QUÀ LỚN ✦' : 'QUÀ TẶNG TIKTOK LIVE', 0, -31);
  ctx.fillStyle = visual.text;
  ctx.font = '800 18px Arial, sans-serif';
  const viewer = String(gift.displayName || 'Viewer').slice(0, 24);
  const giftName = String(gift.giftName || 'Quà tặng').slice(0, 26);
  ctx.fillText(`${viewer}  ·  ${giftName} ×${Math.max(1, Number(gift.quantity) || 1)}`, 0, -2, boxWidth - 30);
  ctx.fillStyle = visual.gold;
  ctx.font = '900 16px Arial, sans-serif';
  ctx.fillText(`${coinValue.toLocaleString('vi-VN')} COIN  ·  +${Number(active.data.unitsQueued || 0)} ${role}`, 0, 27, boxWidth - 30);
  ctx.restore();
}

