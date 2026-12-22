import {
  getSystem, getStartSystemId, getSystemsInRadius, distanceLy,
} from '../procgen/galaxy.js';
import { originIdFor, familyOf } from '../procgen/origins.js';
import { rngFor } from '../procgen/prng.js';
import {
  BEARING_SPREAD_DEG, LIFE_FAMILIES, TUNED_SPREAD, SIDE_ORIGIN_SCORE, ALL_ORIGINS_SCORE, CRADLE_BEARING_DEG, GENOME_AGES, ORIGIN_PLANETS,
  ORIGIN_MAX_FROM_START_LY, PULSAR_FIX_SPREAD, HOME_GLOW_LY, FAR_SIGHT,
} from '../data/constants.js';
import { hasUpgrade } from './upgrades.js';
import { hasPerk } from './perks.js';
import { commissionScore } from './commissions.js';
import { twistScore } from './setup.js';

// Every family of life traces back to its own Origin. Each sample gives a
// bearing: a wedge from where it was found that always contains its family's
// Origin. Advanced life drifted less, RNA life is closer to the first cells,
// and a hand-tuned scan reads the genome more sharply; each narrows the wedge.
// How old a carbon genome is also bounds the distance, so the wedge has a near
// and a far edge.
//
// In Expedition mode the chart never simply hands over the carbon Origin. It
// shows which stars still fit, and the player narrows them down by sampling,
// surveying and visiting. Relaxed mode, and runs started under older rules,
// mark the Origin once three bearings are in.
//
// Bearings come from lifeDiscoveries alone, so older saves count too.

export const familyDef = (key) => LIFE_FAMILIES.find((f) => f.key === key);

/** True when this run leaves finding the carbon Origin to the player. */
export const deduces = (save) => save.rules >= 4 && save.difficulty === 'expedition';

/** How old a genome sampled this far from the carbon Origin reads. */
export const genomeAge = (ly) => GENOME_AGES.find((a) => ly < a.far) || GENOME_AGES[GENOME_AGES.length - 1];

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
    deg *= PULSAR_FIX_SPREAD ** (save.pulsarFixes || 0);
    const spread = (deg * Math.PI) / 180;
    const wobble = (rngFor(baseSeedInt, planetId, 'bearing').float() * 2 - 1) * 0.8;
    const trueAngle = Math.atan2(origin.y - sys.pos.y, origin.x - sys.pos.x);
    const age = family === 'carbon' && save.rules >= 4 ? genomeAge(distanceLy(sys.pos, origin)) : null;
    out.push({
      planetId,
      systemId: d.systemId,
      family,
      color: familyDef(family).color,
      pos: sys.pos,
      angle: trueAngle + wobble * spread,
      spread,
      species: d.speciesName,
      age,
      near: age ? age.near : 0,
      far: age ? age.far : 155,
    });
  }
  // An Origin, once found, points toward each of the others.
  for (const from of LIFE_FAMILIES.filter((f) => hasPerk(save, f.key))) {
    const pos = getSystem(baseSeedInt, originIdFor(baseSeedInt, from.key)).pos;
    for (const to of LIFE_FAMILIES.filter((f) => !hasPerk(save, f.key))) {
      const origin = getSystem(baseSeedInt, originIdFor(baseSeedInt, to.key)).pos;
      const spread = (CRADLE_BEARING_DEG * Math.PI) / 180;
      const wobble = (rngFor(baseSeedInt, from.key, to.key, 'cradle').float() * 2 - 1) * 0.8;
      out.push({
        planetId: `cradle:${from.key}:${to.key}`,
        systemId: originIdFor(baseSeedInt, from.key),
        family: to.key,
        color: to.color,
        pos,
        angle: Math.atan2(origin.y - pos.y, origin.x - pos.x) + wobble * spread,
        spread,
        species: from.first,
        age: null,
        near: 0,
        far: distanceLy(pos, origin) * 1.35,
      });
    }
  }
  return out;
}

export const isFound = (save, family) => (family === 'carbon' ? save.originFound : !!save.originsFound?.[family]);

const angleGap = (a, b) => Math.abs(Math.atan2(Math.sin(a - b), Math.cos(a - b)));

function insideWedge(b, pos) {
  const d = distanceLy(b.pos, pos);
  if (d < b.near - 1e-6 || (b.age && d > b.far + 1e-6)) return false;
  return angleGap(Math.atan2(pos.y - b.pos.y, pos.x - b.pos.x), b.angle) <= b.spread + 1e-9;
}

/** Whether the scanner ship has counted this star's planets from afar. A survey made with it says so (`far`). */
export const planetsCounted = (save, pos) => save.scanHistory.some((h) => h.far && distanceLy(h, pos) <= h.range * FAR_SIGHT);

/**
 * Whether a star could still be the carbon Origin given everything the player
 * knows, and if not, why not in plain words. Uses only what the chart has
 * already shown: a star's planets count once it is surveyed.
 */
export function fitOf(save, baseSeedInt, systemId, wedges = bearings(save, baseSeedInt).filter((b) => b.family === 'carbon')) {
  const sys = getSystem(baseSeedInt, systemId);
  const start = getSystem(baseSeedInt, getStartSystemId(baseSeedInt));
  const known = save.discoveries[systemId];
  if (distanceLy(sys.pos, start.pos) > ORIGIN_MAX_FROM_START_LY) return { fits: false, reason: 'Too far from where you set out.' };
  if (known && !sys.star.stable) return { fits: false, reason: 'No living star here.' };
  if ((known || planetsCounted(save, sys.pos)) && sys.planets.length !== ORIGIN_PLANETS) return { fits: false, reason: `Home had three worlds. This has ${sys.planets.length || 'none'}.` };
  if (known?.tier === 'close' && !sys.isOrigin) return { fits: false, reason: 'You scanned it. The first life is not here.' };
  const miss = wedges.find((b) => !insideWedge(b, sys.pos));
  if (miss) return { fits: false, reason: `Outside the wedge from ${miss.species}.` };
  return { fits: true, sure: !!known };
}

let memo = { key: '', list: [] };

/** Every star that could still be the carbon Origin: [{ id, pos, surveyed }]. */
export function candidates(save, baseSeedInt) {
  const wedges = bearings(save, baseSeedInt).filter((b) => b.family === 'carbon');
  if (!wedges.length) return [];
  let known = 0;
  let close = 0;
  for (const id in save.discoveries) { known += 1; if (save.discoveries[id].tier === 'close') close += 1; }
  const key = [baseSeedInt, save.createdAt, save.position.systemId, known, close, save.scanHistory.length, wedges.map((b) => `${b.planetId}${b.spread.toFixed(5)}`).join()].join('|');
  if (memo.key === key) return memo.list;
  const start = getSystem(baseSeedInt, getStartSystemId(baseSeedInt));
  const list = getSystemsInRadius(baseSeedInt, start.pos, ORIGIN_MAX_FROM_START_LY)
    .filter((s) => wedges.every((b) => insideWedge(b, s.pos)) && fitOf(save, baseSeedInt, s.id, wedges).fits)
    .map((s) => ({ id: s.id, pos: s.pos, surveyed: !!save.discoveries[s.id] }));
  memo = { key, list };
  return list;
}

export function originProgress(save, baseSeedInt, family = 'carbon') {
  const def = familyDef(family);
  const all = bearings(save, baseSeedInt).filter((b) => b.family === family).length;
  const found = isFound(save, family);
  if (family === 'carbon' && deduces(save)) {
    const left = candidates(save, baseSeedInt).length;
    const at = getSystem(baseSeedInt, originIdFor(baseSeedInt, family));
    // Certain once one star is left, or once a scan has shown it outright.
    const seen = save.discoveries[at.id]?.tier === 'close';
    return {
      family, count: Math.min(def.needed, all), bearings: all, needed: def.needed, left, deduce: true, pinpointed: seen || (all > 0 && left === 1), found,
    };
  }
  const count = Math.min(def.needed, all);
  return {
    family, count, bearings: all, needed: def.needed, left: null, deduce: false, pinpointed: count >= def.needed, found,
  };
}

export const allProgress = (save, baseSeedInt) => LIFE_FAMILIES.map((f) => originProgress(save, baseSeedInt, f.key));

/** The Origin's system id once it is certain, else null. */
export function knownOriginId(save, baseSeedInt, family = 'carbon') {
  const q = originProgress(save, baseSeedInt, family);
  return q.pinpointed || q.found ? originIdFor(baseSeedInt, family) : null;
}

/** Every Origin the player has pinned down or reached. */
export const knownOrigins = (save, baseSeedInt) => LIFE_FAMILIES
  .map((f) => ({ family: f.key, color: f.color, label: f.short, id: knownOriginId(save, baseSeedInt, f.key) }))
  .filter((o) => o.id);

export const originsFound = (save) => LIFE_FAMILIES.filter((f) => isFound(save, f.key));
export const allFound = (save) => originsFound(save).length === LIFE_FAMILIES.length;

/** 0..1: how close the ship is to an Origin still to be found, felt only over the last stretch and once a bearing is in. */
export function nearness(save, baseSeedInt) {
  if (save.rules < 4 || !Object.keys(save.lifeDiscoveries).length) return 0;
  // Carbon calls from the start. The others join in once a first one is found.
  const any = originsFound(save).length > 0;
  const here = getSystem(baseSeedInt, save.position.systemId).pos;
  const calling = LIFE_FAMILIES.filter((f) => !isFound(save, f.key) && (f.key === 'carbon' || any));
  if (!calling.length) return 0;
  const d = Math.min(...calling.map((f) => distanceLy(here, getSystem(baseSeedInt, originIdFor(baseSeedInt, f.key)).pos)));
  return Math.max(0, 1 - d / HOME_GLOW_LY);
}

export function score(save) {
  const side = LIFE_FAMILIES.filter((f) => f.key !== 'carbon' && isFound(save, f.key)).length;
  return save.stats.systemsVisited.length * 10
    + save.stats.lifeFound * 30
    + Object.values(save.scanQuality).filter((q) => q === 'clean').length * 5
    + (save.stats.bestStreak || 0) * 10
    + side * SIDE_ORIGIN_SCORE
    + (allFound(save) ? ALL_ORIGINS_SCORE : 0)
    + commissionScore(save)
    + twistScore(save)
    + (save.originFound ? 300 + Math.max(0, 300 - (save.stats.originJump ?? save.stats.jumpsMade) * 5) : 0);
}
