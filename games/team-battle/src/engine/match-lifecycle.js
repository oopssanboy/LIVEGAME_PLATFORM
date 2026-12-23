import { randomUUID } from 'node:crypto';
import { TeamRegistry } from '../domain/team-registry.js';
import { Leaderboard } from '../domain/leaderboard.js';
import { FreeUnitPolicy } from '../domain/free-unit-policy.js';
import { createBase, resolveBaseWinner } from './base-system.js';
import { phaseDurationMs } from './phase-machine.js';
import { logger } from '../utils/logger.js';

export const matchLifecycleMethods = {
  async finishMatch(winner, reason, now = Date.now()) {
    if (this.phase === 'RESULT') return;
    this.phase = 'RESULT';
    this.phaseRemainingMs = phaseDurationMs('RESULT', this.config);
    this.winner = winner;
    this.finishedAt = now;
    let series = this.seriesTracker?.snapshot?.() ?? null;
    try { series = await this.seriesTracker?.record(winner) ?? series; }
    catch (error) { logger.error('Cannot persist series score', { message: error.message }); }
    const result = this.buildResult(reason, series);
    try { await this.matchLog?.appendMatch(result); }
    catch (error) { logger.error('Cannot append match result to local log', { gameId: this.gameId, message: error.message }); }
    try { await this.laravelClient?.submit(result); }
    catch (error) { logger.error('Cannot submit match result to Laravel', { gameId: this.gameId, message: error.message }); }
    this.emit('game:finished', result);
    this.emit('game:series_updated', { series });
    logger.info('Match finished', { gameId: this.gameId, winner, reason });
  },

  buildResult(reason, series) {
    const leaderboard = this.leaderboard.top(3);
    const viewerTeams = this.teams.list();
    const giftHistory = this.giftHistory ?? [];
    return {
      gameId: this.gameId,
      session: { uuid: process.env.LIVE_SESSION_UUID || null },
      status: 'result',
      phase: this.phase,
      winner: this.winner,
      reason,
      startedAt: this.startedAt,
      finishedAt: this.finishedAt,
      bases: structuredClone(this.bases),
      leaderboard,
      mvp: leaderboard[0] ?? null,
      viewerTeams,
      giftHistory,
      series,
      stats: {
        participants: viewerTeams.length,
        gifts: giftHistory.length,
        coins: giftHistory.reduce((sum, gift) => sum + gift.coins, 0),
        spawnedUnits: this.spawnedGiftUnits + this.spawnedFreeUnits,
        freeUnits: this.spawnedFreeUnits,
        giftUnits: this.spawnedGiftUnits,
      },
    };
  },

  startNewMatch({ preserveQueues = true } = {}) {
    const pendingGiftHistory = preserveQueues ? (this.nextMatchGiftHistory ?? []) : [];
    if (!preserveQueues) { this.giftQueue = []; this.deferredGiftQueue = []; }
    this.freeQueue = [];
    this.nextMatchGiftHistory = [];
    this.gameId = randomUUID();
    this.phase = 'WAITING';
    this.phaseRemainingMs = phaseDurationMs('WAITING', this.config);
    this.startedAt = Date.now();
    this.finishedAt = null;
    this.winner = null;
    this.bases = { blue: createBase('blue', this.config), red: createBase('red', this.config) };
    this.units = new Map();
    this.teams = new TeamRegistry();
    this.leaderboard = new Leaderboard();
    this.giftHistory = pendingGiftHistory;
    this.giftCoinsByTeam = { blue: 0, red: 0 };
    for (const gift of pendingGiftHistory) {
      if (gift.team === 'blue' || gift.team === 'red') this.giftCoinsByTeam[gift.team] += Math.max(0, Number(gift.coins) || 0);
    }
    this.recentGifts = pendingGiftHistory.slice(-5).reverse();
    for (const gift of pendingGiftHistory) {
      this.leaderboard.addGift({ viewerId: gift.viewerId, displayName: gift.displayName, team: gift.team }, gift.coins, gift.quantity, 0);
    }
    this.freePolicy = new FreeUnitPolicy(this.config.caps.maxFreeAlivePerTeam);
    this.spawnStreaks.clear();
    this.spawnedGiftUnits = 0;
    this.spawnedFreeUnits = 0;
    this.lastCountdownSecond = null;
    this.suddenDeathAccumulator = 0;
    this.lastTickAt = Date.now();
  }
};
