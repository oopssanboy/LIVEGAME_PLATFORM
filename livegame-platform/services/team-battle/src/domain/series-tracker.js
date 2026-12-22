import fs from 'node:fs/promises';
import path from 'node:path';

export class SeriesTracker {
  constructor(filePath) {
    this.filePath = filePath;
    this.state = { blueWins: 0, redWins: 0, blueStreak: 0, redStreak: 0, matches: 0 };
  }

  async load() {
    try {
      const saved = JSON.parse(await fs.readFile(this.filePath, 'utf8'));
      this.state = { ...this.state, ...saved };
    } catch (error) {
      if (error.code !== 'ENOENT') throw error;
    }
  }

  async record(winner) {
    this.state.matches += 1;
    if (winner === 'blue') {
      this.state.blueWins += 1;
      this.state.blueStreak += 1;
      this.state.redStreak = 0;
    } else if (winner === 'red') {
      this.state.redWins += 1;
      this.state.redStreak += 1;
      this.state.blueStreak = 0;
    } else {
      this.state.blueStreak = 0;
      this.state.redStreak = 0;
    }
    await this.save();
    return this.snapshot();
  }

  snapshot() { return { ...this.state }; }

  async save() {
    await fs.mkdir(path.dirname(this.filePath), { recursive: true });
    const temporary = `${this.filePath}.tmp`;
    await fs.writeFile(temporary, JSON.stringify(this.state, null, 2));
    await fs.rename(temporary, this.filePath);
  }
}
