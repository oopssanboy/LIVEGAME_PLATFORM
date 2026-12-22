import { performance } from 'node:perf_hooks';
import { GAME_CONFIG } from '../src/config/game.js';
import { UNIT_TYPES } from '../src/config/units.js';
import { createUnit } from '../src/engine/spawn-system.js';
import { updateCombat } from '../src/engine/tick.js';
import { createBase } from '../src/engine/base-system.js';

const unitCount = Math.max(2, Math.min(300, Number(process.argv[2]) || 300));
const tickCount = Math.max(100, Number(process.argv[3]) || 1000);
const units = new Map();

for (let index = 0; index < unitCount; index += 1) {
  const team = index % 2 === 0 ? 'blue' : 'red';
  const unitType = UNIT_TYPES[(Math.floor(index / 2)) % UNIT_TYPES.length];
  const unit = createUnit({
    team,
    unitType,
    source: 'gift',
    viewer: { viewerId: `bench-${index}`, displayName: `Bench ${index}` },
    now: 0,
    config: GAME_CONFIG,
  });
  unit.x = team === 'blue' ? 440 + (index % 23) * 3 : 1160 - (index % 23) * 3;
  unit.lane = ((index % 11) - 5) * 0.13;
  // Keep units alive for the full movement/target-selection workload.
  unit.attackCooldownMs = 10_000_000;
  units.set(unit.id, unit);
}

const bases = { blue: createBase('blue', GAME_CONFIG), red: createBase('red', GAME_CONFIG) };
const durations = new Array(tickCount);
const warmup = 100;
for (let tick = 0; tick < tickCount + warmup; tick += 1) {
  const started = performance.now();
  updateCombat({
    units,
    bases,
    dtSeconds: 1 / GAME_CONFIG.tickRate,
    now: tick * (1000 / GAME_CONFIG.tickRate),
    config: GAME_CONFIG,
    allowRegen: true,
  });
  const elapsed = performance.now() - started;
  if (tick >= warmup) durations[tick - warmup] = elapsed;
}

durations.sort((a, b) => a - b);
const percentile = (fraction) => durations[Math.min(durations.length - 1, Math.floor((durations.length - 1) * fraction))];
const average = durations.reduce((sum, value) => sum + value, 0) / durations.length;
console.log(`Team Battle server benchmark`);
console.log(`Units: ${unitCount} | Ticks: ${tickCount} | tick rate: ${GAME_CONFIG.tickRate} Hz`);
console.log(`p50: ${percentile(0.50).toFixed(3)} ms | p95: ${percentile(0.95).toFixed(3)} ms | p99: ${percentile(0.99).toFixed(3)} ms`);
console.log(`Average: ${average.toFixed(3)} ms | Max: ${durations.at(-1).toFixed(3)} ms`);
console.log(`Remaining units: ${units.size}`);
console.log(`Note: server simulation only; excludes Socket.IO, browser Canvas and OBS.`);
