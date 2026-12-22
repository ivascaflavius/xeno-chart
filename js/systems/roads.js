// The old roads. Each Origin, once found, has a way through to the
// neighbourhood of every other. A road comes out a few jumps short, so there
// is still a search at the far end.
import {
  getSystem, getSystemsInRadius, distanceLy,
} from '../procgen/galaxy.js';
import { originIdFor } from '../procgen/origins.js';
import { rngFor } from '../procgen/prng.js';
import { LIFE_FAMILIES } from '../data/constants.js';
import { hasPerk } from './perks.js';

const NEAR = 34;
const FAR = 52;
const cache = new Map();

/** Where the road to a family's Origin comes out. The same for everyone on this chart. */
export function roadExit(baseSeedInt, family) {
  const key = `${baseSeedInt}|${family}`;
  if (cache.has(key)) return cache.get(key);
  if (cache.size > 200) cache.clear();
  const origin = getSystem(baseSeedInt, originIdFor(baseSeedInt, family));
  const ring = (lo, hi) => getSystemsInRadius(baseSeedInt, origin.pos, hi)
    .filter((s) => distanceLy(s.pos, origin.pos) >= lo).map((s) => getSystem(baseSeedInt, s.id)).filter((s) => !s.originFamily);
  // Somewhere safe with something to drill, so nobody is dropped into a hole.
  const kind = (s) => s.star.stable && !s.hazard && s.planets.some((p) => 'ore' in p.minerals) && getSystemsInRadius(baseSeedInt, s.pos, 14).length >= 4;
  const list = ring(NEAR, FAR);
  const pool = [list.filter(kind), ring(20, 80).filter(kind), list, ring(6, 120)].find((l) => l.length) || [];
  const id = pool.length ? rngFor(baseSeedInt, 'road', family).pick(pool).id : null;
  cache.set(key, id);
  return id;
}

/** The roads open from a system: [{ family, exitId }], for each Origin still to find. */
export function roadsFrom(save, baseSeedInt, sys) {
  if (!sys.originFamily || !hasPerk(save, sys.originFamily)) return [];
  return LIFE_FAMILIES.filter((f) => !hasPerk(save, f.key)).map((f) => ({ family: f.key, exitId: roadExit(baseSeedInt, f.key) })).filter((r) => r.exitId);
}
