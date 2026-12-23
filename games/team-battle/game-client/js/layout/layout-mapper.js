export class LayoutMapper {
  constructor(dimensions, layout) {
    this.width = dimensions.width;
    this.height = dimensions.height;
    this.layout = layout;
    this.portrait = layout === 'portrait';
    this.basePoints = this.portrait
      ? { blue: { x: this.width / 2, y: 740 }, red: { x: this.width / 2, y: 1160 } }
      : { blue: { x: 180, y: this.height / 2 }, red: { x: 1740, y: this.height / 2 } };
  }

  worldToScreen(unit, output = { x: 0, y: 0 }) {
    if (this.portrait) {
      // Keep all troop movement inside the tall arena, clear of both HUD bands.
      output.y = 720 + (unit.x / 1600) * 420;
      output.x = this.width / 2 + unit.lane * 220;
      return output;
    }
    output.x = 280 + (unit.x / 1600) * 1360;
    output.y = this.height / 2 + unit.lane * 190;
    return output;
  }

  getBases() {
    return this.basePoints;
  }

  getArenaBounds() {
    return this.portrait
      ? { x: 65, y: 550, width: 950, height: 690 }
      : { x: 210, y: 185, width: 1500, height: 590 };
  }
}
