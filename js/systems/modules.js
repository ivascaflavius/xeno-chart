import { MODULES, HOSTILE_MODULE_DISABLE_CYCLES } from '../data/constants.js';
import { getAmount, addAmount, capFor } from './resources.js';
import { hasUpgrade } from './upgrades.js';

const REACTOR_FUEL_FLOOR = 10;
const REACTOR_EMERGENCY_CHARGE = 10;
const MODULE_ORDER = ['refinery', 'electrolysis', 'hydroponics', 'reactor'];

/** A hostile intelligent-life encounter (§3, Phase 3) disables one module for a set number of cycles. */
export function disableModule(save, key) {
  save.moduleDisabled = { key, cyclesLeft: HOSTILE_MODULE_DISABLE_CYCLES };
}

function outputsFor(save, key) {
  if (key === 'refinery' && hasUpgrade(save, 'catalyst')) return { fuel: 4 };
  if (key === 'reactor' && hasUpgrade(save, 'hot-core')) return { charge: 6 };
  return MODULES[key].outputs;
}

/**
 * How hard a module can run this cycle, 0..1. Limited by its inputs and by
 * the room left in the tank it exists to fill: a module never burns input to
 * make something the ship can't store. Hydrogen is a by-product, so a full
 * hydrogen bay doesn't stop the electrolysis unit making oxygen.
 */
function runFraction(save, key) {
  if (save.moduleDisabled?.key === key) return 0;
  const cfg = MODULES[key];
  let fraction = getAmount(save, cfg.input) / cfg.ratePerCycle;
  const room = Object.entries(outputsFor(save, key))
    .filter(([out]) => out !== 'hydrogen')
    .map(([out, rate]) => (capFor(save, out) - getAmount(save, out)) / rate);
  // With two useful products (food and air) either one having room is reason to run.
  fraction = Math.min(fraction, Math.max(...room));
  // The reactor leaves enough fuel to reach a neighbouring star.
  if (key === 'reactor') {
    const low = getAmount(save, 'charge') < REACTOR_EMERGENCY_CHARGE;
    fraction = Math.min(fraction, Math.max(0, getAmount(save, 'fuel') - (low ? 0 : REACTOR_FUEL_FLOOR)));
  }
  return Math.max(0, Math.min(1, fraction));
}

function runOneModule(save, key) {
  const fraction = runFraction(save, key);
  if (fraction <= 0) return;
  const cfg = MODULES[key];
  addAmount(save, cfg.input, -cfg.ratePerCycle * fraction);
  for (const [outKey, outRate] of Object.entries(outputsFor(save, key))) {
    addAmount(save, outKey, outRate * fraction);
  }
}

/** Advance all modules by `cycles` (default 1), each running independently in a fixed order. */
export function runModules(save, cycles = 1) {
  for (let i = 0; i < cycles; i++) {
    for (const key of MODULE_ORDER) {
      runOneModule(save, key);
    }
    if (save.moduleDisabled) {
      save.moduleDisabled.cyclesLeft -= 1;
      if (save.moduleDisabled.cyclesLeft <= 0) save.moduleDisabled = null;
    }
  }
}

/** What each module will do next cycle, for the ship panel. */
export function getModuleStatuses(save) {
  return MODULE_ORDER.map((key) => {
    const cfg = MODULES[key];
    const output = Object.keys(outputsFor(save, key))[0];
    const disabled = save.moduleDisabled?.key === key;
    const active = runFraction(save, key) > 0;
    let state = `Making ${output}`;
    if (disabled) state = `Offline for ${save.moduleDisabled.cyclesLeft} cycles`;
    else if (!active && capFor(save, output) - getAmount(save, output) <= 0.01) state = `Resting, ${output} is full`;
    else if (!active && getAmount(save, cfg.input) <= 0) state = `Needs ${cfg.input}`;
    else if (!active) state = `Holding back to save ${cfg.input}`;
    return {
      key, label: cfg.label, input: cfg.input, output, disabled, active, state,
    };
  });
}
