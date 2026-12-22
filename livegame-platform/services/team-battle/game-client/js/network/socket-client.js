export function connectGameSocket({ onConnect, onDisconnect, onMessage }) {
  if (typeof window.io !== 'function') {
    onDisconnect?.('Socket.IO client chưa được tải');
    return null;
  }
  const socket = window.io({
    transports: ['websocket', 'polling'],
    reconnection: true,
    reconnectionAttempts: Infinity,
    reconnectionDelay: 500,
    reconnectionDelayMax: 5000,
    timeout: 8000,
  });
  let lastSeq = 0;
  socket.on('connect', () => {
    onConnect?.();
    socket.emit('game:ready', { clientType: 'OBS', protocolVersion: 1 });
  });
  socket.on('disconnect', (reason) => onDisconnect?.(reason));
  socket.onAny((event, message) => {
    if (message?.seq) {
      if (lastSeq && message.seq > lastSeq + 1 && event !== 'game:full_state') {
        socket.emit('game:ready', { clientType: 'OBS', protocolVersion: 1, reason: 'sequence_gap' });
      }
      if (event === 'game:full_state') lastSeq = message.seq;
      else lastSeq = Math.max(lastSeq, message.seq);
    }
    onMessage?.(event, message);
  });
  return socket;
}
