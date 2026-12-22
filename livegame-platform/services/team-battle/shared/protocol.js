export const PROTOCOL_VERSION = 1;

export const GAME_EVENTS = Object.freeze({
  FULL_STATE: 'game:full_state',
  STATE_UPDATE: 'game:state_update',
  SPAWN_UNITS: 'game:spawn_units',
  UNIT_DIED: 'game:unit_died',
  COUNTDOWN: 'game:countdown',
  FINISHED: 'game:finished',
  VIEWER_JOINED: 'game:viewer_joined',
  SERIES_UPDATED: 'game:series_updated',
  BASE_CRITICAL: 'game:base_critical',
  READY: 'game:ready',
  SPECIAL_EFFECT: 'game:special_effect',
});

export function createMessage(gameId, seq, payload = {}) {
  return { gameId, seq, sentAt: Date.now(), ...payload };
}
