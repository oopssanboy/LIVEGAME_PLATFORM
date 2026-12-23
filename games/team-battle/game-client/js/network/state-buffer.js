function clamp(value, min, max) { return Math.max(min, Math.min(max, value)); }
function lerp(a, b, alpha) {
  const start = Number(a);
  const end = Number(b);
  if (!Number.isFinite(start) || !Number.isFinite(end)) return Number.isFinite(end) ? end : b;
  return start + (end - start) * alpha;
}

function indexBy(items, key) {
  const map = new Map();
  for (const item of items ?? []) map.set(item?.[key], item);
  return map;
}

// Snapshot payloads are plain data. A tailored clone avoids the generic
// structuredClone traversal and preserves only values used by the renderer.
function cloneRenderState(message) {
  return {
    ...message,
    bases: {
      blue: { ...(message.bases?.blue ?? {}) },
      red: { ...(message.bases?.red ?? {}) },
    },
    units: (message.units ?? []).map((unit) => ({ ...unit })),
    teamCounts: { ...(message.teamCounts ?? {}) },
    leaderboard: (message.leaderboard ?? []).map((entry) => ({ ...entry })),
    leaderboardDamage: (message.leaderboardDamage ?? []).map((entry) => ({ ...entry })),
    leaderboardTotals: {
      blue: { ...(message.leaderboardTotals?.blue ?? {}) },
      red: { ...(message.leaderboardTotals?.red ?? {}) },
    },
    recentGifts: (message.recentGifts ?? []).map((gift) => ({ ...gift })),
    queues: { ...(message.queues ?? {}) },
    statuses: { ...(message.statuses ?? {}), tiktok: { ...(message.statuses?.tiktok ?? {}) } },
    series: message.series ? { ...message.series } : null,
    balance: {
      giftCoinsByTeam: { ...(message.balance?.giftCoinsByTeam ?? {}) },
      multipliers: { ...(message.balance?.multipliers ?? {}) },
    },
  };
}

/**
 * Timestamped snapshots for smooth authoritative-state interpolation. The
 * buffer reuses render objects across packets to reduce GC pressure with 300
 * live units at 20 snapshots/second.
 */
export class StateBuffer {
  constructor({
    interpolationDelayMs = 145,
    maxExtrapolationMs = 45,
    maxFrames = 10,
    clock = () => performance.now(),
  } = {}) {
    this.interpolationDelayMs = interpolationDelayMs;
    this.maxExtrapolationMs = maxExtrapolationMs;
    this.maxFrames = maxFrames;
    this.clock = clock;
    this.frames = [];
    this.outputState = {};
    this.outputUnits = [];
    this.outputUnitCache = new Map();
    this.outputBases = { blue: {}, red: {} };
    this.outputTeamCounts = { blue: 0, red: 0 };
    this.outputLeaderboard = [];
    this.outputLeaderboardDamage = [];
    this.outputLeaderboardCache = new Map();
    this.outputDamageCache = new Map();
    this.outputLeaderboardTotals = { blue: {}, red: {} };
    this.outputFramePair = '';
    this.lastSequence = 0;
  }

  get hasFrames() { return this.frames.length > 0; }
  get latestGameId() { return this.frames[this.frames.length - 1]?.state?.gameId ?? null; }

  reset(message) {
    this.frames.length = 0;
    this.outputUnits.length = 0;
    this.outputLeaderboard.length = 0;
    this.outputLeaderboardDamage.length = 0;
    this.outputFramePair = '';
    this.lastSequence = 0;
    this.push(message);
  }

  push(message) {
    if (!message || !Array.isArray(message.units)) return false;
    const sequence = Number(message.seq) || 0;
    if (sequence && sequence <= this.lastSequence) return false;
    const receivedAt = this.clock();
    const last = this.frames[this.frames.length - 1];
    if (last && receivedAt <= last.receivedAt) return false;

    const state = cloneRenderState(message);
    this.frames.push({
      receivedAt,
      serverTime: Number(message.serverTime) || Date.now(),
      sequence,
      state,
      unitMap: indexBy(state.units, 'id'),
      leaderboardMap: indexBy(state.leaderboard, 'viewerId'),
      damageMap: indexBy(state.leaderboardDamage, 'viewerId'),
    });
    this.lastSequence = Math.max(this.lastSequence, sequence);
    if (this.frames.length > this.maxFrames) this.frames.splice(0, this.frames.length - this.maxFrames);
    return true;
  }

  syncEntries(source, output, cache, keyName) {
    output.length = 0;
    const activeKeys = new Set();
    for (const entry of source ?? []) {
      const key = entry?.[keyName];
      if (key == null) continue;
      activeKeys.add(key);
      let target = cache.get(key);
      if (!target) { target = {}; cache.set(key, target); }
      Object.assign(target, entry);
      output.push(target);
    }
    for (const key of cache.keys()) if (!activeKeys.has(key)) cache.delete(key);
  }

  prepareOutputPair(previous, next) {
    const pairKey = `${previous.receivedAt}:${next.receivedAt}`;
    if (this.outputFramePair === pairKey) return;
    this.outputFramePair = pairKey;

    this.syncEntries(next.state.units, this.outputUnits, this.outputUnitCache, 'id');
    Object.assign(this.outputBases.blue, next.state.bases?.blue ?? {});
    Object.assign(this.outputBases.red, next.state.bases?.red ?? {});
    Object.assign(this.outputTeamCounts, next.state.teamCounts ?? {});
    this.syncEntries(next.state.leaderboard, this.outputLeaderboard, this.outputLeaderboardCache, 'viewerId');
    this.syncEntries(next.state.leaderboardDamage, this.outputLeaderboardDamage, this.outputDamageCache, 'viewerId');
    Object.assign(this.outputLeaderboardTotals.blue, next.state.leaderboardTotals?.blue ?? {});
    Object.assign(this.outputLeaderboardTotals.red, next.state.leaderboardTotals?.red ?? {});
  }

  interpolateEntryNumbers(output, previousEntry, nextEntry, alpha) {
    if (!previousEntry || !nextEntry) return;
    for (const field of ['coins', 'gifts', 'giftUnits', 'freeUnits', 'damage']) {
      if (field in nextEntry) output[field] = lerp(previousEntry[field], nextEntry[field], alpha);
    }
  }

  getInterpolatedState(now = this.clock()) {
    if (!this.frames.length) return null;
    if (this.frames.length === 1) return this.frames[0].state;

    const targetTime = now - this.interpolationDelayMs;
    const first = this.frames[0];
    const latest = this.frames[this.frames.length - 1];
    if (targetTime <= first.receivedAt) return first.state;

    let previous = first;
    let next = latest;
    let foundBracket = false;
    for (let index = 1; index < this.frames.length; index += 1) {
      const frame = this.frames[index];
      if (frame.receivedAt >= targetTime) {
        previous = this.frames[index - 1];
        next = frame;
        foundBracket = true;
        break;
      }
      previous = frame;
    }

    let extrapolating = false;
    if (!foundBracket) {
      const behindLatestMs = targetTime - latest.receivedAt;
      if (behindLatestMs <= 0 || behindLatestMs > this.maxExtrapolationMs) return latest.state;
      previous = this.frames[this.frames.length - 2];
      next = latest;
      extrapolating = true;
    }

    const duration = Math.max(1, next.receivedAt - previous.receivedAt);
    const rawAlpha = (targetTime - previous.receivedAt) / duration;
    const maximumAlpha = extrapolating ? 1 + this.maxExtrapolationMs / duration : 1;
    const alpha = clamp(rawAlpha, 0, maximumAlpha);
    const discreteAlpha = clamp(alpha, 0, 1);
    this.prepareOutputPair(previous, next);

    for (const unit of this.outputUnits) {
      const before = previous.unitMap.get(unit.id);
      const after = next.unitMap.get(unit.id);
      if (!before || !after) continue;
      unit.x = lerp(before.x, after.x, alpha);
      unit.lane = lerp(before.lane, after.lane, alpha);
      unit.hp = lerp(before.hp, after.hp, alpha);
      unit.burningMs = lerp(before.burningMs, after.burningMs, discreteAlpha);
      unit.rootedMs = lerp(before.rootedMs, after.rootedMs, discreteAlpha);
      unit.dodgingMs = lerp(before.dodgingMs, after.dodgingMs, discreteAlpha);
      unit.slowedMs = lerp(before.slowedMs, after.slowedMs, discreteAlpha);
      unit.direction = after.direction;
      unit.rage = after.rage;
    }

    for (const side of ['blue', 'red']) {
      const before = previous.state.bases?.[side];
      const after = next.state.bases?.[side];
      if (before && after) {
        this.outputBases[side].hp = lerp(before.hp, after.hp, alpha);
        this.outputBases[side].criticalUntil = after.criticalUntil;
      }
      this.outputTeamCounts[side] = Math.max(0, Math.round(lerp(
        previous.state.teamCounts?.[side], next.state.teamCounts?.[side], discreteAlpha,
      )));
      const totalsBefore = previous.state.leaderboardTotals?.[side];
      const totalsAfter = next.state.leaderboardTotals?.[side];
      if (totalsBefore && totalsAfter) {
        for (const field of ['coins', 'gifts', 'damage', 'units']) {
          this.outputLeaderboardTotals[side][field] = lerp(totalsBefore[field], totalsAfter[field], alpha);
        }
      }
    }

    for (const entry of this.outputLeaderboard) {
      this.interpolateEntryNumbers(entry, previous.leaderboardMap.get(entry.viewerId), next.leaderboardMap.get(entry.viewerId), alpha);
    }
    for (const entry of this.outputLeaderboardDamage) {
      this.interpolateEntryNumbers(entry, previous.damageMap.get(entry.viewerId), next.damageMap.get(entry.viewerId), alpha);
    }

    Object.assign(this.outputState, next.state);
    this.outputState.units = this.outputUnits;
    this.outputState.bases = this.outputBases;
    this.outputState.teamCounts = this.outputTeamCounts;
    this.outputState.leaderboard = this.outputLeaderboard;
    this.outputState.leaderboardDamage = this.outputLeaderboardDamage;
    this.outputState.leaderboardTotals = this.outputLeaderboardTotals;
    this.outputState.remainingMs = Math.max(0, lerp(previous.state.remainingMs, next.state.remainingMs, alpha));
    return this.outputState;
  }
}
