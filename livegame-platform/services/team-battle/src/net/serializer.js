export function serializeFullState(engine) {
  return engine.snapshot();
}

export function serializeStatus(engine, tiktokStatus, clientCount, uptimeSeconds) {
  return {
    server: { status: 'online', uptimeSeconds, clients: clientCount },
    tiktok: tiktokStatus,
    game: engine.status(),
  };
}
