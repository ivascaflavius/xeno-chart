// What a run was launched with: its ship, and the condition it flies under.
// Both change the rules only from version 5 on, so older runs finish as they began.
import { SHIP_CLASSES } from '../data/constants.js';
import { TWISTS, THIN_AIR_LESS } from '../data/twists.js';

export const shipOf = (save) => SHIP_CLASSES.find((c) => c.key === save.shipClass) || SHIP_CLASSES[0];
/** Whether this run's ship has one of the traits listed in SHIP_CLASSES. */
export const hasTrait = (save, trait) => save.rules >= 5 && shipOf(save).trait === trait;

export const twistDef = (key) => TWISTS.find((t) => t.key === key) || null;
export const hasTwist = (save, key) => save.rules >= 5 && save.twist === key;
/** Points for reaching the Origin under a harder condition. */
export const twistScore = (save) => (save.originFound ? twistDef(save.twist)?.bonus || 0 : 0);

/** How much more or less a tank or bay holds because of the ship and the condition. */
export function capShift(save, key) {
  if (!(save.rules >= 5)) return 0;
  const air = key === 'oxygen' || key === 'food';
  return (shipOf(save).caps?.[key] || 0) - (air && save.twist === 'thin-air' ? THIN_AIR_LESS : 0);
}
