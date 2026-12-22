import { LayoutMapper } from '../layout/layout-mapper.js';
import { drawBackground, drawArena } from './background.js';
import { drawBase } from './bases.js';
import { drawUnits } from './units.js';
import { drawEffects, drawGiftAlert } from './effects.js';
import { drawLeaderboard } from '../ui/leaderboard.js';
import { drawGiftFeed } from '../ui/gift-feed.js';
import { drawHud } from '../ui/hud.js';
import { drawGameOver } from '../ui/game-over.js';

export class Renderer {
  constructor(ctx, dimensions, layout, visual) {
    this.ctx = ctx;
    this.ctx.imageSmoothingEnabled = true;
    this.ctx.imageSmoothingQuality = 'high';
    this.dimensions = dimensions;
    this.layout = layout;
    this.visual = visual;
    this.mapper = new LayoutMapper(dimensions, layout);
    this.qualityLevel = 0;
    this.debug = new URLSearchParams(location.search).get('debug') === '1';
    this.performanceStats = { fps: 0, frameMs: 0 };
    this.staticLayer = this.createStaticLayer();
    this.setQualityLevel(0);
  }

  createStaticLayer() {
    // The battlefield, terrain, fences, torches and vignette do not depend on
    // game state. Render them once instead of rebuilding gradients and paths
    // on every animation frame.
    const layer = document.createElement('canvas');
    layer.width = this.dimensions.width;
    layer.height = this.dimensions.height;
    const layerContext = layer.getContext('2d', { alpha: false });
    drawBackground(layerContext, layer.width, layer.height, this.visual, this.layout, 0);
    drawArena(layerContext, this.mapper, this.visual, 0);
    return layer;
  }

  setQualityLevel(_requestedLevel = 0) {
    // Always render at the native OBS source resolution. Resizing the backing
    // canvas during combat clears it and causes a visible blur/jolt, so dynamic
    // downscaling is intentionally disabled.
    this.qualityLevel = 0;
    if (this.ctx.canvas.width !== this.dimensions.width || this.ctx.canvas.height !== this.dimensions.height) {
      this.ctx.canvas.width = this.dimensions.width;
      this.ctx.canvas.height = this.dimensions.height;
    }
    this.ctx.setTransform(1, 0, 0, 1, 0, 0);
    this.ctx.imageSmoothingEnabled = true;
    this.ctx.imageSmoothingQuality = 'high';
  }

  setPerformanceStats(stats) {
    Object.assign(this.performanceStats, stats);
  }

  render(message, effects = [], now = Date.now()) {
    const { ctx, dimensions, visual, layout } = this;
    const state = message?.gameId ? message : null;
    ctx.drawImage(this.staticLayer, 0, 0);

    if (!state) {
      ctx.save();
      ctx.fillStyle = 'rgba(8,18,23,.86)';
      ctx.strokeStyle = 'rgba(219,231,224,.18)';
      ctx.lineWidth = 2;
      ctx.beginPath(); ctx.roundRect(dimensions.width * .12, dimensions.height * .42, dimensions.width * .76, 170, 24); ctx.fill(); ctx.stroke();
      ctx.fillStyle = visual.gold;
      ctx.textAlign = 'center';
      ctx.font = `400 38px ${visual.displayFont ?? visual.titleFont}`;
      ctx.fillText('ĐANG KẾT NỐI ĐẤU TRƯỜNG', dimensions.width / 2, dimensions.height / 2);
      ctx.fillStyle = visual.muted;
      ctx.font = `500 24px ${visual.bodyFont}`;
      ctx.fillText('Game server đang chuẩn bị trạng thái trận đấu', dimensions.width / 2, dimensions.height / 2 + 44);
      ctx.restore();
      this.drawDebug();
      return;
    }

    drawHud(ctx, state, dimensions, layout, visual);
    const bases = this.mapper.getBases();
    drawBase(ctx, 'blue', state.bases?.blue, bases.blue, visual, Boolean((state.bases?.blue?.criticalUntil ?? 0) > now), now, layout);
    drawBase(ctx, 'red', state.bases?.red, bases.red, visual, Boolean((state.bases?.red?.criticalUntil ?? 0) > now), now, layout);
    drawUnits(ctx, state.units, this.mapper, visual, now, state.statuses?.namesHidden, effects, this.qualityLevel, layout);
    drawEffects(ctx, effects, layout, dimensions, visual, now, this.mapper, this.qualityLevel);
    drawGameOver(ctx, state, dimensions.width, dimensions.height, visual, layout);
    drawGiftFeed(ctx, state.recentGifts, dimensions, layout, visual, now);
    drawLeaderboard(ctx, state.leaderboard, dimensions.width, layout === 'portrait' ? 1495 : 872, visual, layout, state.leaderboardDamage);
    // The gift popup is a dedicated top overlay: one alert at a time, in the
    // timer band, drawn after the ticker/leaderboard so it cannot be buried.
    drawGiftAlert(ctx, effects, layout, dimensions, visual, now, this.mapper, this.qualityLevel);
    this.drawDebug();
  }

  drawDebug() {
    if (!this.debug) return;
    const { ctx, dimensions } = this;
    ctx.save();
    ctx.fillStyle = 'rgba(5,13,18,.78)';
    ctx.strokeStyle = 'rgba(255,255,255,.18)';
    ctx.lineWidth = 1;
    ctx.beginPath();
    ctx.roundRect(18, dimensions.height - 48, 250, 30, 8);
    ctx.fill(); ctx.stroke();
    ctx.fillStyle = '#BDE8C8';
    ctx.font = '700 16px Arial, sans-serif';
    ctx.textAlign = 'left';
    ctx.textBaseline = 'middle';
    ctx.fillText(`FPS ${this.performanceStats.fps} · ${this.performanceStats.frameMs.toFixed(1)} ms · NATIVE ${this.performanceStats.targetFps ?? 60}`, 30, dimensions.height - 33);
    ctx.restore();
  }
}
