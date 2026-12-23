function roundedPanel(ctx, x, y, width, height, fill, stroke = 'rgba(219,231,224,.15)', radius = 18) {
  ctx.fillStyle = fill;
  ctx.strokeStyle = stroke;
  ctx.lineWidth = 2;
  ctx.beginPath();
  ctx.roundRect(x, y, width, height, radius);
  ctx.fill();
  ctx.stroke();
}

function drawCrest(ctx, x, y, color, dark) {
  ctx.save();
  ctx.translate(x, y);
  ctx.fillStyle = dark;
  ctx.strokeStyle = color;
  ctx.lineWidth = 3;
  ctx.beginPath();
  ctx.moveTo(0, -20); ctx.lineTo(18, -13); ctx.lineTo(16, 8);
  ctx.quadraticCurveTo(0, 23, -16, 8); ctx.lineTo(-18, -13); ctx.closePath();
  ctx.fill(); ctx.stroke();
  ctx.fillStyle = color;
  ctx.beginPath();
  ctx.moveTo(-8, -3); ctx.lineTo(-1, 4); ctx.lineTo(10, -9);
  ctx.lineTo(13, -6); ctx.lineTo(-1, 12); ctx.lineTo(-11, 0); ctx.closePath();
  ctx.fill();
  ctx.restore();
}

function drawTeamCard(ctx, x, y, width, base, count, team, visual) {
  const blue = team === 'blue';
  const color = blue ? visual.blue : visual.red;
  const dark = blue ? visual.blueDark : visual.redDark;
  const align = blue ? 'left' : 'right';
  const textX = blue ? x + 24 : x + width - 24;
  const crestX = blue ? x + width - 38 : x + 38;
  const hp = Math.max(0, Math.min(1, (base?.hp ?? 0) / Math.max(1, base?.maxHp ?? 1)));

  roundedPanel(ctx, x, y, width, 150, 'rgba(7,16,22,.94)', `${color}88`, 18);
  ctx.fillStyle = color;
  ctx.beginPath();
  ctx.roundRect(blue ? x : x + width - 6, y + 16, 6, 118, 3);
  ctx.fill();

  ctx.save();
  ctx.textAlign = align;
  ctx.textBaseline = 'alphabetic';
  ctx.fillStyle = color;
  ctx.font = `400 30px ${visual.displayFont ?? visual.titleFont}`;
  ctx.fillText(blue ? 'TEAM XANH' : 'TEAM ĐỎ', textX, y + 37);

  ctx.fillStyle = visual.muted;
  ctx.font = `700 14px ${visual.bodyFont}`;
  ctx.fillText('HP CÔNG TRÌNH', textX, y + 59);

  ctx.fillStyle = visual.text;
  ctx.font = `800 43px ${visual.numberFont ?? visual.bodyFont}`;
  ctx.fillText(Math.ceil(base?.hp ?? 0).toLocaleString('vi-VN'), textX, y + 105);

  ctx.fillStyle = color;
  ctx.font = `800 15px ${visual.bodyFont}`;
  ctx.fillText(`${count ?? 0} QUÂN`, textX, y + 128);
  ctx.restore();

  drawCrest(ctx, crestX, y + 78, color, dark);

  const barX = x + 20;
  const barY = y + 137;
  const barW = width - 40;
  ctx.fillStyle = 'rgba(0,0,0,.7)';
  ctx.beginPath(); ctx.roundRect(barX, barY, barW, 7, 4); ctx.fill();
  ctx.fillStyle = color;
  if (hp > 0) {
    ctx.beginPath(); ctx.roundRect(barX, barY, Math.max(4, barW * hp), 7, 4); ctx.fill();
  }
}

function drawPortraitTimer(ctx, state, visual) {
  const centerX = 540;
  // The main timer now occupies the former simulator chip position.
  const x = 390;
  const y = 390;
  const w = 300;
  const h = 105;
  const seconds = Math.max(0, Math.ceil((state?.remainingMs ?? 0) / 1000));
  const time = `${Math.floor(seconds / 60)}:${String(seconds % 60).padStart(2, '0')}`;
  const phase = {
    WAITING: 'CHUẨN BỊ',
    BATTLE: 'GIAO TRANH',
    SUDDEN_DEATH: 'SINH TỬ',
    RESULT: 'KẾT QUẢ',
  }[state?.phase] ?? 'ĐANG KẾT NỐI';

  roundedPanel(ctx, x, y, w, h, 'rgba(5,13,18,.96)', 'rgba(231,196,119,.55)', 22);
  ctx.save();
  ctx.textAlign = 'center';
  const source = state?.statuses?.tiktok;
  const sourceLabel = source?.state === 'simulator' ? 'MÔ PHỎNG' : source?.connected ? 'TIKTOK LIVE' : 'CHƯA KẾT NỐI LIVE';
  ctx.fillStyle = visual.muted;
  ctx.font = `800 11px ${visual.bodyFont}`;
  ctx.fillText(sourceLabel, centerX, y + 16);
  ctx.fillStyle = visual.gold;
  ctx.font = `400 17px ${visual.displayFont ?? visual.titleFont}`;
  ctx.fillText(phase, centerX, y + 39);
  ctx.fillStyle = state?.phase === 'SUDDEN_DEATH' ? visual.danger : visual.text;
  ctx.font = `800 58px ${visual.numberFont ?? visual.bodyFont}`;
  ctx.fillText(state?.paused ? 'Ⅱ' : time, centerX, y + 100);
  ctx.restore();
}

function drawPortraitSeries(ctx, series, visual) {
  if (!series) return;
  const x = 350;
  const y = 300;
  const w = 380;
  const h = 35;
  roundedPanel(ctx, x, y, w, h, 'rgba(7,16,21,.9)', 'rgba(231,196,119,.32)', 13);
  ctx.save();
  ctx.textAlign = 'center';
  ctx.fillStyle = visual.gold;
  ctx.font = `400 16px ${visual.displayFont ?? visual.titleFont}`;
  ctx.fillText(`CHUỖI THẮNG   ${series.blueWins ?? 0}  —  ${series.redWins ?? 0}`, 540, y + 23);
  ctx.restore();
}


function drawPortraitRoleLegend(ctx, visual) {
  const items = [
    { label: 'TÂN BINH', color: '#D5DEE2' },
    { label: 'CUNG THỦ', color: '#F4D27A' },
    { label: 'TANK', color: '#B8C4CC' },
    { label: 'HIỆP SĨ', color: '#E9C36A' },
    { label: 'PHÁP SƯ', color: '#C8A5FF' },
    { label: 'SÁT THỦ', color: '#A9B5D8' },
    { label: 'CUỒNG CHIẾN', color: '#F18A5C' },
    { label: 'THÁNH KỴ', color: '#F2D98A' },
    { label: 'HẮC PHÁP', color: '#B76CEB' },
    { label: 'DRUID', color: '#82C889' },
    { label: 'TỬ LINH', color: '#A98CEB' },
    { label: 'NGUYÊN TỐ', color: '#FF9B5E' },
    { label: 'TU SĨ', color: '#E9D49B' },
    { label: 'BĂNG PHÁP', color: '#8DEBFF' },
    { label: 'KỸ SƯ', color: '#E6B86D' },
  ];
  const x = 64;
  const y = 1407;
  const width = 952;
  const height = 78;
  roundedPanel(ctx, x, y, width, height, 'rgba(5,13,18,.90)', 'rgba(231,196,119,.28)', 13);
  const columns = 5;
  const rows = 3;
  const cellWidth = width / columns;
  const cellHeight = height / rows;
  ctx.save();
  ctx.textAlign = 'left';
  ctx.textBaseline = 'middle';
  for (let index = 0; index < items.length; index += 1) {
    const item = items[index];
    const row = Math.floor(index / columns);
    const column = index % columns;
    const centerX = x + column * cellWidth;
    const centerY = y + row * cellHeight + cellHeight / 2;
    ctx.fillStyle = item.color;
    ctx.beginPath();
    ctx.arc(centerX + 34, centerY, 5, 0, Math.PI * 2);
    ctx.fill();
    ctx.fillStyle = visual.text;
    ctx.font = '800 11px Arial, sans-serif';
    ctx.fillText(item.label, centerX + 46, centerY + .5);
    if (column > 0) {
      ctx.strokeStyle = 'rgba(219,231,224,.10)';
      ctx.lineWidth = 1;
      ctx.beginPath();
      ctx.moveTo(centerX, centerY - 10);
      ctx.lineTo(centerX, centerY + 10);
      ctx.stroke();
    }
  }
  for (let row = 1; row < rows; row += 1) {
    ctx.strokeStyle = 'rgba(219,231,224,.08)';
    ctx.beginPath();
    ctx.moveTo(x + 18, y + row * cellHeight);
    ctx.lineTo(x + width - 18, y + row * cellHeight);
    ctx.stroke();
  }
  ctx.restore();
}

function drawLandscapeHud(ctx, state, dimensions, visual) {
  const { width } = dimensions;
  const cardWidth = 500;
  const cardX = 70;
  const y = 62;
  const otherX = width - cardX - cardWidth;
  const centerX = width / 2;
  drawTeamCard(ctx, cardX, y, cardWidth, state.bases?.blue, state.teamCounts?.blue ?? 0, 'blue', visual);
  drawTeamCard(ctx, otherX, y, cardWidth, state.bases?.red, state.teamCounts?.red ?? 0, 'red', visual);
  roundedPanel(ctx, centerX - 145, 142, 290, 110, 'rgba(5,13,18,.97)', 'rgba(231,196,119,.52)', 20);
  const seconds = Math.max(0, Math.ceil((state?.remainingMs ?? 0) / 1000));
  ctx.save();
  ctx.textAlign = 'center';
  const source = state?.statuses?.tiktok;
  const sourceLabel = source?.state === 'simulator' ? 'MÔ PHỎNG' : source?.connected ? 'TIKTOK LIVE' : 'CHƯA KẾT NỐI LIVE';
  ctx.fillStyle = visual.muted;
  ctx.font = `800 12px ${visual.bodyFont}`;
  ctx.fillText(sourceLabel, centerX, 163);
  ctx.fillStyle = visual.gold;
  ctx.font = `400 18px ${visual.displayFont ?? visual.titleFont}`;
  ctx.fillText(state?.phase ?? 'WAITING', centerX, 188);
  ctx.fillStyle = visual.text;
  ctx.font = `800 58px ${visual.numberFont ?? visual.bodyFont}`;
  ctx.fillText(`${Math.floor(seconds / 60)}:${String(seconds % 60).padStart(2, '0')}`, centerX, 237);
  ctx.restore();

  if (state?.series) {
    roundedPanel(ctx, centerX - 170, 260, 340, 38, 'rgba(7,16,21,.92)', 'rgba(231,196,119,.32)', 12);
    ctx.save();
    ctx.textAlign = 'center';
    ctx.fillStyle = visual.gold;
    ctx.font = `400 18px ${visual.displayFont ?? visual.titleFont}`;
    ctx.fillText(`CHUỖI THẮNG   ${state.series.blueWins ?? 0} — ${state.series.redWins ?? 0}`, centerX, 285);
    ctx.restore();
  }

  roundedPanel(ctx, centerX - 380, 1018, 760, 48, 'rgba(5,13,18,.94)', 'rgba(231,196,119,.38)', 14);
  ctx.save();
  ctx.textAlign = 'center';
  ctx.fillStyle = visual.text;
  ctx.font = `400 20px ${visual.displayFont ?? visual.titleFont}`;
  ctx.fillText('GÕ  !BLUE  HOẶC  !RED  ĐỂ VÀO TRẬN', centerX, 1048);
  ctx.restore();
}

export function drawHud(ctx, state, dimensions, layout, visual) {
  const { width } = dimensions;
  const portrait = layout === 'portrait';
  const centerX = width / 2;

  ctx.save();
  const headerHeight = portrait ? 535 : 400;
  const header = ctx.createLinearGradient(0, 0, 0, headerHeight);
  header.addColorStop(0, 'rgba(4,10,15,.94)');
  header.addColorStop(1, 'rgba(4,10,15,0)');
  ctx.fillStyle = header;
  ctx.fillRect(0, 0, width, headerHeight);

  if (portrait) {
    // Title is left-aligned so the separate audio control has its own clear area.
    ctx.textAlign = 'left';
    ctx.fillStyle = visual.gold;
    ctx.font = `400 26px ${visual.displayFont ?? visual.titleFont}`;
    ctx.fillText('ĐẠI CHIẾN TỈNH THÀNH', 46, 48);
    ctx.fillStyle = visual.muted;
    ctx.font = `700 13px ${visual.bodyFont}`;
    ctx.fillText('LIVE ARENA  /  TEAM BATTLE', 48, 72);

    const cardY = 100;
    const cardW = 478;
    drawTeamCard(ctx, 42, cardY, cardW, state.bases?.blue, state.teamCounts?.blue ?? 0, 'blue', visual);
    drawTeamCard(ctx, width - 42 - cardW, cardY, cardW, state.bases?.red, state.teamCounts?.red ?? 0, 'red', visual);

    drawPortraitTimer(ctx, state, visual);
    drawPortraitSeries(ctx, state?.series, visual);
    drawPortraitRoleLegend(ctx, visual);

    roundedPanel(ctx, 64, 1340, 952, 62, 'rgba(5,13,18,.94)', 'rgba(231,196,119,.42)', 16);
    ctx.textAlign = 'center';
    ctx.fillStyle = visual.text;
    ctx.font = `400 30px ${visual.displayFont ?? visual.titleFont}`;
    ctx.fillText('GÕ  !BLUE  HOẶC  !RED  ĐỂ VÀO TRẬN', centerX, 1378);
    ctx.fillStyle = visual.muted;
    ctx.font = `700 15px ${visual.bodyFont}`;
    ctx.fillText('MỖI NGƯỜI XEM NHẬN 1 QUÂN TÂN BINH MIỄN PHÍ', centerX, 1396);
    ctx.restore();
    return;
  }

  ctx.textAlign = 'center';
  ctx.fillStyle = visual.gold;
  ctx.font = `400 22px ${visual.displayFont ?? visual.titleFont}`;
  ctx.fillText('ĐẠI CHIẾN TỈNH THÀNH', centerX, 36);
  drawLandscapeHud(ctx, state, dimensions, visual);
  ctx.restore();
}
