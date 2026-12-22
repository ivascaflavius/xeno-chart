// Superlatives from the systems you have scanned, and the run's own feats.
// Each entry can fly the camera to the object it describes.
import { getSystem } from '../procgen/galaxy.js';
import { starStats, planetStats } from '../procgen/stats.js';
import { planetDesignation } from '../procgen/names.js';

/** Earth Similarity Index from radius and surface temperature (0..1, Earth is 1). */
export function esi(radiusEarth, tempK) {
  const r = (1 - Math.abs(radiusEarth - 1) / (radiusEarth + 1)) ** 0.57;
  const t = (1 - Math.abs(tempK - 288) / (tempK + 288)) ** 5.58;
  return Math.sqrt(r * t);
}

const n0 = (v) => Math.round(v).toLocaleString('en');

/** Everything scanned this run, with stats attached. */
export function catalogue(save, seed) {
  const stars = [];
  const planets = [];
  for (const [id, d] of Object.entries(save.discoveries)) {
    if (d.tier !== 'close') continue;
    const sys = getSystem(seed, id);
    if (!sys) continue;
    stars.push({ sys, stats: starStats(sys.star) });
    for (const p of sys.planets) {
      const st = planetStats(p);
      planets.push({
        sys, planet: p, stats: st, esi: esi(st.radiusEarth, st.surfaceTempK), name: planetDesignation(sys.name, p.index),
      });
    }
  }
  return { stars, planets };
}

const best = (list, score) => list.reduce((a, b) => (!a || score(b) > score(a) ? b : a), null);

export function runRecords(save, seed) {
  const { stars, planets } = catalogue(save, seed);
  const out = [];
  const add = (key, label, value, text, where, systemId, planetId) => out.push({
    key, label, value, text, where, systemId, planetId,
  });
  const p = (key, label, list, score, fmt) => {
    const b = best(list, score);
    if (b) add(key, label, score(b), fmt(b), b.name, b.sys.id, b.planet.id);
  };
  const s = (key, label, list, score, fmt) => {
    const b = best(list, score);
    if (b) add(key, label, score(b), fmt(b), b.sys.name, b.sys.id, null);
  };
  p('largest-planet', 'Largest planet', planets, (x) => x.stats.radiusEarth, (x) => `${x.stats.radiusEarth} Earths`);
  p('smallest-planet', 'Smallest planet', planets, (x) => -x.stats.radiusEarth, (x) => `${x.stats.radiusEarth} Earths`);
  p('most-earthlike', 'Most Earth-like', planets.filter((x) => !x.planet.isOriginWorld), (x) => x.esi, (x) => `${Math.round(x.esi * 100)}% similar`);
  p('hottest-planet', 'Hottest world', planets, (x) => x.stats.surfaceTempK, (x) => `${n0(x.stats.surfaceTempK)} K`);
  p('coldest-planet', 'Coldest world', planets, (x) => -x.stats.surfaceTempK, (x) => `${n0(x.stats.surfaceTempK)} K`);
  p('most-moons', 'Most moons', planets.filter((x) => x.planet.moonCount > 0), (x) => x.planet.moonCount, (x) => `${x.planet.moonCount} moons`);
  s('hottest-star', 'Hottest star', stars.filter((x) => x.stats.temperatureK), (x) => x.stats.temperatureK, (x) => `${n0(x.stats.temperatureK)} K`);
  s('biggest-star', 'Biggest star', stars, (x) => x.stats.radiusSolar, (x) => `${x.stats.radiusSolar} suns wide`);
  s('heaviest-star', 'Heaviest star', stars, (x) => x.stats.massSolar, (x) => `${x.stats.massSolar} suns`);
  const st = save.stats;
  const feat = (key, label, value, text, systemId) => { if (value) add(key, label, value, text, '', systemId, null); };
  feat('distance', 'Distance travelled', st.distanceTraveled, `${n0(st.distanceTraveled)} ly`);
  feat('longest-jump', 'Longest jump', st.longestJump?.ly, `${(st.longestJump?.ly || 0).toFixed(1)} ly`, st.longestJump?.to);
  feat('longest-wormhole', 'Longest wormhole crossing', st.longestWormhole?.ly, `${n0(st.longestWormhole?.ly || 0)} ly`, st.longestWormhole?.to);
  feat('deepest-drill', 'Deepest drill session', st.deepestDrill, `${st.deepestDrill} passes`);
  feat('biggest-haul', 'Biggest single haul', st.biggestHaul, `${n0(st.biggestHaul)} units`);
  feat('total-hauled', 'Total hauled', st.totalHauled, `${n0(st.totalHauled)} units`);
  if (st.minOxygen !== undefined && st.minOxygen < 30) add('close-call', 'Closest call', -st.minOxygen, `${Math.max(0, Math.floor(st.minOxygen))} oxygen left`, '', null, null);
  feat('species', 'Species sampled', st.lifeFound, String(st.lifeFound));
  feat('streak', 'Best clean streak', st.bestStreak, `${st.bestStreak} in a row`);
  return out;
}

/** Folds a run's records into the lifetime ones. Returns true when any improved. */
export function mergeLifetime(global, save, seed) {
  if (!global.records) global.records = {};
  let changed = false;
  for (const r of runRecords(save, seed)) {
    const old = global.records[r.key];
    if (!old || r.value > old.value) {
      global.records[r.key] = {
        label: r.label, value: r.value, text: r.text, where: r.where, galaxy: save.galaxyName,
      };
      changed = true;
    }
  }
  return changed;
}
