import { EVENTS } from '../data/events.js';
import { EVENT_CHANCE, MODULES } from '../data/constants.js';
import { rngFor } from '../procgen/prng.js';
import { getAmount, addAmount, capFor } from './resources.js';

/** Maybe picks an encounter for a first arrival. Seeded, and never repeats until all have been seen. */
export function rollEvent(save, baseSeedInt, systemId) {
  const rng = rngFor(baseSeedInt, systemId, 'event');
  if (!rng.chance(EVENT_CHANCE)) return null;
  let pool = EVENTS.filter((e) => !save.seenEvents.includes(e.id));
  if (pool.length === 0) {
    save.seenEvents = [];
    pool = EVENTS;
  }
  const event = rng.pick(pool);
  save.seenEvents.push(event.id);
  return { eventId: event.id, systemId };
}

export const eventById = (id) => EVENTS.find((e) => e.id === id) || null;

export function canAffordChoice(save, choice) {
  return Object.entries(choice.cost || {}).every(([k, v]) => getAmount(save, k) >= v);
}

/** Applies a choice. Returns { text, changes: { key: signedAmount }, reveal, jam }. */
export function resolveChoice(save, baseSeedInt, pending, index) {
  const choice = eventById(pending.eventId).choices[index];
  const rng = rngFor(baseSeedInt, pending.systemId, 'event', pending.eventId, index);
  const outcome = rng.weightedPick(choice.outcomes);
  const changes = {};
  const shift = (key, amount) => {
    const before = getAmount(save, key);
    addAmount(save, key, Math.min(amount, capFor(save, key) - before));
    const delta = getAmount(save, key) - before;
    if (Math.abs(delta) > 0.05) changes[key] = (changes[key] || 0) + delta;
  };
  for (const [k, v] of Object.entries(choice.cost || {})) shift(k, -v);
  for (const [k, v] of Object.entries(outcome.fx)) if (k !== 'reveal' && k !== 'jam') shift(k, v);
  if (outcome.fx.jam) save.moduleDisabled = { key: rng.pick(Object.keys(MODULES)), cyclesLeft: outcome.fx.jam };
  return {
    text: outcome.text, changes, reveal: outcome.fx.reveal || 0, jam: outcome.fx.jam ? MODULES[save.moduleDisabled.key].label : null,
  };
}
