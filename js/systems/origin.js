import { getSystem } from '../procgen/galaxy.js';
import { originIdFor, familyOf } from '../procgen/origins.js';
import { rngFor } from '../procgen/prng.js';
import {
  BEARING_SPREAD_DEG, LIFE_FAMILIES, TUNED_SPREAD, SIDE_ORIGIN_SCORE,
} from '../data/constants.js';
import { hasUpgrade } from './upgrades.js';

// Every family of life traces back to its own Origin. Each sample gives a
// bearing: a cone from where it was found that always contains its family's
// Origin. Advanced life drifted less, RNA life is closer to the first cells,
// and a hand-tuned scan reads the genome more sharply; each narrows the cone.
// Bearings come from lifeDiscoveries alone, so older saves count too.

export const familyDef = (key) => LIFE_FAMILIES.find((f) => f.key === key);

export function bearings(save, baseSeedInt) {
  const seen = new Set();
  const out = [];
  for (const [planetId, d] of Object.entries(save.lifeDiscoveries)) {
    const family = familyOf(d.biochemistry);
    if (seen.has(`${family}|${d.systemId}`)) continue; // one vantage point per family per system
    const sys = getSystem(baseSeedInt, d.systemId);
    if (!sys || sys.originFamily === family) continue;
    seen.add(`${family}|${d.systemId}`);
    const origin = getSystem(baseSeedInt, originIdFor(baseSeedInt, family)).pos;
    let deg = BEARING_SPREAD_DEG[d.stage] || 24;
    if (d.biochemistry === 'carbon-rna') deg *= 0.75;
    deg *= TUNED_SPREAD[save.handTuned?.[d.systemId]] || 1;
    if (hasUpgrade(save, 'gene-compass')) deg *= 0.5;
    const spread = (deg * Math.PI) / 180;
    const wobble = (rngFor(baseSeedInt, planetId, 'bearing').float() * 2 - 1) * 0.8;
    const trueAngle = Math.atan2(origin.y - sys.pos.y, origin.x - sys.pos.x);
    out.push({
      planetId, systemId: d.systemId, family, color: familyDef(family).color, pos: sys.pos, angle: trueAngle + wobble * spread, spread, species: d.speciesName,
    });
  }
  return out;
}

export const isFound = (save, family) => (family === 'carbon' ? save.originFound : !!save.originsFound?.[family]);

export function originProgress(save, baseSeedInt, family = 'carbon') {
  const def = familyDef(family);
  const count = Math.min(def.needed, bearings(save, baseSeedInt).filter((b) => b.family === family).length);
  return {
    family, count, needed: def.needed, pinpointed: count >= def.needed, found: isFound(save, family),
  };
}

export const allProgress = (save, baseSeedInt) => LIFE_FAMILIES.map((f) => originProgress(save, baseSeedInt, f.key));

/** The carbon Origin's system id once its bearings cross, else null. */
export function knownOriginId(save, baseSeedInt, family = 'carbon') {
  const q = originProgress(save, baseSeedInt, family);
  return q.pinpointed || q.found ? originIdFor(baseSeedInt, family) : null;
}

/** Every Origin the player has pinned down or reached. */
export const knownOrigins = (save, baseSeedInt) => LIFE_FAMILIES
  .map((f) => ({ family: f.key, color: f.color, label: f.short, id: knownOriginId(save, baseSeedInt, f.key) }))
  .filter((o) => o.id);

export function score(save) {
  const side = LIFE_FAMILIES.filter((f) => f.key !== 'carbon' && isFound(save, f.key)).length;
  return save.stats.systemsVisited.length * 10
    + save.stats.lifeFound * 30
    + Object.values(save.scanQuality).filter((q) => q === 'clean').length * 5
    + (save.stats.bestStreak || 0) * 10
    + side * SIDE_ORIGIN_SCORE
    + (save.originFound ? 300 + Math.max(0, 300 - save.stats.jumpsMade * 5) : 0);
}
