export class FreeUnitPolicy {
  constructor(maxAlivePerTeam = 60) {
    this.maxAlivePerTeam = maxAlivePerTeam;
    this.granted = new Set();
  }

  grant(viewerId) {
    const id = String(viewerId || 'anonymous');
    if (this.granted.has(id)) return false;
    this.granted.add(id);
    return true;
  }

  canSpawn(aliveFreeUnits) {
    return aliveFreeUnits < this.maxAlivePerTeam;
  }

  reset() {
    this.granted.clear();
  }
}
