import { GAME_CONFIG } from '../src/config/game.js';
import { UNIT_CONFIG, UNIT_TYPES } from '../src/config/units.js';
import { createUnit } from '../src/engine/spawn-system.js';
import { updateCombat } from '../src/engine/tick.js';
import { createBase, resolveBaseWinner, applySuddenDeathDamage } from '../src/engine/base-system.js';

const matchCount = Math.max(4, Math.min(100, Number(process.argv[2]) || 20));
const battleSeconds = Math.max(30, Math.min(180, Number(process.argv[3]) || 150));
const ticksPerMatch = Math.ceil(battleSeconds * GAME_CONFIG.tickRate);
const frontline = new Set(['basic', 'tank', 'knight', 'assassin', 'berserker', 'paladin']);

function seededRandom(seed) {
  let value = seed >>> 0;
  return () => {
    value += 0x6D2B79F5;
    let t = value;
    t = Math.imul(t ^ (t >>> 15), t | 1);
    t ^= t + Math.imul(t ^ (t >>> 7), t | 61);
    return ((t ^ (t >>> 14)) >>> 0) / 4294967296;
  };
}

function buildMatch(seed) {
  const random = seededRandom(seed);
  const units = new Map();
  const blueFirst = seed % 2 === 0;
  const teams = blueFirst ? ['blue', 'red'] : ['red', 'blue'];
  for (const team of teams) {
    for (let index = 0; index < UNIT_TYPES.length; index += 1) {
      const unitType = UNIT_TYPES[index];
      const unit = createUnit({
        team,
        unitType,
        source: 'gift',
        viewer: { viewerId: `${team}-seed${seed}-${unitType}`, displayName: `${unitType}-${team}` },
        giftName: 'balance simulation',
        now: 0,
        config: GAME_CONFIG,
      });
      const isBlue = team === 'blue';
      const laneSeed = ((index % 5) - 2) * 0.15;
      const laneNoise = (random() - 0.5) * 0.06;
      unit.lane = (isBlue ? 1 : -1) * (laneSeed + laneNoise);
      const advance = frontline.has(unitType) ? 0 : 70;
      unit.x = isBlue ? 650 - advance : 950 + advance;
      unit.direction = isBlue ? 1 : -1;
      unit.attackCooldownMs = random() * 300;
      units.set(unit.id, unit);
    }
  }
  return { units, random };
}

function runMatch(seed) {
  const { units, random } = buildMatch(seed);
  const bases = {
    blue: createBase('blue', GAME_CONFIG),
    red: createBase('red', GAME_CONFIG),
  };
  const giftCoinsByTeam = { blue: 1200, red: 1200 };
  let ticks = 0;
  for (; ticks < ticksPerMatch; ticks += 1) {
    updateCombat({
      units,
      bases,
      dtSeconds: 1 / GAME_CONFIG.tickRate,
      now: ticks * (1000 / GAME_CONFIG.tickRate),
      config: GAME_CONFIG,
      giftCoinsByTeam,
      random,
      allowRegen: true,
    });
    if (bases.blue.hp <= 0 || bases.red.hp <= 0) break;
  }
  if (bases.blue.hp > 0 && bases.red.hp > 0) {
    for (let second = 0; second < 60 && bases.blue.hp > 0 && bases.red.hp > 0; second += 1) {
      applySuddenDeathDamage(bases, GAME_CONFIG.base.suddenDeathDamagePerSecond, 1);
    }
  }
  return { winner: resolveBaseWinner(bases), ticks, bases, remainingUnits: units.size };
}

const summary = { blue: 0, red: 0, draw: 0, totalTicks: 0 };
for (let seed = 1; seed <= matchCount; seed += 1) {
  const result = runMatch(seed);
  summary[result.winner] += 1;
  summary.totalTicks += result.ticks;
}

const avgSeconds = summary.totalTicks / matchCount / GAME_CONFIG.tickRate;
console.log('Team Battle mirrored-roster balance simulation');
console.log(`Matches: ${matchCount} | Units per team: ${UNIT_TYPES.length} (one of each role) | max battle: ${battleSeconds}s + sudden death`);
console.log(`Blue wins: ${summary.blue} | Red wins: ${summary.red} | Draws: ${summary.draw}`);
console.log(`Win rate: Blue ${(summary.blue / matchCount * 100).toFixed(1)}% | Red ${(summary.red / matchCount * 100).toFixed(1)}% | Draw ${(summary.draw / matchCount * 100).toFixed(1)}%`);
console.log(`Average simulated battle: ${avgSeconds.toFixed(1)}s`);
console.log('Note: deterministic mirrored test rosters with equal gifts; not a substitute for LIVE telemetry or diverse viewer gift patterns.');
