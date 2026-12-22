import {
  SOLAR_FLARE_SCAN_MULTIPLIER,
  RADIATION_ZONE_SCAN_CHARGE_MULTIPLIER,
  ASTEROID_FIELD_FUEL_MULTIPLIER,
} from '../data/constants.js';
import { hasUpgrade } from './upgrades.js';
import { hasPerk } from './perks.js';

/** True when hazards no longer touch this ship. */
export const shrugsOff = (save) => hasUpgrade(save, 'plating') || hasPerk(save, 'silicon');

// Pure multiplier lookups for the hazard flag on a system (§10) — kept
// separate from travel.js so "what a hazard does" stays in one place
// regardless of which action (scan, jump) ends up applying it.

export function scanRangeMultiplier(save, hazard) {
  if (shrugsOff(save)) return 1;
  return hazard?.type === 'solar-flare' ? SOLAR_FLARE_SCAN_MULTIPLIER : 1;
}

export function closeScanChargeMultiplier(save, hazard) {
  if (shrugsOff(save)) return 1;
  return hazard?.type === 'radiation-zone' ? RADIATION_ZONE_SCAN_CHARGE_MULTIPLIER : 1;
}

export function jumpFuelMultiplier(save, hazard) {
  if (shrugsOff(save)) return 1;
  return hazard?.type === 'asteroid-field' ? ASTEROID_FIELD_FUEL_MULTIPLIER : 1;
}
