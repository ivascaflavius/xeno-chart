// How close a tuned wave is to the signal, and what that is worth.
import { SCAN_GOOD_MATCH, SCAN_CLEAN_MATCH } from '../data/constants.js';

/** 0..1 for a point on the pad. Pitch (x) matters a little more than phase (y). */
export const matchOf = (a, b) => Math.max(0, 1 - Math.hypot((a.x - b.x) * 2.3, (a.y - b.y) * 1.9));
/** 0..1 like matchOf, but it still says something from the far corner of the pad. */
export const warmthOf = (a, b) => Math.max(0, 1 - Math.hypot(a.x - b.x, a.y - b.y) / 0.95);

// A band is entered at its own mark and only lost a little below it, so a
// finger resting on the edge does not flicker between two answers.
const SLACK = 0.035;
export function bandOf(match, last = 0) {
  const at = (mark, band) => match >= mark - (last >= band ? SLACK : 0);
  if (at(SCAN_CLEAN_MATCH, 3)) return 3;
  if (at(SCAN_GOOD_MATCH, 2)) return 2;
  return at(0.4, 1) ? 1 : 0;
}
