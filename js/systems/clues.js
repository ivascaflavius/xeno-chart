// What a survey can tell from light-years away. Some of it is certain (metal
// lines, water vapour, a gas giant's hydrogen). Signs of life are not: oxygen
// is usually life and sometimes only chemistry, and faint life shows nothing.
import { rngFor } from '../procgen/prng.js';
import { familyOf } from '../procgen/origins.js';

export const CLUES = {
  oxygen: { label: 'Oxygen', iconName: 'oxygen', text: 'Oxygen in the light. Often life, sometimes only chemistry.' },
  odd: { label: 'Odd chemistry', iconName: 'atom', text: 'Compounds that carbon life does not make.' },
  radio: { label: 'Radio chatter', iconName: 'beacon', text: 'A signal with a pattern in it.' },
  water: { label: 'Water', iconName: 'water', res: 'water', text: 'Water vapour: food and air for the taking.' },
  metals: { label: 'Metals', iconName: 'ore', res: 'ore', text: 'Strong metal lines: plenty of ore.' },
  hydrogen: { label: 'Hydrogen', iconName: 'hydrogen', res: 'hydrogen', text: 'Hydrogen from a giant planet.' },
};

const SEEN = {
  microbial: 0.62, simple: 0.8, complex: 0.95, intelligent: 1,
};
const FALSE_OXYGEN = 0.09;

/** Clue keys for a system, most interesting first. The same star always reads the same. */
export function cluesFor(baseSeedInt, sys) {
  const out = [];
  const rng = rngFor(baseSeedInt, sys.id, 'clue');
  const alive = sys.planets.filter((p) => p.life);
  const seen = alive.filter((p) => rng.chance(SEEN[p.life.stage] || 0.7));
  if (seen.some((p) => p.life.stage === 'intelligent' && p.life.techTier !== 'pre-industrial')) out.push('radio');
  if (seen.some((p) => familyOf(p.life.biochemistry) !== 'carbon')) out.push('odd');
  if (seen.some((p) => familyOf(p.life.biochemistry) === 'carbon') || (sys.planets.length && rng.chance(FALSE_OXYGEN))) out.push('oxygen');
  const total = (m) => sys.planets.reduce((n, p) => n + (p.minerals[m] || 0), 0);
  if (total('water') >= 16) out.push('water');
  if (total('ore') >= 60) out.push('metals');
  if (total('hydrogen') >= 12) out.push('hydrogen');
  return out;
}

export const SIGNS_OF_LIFE = ['oxygen', 'odd', 'radio'];
export const hintsAtLife = (clues) => clues.some((c) => SIGNS_OF_LIFE.includes(c));
