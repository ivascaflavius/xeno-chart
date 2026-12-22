import { rngFor } from './prng.js';
import {
  PLANET_CLASSES, MOON_COUNT_RANGES, BINARY_PLANET_CHANCE, LIFE_FAMILIES, BIOCHEMISTRY_TYPES,
} from '../data/constants.js';
import { rollLife } from './life.js';
import { zoneForIndex, habitableIndexRange } from './habitability.js';

const MINERAL_ROLL_RANGES = {
  ore: [20, 60],
  ice: [20, 50],
  water: [16, 44],
};

function generateOnePlanet(baseSeedInt, systemId, index, count, star, forceMineralBearing) {
  const rng = rngFor(baseSeedInt, systemId, 'planet', index);

  // A planet's class is restricted to whatever's eligible for its actual
  // orbital zone (§6/§7 polish round 6) — molten/rocky/hot-Jupiter inward,
  // water-bearing worlds in the temperate band, ice/ice-giants out in the
  // cold — rather than picking from the whole class list regardless of
  // where in the system it landed.
  const zone = zoneForIndex(index, count, star.class);
  let eligible = PLANET_CLASSES.filter((c) => c.zones.includes(zone));
  if (forceMineralBearing) {
    eligible = eligible.filter((c) => c.minerals.length > 0);
  }
  const cls = rng.weightedPick(eligible);

  const minerals = {};
  for (const mineral of cls.minerals) {
    if (mineral === 'hydrogen') continue; // rolled below on its own stream
    const [lo, hi] = MINERAL_ROLL_RANGES[mineral];
    minerals[mineral] = rng.int(lo, hi);
  }

  if (cls.minerals.includes('hydrogen')) {
    minerals.hydrogen = rngFor(baseSeedInt, systemId, 'planet', index, 'hydrogen').int(12, 30);
  }

  const planetId = `${systemId}:p${index}`;
  const sizeRoll = rng.float();

  // A gas giant that landed in the inner zone reads as a "hot Jupiter" (§7
  // polish) — migrated in close, too hot/tidally battered to keep a ring
  // system, so it always renders without one (see portraits.js).
  const hotJupiter = cls.key === 'gas-giant' && zone === 'inner';

  // A binary planet (§7 polish) — a second body sharing this same orbital
  // slot, mutually orbiting a barycenter between them rather than the star
  // directly. Purely cosmetic: no separate minerals/harvesting. Kept simple
  // on purpose — restricted to dwarf/rocky pairs only (the two small, plain
  // solid-body classes) rather than any zone-eligible class, sized within a
  // tight 80-120% ratio of the primary rather than a looser nudge, and
  // always moonless (a moon system around one half of an already-orbiting
  // pair would need its own barycenter-relative geometry to look right,
  // which isn't worth the complexity for a cosmetic-only feature).
  const binaryRng = rngFor(baseSeedInt, systemId, 'planet', index, 'binary');
  const canBeBinary = cls.key === 'dwarf' || cls.key === 'rocky';
  let binaryCompanion = null;
  if (canBeBinary && binaryRng.chance(BINARY_PLANET_CHANCE)) {
    const compEligible = eligible.filter((c) => c.key === 'dwarf' || c.key === 'rocky');
    const compCls = binaryRng.weightedPick(compEligible);
    const sizeRatio = 0.8 + binaryRng.float() * 0.4;
    const companionSizeRoll = Math.max(0, Math.min(1, sizeRoll * sizeRatio));
    binaryCompanion = {
      class: compCls.key, label: compCls.label, color: compCls.color, sizeRoll: companionSizeRoll,
    };
  }

  const moonRng = rngFor(baseSeedInt, systemId, 'planet', index, 'moons');
  const [moonLo, moonHi] = MOON_COUNT_RANGES[cls.key] || [0, 1];
  const moonCount = binaryCompanion ? 0 : moonRng.int(moonLo, moonHi);

  const planet = {
    id: planetId,
    index,
    class: cls.key,
    label: cls.label,
    color: cls.color,
    minerals,
    sizeRoll,
    moonCount,
    hotJupiter,
    binaryCompanion,
  };

  planet.life = rollLife(baseSeedInt, planetId, star, cls, zone === 'habitable');
  return planet;
}

/**
 * Generate every planet in a system. Pure function of (baseSeedInt, systemId).
 * `isStartSystem` guarantees at least one mineral-bearing planet (§2a).
 */
export function generatePlanets(...args) {
  const [baseSeedInt, systemId, star] = args;
  return setTemperatures(rollPlanets(...args), baseSeedInt, systemId, star);
}

// The coolest a scorched class can be and the warmest a frozen one can be, in kelvin.
const AT_LEAST = { molten: 900, iron: 420 };
const AT_MOST = {
  ice: 190, 'ice-giant': 110, dwarf: 120, 'gas-giant': 180, barren: 230,
};

/**
 * Surface temperature follows distance from the star: the temperate band sits
 * near Earth's, every step inward is hotter and every step outward colder.
 */
function setTemperatures(planets, baseSeedInt, systemId, star) {
  if (!planets.length) return planets;
  const { lo, hi } = habitableIndexRange(planets.length, star.class);
  const roll = planets.map((_, i) => rngFor(baseSeedInt, systemId, 'planet', i, 'temp').float());
  for (let i = lo; i <= hi; i++) planets[i].tempK = 304 - (i - lo) * 34 - roll[i] * 28;
  for (let i = lo - 1; i >= 0; i--) {
    const least = planets[i].hotJupiter ? 950 : AT_LEAST[planets[i].class] || 0;
    planets[i].tempK = Math.min(2800, Math.max(least * (1 + roll[i] * 0.2), planets[i + 1].tempK * (planets[i].class === 'super-earth' ? 1.08 + roll[i] * 0.14 : 1.22 + roll[i] * 0.4)));
  }
  for (let i = hi + 1; i < planets.length; i++) {
    planets[i].tempK = Math.max(22, Math.min((AT_MOST[planets[i].class] || 260) * (1 - roll[i] * 0.2), planets[i - 1].tempK * (0.82 - roll[i] * 0.2)));
  }
  return planets;
}

function rollPlanets(baseSeedInt, systemId, star, isStartSystem, originFamily = null) {
  if (originFamily) return generateOriginPlanets(baseSeedInt, systemId, star, originFamily);

  // A rogue planet occupies the "star" slot itself — it has no companion
  // star to hold planets in orbit around it, so it never has any of its own.
  if (star.class === 'ROGUE') return [];

  const countRng = rngFor(baseSeedInt, systemId, 'planetCount');
  let count = countRng.int(0, 6);
  if (isStartSystem && count < 1) count = countRng.int(1, 3);

  const planets = [];
  for (let i = 0; i < count; i++) {
    planets.push(generateOnePlanet(baseSeedInt, systemId, i, count, star, false));
  }

  if (isStartSystem && !planets.some((p) => Object.keys(p.minerals).length > 0)) {
    planets[0] = generateOnePlanet(baseSeedInt, systemId, 0, count, star, true);
  }

  // The first system always carries a sample, so the first bearing toward
  // the Origin comes within the opening minutes.
  if (isStartSystem && !planets.some((p) => p.life)) {
    const host = planets.find((p) => 'water' in p.minerals || 'ice' in p.minerals) || planets[0];
    const cls = PLANET_CLASSES.find((c) => c.key === host.class);
    host.life = rollLife(baseSeedInt, host.id, star, cls, true, true);
  }

  return planets;
}

const ORIGIN_LABEL = {
  carbon: 'The Origin', silicon: 'The silicon cradle', mirror: 'The mirror cradle', polymer: 'The polymer cradle',
};

/** An Origin system: three worlds, the living one in the middle. */
function generateOriginPlanets(baseSeedInt, systemId, star, familyKey) {
  const family = LIFE_FAMILIES.find((f) => f.key === familyKey);
  const planets = [0, 1, 2].map((i) => generateOnePlanet(baseSeedInt, systemId, i, 3, star, true));
  const cls = PLANET_CLASSES.find((c) => c.key === family.world);
  const chem = BIOCHEMISTRY_TYPES.find((b) => b.key === family.chem);
  const id = planets[1].id;
  const minerals = {};
  for (const m of cls.minerals) minerals[m] = 40;
  minerals[family.key === 'carbon' ? 'ore' : 'hydrogen'] = 40;
  planets[1] = {
    id,
    index: 1,
    class: cls.key,
    label: ORIGIN_LABEL[familyKey],
    color: cls.color,
    minerals,
    sizeRoll: 0.85,
    moonCount: 2,
    hotJupiter: false,
    binaryCompanion: null,
    isOriginWorld: true,
    originFamily: familyKey,
    life: {
      ...rollLife(baseSeedInt, id, star, cls, true, true),
      biochemistry: chem.key,
      biochemistryLabel: chem.label,
      stage: 'complex',
      stageLabel: 'Progenitor',
      speciesName: family.first,
      isOrigin: true,
      originFamily: familyKey,
    },
  };
  return planets;
}
