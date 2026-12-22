import {
  DRILL_YIELD, DRILL_RISK, DRILL_COLLAPSE_KEEP, CLEAN_SCAN_YIELD_BONUS, VEIN_CHANCE, VEIN_YIELD, VEIN_EXTRA_RISK,
} from '../data/constants.js';
import { capFor, getAmount, addAmount } from './resources.js';
import { hasUpgrade } from './upgrades.js';
import { hasPerk } from './perks.js';
import { hasTwist } from './setup.js';
import { RICH_VEIN_CHANCE, RICH_EXTRA_RISK } from '../data/twists.js';
import { rngFor } from '../procgen/prng.js';

// Push-your-luck drilling. Passes fill a hopper; nothing is yours until you
// haul it aboard. Later passes bring up more and are likelier to collapse the
// shaft, which spills most of the hopper. Either way the rig is packed up
// afterwards: each planet gets one session, so there is no hauling after every
// pass to dodge the risk.

export function remainingMinerals(save, planet) {
  const out = {};
  for (const [m, total] of Object.entries(planet.minerals)) {
    const left = total - (save.mineralDepletion[planet.id]?.[m] || 0) - (save.drill?.planetId === planet.id ? save.drill.hopper[m] || 0 : 0);
    if (left > 0.01) out[m] = left;
  }
  return out;
}

/** The pass on which this site hits a rich vein, or null. Known only once you are down there. */
export function veinPass(baseSeedInt, planetId, chance = VEIN_CHANCE) {
  const rng = rngFor(baseSeedInt, planetId, 'vein');
  return rng.chance(chance) ? rng.int(2, 4) : null;
}

/** What the next pass would do. `blocked` is a plain-language reason, or null. */
export function previewPass(save, planet, { gentle = false, seed = null } = {}) {
  const active = save.drill?.planetId === planet.id ? save.drill : null;
  const pass = active?.pass || 0;
  const hopper = active?.hopper || {};
  const left = remainingMinerals(save, planet);
  const systemId = planet.id.split(':p')[0];
  const bonus = save.scanQuality[systemId] === 'clean' ? CLEAN_SCAN_YIELD_BONUS : 1;
  const rich = hasTwist(save, 'rich-ground');
  const vein = seed !== null && save.rules >= 4 && !!active && veinPass(seed, planet.id, rich ? RICH_VEIN_CHANCE : VEIN_CHANCE) === pass;
  const target = DRILL_YIELD[Math.min(pass, DRILL_YIELD.length - 1)] * bonus * (vein ? VEIN_YIELD : 1);
  const totalLeft = Object.values(left).reduce((a, b) => a + b, 0);

  const gain = {};
  for (const [m, amount] of Object.entries(left)) {
    const room = capFor(save, m) - getAmount(save, m) - (hopper[m] || 0);
    const g = Math.min(amount, room, target * (amount / totalLeft));
    if (g > 0.05) gain[m] = g;
  }
  // The first system's ground is soft: three safe passes while the player learns the gamble.
  const risk = gentle && pass < 3 ? 0 : (DRILL_RISK[Math.min(pass, DRILL_RISK.length - 1)] + (vein ? VEIN_EXTRA_RISK : 0) + (rich && pass ? RICH_EXTRA_RISK : 0)) * (hasUpgrade(save, 'diamond-bit') ? 0.6 : 1) * (hasPerk(save, 'silicon') ? 0.75 : 1);

  let blocked = null;
  if (save.sealedSites[planet.id] === 'collapsed') blocked = 'That site is closed after the accident.';
  else if (save.sealedSites[planet.id]) blocked = 'You have already worked this site.';
  else if (Object.keys(planet.minerals).length === 0) blocked = 'No deposits here.';
  else if (totalLeft <= 0.01) blocked = 'Nothing left to bring up.';
  else if (Object.keys(gain).length === 0) blocked = 'Your hold has no room for what is down there.';
  return {
    pass, hopper, gain, risk, blocked, left, vein,
  };
}

/** Runs one pass. Mutates save.drill; the caller advances the cycle. */
export function runPass(save, planet, baseSeedInt, options) {
  const preview = previewPass(save, planet, { ...options, seed: baseSeedInt });
  if (preview.blocked) return { ok: false };
  // Seeded by site and pass, so reloading the page can't reroll a collapse.
  const collapsed = rngFor(baseSeedInt, planet.id, 'drill', preview.pass, JSON.stringify(save.mineralDepletion[planet.id] || 0)).chance(preview.risk);
  if (!save.drill || save.drill.planetId !== planet.id) save.drill = { planetId: planet.id, pass: 0, hopper: {} };
  if (collapsed) {
    const keep = hasUpgrade(save, 'shock-hopper') ? 0.75 : DRILL_COLLAPSE_KEEP;
    const lost = {};
    for (const m of Object.keys(save.drill.hopper)) {
      lost[m] = save.drill.hopper[m] * (1 - keep);
      save.drill.hopper[m] *= keep;
    }
    const { hauled } = haul(save);
    save.sealedSites[planet.id] = 'collapsed';
    return {
      ok: true, collapsed: true, hauled, lost, passes: preview.pass + 1, risk: preview.risk,
    };
  }
  for (const [m, g] of Object.entries(preview.gain)) save.drill.hopper[m] = (save.drill.hopper[m] || 0) + g;
  save.drill.pass += 1;
  return {
    ok: true, collapsed: false, gain: preview.gain, vein: preview.vein, risk: preview.risk,
  };
}

/** Moves the hopper into the hold and ends the session. */
export function haul(save) {
  if (!save.drill) return { hauled: {}, passes: 0 };
  const { planetId, hopper, pass } = save.drill;
  save.drill = null;
  save.sealedSites[planetId] = 'worked';
  const hauled = {};
  for (const [m, amount] of Object.entries(hopper)) {
    if (amount <= 0.05) continue;
    addAmount(save, m, amount);
    if (!save.mineralDepletion[planetId]) save.mineralDepletion[planetId] = {};
    save.mineralDepletion[planetId][m] = (save.mineralDepletion[planetId][m] || 0) + amount;
    hauled[m] = amount;
  }
  return { hauled, passes: pass };
}

/** True while a planet still has a drill session worth starting. */
export function canDrill(save, planet) {
  return !previewPass(save, planet).blocked;
}
