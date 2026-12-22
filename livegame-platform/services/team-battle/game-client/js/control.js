const tokenInput = document.querySelector('#control-token');
const connectButton = document.querySelector('#connect-button');
const dashboard = document.querySelector('#dashboard');
const authCard = document.querySelector('#auth-card');
const authMessage = document.querySelector('#auth-message');
const actionMessage = document.querySelector('#action-message');
const sessionKey = 'team-battle-control-token';
let token = sessionStorage.getItem(sessionKey) || '';
let refreshTimer = null;
if (token) tokenInput.value = token;

async function api(path, body = null) {
  const response = await fetch(path, {
    method: body === null ? 'GET' : 'POST',
    headers: { Authorization: `Bearer ${token}`, ...(body === null ? {} : { 'Content-Type': 'application/json' }) },
    body: body === null ? undefined : JSON.stringify(body),
    cache: 'no-store',
  });
  const result = await response.json().catch(() => ({}));
  if (!response.ok || result.success === false) {
    const error = new Error(result.message || `HTTP ${response.status}`);
    error.status = response.status;
    throw error;
  }
  return result.data;
}

function showStatus(status) {
  const game = status.game;
  document.querySelector('#server-pill').textContent = 'Server online';
  document.querySelector('#server-pill').className = 'pill';
  document.querySelector('#phase-value').textContent = `${game.phase}${game.paused ? ' / PAUSED' : ''}`;
  document.querySelector('#tiktok-value').textContent = status.tiktok?.state || 'unknown';
  document.querySelector('#clients-value').textContent = status.server.clients;
  document.querySelector('#units-value').textContent = `${game.units} / ${game.queuedGiftUnits + game.queuedFreeUnits}`;
  document.querySelector('#hide-names').checked = Boolean(game.hideNames);
  document.querySelector('#simulator-toggle').checked = status.tiktok?.state === 'simulator';
}

async function refresh() {
  try { showStatus(await api('/api/control/status')); }
  catch (error) {
    document.querySelector('#server-pill').textContent = 'Mất kết nối';
    document.querySelector('#server-pill').className = 'pill muted';
    actionMessage.textContent = error.message;
    if (error.status === 401 || error.status === 403) {
      sessionStorage.removeItem(sessionKey);
      token = '';
      dashboard.classList.add('hidden');
      authCard.classList.remove('hidden');
      authMessage.textContent = 'Phiên điều khiển hết hạn. Nhập lại CONTROL_TOKEN.';
      if (refreshTimer) clearInterval(refreshTimer);
      refreshTimer = null;
    }
  }
}

async function connect() {
  token = tokenInput.value.trim();
  if (!token) { authMessage.textContent = 'Nhập CONTROL_TOKEN trước.'; return; }
  try {
    await api('/api/control/status');
    sessionStorage.setItem(sessionKey, token);
    dashboard.classList.remove('hidden');
    authCard.classList.add('hidden');
    authMessage.textContent = 'Đã xác thực control token.';
    await refresh();
    if (refreshTimer) clearInterval(refreshTimer);
    refreshTimer = setInterval(refresh, 1500);
  } catch (error) {
    sessionStorage.removeItem(sessionKey);
    dashboard.classList.add('hidden');
    authCard.classList.remove('hidden');
    authMessage.textContent = error.message;
  }
}

connectButton.addEventListener('click', connect);
tokenInput.addEventListener('keydown', (event) => {
  if (event.key === 'Enter') void connect();
});
document.querySelectorAll('[data-action]').forEach((button) => {
  button.addEventListener('click', async () => {
    const action = button.dataset.action;
    const confirmations = {
      finish: 'Kết thúc trận hiện tại ngay bây giờ?',
      reset: 'Reset trận hiện tại? Quân đang chiến đấu sẽ bị xóa.',
      'clear-queue': 'Xóa toàn bộ hàng đợi quân từ quà và quân miễn phí?',
    };
    if (confirmations[action] && !window.confirm(confirmations[action])) return;
    const body = action === 'reset' ? { clearQueues: false } : {};
    try {
      await api(`/api/control/${action}`, body);
      actionMessage.textContent = `Đã gửi lệnh: ${action}`;
      await refresh();
    } catch (error) { actionMessage.textContent = error.message; }
  });
});

document.querySelector('#ban-button').addEventListener('click', async () => {
  try {
    await api('/api/control/ban-viewer', { viewerId: document.querySelector('#viewer-id').value.trim() });
    actionMessage.textContent = 'Đã thêm viewer vào blocklist.';
  } catch (error) { actionMessage.textContent = error.message; }
});

document.querySelector('#hide-names').addEventListener('change', async (event) => {
  try { await api('/api/control/hide-names', { hidden: event.target.checked }); }
  catch (error) { actionMessage.textContent = error.message; }
});

document.querySelector('#simulator-toggle').addEventListener('change', async (event) => {
  try { await api('/api/control/simulator', { enabled: event.target.checked }); }
  catch (error) { actionMessage.textContent = error.message; }
});

document.querySelectorAll('[data-sim-comment]').forEach((button) => {
  button.addEventListener('click', async () => {
    try { await api('/api/control/simulate/comment', { team: button.dataset.simComment }); actionMessage.textContent = 'Đã gửi comment mô phỏng.'; }
    catch (error) { actionMessage.textContent = error.message; }
  });
});

document.querySelectorAll('[data-sim-gift]').forEach((button) => {
  button.addEventListener('click', async () => {
    try { const coins = Number(button.dataset.simGiftCoins || 51);
      await api('/api/control/simulate/gift', { team: button.dataset.simGift, coins, count: 1 });
      actionMessage.textContent = `Đã gửi gift mô phỏng ${coins} coin để kiểm tra role.`; }
    catch (error) { actionMessage.textContent = error.message; }
  });
});

if (token) void connect();
