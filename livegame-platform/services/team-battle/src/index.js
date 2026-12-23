import 'dotenv/config';
import http from 'node:http';
import fs from 'node:fs/promises';
import path from 'node:path';
import { fileURLToPath } from 'node:url';
import { GAME_CONFIG } from './config/game.js';
import { GameEngine } from './engine/game-state.js';
import { TikTokConnector } from './tiktok/connector.js';
import { FakeSource } from './sim/fake-source.js';
import { SeriesTracker } from './domain/series-tracker.js';
import { Blocklist } from './domain/blocklist.js';
import { MatchLog } from './persist/match-log.js';
import { LaravelClient } from './persist/laravel-client.js';
import { GameSocketServer } from './net/socket-server.js';
import { createControlHandler } from './net/control-routes.js';
import { logger } from './utils/logger.js';

const __dirname = path.dirname(fileURLToPath(import.meta.url));
const packageRoot = path.resolve(__dirname, '..');
const clientRoot = path.join(packageRoot, 'game-client');
const dataDir = path.resolve(packageRoot, process.env.DATA_DIR || './data');
const host = process.env.HOST || '127.0.0.1';
const port = Number(process.env.PORT || 3000);
const allowedOrigins = (process.env.ALLOWED_ORIGINS || 'http://127.0.0.1:3000,http://localhost:3000,http://host.docker.internal:3000')
  .split(',').map((value) => value.trim()).filter(Boolean);
const startedAt = Date.now();
const simulatorEnabled = String(process.env.SIMULATOR ?? 'true').toLowerCase() === 'true';
let tiktokStatus = { connected: false, state: simulatorEnabled ? 'simulator' : 'not_configured' };

const matchLog = new MatchLog(dataDir);
await matchLog.init();
const seriesTracker = new SeriesTracker(path.join(dataDir, 'series.json'));
const blocklist = new Blocklist(path.join(dataDir, 'blocked-viewers.json'));
await Promise.all([seriesTracker.load(), blocklist.load()]);
const laravelClient = new LaravelClient({
  baseUrl: process.env.LARAVEL_URL,
  path: process.env.LARAVEL_GAME_RESULTS_PATH,
  token: process.env.INGEST_TOKEN,
  timeoutMs: Number(process.env.LARAVEL_TIMEOUT_MS || 5000),
  matchLog,
});
const engine = new GameEngine({ config: GAME_CONFIG, seriesTracker, matchLog, laravelClient, blocklist });
engine.setTikTokStatus(tiktokStatus);
await engine.init();
const fakeSource = new FakeSource({
  onEvent: (event) => void engine.handleEvent(event),
  intervalMs: Math.max(100, 1000 / Number(process.env.SIMULATOR_EVENTS_PER_SECOND || 2)),
  balancedGifts: String(process.env.SIMULATOR_BALANCED_GIFTS ?? 'true').toLowerCase() !== 'false',
});

const controlHandler = createControlHandler({
  engine,
  token: process.env.CONTROL_TOKEN || '',
  fakeSource,
  getTikTokStatus: () => tiktokStatus,
  setTikTokStatus: (status) => { tiktokStatus = status; engine.setTikTokStatus(status); },
  getUptime: () => Math.floor((Date.now() - startedAt) / 1000),
  getClientCount: () => socketServer?.clientCount ?? 0,
});

const mimeTypes = {
  '.html': 'text/html; charset=utf-8',
  '.css': 'text/css; charset=utf-8',
  '.js': 'text/javascript; charset=utf-8',
  '.json': 'application/json; charset=utf-8',
  '.svg': 'image/svg+xml',
  '.png': 'image/png',
  '.ttf': 'font/ttf',
  '.otf': 'font/otf',
  '.woff': 'font/woff',
  '.woff2': 'font/woff2',
};

async function serveStatic(request, response, url) {
  if (request.method !== 'GET' && request.method !== 'HEAD') return false;
  let pathname;
  try { pathname = decodeURIComponent(url.pathname); }
  catch { response.writeHead(400).end('Invalid URL path'); return true; }
  if (pathname === '/control' || pathname === '/control/') pathname = '/control.html';
  if (pathname === '/') pathname = '/index.html';
  const resolved = path.resolve(clientRoot, `.${pathname}`);
  if (!resolved.startsWith(clientRoot + path.sep) && resolved !== clientRoot) {
    response.writeHead(403).end('Forbidden');
    return true;
  }
  try {
    const body = await fs.readFile(resolved);
    response.writeHead(200, {
      'Content-Type': mimeTypes[path.extname(resolved)] || 'application/octet-stream',
      'Cache-Control': 'no-cache',
      'X-Content-Type-Options': 'nosniff',
      'Referrer-Policy': 'no-referrer',
    });
    response.end(request.method === 'HEAD' ? undefined : body);
  } catch (error) {
    response.writeHead(error.code === 'ENOENT' ? 404 : 500).end('Not found');
  }
  return true;
}

const httpServer = http.createServer(async (request, response) => {
  const url = new URL(request.url, `http://${request.headers.host || `${host}:${port}`}`);
  if (url.pathname === '/health') {
    response.writeHead(200, { 'Content-Type': 'application/json' });
    response.end(JSON.stringify({ success: true, service: 'team-battle', game: engine.status() }));
    return;
  }
  if (await controlHandler(request, response, url)) return;
  if (await serveStatic(request, response, url)) return;
  response.writeHead(404).end('Not found');
});

const socketServer = new GameSocketServer(httpServer, engine, allowedOrigins);
engine.start();
laravelClient.startRetryLoop(Number(process.env.RESULT_RETRY_INTERVAL_MS || GAME_CONFIG.resultRetryIntervalMs));

let connector = null;
if (simulatorEnabled) {
  fakeSource.start();
  logger.info('Simulator enabled. Set SIMULATOR=false to connect to TikTok LIVE.');
} else if (process.env.TIKTOK_USERNAME) {
  connector = new TikTokConnector({
    username: process.env.TIKTOK_USERNAME,
    apiKey: process.env.EULER_API_KEY,
    minRetryMs: Number(process.env.TIKTOK_RECONNECT_MIN_MS || 2000),
    maxRetryMs: Number(process.env.TIKTOK_RECONNECT_MAX_MS || 30000),
    onEvent: (event) => void engine.handleEvent(event),
    onStatus: (status) => { tiktokStatus = status; engine.setTikTokStatus(status); },
  });
  await connector.start();
} else {
  tiktokStatus = { connected: false, state: 'not_configured', message: 'Chưa có TIKTOK_USERNAME.' };
  logger.warn('TikTok connector chưa chạy vì thiếu TIKTOK_USERNAME.');
}

httpServer.listen(port, host, () => {
  logger.info('Team Battle game server started', {
    address: `http://${host}:${port}`,
    portrait: `http://${host}:${port}/?layout=portrait`,
    landscape: `http://${host}:${port}/?layout=landscape`,
    control: `http://${host}:${port}/control`,
  });
});

async function shutdown(signal) {
  logger.info('Shutting down game server', { signal });
  engine.stop();
  fakeSource.stop();
  laravelClient.stop();
  await connector?.stop();
  socketServer.close();
  httpServer.close(() => process.exit(0));
  setTimeout(() => process.exit(1), 5000).unref();
}
process.on('SIGINT', () => void shutdown('SIGINT'));
process.on('SIGTERM', () => void shutdown('SIGTERM'));
