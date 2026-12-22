import { UPGRADES } from '../data/upgrades.js';
import { UPGRADE_MILESTONES } from '../data/constants.js';
import { rngFor } from '../procgen/prng.js';
import { hasPerk } from './perks.js';
import { capShift } from './setup.js';

export const hasUpgrade = (save, key) => !!save?.upgrades?.includes(key);

const TANKS = ['fuel', 'charge', 'oxygen', 'food'];
const CAP_BONUS = {
  fuel: ['deep-tank', 12], charge: ['cell-bank', 14], oxygen: ['second-lung', 12], food: ['seed-vault', 12],
  ore: ['wide-hold', 12], ice: ['wide-hold', 12], water: ['wide-hold', 12], hydrogen: ['wide-hold', 12],
};

export function capBonus(save, key) {
  const [upgrade, bonus] = CAP_BONUS[key] || [];
  const mending = hasPerk(save, 'polymer') && TANKS.includes(key) ? 8 : 0;
  return (hasUpgrade(save, upgrade) ? bonus : 0) + mending + capShift(save, key);
}

/** Offers earned by systems visited but not yet taken. */
export function pendingOffers(save) {
  const earned = UPGRADE_MILESTONES.filter((n) => save.stats.systemsVisited.length >= n).length;
  return Math.max(0, earned - save.offersTaken);
}

export function nextMilestone(save) {
  return UPGRADE_MILESTONES.find((n) => save.stats.systemsVisited.length < n) ?? null;
}

/** The three upgrades on offer now — seeded per offer, so reloading never rerolls them. */
export function currentOffer(save, baseSeedInt) {
  if (pendingOffers(save) === 0) return [];
  const rng = rngFor(baseSeedInt, 'offer', save.offersTaken);
  const pool = UPGRADES.filter((u) => !hasUpgrade(save, u.key));
  const picks = [];
  while (picks.length < 3 && pool.length) picks.push(pool.splice(Math.floor(rng.float() * pool.length), 1)[0]);
  return picks;
}
