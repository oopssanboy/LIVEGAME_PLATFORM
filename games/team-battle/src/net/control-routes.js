import { safeInteger } from '../utils/validate.js';
import { serializeStatus } from './serializer.js';

async function readBody(request) {
  let body = '';
  for await (const chunk of request) {
    body += chunk;
    if (body.length > 64 * 1024) throw new Error('Request body quá lớn.');
  }
  if (!body) return {};
  return JSON.parse(body);
}

function send(response, status, body) {
  response.writeHead(status, {
    'Content-Type': 'application/json; charset=utf-8',
    'Cache-Control': 'no-store',
    'X-Content-Type-Options': 'nosniff',
  });
  response.end(JSON.stringify(body));
}

export function createControlHandler({ engine, token, fakeSource, getTikTokStatus, setTikTokStatus, getUptime, getClientCount }) {
  return async function handleControl(request, response, url) {
    if (!url.pathname.startsWith('/api/control/')) return false;
    if (!token || request.headers.authorization !== `Bearer ${token}`) {
      send(response, 401, { success: false, message: 'CONTROL_TOKEN không hợp lệ.' });
      return true;
    }

    try {
      if (request.method === 'GET' && url.pathname === '/api/control/status') {
        send(response, 200, {
          success: true,
          data: serializeStatus(engine, getTikTokStatus(), getClientCount(), getUptime()),
        });
        return true;
      }

      if (request.method !== 'POST') {
        send(response, 405, { success: false, message: 'Method không được hỗ trợ.' });
        return true;
      }

      const body = await readBody(request);
      switch (url.pathname) {
        case '/api/control/pause':
          engine.pause();
          break;
        case '/api/control/resume':
          engine.resume();
          break;
        case '/api/control/start':
          engine.startNow();
          break;
        case '/api/control/finish':
          await engine.finishNow();
          break;
        case '/api/control/reset':
          engine.resetNow({ clearQueues: Boolean(body.clearQueues) });
          break;
        case '/api/control/clear-queue':
          engine.clearQueues();
          break;
        case '/api/control/hide-names':
          engine.setHideNames(Boolean(body.hidden));
          break;
        case '/api/control/ban-viewer': {
          const viewerId = String(body.viewerId ?? '').trim().slice(0, 160);
          if (!viewerId) throw new Error('viewerId là bắt buộc.');
          await engine.banViewer(viewerId);
          break;
        }
        case '/api/control/simulator':
          if (body.enabled) {
            fakeSource.start();
            setTikTokStatus?.({ connected: false, state: 'simulator' });
          } else {
            fakeSource.stop();
            const currentStatus = getTikTokStatus?.() ?? { state: 'not_configured' };
            setTikTokStatus?.(currentStatus.state === 'simulator'
              ? { connected: false, state: 'not_configured' }
              : currentStatus);
          }
          break;
        case '/api/control/simulate/comment': {
          const team = body.team === 'red' ? 'red' : 'blue';
          fakeSource.sendComment(team, String(body.viewerId || `manual-${Date.now()}`), String(body.displayName || 'Simulator'));
          break;
        }
        case '/api/control/simulate/gift': {
          const team = body.team === 'red' ? 'red' : 'blue';
          fakeSource.sendGift(team, {
            viewerId: String(body.viewerId || `manual-${Date.now()}`),
            displayName: String(body.displayName || 'Simulator'),
            coins: safeInteger(body.coins, 51, 1, 100000),
            count: safeInteger(body.count, 1, 1, 1000),
          });
          break;
        }
        default:
          send(response, 404, { success: false, message: 'Không tìm thấy control action.' });
          return true;
      }

      send(response, 200, { success: true, data: engine.status() });
      return true;
    } catch (error) {
      send(response, 400, { success: false, message: error.message || 'Yêu cầu không hợp lệ.' });
      return true;
    }
  };
}
