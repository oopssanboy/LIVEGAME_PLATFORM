import { resolveGiftReward } from '../config/gifts.js';
import { cleanDisplayName, normalizeComment } from '../utils/validate.js';

export const viewerEventMethods = {
  async handleEvent(event) {
    if (!event || !event.viewerId || event.viewerId === 'anonymous' || this.blocklist?.has(event.viewerId)) return;
    if (event.type === 'comment') return this.handleComment(event);
    if (event.type === 'gift') return this.handleGift(event);
  },

  handleComment(event) {
    const text = normalizeComment(event.text);
    const preferredTeam = text === '!blue' ? 'blue' : text === '!red' ? 'red' : null;
    if (!preferredTeam || !this.chatLimiter.allow(event.viewerId)) return;
    this.joinViewer(event, preferredTeam);
  },

  joinViewer(event, preferredTeam = null) {
    const current = this.teams.get(event.viewerId);
    if (current) return current;
    const joined = this.teams.join(event.viewerId, cleanDisplayName(event.displayName, 24), preferredTeam);
    if (!joined.joined) return joined;
    this.leaderboard.touch(joined.viewerId, joined.displayName, joined.team);
    if (this.freePolicy.grant(joined.viewerId)) {
      this.freeQueue.push({ team: joined.team, unitType: 'basic', source: 'free', viewer: joined, remaining: 1 });
    }
    this.queueJoinNotice(joined);
    return joined;
  },

  queueJoinNotice(joined) {
    this.joinNoticeQueue.push({ team: joined.team, displayName: joined.displayName, at: Date.now() });
    if (this.joinNoticeTimer) return;
    this.joinNoticeTimer = setTimeout(() => {
      this.joinNoticeTimer = null;
      const batch = this.joinNoticeQueue.splice(0);
      for (const team of ['blue', 'red']) {
        const people = batch.filter((item) => item.team === team);
        if (people.length) this.emit('game:viewer_joined', {
          team,
          count: people.length,
          names: people.slice(0, 2).map((item) => item.displayName),
        });
      }
    }, this.config.joinNotice.groupWindowMs);
    this.joinNoticeTimer.unref?.();
  },

  handleGift(event) {
    if (!this.giftLimiter.allow(event.viewerId)) {
      this.emit('game:rate_limited', { viewerId: event.viewerId, eventType: 'gift' });
      return;
    }
    if (!this.giftEvents.first(event.eventId)) return;
    const streak = this.giftStreaks.ingest(event);
    if (streak.delta <= 0) return;
    let member = this.teams.get(event.viewerId);
    if (!member) member = this.joinViewer(event, null);
    const coins = event.coinsPerGift * streak.delta;
    const reward = resolveGiftReward({ giftId: event.giftId, coins: event.coinsPerGift });
    if (!reward) return;

    const totalUnits = reward.count * streak.delta;
    const perGiftImmediate = Math.min(totalUnits, this.config.caps.maxUnitsPerGift);
    const alreadyQueued = this.giftQueue
      .filter((job) => job.team === member.team)
      .reduce((sum, job) => sum + job.remaining, 0);
    const queueCapacity = Math.max(0, this.config.caps.maxQueuedPerTeam - alreadyQueued);
    const accepted = Math.min(perGiftImmediate, queueCapacity);
    const commonJob = {
      team: member.team,
      unitType: reward.unitType,
      source: 'gift',
      viewer: member,
      giftName: event.giftName,
    };
    if (accepted > 0) this.giftQueue.push({ ...commonJob, remaining: accepted });

    let deferred = totalUnits - accepted;
    if (deferred > 0) this.deferredGiftQueue.push({ ...commonJob, remaining: deferred });

    const history = {
      sourceEventId: event.eventId,
      viewerId: member.viewerId,
      displayName: member.displayName,
      team: member.team,
      giftId: event.giftId,
      giftName: event.giftName,
      giftImageUrl: event.giftImageUrl ?? null,
      coins,
      quantity: streak.delta,
      unitsQueued: totalUnits,
      receivedAt: event.receivedAt ?? Date.now(),
    };
    history.unitType = reward.unitType;
    history.unitCount = reward.count;
    if (this.phase === 'RESULT') this.nextMatchGiftHistory.push(history);
    else {
      this.giftHistory.push(history);
      this.giftCoinsByTeam[member.team] = (this.giftCoinsByTeam[member.team] ?? 0) + coins;
      this.leaderboard.addGift(member, coins, streak.delta, 0);
    }
    this.recentGifts.unshift(history);
    this.recentGifts = this.recentGifts.slice(0, 5);
    this.emit('game:gift_received', { gift: history, unitsQueued: totalUnits, reward: { unitType: reward.unitType, count: reward.count } });
    if (deferred > 0) {
      this.emit('game:queue_warning', {
        team: member.team,
        overflow: deferred,
        reason: perGiftImmediate < totalUnits ? 'per_gift_deferred' : 'queue_limit',
      });
    }
    void this.persistGiftQueues();
  },

  checkBaseCritical(team, now = Date.now()) {
    const base = this.bases[team];
    if (base.criticalAnnounced || base.hp / base.maxHp > this.config.base.criticalThreshold) return;
    base.criticalAnnounced = true;
    base.criticalUntil = now + 3000;
    this.emit('game:base_critical', { team, hp: base.hp, maxHp: base.maxHp, durationMs: 3000 });
  },

  publicUnit(unit) {
    const hideLabel = this.hideNames || unit.labelExpiresAt < Date.now();
    return {
      id: unit.id, team: unit.team, unitType: unit.unitType, source: unit.source,
      x: unit.x, lane: unit.lane, direction: unit.direction, hp: unit.hp, maxHp: unit.maxHp,
      ownerName: hideLabel ? '' : Array.from(unit.ownerName || '').slice(0, this.config.nameLabel.maxCharacters).join(''),
      giftName: hideLabel ? '' : unit.giftName,
      labelExpiresAt: unit.labelExpiresAt,
      rage: unit.unitType === 'berserker' && unit.hp / Math.max(1, unit.maxHp) <= (unit.rageThreshold || 0),
      burningMs: unit.burningMs ?? 0,
      rootedMs: unit.rootedMs ?? 0,
      dodgingMs: unit.dodgingMs ?? 0,
      slowedMs: unit.slowedMs ?? 0,
    };
  }
};
