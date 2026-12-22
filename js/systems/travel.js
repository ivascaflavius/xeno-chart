import {
  BASE_JUMP_FUEL_COST,
  FUEL_COST_PER_LY,
  LONG_JUMP_LY,
  JUMP_OXYGEN_DRAW,
  JUMP_FOOD_DRAW,
  JUMP_OXYGEN_PER_LY,
  JUMP_FOOD_PER_LY,
  WORMHOLE_FLAT_FUEL_COST,
  RELAXED_PENALTY,
  NEAR_HOME_LY,
  DEEP_OXYGEN_PER_LY,
  DEEP_FOOD_PER_LY,
  DISTRESS_BEACON_MAX_USES,
  DISTRESS_BEACON_FUEL_AMOUNT,
} from '../data/constants.js';
import { getAmount, addAmount, updateLifeSupport } from './resources.js';
import { hasUpgrade } from './upgrades.js';
import { runModules } from './modules.js';
import { hasPerk } from './perks.js';
import { shipOf, hasTrait, hasTwist } from './setup.js';
import { roadsFrom } from './roads.js';
import { scanRangeMultiplier, jumpFuelMultiplier } from './hazards.js';
import { getSystem, getSystemsInRadius, distanceLy } from '../procgen/galaxy.js';

export function jumpCostMultiplier(save) {
  return Math.pow(RELAXED_PENALTY.jumpCostMultiplier, save.degradedLevel || 0) * shipOf(save).fuelCostMultiplier * (hasPerk(save, 'mirror') ? 0.75 : 1);
}

/**
 * save.sensorRange is the upgradeable ship stat; this applies the
 * Relaxed-mode degrade penalty, a solar-flare hazard penalty if
 * the ship's *current* system has one, and the ship class's sensor bonus
 * on top.
 */
export function effectiveSensorRange(save, currentHazard) {
  const base = save.sensorRange * Math.pow(RELAXED_PENALTY.sensorRangeMultiplier, save.degradedLevel || 0);
  return base * scanRangeMultiplier(save, currentHazard) * (hasUpgrade(save, 'long-eyes') ? 1.3 : 1) * shipOf(save).sensorRangeMultiplier;
}

/** Air costs more far from home, until an Origin is found: from then on everywhere is home enough. */
export const homesick = (save) => save.rules >= 5 && !save.originFound && !Object.values(save.originsFound).some(Boolean);

/** `homeLy` is how far the destination is from where the run began. Wormholes pass none: they are quick. */
function jumpLifeSupport(save, distanceLy = 0, homeLy = 0) {
  const saved = (hasUpgrade(save, 'slow-breath') ? 1 : 0) + (hasPerk(save, 'carbon') ? 1 : 0);
  const ly = save.rules >= 4 ? distanceLy : 0;
  const deep = homesick(save) ? Math.max(0, homeLy - NEAR_HOME_LY) : 0;
  return {
    oxygen: JUMP_OXYGEN_DRAW - saved + Math.round(ly * JUMP_OXYGEN_PER_LY + deep * DEEP_OXYGEN_PER_LY),
    food: JUMP_FOOD_DRAW - saved + Math.round(ly * JUMP_FOOD_PER_LY + deep * DEEP_FOOD_PER_LY),
  };
}

/** Diving past a black hole throws you out again for half the fuel. */
export const slingshot = (fromStar) => (fromStar?.class === 'BH' ? 0.5 : 1);

/** Light-years as the fuel tank feels them: double past LONG_JUMP_LY. */
const doubles = (save) => save.rules >= 4 && !hasTrait(save, 'long-legs');
const fuelLy = (save, ly) => (doubles(save) ? ly + Math.max(0, ly - LONG_JUMP_LY) : ly);

/** Simple linear-with-minimum jump cost formula, plus an asteroid-field surcharge if the destination has one. */
export function computeJumpCost(save, distanceLy, targetHazard, fromStar = null, homeLy = 0) {
  const mult = slingshot(fromStar) * jumpCostMultiplier(save) * jumpFuelMultiplier(save, targetHazard);
  return {
    fuel: (BASE_JUMP_FUEL_COST + fuelLy(save, distanceLy) * FUEL_COST_PER_LY) * mult,
    ...jumpLifeSupport(save, distanceLy, homeLy),
  };
}

/** Wormhole jumps use a flat cost regardless of real-space distance, still subject to the same modifiers. */
export function computeWormholeJumpCost(save, targetHazard) {
  const mult = jumpCostMultiplier(save) * jumpFuelMultiplier(save, targetHazard);
  return {
    fuel: hasUpgrade(save, 'throat-anchor') ? 0 : WORMHOLE_FLAT_FUEL_COST * mult,
    ...jumpLifeSupport(save),
  };
}

export function canAffordJump(save, cost) {
  return getAmount(save, 'fuel') >= cost.fuel;
}

/** Furthest distance reachable on current fuel — drives the starmap's fuel-range ring. Ignores destination-specific hazards since it isn't about one specific target. */
export function maxJumpRangeLy(save, fromStar = null) {
  const mult = jumpCostMultiplier(save) * slingshot(fromStar);
  const fuel = getAmount(save, 'fuel');
  const distance = (fuel / mult - BASE_JUMP_FUEL_COST) / FUEL_COST_PER_LY;
  if (doubles(save) && distance > LONG_JUMP_LY) return (distance + LONG_JUMP_LY) / 2;
  return Math.max(0, distance);
}

/** A wormhole shows once its system was scanned at least well, or by survey with the throat anchor. */
export function wormholeKnown(save, sys) {
  if (!sys.wormholeTo) return false;
  if (hasUpgrade(save, 'throat-anchor') && save.discoveries[sys.id]) return true;
  const q = save.scanQuality[sys.id];
  return q === 'good' || q === 'clean' || save.stats.systemsVisited.includes(sys.wormholeTo);
}

/**
 * Every jump cost worth comparing fuel against right now: the current
 * system's wormhole link (if any) plus every system the player has ever
 * discovered (save.discoveries — a stable, saved list, unlike the starmap's
 * viewport-dependent rendering) or can currently detect within sensor range.
 * Used to tell "stranded" (no known jump is affordable) apart from merely
 * "low on fuel" — a flat fuel<=0 check misses the common case where a
 * player has, say, 2 fuel left but every reachable system costs more.
 */
function candidateJumpFuelCosts(save, baseSeedInt) {
  const currentSys = getSystem(baseSeedInt, save.position.systemId);
  const range = effectiveSensorRange(save, currentSys.hazard);
  const ids = new Set(Object.keys(save.discoveries));
  for (const stub of getSystemsInRadius(baseSeedInt, currentSys.pos, range)) ids.add(stub.id);
  ids.delete(currentSys.id);

  const costs = [];
  for (const r of roadsFrom(save, baseSeedInt, currentSys)) costs.push(computeWormholeJumpCost(save, getSystem(baseSeedInt, r.exitId).hazard).fuel);
  if (currentSys.wormholeTo && wormholeKnown(save, currentSys)) {
    const target = getSystem(baseSeedInt, currentSys.wormholeTo);
    if (target) costs.push(computeWormholeJumpCost(save, target.hazard).fuel);
  }
  for (const id of ids) {
    const target = getSystem(baseSeedInt, id);
    if (!target) continue;
    const distance = distanceLy(currentSys.pos, target.pos);
    costs.push(computeJumpCost(save, distance, target.hazard, currentSys.star).fuel);
  }
  return costs;
}

/** True if at least one known or currently-detected system is within jump range on current fuel. */
export function hasAnyAffordableJump(save, baseSeedInt) {
  const costs = candidateJumpFuelCosts(save, baseSeedInt);
  if (costs.length === 0) return true; // nothing to compare against yet — don't call it stranded prematurely
  const fuel = getAmount(save, 'fuel');
  return costs.some((cost) => fuel >= cost);
}

export function updateStranded(save, baseSeedInt) {
  save.stranded = !hasAnyAffordableJump(save, baseSeedInt);
}

/** Mutates `save` in place given a precomputed cost (from computeJumpCost/computeWormholeJumpCost) and the real-space distance covered (for stats, regardless of route). */
export function performJump(save, cost, distanceLy, targetSystemId, baseSeedInt) {
  if (!canAffordJump(save, cost)) {
    return { ok: false, reason: 'insufficient-fuel' };
  }

  addAmount(save, 'fuel', -cost.fuel);
  addAmount(save, 'oxygen', -cost.oxygen);
  addAmount(save, 'food', -cost.food);

  save.position.systemId = targetSystemId;
  save.cycle += 1;
  save.stats.jumpsMade += 1;
  save.stats.distanceTraveled += distanceLy;
  if (!save.stats.systemsVisited.includes(targetSystemId)) {
    save.stats.systemsVisited.push(targetSystemId);
  }

  const star = getSystem(baseSeedInt, targetSystemId).star;
  if (hasUpgrade(save, 'ram-scoop') && star.stable) addAmount(save, 'fuel', 2);

  runModules(save, 1);
  updateStranded(save, baseSeedInt);
  updateLifeSupport(save);

  return { ok: true };
}

/** How many times a run may call for help. */
export const beaconMax = (save) => (hasTwist(save, 'radio-silence') ? 0 : DISTRESS_BEACON_MAX_USES);

/** Emergency fuel top-up while stranded — not a resource-costed action, usable up to beaconMax() times per expedition. */
export function sendDistressBeacon(save, baseSeedInt) {
  if (save.distressBeaconsUsed >= beaconMax(save)) return { ok: false, reason: 'no-beacons-left' };
  if (!save.stranded) return { ok: false, reason: 'not-stranded' };
  addAmount(save, 'fuel', DISTRESS_BEACON_FUEL_AMOUNT);
  save.distressBeaconsUsed += 1;
  updateStranded(save, baseSeedInt);
  return { ok: true };
}
