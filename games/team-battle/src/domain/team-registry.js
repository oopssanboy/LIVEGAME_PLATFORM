import { normalizeTeam } from '../utils/validate.js';

export class TeamRegistry {
  constructor() {
    this.viewers = new Map();
    this.tieSide = 'blue';
  }

  join(viewerId, displayName, preferredTeam = null, now = Date.now()) {
    const id = String(viewerId || 'anonymous');
    const current = this.viewers.get(id);
    if (current) return { joined: false, ...current };

    let team = normalizeTeam(preferredTeam);
    if (!team) {
      const counts = this.counts();
      if (counts.blue < counts.red) team = 'blue';
      else if (counts.red < counts.blue) team = 'red';
      else {
        team = this.tieSide;
        this.tieSide = team === 'blue' ? 'red' : 'blue';
      }
    }

    this.tieSide = team === 'blue' ? 'red' : 'blue';
    const entry = { viewerId: id, displayName, team, joinedAt: now };
    this.viewers.set(id, entry);
    return { joined: true, ...entry };
  }

  get(viewerId) {
    return this.viewers.get(String(viewerId || 'anonymous')) ?? null;
  }

  counts() {
    const result = { blue: 0, red: 0 };
    for (const viewer of this.viewers.values()) result[viewer.team] += 1;
    return result;
  }

  list() {
    return [...this.viewers.values()];
  }

  reset() {
    this.viewers.clear();
    this.tieSide = 'blue';
  }
}
