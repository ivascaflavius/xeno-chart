import { getOriginSystemId, getSystem } from '../procgen/galaxy.js';
import { rngFor } from '../procgen/prng.js';
import { BEARINGS_TO_PINPOINT, BEARING_SPREAD_DEG } from '../data/constants.js';
import { hasUpgrade } from './upgrades.js';

// The Origin quest. Every species in a galaxy descends from one world. Each
// sample gives a bearing: a cone from where it was found that is guaranteed
// to contain the Origin. More advanced life has drifted less from the source,
// so its cone is narrower. Bearings are derived from lifeDiscoveries alone,
// which is why samples from older saves count too.

export function bearings(save, baseSeedInt) {
  const origin = getSystem(baseSeedInt, getOriginSystemId(baseSeedInt)).pos;
  const seen = new Set();
  const out = [];
  for (const [planetId, d] of Object.entries(save.lifeDiscoveries)) {
    if (seen.has(d.systemId)) continue; // two samples from one system share a vantage point
    const sys = getSystem(baseSeedInt, d.systemId);
    if (!sys || sys.isOrigin) continue;
    seen.add(d.systemId);
    const spreadDeg = (BEARING_SPREAD_DEG[d.stage] || 24) * (hasUpgrade(save, 'gene-compass') ? 0.5 : 1);
    const spread = (spreadDeg * Math.PI) / 180;
    const wobble = (rngFor(baseSeedInt, planetId, 'bearing').float() * 2 - 1) * 0.8;
    const trueAngle = Math.atan2(origin.y - sys.pos.y, origin.x - sys.pos.x);
    out.push({
      planetId, systemId: d.systemId, pos: sys.pos, angle: trueAngle + wobble * spread, spread, species: d.speciesName,
    });
  }
  return out;
}

export function originProgress(save, baseSeedInt) {
  const count = Math.min(BEARINGS_TO_PINPOINT, bearings(save, baseSeedInt).length);
  return {
    count, needed: BEARINGS_TO_PINPOINT, pinpointed: count >= BEARINGS_TO_PINPOINT, found: save.originFound,
  };
}

/** The Origin's system id once enough bearings cross, else null. */
export function knownOriginId(save, baseSeedInt) {
  return originProgress(save, baseSeedInt).pinpointed || save.originFound ? getOriginSystemId(baseSeedInt) : null;
}

export function score(save) {
  return save.stats.systemsVisited.length * 10
    + save.stats.lifeFound * 30
    + Object.values(save.scanQuality).filter((q) => q === 'clean').length * 5
    + (save.originFound ? 300 + Math.max(0, 300 - save.stats.jumpsMade * 5) : 0);
}
