import { EVENTS, FOLLOW_UPS, APPROACH } from '../data/events.js';
import { EVENT_CHANCE, MODULES } from '../data/constants.js';
import { rngFor } from '../procgen/prng.js';
import { getAmount, addAmount, capFor } from './resources.js';
import { hasPerk } from './perks.js';

const THREAD_JUMPS = 3; // how long a thread rests before it can come back
const THREAD_CHANCE = 0.55;

/** A story thread that is due, oldest first. */
function dueThread(save) {
  return Object.entries(save.story)
    .filter(([, at]) => save.stats.jumpsMade - at >= THREAD_JUMPS)
    .sort((a, b) => a[1] - b[1])
    .map(([flag]) => FOLLOW_UPS.find((e) => e.needs === flag))
    .find((e) => e && !save.seenEvents.includes(e.id)) || null;
}

/**
 * Maybe picks an encounter for a first arrival. Seeded, and never repeats
 * until all have been seen. `originLy` is the distance to the carbon Origin:
 * the last stretch has its own scenes, and open threads come before new ones.
 */
export function rollEvent(save, baseSeedInt, systemId, originLy = Infinity) {
  const rng = rngFor(baseSeedInt, systemId, 'event');
  const meet = (event) => { save.seenEvents.push(event.id); return { eventId: event.id, systemId }; };
  if (save.rules >= 4) {
    if (Object.keys(save.lifeDiscoveries).length) {
      const scene = [...APPROACH].reverse().find((e) => originLy <= e.within);
      if (scene && !save.seenEvents.includes(scene.id)) return meet(scene);
    }
    const thread = dueThread(save);
    if (thread && rngFor(baseSeedInt, systemId, 'thread').chance(THREAD_CHANCE)) return { ...meet(thread), thread: true };
  }
  if (!rng.chance(EVENT_CHANCE)) return null;
  let pool = EVENTS.filter((e) => !save.seenEvents.includes(e.id));
  if (pool.length === 0) {
    save.seenEvents = save.seenEvents.filter((id) => !EVENTS.some((e) => e.id === id));
    pool = EVENTS;
  }
  return meet(rng.pick(pool));
}

export const eventById = (id) => [...EVENTS, ...FOLLOW_UPS, ...APPROACH].find((e) => e.id === id) || null;

export function canAffordChoice(save, choice) {
  return Object.entries(choice.cost || {}).every(([k, v]) => getAmount(save, k) >= v);
}

/** Applies a choice. Returns { text, changes: { key: signedAmount }, reveal, jam }. */
export function resolveChoice(save, baseSeedInt, pending, index) {
  const choice = eventById(pending.eventId).choices[index];
  const rng = rngFor(baseSeedInt, pending.systemId, 'event', pending.eventId, index);
  const outcome = rng.weightedPick(choice.outcomes);
  if (choice.flag && save.rules >= 4) save.story[choice.flag] = save.stats.jumpsMade;
  const changes = {};
  const shift = (key, amount) => {
    const before = getAmount(save, key);
    addAmount(save, key, Math.min(amount, capFor(save, key) - before));
    const delta = getAmount(save, key) - before;
    if (Math.abs(delta) > 0.05) changes[key] = (changes[key] || 0) + delta;
  };
  for (const [k, v] of Object.entries(choice.cost || {})) shift(k, -v);
  for (const [k, v] of Object.entries(outcome.fx)) if (k !== 'reveal' && k !== 'jam') shift(k, v);
  const jammed = outcome.fx.jam && !hasPerk(save, 'polymer');
  if (jammed) save.moduleDisabled = { key: rng.pick(Object.keys(MODULES)), cyclesLeft: outcome.fx.jam };
  return {
    text: outcome.text, changes, reveal: outcome.fx.reveal || 0, jam: jammed ? MODULES[save.moduleDisabled.key].label : null,
  };
}
