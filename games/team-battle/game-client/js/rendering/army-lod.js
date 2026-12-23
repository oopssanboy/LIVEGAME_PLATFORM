const ROLE_PRIORITY = new Set(['mage', 'archer', 'knight', 'tank', 'assassin', 'paladin']);

function itemPriority(item) {
  const unit = item.unit;
  return (item.attack ? 80 : 0)
    + (item.hit ? 55 : 0)
    + (unit.source === 'gift' ? 24 : 0)
    + (ROLE_PRIORITY.has(unit.unitType) ? 8 : 0)
    + (1 - unit.hp / Math.max(1, unit.maxHp)) * 10;
}

/**
 * Groups crowded armies into compact markers while keeping active/gift units
 * fully rendered. The caller passes screen-space positions so this module is
 * renderer-independent and can be tested without a browser canvas.
 */
export function groupArmyForDisplay(prepared, layout = 'portrait', threshold = 60) {
  if (prepared.length <= threshold) return { detailed: prepared, clusters: [], total: prepared.length };

  const cellSize = layout === 'portrait' ? 82 : 96;
  const groups = new Map();
  for (const item of prepared) {
    const cellX = Math.floor(item.point.x / cellSize);
    const cellY = Math.floor(item.point.y / cellSize);
    const key = `${item.unit.team}:${cellX}:${cellY}`;
    let group = groups.get(key);
    if (!group) { group = []; groups.set(key, group); }
    group.push(item);
  }

  const detailed = [];
  const clusters = [];
  for (const group of groups.values()) {
    if (group.length < 3) {
      detailed.push(...group);
      continue;
    }

    group.sort((a, b) => itemPriority(b) - itemPriority(a));
    detailed.push(group[0], group[1]);

    let x = 0; let y = 0;
    const types = new Map();
    for (let index = 2; index < group.length; index += 1) {
      const item = group[index];
      x += item.point.x;
      y += item.point.y;
      types.set(item.unit.unitType, (types.get(item.unit.unitType) ?? 0) + 1);
    }
    const count = group.length - 2;
    const dominantTypes = [...types.entries()].sort((a, b) => b[1] - a[1]).map(([type]) => type);
    clusters.push({
      x: x / count + (group[0].unit.team === 'blue' ? -30 : 30),
      y: y / count - 14,
      count,
      team: group[0].unit.team,
      types: dominantTypes,
    });
  }

  return { detailed, clusters, total: prepared.length };
}
