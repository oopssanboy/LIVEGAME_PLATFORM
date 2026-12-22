function hill(ctx, width, baseY, color, offset, amplitude) {
  ctx.beginPath();
  ctx.moveTo(0, baseY + amplitude * 1.5);
  for (let x = 0; x <= width; x += 30) {
    const y = baseY + Math.sin((x + offset) / 165) * amplitude + Math.sin((x + offset) / 69) * amplitude * .18;
    ctx.lineTo(x, y);
  }
  ctx.lineTo(width, baseY + amplitude * 2.3);
  ctx.closePath();
  ctx.fillStyle = color;
  ctx.fill();
}

function drawPine(ctx, x, y, scale, tint) {
  ctx.save();
  ctx.translate(x, y);
  ctx.scale(scale, scale);
  ctx.fillStyle = 'rgba(4,10,10,.35)';
  ctx.beginPath(); ctx.ellipse(0, 2, 29, 8, 0, 0, Math.PI * 2); ctx.fill();
  ctx.fillStyle = '#4C4436';
  ctx.fillRect(-5, -28, 10, 31);
  ctx.fillStyle = tint;
  for (let i = 0; i < 3; i += 1) {
    const top = -74 + i * 19;
    ctx.beginPath();
    ctx.moveTo(0, top);
    ctx.lineTo(-26 + i * 4, top + 34);
    ctx.lineTo(26 - i * 4, top + 34);
    ctx.closePath();
    ctx.fill();
  }
  ctx.restore();
}

export function drawBackground(ctx, width, height, visual, layout = 'portrait', now = 0) {
  const gradient = ctx.createLinearGradient(0, 0, width, height);
  gradient.addColorStop(0, '#101923');
  gradient.addColorStop(.38, '#1C302B');
  gradient.addColorStop(.72, '#172722');
  gradient.addColorStop(1, '#0B1419');
  ctx.fillStyle = gradient;
  ctx.fillRect(0, 0, width, height);

  const portrait = layout === 'portrait';
  const horizon = portrait ? height * .43 : height * .5;
  hill(ctx, width, horizon * .48, 'rgba(54,78,64,.42)', 0, portrait ? 54 : 72);
  hill(ctx, width, horizon * .61, 'rgba(34,58,47,.70)', 190, portrait ? 62 : 82);

  // Sparse, deterministic pines frame the arena without competing with units.
  const treeCount = portrait ? 24 : 32;
  for (let i = 0; i < treeCount; i += 1) {
    const seed = Math.sin(i * 91.73 + 14.2) * 43758.5453;
    const fraction = seed - Math.floor(seed);
    const x = fraction * width;
    const yFraction = ((i * 37) % 100) / 100;
    const y = portrait ? 455 + yFraction * 650 : 195 + yFraction * 650;
    const side = x < width * .16 || x > width * .84;
    const withinBottom = portrait ? y > 1050 : false;
    if (!side && !withinBottom) continue;
    drawPine(ctx, x, y, .52 + fraction * .34, i % 2 ? '#284537' : '#34533D');
  }

  ctx.save();
  ctx.globalAlpha = .14;
  ctx.strokeStyle = '#D6C5A0';
  ctx.lineWidth = 1;
  const spacing = portrait ? 72 : 88;
  for (let x = 0; x < width; x += spacing) {
    for (let y = 0; y < height; y += spacing) {
      const seed = Math.sin(x * .021 + y * .013) * .5 + .5;
      if (seed > .72) {
        ctx.beginPath(); ctx.moveTo(x + seed * 8, y + 4); ctx.lineTo(x + seed * 8 - 4, y + 12); ctx.stroke();
      }
    }
  }
  ctx.restore();

  const vignette = ctx.createRadialGradient(width / 2, height / 2, Math.min(width, height) * .18, width / 2, height / 2, Math.max(width, height) * .72);
  vignette.addColorStop(0, 'rgba(0,0,0,0)');
  vignette.addColorStop(1, 'rgba(2,7,9,.68)');
  ctx.fillStyle = vignette;
  ctx.fillRect(0, 0, width, height);

  const glow = ctx.createRadialGradient(width / 2, portrait ? height * .43 : height / 2, 4, width / 2, portrait ? height * .43 : height / 2, width * .58);
  glow.addColorStop(0, 'rgba(201,166,105,.16)');
  glow.addColorStop(1, 'rgba(201,166,105,0)');
  ctx.fillStyle = glow;
  ctx.fillRect(0, 0, width, height);
}

function drawFence(ctx, bounds, portrait) {
  const { x, y, width, height } = bounds;
  ctx.save();
  ctx.strokeStyle = '#5A4A35';
  ctx.lineWidth = 10;
  ctx.lineCap = 'round';
  ctx.beginPath();
  if (portrait) {
    ctx.moveTo(x + 27, y + 40); ctx.lineTo(x + 27, y + height - 40);
    ctx.moveTo(x + width - 27, y + 40); ctx.lineTo(x + width - 27, y + height - 40);
  } else {
    ctx.moveTo(x + 40, y + 25); ctx.lineTo(x + width - 40, y + 25);
    ctx.moveTo(x + 40, y + height - 25); ctx.lineTo(x + width - 40, y + height - 25);
  }
  ctx.stroke();
  ctx.strokeStyle = 'rgba(204,183,143,.45)';
  ctx.lineWidth = 3;
  ctx.beginPath();
  if (portrait) {
    for (const px of [x + 27, x + width - 27]) {
      ctx.moveTo(px - 10, y + 40); ctx.lineTo(px + 10, y + height - 40);
    }
  } else {
    for (const py of [y + 25, y + height - 25]) {
      ctx.moveTo(x + 40, py - 8); ctx.lineTo(x + width - 40, py + 8);
    }
  }
  ctx.stroke();

  const postCount = portrait ? 10 : 18;
  for (let i = 0; i <= postCount; i += 1) {
    const ratio = i / postCount;
    const px = portrait ? x + 27 : x + 40 + ratio * (width - 80);
    const py = portrait ? y + 40 + ratio * (height - 80) : y + 25;
    const px2 = portrait ? x + width - 27 : px;
    const py2 = portrait ? py : y + height - 25;
    for (const point of [[px, py], [px2, py2]]) {
      ctx.fillStyle = '#8A7657';
      ctx.strokeStyle = '#302D27';
      ctx.lineWidth = 3;
      ctx.beginPath(); ctx.roundRect(point[0] - 7, point[1] - 7, 14, 14, 3); ctx.fill(); ctx.stroke();
    }
  }
  ctx.restore();
}

function drawTorch(ctx, x, y, scale, now) {
  ctx.save();
  ctx.translate(x, y);
  ctx.scale(scale, scale);
  ctx.fillStyle = '#493729';
  ctx.fillRect(-5, -2, 10, 30);
  const flicker = 1 + Math.sin(now / 90 + x) * .08;
  const glow = ctx.createRadialGradient(0, -8, 1, 0, -8, 31 * flicker);
  glow.addColorStop(0, 'rgba(255,207,118,.78)');
  glow.addColorStop(1, 'rgba(255,155,65,0)');
  ctx.fillStyle = glow;
  ctx.beginPath(); ctx.arc(0, -8, 31 * flicker, 0, Math.PI * 2); ctx.fill();
  ctx.fillStyle = '#F0B65E';
  ctx.beginPath(); ctx.moveTo(0, -24); ctx.quadraticCurveTo(15, -10, 2, 1); ctx.quadraticCurveTo(-11, -8, 0, -24); ctx.fill();
  ctx.restore();
}

export function drawArena(ctx, mapper, visual, now = 0) {
  const bounds = mapper.getArenaBounds();
  const { x, y, width, height } = bounds;
  const portrait = mapper.layout === 'portrait';
  ctx.save();

  // Recessed stone frame.
  ctx.shadowColor = 'rgba(0,0,0,.48)';
  ctx.shadowBlur = 34;
  ctx.fillStyle = '#433E32';
  ctx.beginPath(); ctx.roundRect(x - 12, y - 12, width + 24, height + 24, 36); ctx.fill();
  ctx.shadowBlur = 0;
  ctx.fillStyle = '#91866C';
  ctx.strokeStyle = '#292C27';
  ctx.lineWidth = 5;
  ctx.beginPath(); ctx.roundRect(x - 7, y - 7, width + 14, height + 14, 31); ctx.fill(); ctx.stroke();

  const ground = ctx.createLinearGradient(x, y, x + width, y + height);
  ground.addColorStop(0, '#556B48');
  ground.addColorStop(.48, '#66724B');
  ground.addColorStop(1, '#435A3F');
  ctx.fillStyle = ground;
  ctx.beginPath(); ctx.roundRect(x, y, width, height, 26); ctx.fill();

  // Grass grain and worn battle marks.
  ctx.save();
  ctx.beginPath(); ctx.roundRect(x, y, width, height, 26); ctx.clip();
  ctx.globalAlpha = .15;
  ctx.strokeStyle = '#D4D0A5';
  ctx.lineWidth = 2;
  const spacing = portrait ? 54 : 62;
  for (let gx = x + 14; gx < x + width; gx += spacing) {
    for (let gy = y + 14; gy < y + height; gy += spacing) {
      const seed = Math.sin(gx * .033 + gy * .025);
      ctx.beginPath(); ctx.moveTo(gx, gy); ctx.lineTo(gx + seed * 5, gy - 7); ctx.stroke();
    }
  }
  ctx.globalAlpha = 1;

  // The dusty track runs between the two keeps.
  const road = ctx.createLinearGradient(portrait ? x : 0, portrait ? 0 : y, portrait ? x + width : 0, portrait ? 0 : y + height);
  road.addColorStop(0, '#806D4F');
  road.addColorStop(.5, '#B19A6D');
  road.addColorStop(1, '#806D4F');
  ctx.fillStyle = road;
  if (portrait) {
    ctx.beginPath(); ctx.roundRect(x + width * .35, y + 8, width * .3, height - 16, 55); ctx.fill();
    ctx.fillStyle = 'rgba(45,39,29,.16)';
    ctx.fillRect(x + width * .35, y + 8, 9, height - 16);
    ctx.fillRect(x + width * .65 - 9, y + 8, 9, height - 16);
  } else {
    ctx.beginPath(); ctx.roundRect(x + 8, y + height * .34, width - 16, height * .32, 55); ctx.fill();
    ctx.fillStyle = 'rgba(45,39,29,.16)';
    ctx.fillRect(x + 8, y + height * .34, width - 16, 9);
    ctx.fillRect(x + 8, y + height * .66 - 9, width - 16, 9);
  }

  // Team-colored end zones sit beneath unit sprites.
  ctx.fillStyle = 'rgba(54,139,208,.12)';
  if (portrait) ctx.fillRect(x + 6, y + 6, width - 12, height * .2);
  else ctx.fillRect(x + 6, y + 6, width * .2, height - 12);
  ctx.fillStyle = 'rgba(196,73,60,.12)';
  if (portrait) ctx.fillRect(x + 6, y + height * .8, width - 12, height * .2 - 6);
  else ctx.fillRect(x + width * .8, y + 6, width * .2 - 6, height - 12);

  // Center seal and a subtle route line.
  const centerX = x + width / 2;
  const centerY = y + height / 2;
  ctx.strokeStyle = 'rgba(235,219,178,.42)';
  ctx.lineWidth = 4;
  ctx.beginPath(); ctx.arc(centerX, centerY, portrait ? 78 : 104, 0, Math.PI * 2); ctx.stroke();
  ctx.strokeStyle = 'rgba(235,219,178,.24)';
  ctx.lineWidth = 2;
  ctx.beginPath(); ctx.arc(centerX, centerY, portrait ? 59 : 80, 0, Math.PI * 2); ctx.stroke();
  ctx.fillStyle = 'rgba(63,53,37,.22)';
  ctx.beginPath(); ctx.arc(centerX, centerY, portrait ? 39 : 55, 0, Math.PI * 2); ctx.fill();
  ctx.restore();

  drawFence(ctx, bounds, portrait);
  if (portrait) {
    drawTorch(ctx, x + 82, y + height * .26, .85, now);
    drawTorch(ctx, x + width - 82, y + height * .26, .85, now);
    drawTorch(ctx, x + 82, y + height * .74, .85, now);
    drawTorch(ctx, x + width - 82, y + height * .74, .85, now);
  } else {
    drawTorch(ctx, x + width * .25, y + 92, .9, now);
    drawTorch(ctx, x + width * .25, y + height - 92, .9, now);
    drawTorch(ctx, x + width * .75, y + 92, .9, now);
    drawTorch(ctx, x + width * .75, y + height - 92, .9, now);
  }

  ctx.strokeStyle = 'rgba(239,223,181,.52)';
  ctx.lineWidth = 2;
  ctx.beginPath(); ctx.roundRect(x + 11, y + 11, width - 22, height - 22, 21); ctx.stroke();
  ctx.restore();
}
