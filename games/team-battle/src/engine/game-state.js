import { GAME_CONFIG } from '../config/game.js';
import { GiftStreakTracker } from '../tiktok/gift-streak.js';
import { RateLimiter } from '../utils/rate-limit.js';
import { IdempotencyGuard } from '../utils/idempotency.js';
import { processSpawnQueue } from './spawn-system.js';
import { updateCombat } from './tick.js';
import { phaseDurationMs } from './phase-machine.js';
import { resolveBaseWinner, applySuddenDeathDamage } from './base-system.js';
import { giftQueueMethods } from './gift-queue.js';
import { matchLifecycleMethods } from './match-lifecycle.js';
import { viewerEventMethods } from './viewer-events.js';

export class GameEngine {
  constructor({ config = GAME_CONFIG, onEvent = () => {}, seriesTracker, matchLog, laravelClient, blocklist }) {
    this.config = config;
    this.onEvent = onEvent;
    this.seriesTracker = seriesTracker;
    this.matchLog = matchLog;
    this.laravelClient = laravelClient;
    this.blocklist = blocklist;
    this.chatLimiter = new RateLimiter({ intervalMs: 3000, burst: 1 });
    this.giftLimiter = new RateLimiter({ intervalMs: 1000, burst: 60 });
    this.giftStreaks = new GiftStreakTracker();
    this.giftEvents = new IdempotencyGuard();
    this.giftQueue = [];
    this.deferredGiftQueue = [];
    this.freeQueue = [];
    this.nextMatchGiftHistory = [];
    this.recentGifts = [];
    this.lastQueuePersistAt = 0;
    this.queuePersistence = Promise.resolve();
    this.spawnStreaks = new Map();
    this.joinNoticeQueue = [];
    this.units = new Map();
    this.interval = null;
    this.lastTickAt = 0;
    this.accumulator = 0;
    this.stateTimer = 0;
    this.suddenDeathAccumulator = 0;
    this.lastSnapshotAt = 0;
    this.paused = false;
    this.hideNames = false;
    this.tiktokStatus = { connected: false, state: 'not_configured' };
    this.tickMs = 1000 / config.tickRate;
    this.startNewMatch();
  }

  start() {
    if (this.interval) return;
    this.lastTickAt = Date.now();
    this.interval = setInterval(() => this.loop(Date.now()), this.tickMs);
    this.interval.unref?.();
  }

  stop() {
    if (this.interval) clearInterval(this.interval);
    if (this.joinNoticeTimer) clearTimeout(this.joinNoticeTimer);
    this.joinNoticeTimer = null;
    this.interval = null;
  }

  loop(now) {
    const elapsed = Math.min(250, Math.max(0, now - this.lastTickAt));
    this.lastTickAt = now;
    this.accumulator += elapsed;
    while (this.accumulator >= this.tickMs) {
      this.step(this.tickMs / 1000, now);
      this.accumulator -= this.tickMs;
    }
    this.stateTimer += elapsed;
    if (this.stateTimer >= 1000 / this.config.stateRate) {
      this.stateTimer = 0;
      this.emit('game:state_update', this.snapshot(now));
    }
    if (now - this.lastSnapshotAt >= this.config.snapshotIntervalMs) {
      this.lastSnapshotAt = now;
      void this.matchLog?.appendOperationalEvent({ type: 'snapshot', at: now, gameId: this.gameId, phase: this.phase, bases: this.bases });
    }
  }

  step(dtSeconds, now = Date.now()) {
    if (this.paused) return;
    this.phaseRemainingMs = Math.max(0, this.phaseRemainingMs - dtSeconds * 1000);

    if (this.phase === 'WAITING') {
      this.emitCountdownIfNeeded();
      if (this.phaseRemainingMs <= 0) this.enterBattle(now);
      return;
    }

    if (this.phase === 'BATTLE' || this.phase === 'SUDDEN_DEATH') {
      const promoted = this.promoteDeferredGifts();
      let visibleGiftLabels = 0;
      for (const unit of this.units.values()) {
        if (unit.source === 'gift' && unit.labelExpiresAt > now && unit.ownerName) visibleGiftLabels += 1;
      }
      const spawned = processSpawnQueue({
        giftQueue: this.giftQueue,
        freeQueue: this.freeQueue,
        units: this.units,
        config: this.config,
        now,
        getSpawnMultiplier: (team, type, at) => this.getSpawnMultiplier(team, type, at),
        onSpawn: (unit) => {
          if (unit.source === 'gift') {
            this.spawnedGiftUnits += 1;
            if (unit.ownerId) this.leaderboard.addUnits({ viewerId: unit.ownerId, displayName: unit.ownerName, team: unit.team }, 'gift', 1);
            if (unit.labelExpiresAt > now && unit.ownerName) {
              if (visibleGiftLabels >= this.config.nameLabel.maxVisible) unit.labelExpiresAt = 0;
              else visibleGiftLabels += 1;
            }
          } else {
            this.spawnedFreeUnits += 1;
            if (unit.ownerId) this.leaderboard.addUnits({ viewerId: unit.ownerId, displayName: unit.ownerName, team: unit.team }, 'free', 1);
          }
          this.emit('game:spawn_units', { units: [this.publicUnit(unit)] });
        },
      });
      if (promoted || spawned.length) {
        if (now - this.lastQueuePersistAt >= 1000) {
          this.lastQueuePersistAt = now;
          void this.persistGiftQueues();
        }
      }

      const combat = updateCombat({
        units: this.units,
        bases: this.bases,
        dtSeconds,
        now,
        config: this.config,
        giftCoinsByTeam: this.giftCoinsByTeam,
        random: Math.random,
        allowRegen: this.phase === 'BATTLE',
        onUnitDied: (unit) => this.emit('game:unit_died', { unitId: unit.id, team: unit.team, x: unit.x, lane: unit.lane }),
        onBaseHit: ({ team }) => this.checkBaseCritical(team, now),
      });
      this.lastBalanceMultipliers = combat.balanceMultipliers;
      if (combat.combatEvents.length) this.emit('game:combat_events', { events: combat.combatEvents.slice(-16) });
      for (const item of combat.damageByOwner) this.leaderboard.addDamage(item.viewerId, item.damage);
      this.checkBaseCritical('blue', now);
      this.checkBaseCritical('red', now);

      const winner = resolveBaseWinner(this.bases);
      if (this.bases.blue.hp <= 0 || this.bases.red.hp <= 0) {
        void this.finishMatch(winner, 'base_destroyed', now);
        return;
      }

      if (this.phase === 'BATTLE' && this.phaseRemainingMs <= 0) {
        this.phase = 'SUDDEN_DEATH';
        this.phaseRemainingMs = phaseDurationMs('SUDDEN_DEATH', this.config);
        this.suddenDeathAccumulator = 0;
        this.emit('game:phase_changed', { phase: this.phase, remainingMs: this.phaseRemainingMs });
        return;
      }

      if (this.phase === 'SUDDEN_DEATH') {
        this.suddenDeathAccumulator += dtSeconds;
        while (this.suddenDeathAccumulator >= 1) {
          applySuddenDeathDamage(this.bases, this.config.base.suddenDeathDamagePerSecond, 1);
          this.suddenDeathAccumulator -= 1;
          this.checkBaseCritical('blue', now);
          this.checkBaseCritical('red', now);
        }
        const suddenWinner = resolveBaseWinner(this.bases);
        if (this.bases.blue.hp <= 0 || this.bases.red.hp <= 0) {
          void this.finishMatch(suddenWinner, 'sudden_death', now);
          return;
        }
        if (this.phaseRemainingMs <= 0) {
          void this.finishMatch(resolveBaseWinner(this.bases), 'time_limit', now);
          return;
        }
      }
      return;
    }

    if (this.phase === 'RESULT' && this.phaseRemainingMs <= 0) {
      this.startNewMatch({ preserveQueues: true });
      this.emit('game:phase_changed', { phase: this.phase, remainingMs: this.phaseRemainingMs });
    }
  }

  emitCountdownIfNeeded() {
    const second = Math.ceil(this.phaseRemainingMs / 1000);
    if (second !== this.lastCountdownSecond) {
      this.lastCountdownSecond = second;
      this.emit('game:countdown', { seconds: second, phase: this.phase });
    }
  }

  enterBattle(now) {
    this.phase = 'BATTLE';
    this.phaseRemainingMs = phaseDurationMs('BATTLE', this.config);
    this.lastCountdownSecond = null;
    this.emit('game:phase_changed', { phase: this.phase, remainingMs: this.phaseRemainingMs });
    this.emit('game:battle_started', { gameId: this.gameId, startedAt: now });
  }

  getSpawnMultiplier(team, unitType, now) {
    const key = `${team}:${unitType}`;
    const current = this.spawnStreaks.get(key) ?? { count: 0, lastAt: 0 };
    if (now - current.lastAt > this.config.spawnStreak.resetAfterMs) current.count = 0;
    current.count += 1;
    current.lastAt = now;
    this.spawnStreaks.set(key, current);
    const penalty = Math.min(this.config.spawnStreak.maxPenalty, Math.max(0, current.count - 1) * this.config.spawnStreak.penaltyStep);
    return Math.max(0.7, 1 - penalty);
  }

  snapshot(now = Date.now()) {
    const counts = this.teams.counts();
    const units = [...this.units.values()].filter((unit) => unit.hp > 0).map((unit) => this.publicUnit(unit));
    return {
      gameId: this.gameId,
      phase: this.phase,
      paused: this.paused,
      remainingMs: this.phaseRemainingMs,
      serverTime: now,
      bases: structuredClone(this.bases),
      units,
      teamCounts: counts,
      leaderboard: this.leaderboard.top(5),
      leaderboardDamage: this.leaderboard.topByDamage(3),
      leaderboardTotals: this.leaderboard.totals(),
      balance: { giftCoinsByTeam: { ...(this.giftCoinsByTeam ?? { blue: 0, red: 0 }) }, multipliers: { ...(this.lastBalanceMultipliers ?? { blue: 1, red: 1 }) } },
      recentGifts: this.recentGifts.slice(0, 5),
      series: this.seriesTracker?.snapshot() ?? null,
      queues: {
        gift: this.giftQueue.reduce((sum, job) => sum + job.remaining, 0) + this.deferredGiftQueue.reduce((sum, job) => sum + job.remaining, 0),
        free: this.freeQueue.reduce((sum, job) => sum + job.remaining, 0),
      },
      winner: this.winner,
      statuses: { namesHidden: this.hideNames, tiktok: this.tiktokStatus },
    };
  }

  pause() { this.paused = true; }
  resume() { this.paused = false; this.lastTickAt = Date.now(); }
  startNow() {
    if (this.phase === 'RESULT') this.startNewMatch({ preserveQueues: true });
    this.phase = 'BATTLE';
    this.phaseRemainingMs = phaseDurationMs('BATTLE', this.config);
    this.paused = false;
    this.lastTickAt = Date.now();
  }
  async finishNow() {
    await this.finishMatch(resolveBaseWinner(this.bases), 'host_command');
  }
  resetNow({ clearQueues = false } = {}) {
    this.paused = false;
    this.startNewMatch({ preserveQueues: !clearQueues });
  }
  clearQueues() { this.giftQueue = []; this.deferredGiftQueue = []; this.freeQueue = []; this.nextMatchGiftHistory = []; void this.persistGiftQueues(); }
  setHideNames(value) { this.hideNames = Boolean(value); }
  setTikTokStatus(status) { this.tiktokStatus = status ? { ...status } : { connected: false, state: 'not_configured' }; }
  async banViewer(viewerId) { await this.blocklist?.add(viewerId); }

  emit(event, payload = {}) {
    this.onEvent?.(event, payload);
  }

  status() {
    return {
      gameId: this.gameId,
      phase: this.phase,
      paused: this.paused,
      remainingMs: this.phaseRemainingMs,
      units: this.units.size,
      teamCounts: this.teams.counts(),
      giftCoinsByTeam: { ...(this.giftCoinsByTeam ?? { blue: 0, red: 0 }) },
      balanceMultipliers: { ...(this.lastBalanceMultipliers ?? { blue: 1, red: 1 }) },
      queuedGiftUnits: this.giftQueue.reduce((sum, job) => sum + job.remaining, 0) + this.deferredGiftQueue.reduce((sum, job) => sum + job.remaining, 0),
      queuedFreeUnits: this.freeQueue.reduce((sum, job) => sum + job.remaining, 0),
      queuedGiftOverflow: this.deferredGiftQueue.reduce((sum, job) => sum + job.remaining, 0),
      bases: this.bases,
      hideNames: this.hideNames,
    };
  }
}

Object.assign(GameEngine.prototype, giftQueueMethods, matchLifecycleMethods, viewerEventMethods);
