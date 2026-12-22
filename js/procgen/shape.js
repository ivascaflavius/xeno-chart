// The galaxy's shape. New charts are spiral galaxies: stars crowd the core and
// the arms, and thin out in the gaps between arms and past the rim. Charts
// saved before version 3 keep the old even scatter, so their maps never move.
import { rngFor } from './prng.js';
import { SYSTEM_DENSITY } from '../data/constants.js';

export const GALAXY_RADIUS_CELLS = 58;
const flat = new Set();
const resetters = [];
const shapes = new Map();

/** Caches keyed by seed register here, so switching a seed's model clears them. */
export function onShapeChange(fn) { resetters.push(fn); }

export function setGalaxyModel(seedInt, model) {
  const before = flat.has(seedInt);
  if (model === 'flat') flat.add(seedInt); else flat.delete(seedInt);
  if (before !== flat.has(seedInt)) {
    shapes.clear();
    for (const fn of resetters) fn();
  }
}

export const isSpiral = (seedInt) => !flat.has(seedInt);

export function galaxyShape(seedInt) {
  if (shapes.has(seedInt)) return shapes.get(seedInt);
  const rng = rngFor(seedInt, 'shape');
  const shape = {
    arms: rng.int(2, 4),
    tanPitch: 0.22 + rng.float() * 0.16,
    phase: rng.float() * Math.PI * 2,
    R: GALAXY_RADIUS_CELLS,
  };
  shapes.set(seedInt, shape);
  return shape;
}

/** Angle of arm `i` at radius r (cells), for a logarithmic spiral. */
export function armAngle(shape, i, r) {
  return shape.phase + (i * Math.PI * 2) / shape.arms + Math.log(Math.max(r, 2) / 6) / shape.tanPitch;
}

/** 0..1, how close a point (in cells) sits to the middle of an arm. */
export function armness(seedInt, gx, gy) {
  const s = galaxyShape(seedInt);
  const r = Math.hypot(gx, gy);
  const a = Math.atan2(gy, gx);
  let best = Math.PI;
  for (let i = 0; i < s.arms; i++) {
    let d = (a - armAngle(s, i, r)) % (Math.PI * 2);
    if (d < -Math.PI) d += Math.PI * 2;
    if (d > Math.PI) d -= Math.PI * 2;
    best = Math.min(best, Math.abs(d));
  }
  const width = 3.2 + r * 0.075; // arms widen toward the rim
  return Math.exp(-(((best * r) / width) ** 2));
}

export const coreFactor = (gx, gy) => Math.exp(-((Math.hypot(gx, gy) / 8) ** 2));

/** Chance a cell holds a system. */
export function densityAt(seedInt, gx, gy) {
  if (flat.has(seedInt)) return SYSTEM_DENSITY;
  const { R } = galaxyShape(seedInt);
  const r = Math.hypot(gx, gy);
  const disc = 1 - Math.min(1, Math.max(0, (r - R * 0.82) / (R * 0.28)));
  const d = 0.15 * disc + 0.6 * armness(seedInt, gx, gy) * disc + 0.55 * coreFactor(gx, gy);
  return Math.min(0.82, Math.max(0.012, d));
}

/** Where a run starts: the old offset for flat charts, partway out along an arm for spiral ones. */
export function startCell(seedInt) {
  if (flat.has(seedInt)) {
    const rng = rngFor(seedInt, 'startCell');
    return { gx: rng.int(-3, 3), gy: rng.int(-3, 3) };
  }
  const s = galaxyShape(seedInt);
  const rng = rngFor(seedInt, 'startArm');
  const r = s.R * (0.5 + rng.float() * 0.1);
  const a = armAngle(s, rng.int(0, s.arms - 1), r);
  return { gx: Math.round(Math.cos(a) * r), gy: Math.round(Math.sin(a) * r) };
}
