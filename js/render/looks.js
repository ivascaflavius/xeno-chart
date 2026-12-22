// Turns generated stars and planets into shader settings. Pure functions of
// the object, with small seeded shifts so no two worlds of a class match.
import { deriveSeedInt, Rng } from '../procgen/prng.js';
import { starStats, planetStats } from '../procgen/stats.js';

export function hexToRgb(hex) {
  const n = parseInt(hex.slice(1), 16);
  return [(n >> 16 & 255) / 255, (n >> 8 & 255) / 255, (n & 255) / 255];
}
// Colors are picked by eye in sRGB and lit in it too, so no gamma step here.
const h = hexToRgb;

// a: main color, b: second, c: accent. atm: halo strength.
const CLASS_LOOK = {
  rocky: { kind: 0, pal: [['#c49a72', '#6b4a3a', '#e6c9a0'], ['#b5785a', '#5b3230', '#d9a679'], ['#9c9a86', '#4c4d4a', '#c9c3a4']], atm: 0.18, atmCol: '#e0b48c' },
  barren: { kind: 0, pal: [['#9a9aa6', '#45475a', '#c4c2c8'], ['#8d8478', '#3f3a3c', '#b6a894']], atm: 0, atmCol: '#8890a8' },
  iron: { kind: 0, pal: [['#7d7c8c', '#2c2a38', '#b0623e'], ['#6b6470', '#2a2230', '#c98450']], atm: 0, atmCol: '#8890a8' },
  dwarf: { kind: 0, pal: [['#c9b6a6', '#6f5a5c', '#e9dccf'], ['#a5a9ba', '#565b74', '#dfe4ee']], atm: 0, atmCol: '#8890a8' },
  molten: { kind: 1, pal: [['#4a2a26', '#170c10', '#ff7a2c'], ['#3d2a32', '#120a14', '#ff5a2c']], atm: 0.5, atmCol: '#ff6a30' },
  ocean: { kind: 2, sea: 0.62, cloud: 0.4, pal: [['#1f6fb8', '#3c8f7a', '#c9b98c'], ['#157f9c', '#4c7d5a', '#d8c79a'], ['#3a55b8', '#5a7f8c', '#c7c2b0']], atm: 0.85, atmCol: '#6cb8ff' },
  'earth-like': { kind: 2, sea: 0.5, cloud: 0.36, pal: [['#2468b4', '#3f8a48', '#a88a58'], ['#1c78a8', '#6c8a34', '#b88f56'], ['#2a5cae', '#a0683a', '#d0b070']], atm: 0.85, atmCol: '#7cc0ff' },
  'super-earth': { kind: 2, sea: 0.42, cloud: 0.3, pal: [['#2b7f86', '#5e8f3e', '#caa25c'], ['#3b5f94', '#8a4f6e', '#d49a7a'], ['#1f8a74', '#8c8a3a', '#d9c078']], atm: 0.7, atmCol: '#9be0c8' },
  'gas-giant': { kind: 3, pal: [['#e8c48c', '#a8683e', '#fff0d2'], ['#d9a0a0', '#7c4a68', '#ffe0d0'], ['#b7c4a0', '#5c7a68', '#f2f0cc'], ['#c8a8dc', '#5e4a94', '#f4e4ff']], atm: 0.45, atmCol: '#ffd8a0' },
  'ice-giant': { kind: 3, bands: 1.3, pal: [['#7cc4e4', '#3a76b4', '#d8f4ff'], ['#6fd4cc', '#2f7f98', '#dcfff4'], ['#8aa0f0', '#4450b0', '#dce4ff']], atm: 0.7, atmCol: '#8cd8ff' },
  ice: { kind: 4, pal: [['#e4f2fb', '#88acd0', '#4a78b0'], ['#e9e6f4', '#9a94c4', '#b05c68'], ['#d8f4ee', '#7cb4b4', '#3f7f94']], atm: 0.35, atmCol: '#b8e4ff' },
};
const HOT_JUPITER = [['#ff9a5c', '#8a2c28', '#ffe0a8'], ['#e86a7c', '#5a1c44', '#ffc49a']];

const FAMILY_GLOW = {
  carbon: '#6ff0c0', silicon: '#8fc4ff', mirror: '#ff8ce4', polymer: '#e8c35a',
};

const cache = new Map();
function memo(key, build) {
  if (!cache.has(key)) {
    if (cache.size > 800) cache.clear();
    cache.set(key, build());
  }
  return cache.get(key);
}

export function planetLook(planet, seed = 0) {
  return memo(`p${seed}:${planet.id}:${planet.class}`, () => {
    const rng = new Rng(deriveSeedInt(seed, planet.id, 'look'));
    const def = CLASS_LOOK[planet.class] || CLASS_LOOK.rocky;
    const pal = rng.pick(planet.hotJupiter ? HOT_JUPITER : def.pal).map(h);
    const ringChance = { 'gas-giant': 0.55, 'ice-giant': 0.35, 'super-earth': 0.08, ice: 0.06 }[planet.class] || 0;
    const inhabited = planet.life?.stage === 'intelligent' && planet.life.techTier !== 'pre-industrial';
    let city = inhabited ? 1 : 0;
    if (planet.isOriginWorld) city = 2;
    const glow = h(planet.isOriginWorld ? (FAMILY_GLOW[planet.originFamily] || '#59ffbf') : '#59ffbf');
    return {
      uKind: def.kind,
      uSeed: rng.float() * 40,
      uA: pal[0],
      uB: pal[1],
      uC: pal[2],
      uSea: (def.sea || 0) + (rng.float() - 0.5) * 0.08,
      uCloud: def.cloud ? def.cloud + (rng.float() - 0.5) * 0.2 : 0,
      uAtm: planet.hotJupiter ? 0.9 : def.atm,
      uGlow: glow,
      uAtmCol: h(planet.isOriginWorld ? (FAMILY_GLOW[planet.originFamily] || '#7dffd0') : planet.hotJupiter ? '#ff8a50' : def.atmCol),
      uGrain: def.bands || 1.8 + rng.float() * 1.6,
      uTilt: (rng.float() - 0.5) * 0.9,
      uRing: !planet.hotJupiter && rng.chance(ringChance) ? 1 : 0,
      uCity: city,
    };
  });
}

const STAR_COLORS = {
  O: ['#c4d6ff', '#4a70ff'], B: ['#d2deff', '#6488ff'], A: ['#eef2ff', '#8ca8ff'], F: ['#fff6e4', '#ffd68a'],
  G: ['#ffe9a4', '#ff9c3a'], K: ['#ffc684', '#f0641e'], M: ['#ff9a6c', '#d42a20'], RG: ['#ff9066', '#b81c18'],
  BG: ['#b4ccff', '#2c50ff'], WD: ['#dfe9ff', '#7c9cff'], NS: ['#c9dcff', '#5c8cff'], MAG: ['#ff8ce4', '#c43cff'],
  SNR: ['#c89cff', '#ff6c9c'], BH: ['#ffb45c', '#ff6a20'], ROGUE: ['#5a6484', '#262c44'],
};

export function starLook(cls, massRoll = 0.5, id = '') {
  return memo(`s:${cls}:${id}`, () => {
    const [a, b] = (STAR_COLORS[cls] || STAR_COLORS.G).map(h);
    let kind = 0;
    if (cls === 'BH') kind = 1;
    else if (['WD', 'NS', 'MAG'].includes(cls)) kind = 2;
    else if (cls === 'SNR') kind = 3;
    return {
      uKind: kind, uA: a, uB: b, uSeed: (deriveSeedInt(1, id, cls) % 1000) / 25, uHeat: cls === 'NS' ? 1 : cls === 'MAG' ? 2 : 0, uExtent: kind === 0 ? 3.4 : 5,
    };
  });
}

/** Marker/label color for a star on the chart. */
export const starCss = (cls) => (STAR_COLORS[cls] || STAR_COLORS.G)[cls === 'BH' ? 1 : 0];

// Sizes follow the real radii, softened so a system still fits on screen:
// a gas giant is about 3 times Earth's width instead of 11, and a sun-like
// star about 3.5 times Earth's. Remnants get a fixed small size, since their
// glow is what you actually see.
const COMPACT = {
  WD: 0.5, NS: 0.4, MAG: 0.4, BH: 0.95, SNR: 0.75,
};

/** Star radius in system units. */
export function starRadius(star) {
  if (star.class === 'ROGUE') return 1.2;
  if (COMPACT[star.class]) return COMPACT[star.class];
  const r = star.class === 'BIN' ? 0.9 : starStats(star).radiusSolar;
  return Math.max(0.75, Math.min(4.6, 1.45 * r ** 0.42));
}

/** Planet radius in system units. */
export function planetRadius(planet) {
  const r = planetStats(planet).radiusEarth;
  return 0.42 * Math.max(0.1, r) ** 0.55;
}
