import { StateBuffer } from './network/state-buffer.js';
import { connectGameSocket } from './network/socket-client.js';
import { Renderer } from './rendering/renderer.js';
import { VISUAL_CONFIG } from './config/visual.js';
import { SoundEffects } from './rendering/sound-effects.js';

const canvas = document.querySelector('#game-canvas');
const context = canvas.getContext('2d', { alpha: false, desynchronized: true });
context.imageSmoothingEnabled = true;
context.imageSmoothingQuality = 'high';
const statusElement = document.querySelector('#connection-status');
const soundToggle = document.querySelector('#sound-toggle');
const soundToggleLabel = document.querySelector('#sound-toggle-label');
const sound = new SoundEffects();
const params = new URLSearchParams(location.search);
const layout = params.get('layout') === 'landscape' ? 'landscape' : 'portrait';
const dimensions = layout === 'portrait'
  ? { width: 1080, height: 1920 }
  : { width: 1920, height: 1080 };

// Keep the original logical coordinate system, but use the runtime output
// resolution as the actual Canvas backing-store size.
const requestedWidth = Number(params.get('width'));
const requestedHeight = Number(params.get('height'));
const validOutputSize =
  Number.isInteger(requestedWidth) &&
  Number.isInteger(requestedHeight) &&
  requestedWidth >= 320 && requestedWidth <= 3840 &&
  requestedHeight >= 320 && requestedHeight <= 3840 &&
  requestedWidth * dimensions.height === requestedHeight * dimensions.width;

const outputDimensions = validOutputSize
  ? { width: requestedWidth, height: requestedHeight }
  : dimensions;

canvas.width = outputDimensions.width;
canvas.height = outputDimensions.height;
const requestedFps = Number(params.get('fps')) || 60;
const targetFps = [24, 30, 40, 50, 60].includes(requestedFps) ? requestedFps : 60;
const targetFrameMs = 1000 / targetFps;
// Server snapshots arrive at 20 Hz. Keep ~3 snapshots in the past so
// normal socket jitter is hidden by interpolation rather than visible snapping.
const buffer = new StateBuffer({ interpolationDelayMs: 145, maxExtrapolationMs: 70, maxFrames: 10 });
const renderer = new Renderer(context, dimensions, layout, VISUAL_CONFIG, outputDimensions);
const effects = [];
const MAX_EFFECTS = 28;
const EFFECT_TTL_MS = 2200;
let socket = null;
let latestMessage = null;
let activeGameId = null;
let lastRenderedAt = 0;
let frameDeltaEma = targetFrameMs;
let fpsEma = targetFps;
let rafHandle = 0;
let stopped = false;

function addEffect(type, data) {
  const createdAt = Date.now();
  while (effects.length && createdAt - effects[0].createdAt > EFFECT_TTL_MS) effects.shift();
  effects.push({ type, data, createdAt });
  if (effects.length > MAX_EFFECTS) effects.splice(0, effects.length - MAX_EFFECTS);
}

function syncSoundControl() {
  if (!soundToggle) return;
  const enabled = sound.enabled;
  soundToggle.classList.toggle('is-active', enabled);
  soundToggle.classList.toggle('is-error', !sound.context);
  soundToggle.setAttribute('aria-pressed', String(enabled));
  soundToggle.title = enabled ? 'Âm thanh đang bật (nhấn M để tắt)' : 'Bật âm thanh chiến đấu';
  if (soundToggleLabel) soundToggleLabel.textContent = enabled ? 'ÂM THANH ĐANG BẬT' : sound.context ? 'BẬT ÂM THANH' : 'TRÌNH DUYỆT KHÔNG HỖ TRỢ ÂM THANH';
}

soundToggle?.addEventListener('click', async () => {
  if (sound.enabled) await sound.disable();
  else await sound.enable();
  syncSoundControl();
});

window.addEventListener('keydown', async (event) => {
  if (event.key.toLowerCase() !== 'm' || event.repeat) return;
  await sound.toggle();
  syncSoundControl();
});

syncSoundControl();

function setConnectionStatus(text, isError = false) {
  statusElement.textContent = text;
  statusElement.classList.toggle('is-error', isError);
  statusElement.classList.toggle('is-visible', isError);
  statusElement.classList.toggle('is-hidden', !isError);
}

socket = connectGameSocket({
  onConnect: () => setConnectionStatus('Đã kết nối game server'),
  onDisconnect: (reason) => setConnectionStatus(`Mất kết nối server: ${reason}`, true),
  onMessage: (event, message) => {
    latestMessage = message;
    if (event === 'game:full_state') {
      const incomingGameId = message.gameId ?? null;
      if (!buffer.hasFrames || (incomingGameId && activeGameId && incomingGameId !== activeGameId)) {
        buffer.reset(message);
      } else {
        // A reconnect/sequence resync during the same match is appended to the
        // buffer instead of replacing the visible state and jolting the scene.
        buffer.push(message);
      }
      activeGameId = incomingGameId ?? buffer.latestGameId;
      statusElement.classList.add('is-hidden');
      statusElement.classList.remove('is-visible');
    } else if (event === 'game:state_update') {
      const incomingGameId = message.gameId ?? null;
      if (incomingGameId && activeGameId && incomingGameId !== activeGameId) {
        buffer.reset(message);
        activeGameId = incomingGameId;
      } else {
        buffer.push(message);
        activeGameId = incomingGameId ?? activeGameId;
      }
    } else if (event === 'game:spawn_units') {
      addEffect('spawn', message);
      if (message.units?.some((unit) => unit.source === 'gift')) sound.play('spawn');
    } else if (event === 'game:unit_died') {
      addEffect('death', message);
      sound.play('death');
    } else if (event === 'game:combat_events') {
      for (const combatEvent of (message.events ?? [])) {
        addEffect(combatEvent.type, combatEvent);
        sound.playCombat(combatEvent);
      }
    } else if (event === 'game:countdown') {
      if (message.seconds <= 3) sound.play('countdown');
    } else if (event === 'game:battle_started') {
      sound.play('battle');
    } else if (event === 'game:phase_changed' && message.phase === 'SUDDEN_DEATH') {
      sound.play('sudden');
    } else if (event === 'game:base_critical') {
      addEffect('critical', message);
      sound.play('critical');
    } else if (event === 'game:finished') {
      addEffect('finished', message);
      if (message.winner === 'draw') sound.play('defeat');
      else sound.play('victory');
    } else if (event === 'game:viewer_joined') {
      addEffect('notice', message);
      sound.play('join');
    } else if (event === 'game:gift_received') {
      addEffect('gift', message);
      const coins = Number(message.gift?.coins) || 0;
      sound.play(coins >= 1000 ? 'giftLegendary' : coins >= 200 ? 'giftLarge' : 'gift');
    }
  },
});

function updatePerformanceStats(frameDelta) {
  frameDeltaEma = frameDeltaEma * 0.92 + frameDelta * 0.08;
  fpsEma = fpsEma * 0.9 + (1000 / Math.max(1, frameDelta)) * 0.1;
  // Render resolution and effects remain at native/high quality. Performance
  // telemetry is observational only; no frame-time event can blur the canvas.
  renderer.setPerformanceStats({ fps: Math.round(fpsEma), frameMs: frameDeltaEma, targetFps });
}

function renderFrame(rafTime) {
  if (stopped) return;
  if (lastRenderedAt > 0 && rafTime - lastRenderedAt < targetFrameMs - 1) {
    rafHandle = requestAnimationFrame(renderFrame);
    return;
  }
  const frameDelta = lastRenderedAt > 0 ? Math.min(150, rafTime - lastRenderedAt) : targetFrameMs;
  lastRenderedAt = rafTime;
  updatePerformanceStats(frameDelta);

  const state = buffer.getInterpolatedState(rafTime) ?? latestMessage;
  renderer.render(state, effects, Date.now());
  rafHandle = requestAnimationFrame(renderFrame);
}

async function startRenderLoop() {
  try {
    if (document.fonts?.load) {
      await document.fonts.load(
        '400 32px "NANG GTA Art Deco"',
        'ĐẠI CHIẾN TỈNH THÀNH TEAM XANH TEAM ĐỎ SÁT THỦ CUỒNG CHIẾN THÁNH KỴ HẮC PHÁP'
      );
      await document.fonts.ready;
    }
  } catch (error) {
    console.warn('[TeamBattle] Display font could not be loaded; using fallback.', error);
  }
  rafHandle = requestAnimationFrame(renderFrame);
}

function stopRenderLoop() {
  stopped = true;
  if (rafHandle) cancelAnimationFrame(rafHandle);
}

document.addEventListener('visibilitychange', () => {
  if (document.hidden) {
    if (rafHandle) cancelAnimationFrame(rafHandle);
    rafHandle = 0;
  } else if (!stopped && !rafHandle) {
    lastRenderedAt = 0;
    rafHandle = requestAnimationFrame(renderFrame);
  }
});

startRenderLoop();
window.addEventListener('beforeunload', () => {
  stopRenderLoop();
  socket?.disconnect();
});
