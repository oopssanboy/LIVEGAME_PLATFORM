/**
 * Server-authoritative unit balance. All roles are configured here so the
 * simulator, spawn system and combat engine use one source of truth.
 */
export const UNIT_CONFIG = Object.freeze({
  basic: {
    label: 'Tân binh', role: 'frontline', shape: 'circle',
    hp: 100, damage: 18, speed: 120, range: 58,
    attackIntervalMs: 1000, size: 16, color: '#E5E7EB', dodgeChance: 0.12, dodgeCooldownMs: 2100,
  },
  archer: {
    label: 'Cung thủ', role: 'ranged', shape: 'triangle',
    hp: 72, damage: 24, speed: 90, range: 280,
    attackIntervalMs: 1400, size: 18, color: '#FDE68A', projectile: 'arrow', dodgeChance: 0.32, dodgeCooldownMs: 1750, preferredRangeRatio: 0.82,
  },
  tank: {
    label: 'Đỡ đòn', role: 'heavy', shape: 'square',
    hp: 320, damage: 38, speed: 58, range: 68,
    attackIntervalMs: 1800, damageTakenMultiplier: 0.5,
    size: 22, color: '#C4B5FD', cleaveRadius: 0, dodgeChance: 0.08, dodgeCooldownMs: 2600,
  },
  knight: {
    label: 'Hiệp sĩ', role: 'bruiser', shape: 'shield',
    hp: 210, damage: 32, speed: 88, range: 74,
    attackIntervalMs: 1350, damageTakenMultiplier: 0.82,
    size: 21, color: '#E9C36A', cleaveRadius: 112, cleaveDamageMultiplier: 0.48, dodgeChance: 0.18, dodgeCooldownMs: 2100,
  },
  mage: {
    label: 'Pháp sư', role: 'caster', shape: 'star',
    hp: 78, damage: 46, speed: 64, range: 260,
    attackIntervalMs: 2200, size: 19, color: '#B98BFF',
    projectile: 'arcane', splashRadius: 142, splashDamageMultiplier: 0.48, dodgeChance: 0.24, dodgeCooldownMs: 2000, preferredRangeRatio: 0.84,
  },
  assassin: {
    label: 'Sát thủ', role: 'assassin', shape: 'dagger',
    hp: 88, damage: 35, speed: 158, range: 54,
    attackIntervalMs: 820, size: 17, color: '#A9B5D8',
    specialEvery: 4, specialDamageMultiplier: 1.85, dashDistance: 22, dodgeChance: 0.48, dodgeCooldownMs: 1450,
  },
  berserker: {
    label: 'Cuồng chiến', role: 'berserker', shape: 'axe',
    hp: 190, damage: 31, speed: 94, range: 72,
    attackIntervalMs: 1120, size: 22, color: '#F18A5C',
    rageThreshold: 0.55, rageDamageMultiplier: 1.65, rageSpeedMultiplier: 1.18, dodgeChance: 0.18, dodgeCooldownMs: 2100,
  },
  paladin: {
    label: 'Thánh kỵ', role: 'support', shape: 'cross-shield',
    hp: 250, damage: 24, speed: 76, range: 72,
    attackIntervalMs: 1450, damageTakenMultiplier: 0.78,
    size: 22, color: '#F2D98A', healRadius: 168, healAmount: 28, healIntervalMs: 2400, dodgeChance: 0.2, dodgeCooldownMs: 1900,
  },
  warlock: {
    label: 'Hắc pháp', role: 'chain-caster', shape: 'void-orb',
    hp: 96, damage: 34, speed: 72, range: 245,
    attackIntervalMs: 1900, size: 20, color: '#B76CEB', projectile: 'void',
    chainRange: 178, chainTargets: 3, chainDamageMultiplier: 0.62, dodgeChance: 0.24, dodgeCooldownMs: 1900, preferredRangeRatio: 0.86,
  },
  druid: {
    label: 'Druid', role: 'nature-support', shape: 'leaf-staff',
    hp: 152, damage: 25, speed: 78, range: 190,
    attackIntervalMs: 1650, size: 21, color: '#82C889', projectile: 'thorn',
    splashRadius: 86, splashDamageMultiplier: 0.32, healRadius: 190, healAmount: 22, healIntervalMs: 2500, dodgeChance: 0.22, dodgeCooldownMs: 1900, preferredRangeRatio: 0.8,
  },
  necromancer: {
    label: 'Tử linh', role: 'soul-drain', shape: 'soul-staff',
    hp: 118, damage: 39, speed: 68, range: 238,
    attackIntervalMs: 1850, size: 21, color: '#A98CEB', projectile: 'soul', lifesteal: 0.34, dodgeChance: 0.22, dodgeCooldownMs: 2000, preferredRangeRatio: 0.84,
  },
  elementalist: {
    label: 'Nguyên tố', role: 'fire-caster', shape: 'flame-orb',
    hp: 108, damage: 36, speed: 66, range: 252,
    attackIntervalMs: 1950, size: 20, color: '#FF9B5E', projectile: 'fire',
    splashRadius: 126, splashDamageMultiplier: 0.50, burnDurationMs: 1800, burnDamagePerSecond: 9, dodgeChance: 0.18, dodgeCooldownMs: 2100, preferredRangeRatio: 0.84,
  },
  monk: {
    label: 'Tu sĩ', role: 'battle-medic', shape: 'sun-staff',
    hp: 178, damage: 27, speed: 82, range: 176,
    attackIntervalMs: 1500, size: 21, color: '#E9D49B', projectile: 'spirit',
    healRadius: 205, healAmount: 32, healIntervalMs: 2100, dodgeChance: 0.28, dodgeCooldownMs: 1750, preferredRangeRatio: 0.82,
  },
  cryomancer: {
    label: 'Băng pháp', role: 'ice-controller', shape: 'ice-crystal',
    hp: 92, damage: 34, speed: 70, range: 250,
    attackIntervalMs: 1900, size: 20, color: '#8DEBFF', projectile: 'ice',
    splashRadius: 96, splashDamageMultiplier: 0.38,
    slowDurationMs: 1900, slowMultiplier: 0.48, dodgeChance: 0.3, dodgeCooldownMs: 1700, preferredRangeRatio: 0.85,
  },
  engineer: {
    label: 'Kỹ sư', role: 'siege-artificer', shape: 'gear-cannon',
    hp: 142, damage: 42, speed: 62, range: 224,
    attackIntervalMs: 2200, size: 22, color: '#E6B86D', projectile: 'bomb',
    splashRadius: 118, splashDamageMultiplier: 0.58, dodgeChance: 0.14, dodgeCooldownMs: 2250, preferredRangeRatio: 0.86,
  },
});

export const UNIT_TYPES = Object.freeze(Object.keys(UNIT_CONFIG));
