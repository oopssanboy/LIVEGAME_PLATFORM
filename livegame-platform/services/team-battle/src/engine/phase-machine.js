export const PHASES = Object.freeze(['WAITING', 'BATTLE', 'SUDDEN_DEATH', 'RESULT']);

export function nextPhase(phase) {
  const index = PHASES.indexOf(phase);
  return PHASES[(index + 1) % PHASES.length];
}

export function phaseDurationMs(phase, config) {
  return Math.max(0, Number(config.phaseSeconds[phase]) || 0) * 1000;
}
