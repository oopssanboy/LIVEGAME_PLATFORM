import fs from 'node:fs/promises';
import path from 'node:path';

export class Blocklist {
  constructor(filePath) {
    this.filePath = filePath;
    this.ids = new Set();
  }

  async load() {
    try {
      const parsed = JSON.parse(await fs.readFile(this.filePath, 'utf8'));
      this.ids = new Set(Array.isArray(parsed) ? parsed.map(String) : []);
    } catch (error) {
      if (error.code !== 'ENOENT') throw error;
    }
  }

  has(viewerId) { return this.ids.has(String(viewerId)); }

  async add(viewerId) {
    this.ids.add(String(viewerId));
    await this.save();
  }

  async remove(viewerId) {
    this.ids.delete(String(viewerId));
    await this.save();
  }

  async save() {
    await fs.mkdir(path.dirname(this.filePath), { recursive: true });
    const temporary = `${this.filePath}.tmp`;
    await fs.writeFile(temporary, JSON.stringify([...this.ids], null, 2));
    await fs.rename(temporary, this.filePath);
  }
}
