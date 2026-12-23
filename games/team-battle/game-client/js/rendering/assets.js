/**
 * High-resolution, transparent renders from free CC0 3D models hosted by Mint.
 * The match engine and Canvas renderer stay local and authoritative; only the
 * decorative model cut-outs are fetched by the Browser Source.
 *
 * If the image host is unavailable, the renderer draws complete local fallbacks.
 */
const MODEL_URLS = Object.freeze({
  basic: 'https://mint.gg/free-3d-models/low-poly-medieval-guard-transparent.webp',
  archer: 'https://mint.gg/free-3d-models/low-poly-archer-transparent.webp',
  tank: 'https://mint.gg/free-3d-models/low-poly-orc-transparent.webp',
  mage: 'https://mint.gg/free-3d-models/png/low-poly-wizard.png?v=2026-12-09',
  knight: 'https://mint.gg/free-3d-models/low-poly-medieval-guard-transparent.webp',
  assassin: 'https://mint.gg/free-3d-models/low-poly-archer-transparent.webp',
  berserker: 'https://mint.gg/free-3d-models/low-poly-orc-transparent.webp',
  paladin: 'https://mint.gg/free-3d-models/low-poly-medieval-guard-transparent.webp',
  warlock: 'https://mint.gg/free-3d-models/png/low-poly-wizard.png?v=2026-12-09',
  druid: 'https://mint.gg/free-3d-models/low-poly-medieval-guard-transparent.webp',
  necromancer: 'https://mint.gg/free-3d-models/png/low-poly-wizard.png?v=2026-12-09',
  elementalist: 'https://mint.gg/free-3d-models/png/low-poly-wizard.png?v=2026-12-09',
  monk: 'https://mint.gg/free-3d-models/low-poly-medieval-guard-transparent.webp',
  cryomancer: 'https://mint.gg/free-3d-models/png/low-poly-wizard.png?v=2026-12-09',
  engineer: 'https://mint.gg/free-3d-models/low-poly-medieval-guard-transparent.webp',
});
const CASTLE_URL = 'https://mint.gg/free-3d-models/medieval-castle-fortress-transparent.webp';

const imageCache = new Map();

function imageFor(url) {
  if (!imageCache.has(url)) {
    const image = new Image();
    image.decoding = 'async';
    image.loading = 'eager';
    image.src = url;
    imageCache.set(url, image);
  }
  return imageCache.get(url);
}

export const GAME_ASSETS = Object.freeze({
  unit(unitType) {
    return imageFor(MODEL_URLS[unitType] ?? MODEL_URLS.basic);
  },
  structure() {
    return imageFor(CASTLE_URL);
  },
  getLoadedCount() {
    return [...imageCache.values()].filter((image) => image.complete && image.naturalWidth > 0).length;
  },
  getFailedCount() {
    return [...imageCache.values()].filter((image) => image.complete && image.naturalWidth === 0).length;
  },
});
