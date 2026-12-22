// Where each family of life began. Carbon life (DNA and RNA alike) shares
// one Origin, the one that wins the run. Silicon, mirror-image and polymer
// life each began somewhere else entirely.
import { rngFor } from './prng.js';
import {
  isSpiral, galaxyShape, densityAt, startCell, onShapeChange,
} from './shape.js';
import { LIFE_FAMILIES, ORIGIN_DISTANCE_CELLS } from '../data/constants.js';

const cache = new Map();
onShapeChange(() => cache.clear());

const cellId = (c) => `${c.gx},${c.gy}`;

/** Among a few candidate angles, the spot with the most stars around it. */
function bestOnRing(seedInt, centre, dist, rng, { minR = 6, maxR = Infinity } = {}) {
  const base = rng.float() * Math.PI * 2;
  let best = null;
  for (let k = 0; k < 24; k++) {
    const a = base + (k * Math.PI * 2) / 24;
    const c = { gx: Math.round(centre.gx + Math.cos(a) * dist), gy: Math.round(centre.gy + Math.sin(a) * dist) };
    const r = Math.hypot(c.gx, c.gy);
    if (isSpiral(seedInt) && (r < minR || r > maxR)) continue;
    // Prefer a route with stars along it, so the Origin isn't across an empty gap.
    let path = 0;
    for (let k2 = 1; k2 <= 12; k2++) path += densityAt(seedInt, centre.gx + (c.gx - centre.gx) * (k2 / 12), centre.gy + (c.gy - centre.gy) * (k2 / 12));
    const score = path / 12 + densityAt(seedInt, c.gx, c.gy) * 0.3 + rng.float() * 0.04;
    if (!best || score > best.score) best = { ...c, score };
  }
  return best || { gx: Math.round(centre.gx + Math.cos(base) * dist), gy: Math.round(centre.gy + Math.sin(base) * dist) };
}

function compute(seedInt) {
  const start = startCell(seedInt);
  const out = {};
  const taken = new Set([cellId(start)]);
  const place = (family, c) => {
    while (taken.has(cellId(c))) c = { gx: c.gx + 1, gy: c.gy };
    taken.add(cellId(c));
    out[family] = c;
  };
  if (!isSpiral(seedInt)) {
    // The original chart: carbon exactly as before, the others further out.
    const rng = rngFor(seedInt, 'origin');
    const angle = rng.float() * Math.PI * 2;
    const dist = ORIGIN_DISTANCE_CELLS[0] + rng.float() * (ORIGIN_DISTANCE_CELLS[1] - ORIGIN_DISTANCE_CELLS[0]);
    place('carbon', { gx: start.gx + Math.round(Math.cos(angle) * dist), gy: start.gy + Math.round(Math.sin(angle) * dist) });
    for (const f of ['silicon', 'mirror', 'polymer']) {
      const r2 = rngFor(seedInt, 'origin', f);
      const a = r2.float() * Math.PI * 2;
      const d = 24 + r2.float() * 10;
      place(f, { gx: start.gx + Math.round(Math.cos(a) * d), gy: start.gy + Math.round(Math.sin(a) * d) });
    }
    return out;
  }
  const { R } = galaxyShape(seedInt);
  const rng = rngFor(seedInt, 'origins');
  const span = ORIGIN_DISTANCE_CELLS[0] + rng.float() * (ORIGIN_DISTANCE_CELLS[1] - ORIGIN_DISTANCE_CELLS[0]);
  place('carbon', bestOnRing(seedInt, start, span, rng, { maxR: R * 0.85 }));
  // Silicon life likes it hot and crowded: near the core.
  const ca = rng.float() * Math.PI * 2;
  const cr = 4 + rng.float() * 3;
  place('silicon', { gx: Math.round(Math.cos(ca) * cr), gy: Math.round(Math.sin(ca) * cr) });
  place('mirror', bestOnRing(seedInt, start, 24 + rng.float() * 6, rng, { maxR: R * 0.85 }));
  // Polymer life began out at the cold rim, in the same quarter as the start.
  const sa = Math.atan2(start.gy, start.gx) + (rng.chance(0.5) ? 1 : -1) * (0.35 + rng.float() * 0.4);
  const pr = R * (0.86 + rng.float() * 0.07);
  place('polymer', { gx: Math.round(Math.cos(sa) * pr), gy: Math.round(Math.sin(sa) * pr) });
  return out;
}

function cells(seedInt) {
  if (!cache.has(seedInt)) cache.set(seedInt, compute(seedInt));
  return cache.get(seedInt);
}

export const originCell = (seedInt, family = 'carbon') => cells(seedInt)[family];
export const originIdFor = (seedInt, family = 'carbon') => cellId(originCell(seedInt, family));

/** The family whose Origin this system is, or null. */
export function originFamilyAt(seedInt, systemId) {
  const all = cells(seedInt);
  return LIFE_FAMILIES.find((f) => cellId(all[f.key]) === systemId)?.key || null;
}

export const familyOf = (biochemistry) => LIFE_FAMILIES.find((f) => f.chems.includes(biochemistry))?.key || 'carbon';
