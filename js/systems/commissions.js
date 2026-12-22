import { COMMISSIONS, COMMISSION_SCORE } from '../data/commissions.js';
import { rngFor } from '../procgen/prng.js';

export const commissionDef = (key) => COMMISSIONS.find((c) => c.key === key) || null;

/** Three commissions for this chart, the same for everyone who flies it. */
export function commissionOffer(baseSeedInt, skip = []) {
  const rng = rngFor(baseSeedInt, 'commissions');
  const pool = COMMISSIONS.filter((c) => !skip.includes(c.key));
  return Array.from({ length: 3 }, () => pool.splice(Math.floor(rng.float() * pool.length), 1)[0]);
}

/** Open until the first jump, on runs that know about commissions. */
export const canTakeCommission = (save) => save.rules >= 4 && !save.commission && save.stats.jumpsMade === 0;

/** Re-checks the commission. Returns 'done' or 'failed' the moment it settles, else null. */
export function updateCommission(save) {
  const c = save.commission;
  if (!c || c.state !== 'active') return null;
  const def = commissionDef(c.key);
  if (def.broken?.(save)) c.state = 'failed';
  else if (def.atOrigin) { if (save.originFound) c.state = 'done'; } else {
    const [have, want] = def.progress(save);
    if (have >= want) c.state = 'done';
  }
  return c.state === 'active' ? null : c.state;
}

export const commissionScore = (save) => (save.commission?.state === 'done' ? COMMISSION_SCORE : 0);
