// Runs the rules without a browser: a tiny localStorage, and a simulated player
// that only uses what a real one could see on the chart.
const store = new Map();
globalThis.localStorage = {
  getItem: (k) => store.get(k) ?? null, setItem: (k, v) => store.set(k, String(v)), removeItem: (k) => store.delete(k),
};

const { GameState } = await import('../js/state/gameState.js');
const { getSystem, distanceLy } = await import('../js/procgen/galaxy.js');
const { originProgress, bearings, candidates } = await import('../js/systems/origin.js');
const { hintsAtLife } = await import('../js/systems/clues.js');
const { pendingOffers } = await import('../js/systems/upgrades.js');

export function newRun(seed, options = {}) {
  store.clear();
  const gs = new GameState();
  gs.startNewExpedition({ seedInput: seed, slot: 0, ...options });
  return gs;
}

/** `scan` is how well the player tunes; `drill` is the riskiest pass they accept. */
export const PLAYERS = {
  careful: { scan: 0.95, drill: 0.17, drift: true },
  casual: { scan: 0.8, drill: 0.08, drift: true },
  careless: { scan: 0.8, drill: 0.45, drift: false },
};

export function play(seed, player = PLAYERS.careful, options = {}) {
  const gs = newRun(seed, options);
  const s = gs.save;
  const log = { firstBearing: null, threeBearings: null, sure: null, leftAtThree: null };
  let guard = 0;
  while (!s.gameOver && !s.originFound && guard++ < 90) {
    if (s.pendingEvent) {
      const i = gs.pendingEvent().choices.findIndex((c) => Object.entries(c.cost || {}).every(([k, v]) => (s.resources[k] ?? s.buffers[k]) >= v + (k in s.resources ? 6 : 0)));
      gs.answerEvent(i < 0 ? gs.pendingEvent().choices.findIndex((c) => !c.cost) : i);
    }
    while (pendingOffers(s)) {
      const o = gs.offer().find((u) => u.cost <= s.buffers.hydrogen);
      if (!o) break;
      gs.installUpgrade(o.key);
    }
    const sys = gs.currentSystem();
    if (!gs.isScanned() && sys.planets.length) {
      for (let i = 0; i < 4 && s.resources.charge < gs.scanCost() && s.resources.fuel > 11 && !s.gameOver; i++) gs.drift();
      if (!s.gameOver) gs.scan({ match: player.scan });
    }
    if (s.gameOver) break;
    for (const p of sys.planets) if (gs.lifeVisible(p) && !s.sampledPlanets[p.id]) gs.sample(p);
    if (s.originFound) break;
    const q = originProgress(s, gs.baseSeedInt);
    if (q.bearings && log.firstBearing === null) log.firstBearing = s.stats.jumpsMade;
    if (q.bearings >= 3 && log.threeBearings === null) { log.threeBearings = s.stats.jumpsMade; log.leftAtThree = q.left; }
    if (q.pinpointed && log.sure === null) log.sure = s.stats.jumpsMade;
    if (gs.starAction()?.ok) gs.useStar();
    if (gs.isScanned()) {
      for (const p of sys.planets) {
        while (!s.gameOver) {
          const v = gs.drillPreview(p);
          if (v.blocked || v.risk > player.drill) break;
          gs.drillPass(p);
          if (!s.drill) break;
        }
        if (s.gameOver) break;
        if (s.drill) gs.haulDrill();
      }
    }
    if (s.gameOver) break;
    if (gs.unchartedNearby().length > 1 && s.resources.charge >= 3) gs.survey();
    for (let i = 0; player.drift && i < 8 && !s.gameOver; i++) {
      const low = (s.resources.fuel < 24 && s.buffers.ore > 1) || (s.resources.oxygen < 16 && (s.buffers.ice > 1 || s.buffers.water > 1)) || (s.resources.food < 14 && s.buffers.water > 1);
      if (!low) break;
      gs.drift();
    }
    if (s.gameOver) break;

    const now = originProgress(s, gs.baseSeedInt);
    const fits = candidates(s, gs.baseSeedInt);
    const sure = now.pinpointed ? getSystem(gs.baseSeedInt, gs.originId()) : null;
    // Aim for the middle of what is left, or simply along the first wedge.
    let aim = sure?.pos || null;
    if (!aim && fits.length && (now.bearings > 1 || fits.length < 30)) {
      aim = fits.reduce((a, c) => { const d = distanceLy(sys.pos, c.pos); return !a || d < a.d ? { ...c.pos, d } : a; }, null);
      const mid = { x: fits.reduce((n, c) => n + c.pos.x, 0) / fits.length, y: fits.reduce((n, c) => n + c.pos.y, 0) / fits.length };
      if (aim.d > 30) aim = mid;
    }
    const wedge = bearings(s, gs.baseSeedInt).find((b) => b.family === 'carbon');
    const fit = new Set(fits.map((c) => c.id));
    let best = null;
    for (const id of new Set([...Object.keys(s.discoveries), ...fit])) {
      if (id === sys.id) continue;
      const pv = gs.previewJump(id);
      if (!pv.canAfford) continue;
      const t = getSystem(gs.baseSeedInt, id);
      const known = !!s.discoveries[id];
      const been = s.stats.systemsVisited.includes(id);
      const clues = gs.clues(id);
      let v = (been ? -60 : 0) - pv.cost.fuel * 0.6 - (pv.fuelAfter < 5 ? 10 : 0);
      if (known) v += (hintsAtLife(clues) ? 14 : 0) + (clues.includes('metals') ? 5 : 0) + (clues.includes('water') ? 3 : 0) + Math.min(4, t.planets.length);
      if (aim) v += (distanceLy(sys.pos, aim) - distanceLy(t.pos, aim)) * (sure ? 2 : 1);
      else if (wedge) v += Math.cos(Math.atan2(t.pos.y - sys.pos.y, t.pos.x - sys.pos.x) - wedge.angle) * 5;
      if (now.bearings && fit.has(id)) v += known ? 40 : 6;
      // The card shows what would be left. Only a careless player ignores it.
      if (player.drift && (pv.after.oxygen <= 0 || pv.after.food <= 0)) v -= 60;
      if (sure && id === sure.id) v = 1e4;
      if (!best || v > best.v) best = { id, v };
    }
    if (best) gs.jump(best.id);
    else if (s.buffers.ore > 0.5) gs.drift();
    else if (gs.canBurn()) gs.burnHydrogen();
    else if (!gs.beacon().ok) gs.drift();
  }
  return { gs, save: s, log };
}

export { getSystem, distanceLy, originProgress, bearings, candidates };

/**
 * Keeps a finished search going for the other Origins, by the old roads.
 * The player tops up, takes a road, then follows the marked star or the wedge.
 */
export function playOn(run, player = PLAYERS.careful, maxJumps = 120) {
  const { gs, save: s } = run;
  const total = () => 1 + Object.keys(s.originsFound).length;
  let guard = 0;
  while (!s.gameOver && total() < 4 && s.stats.jumpsMade < maxJumps && guard++ < 260) {
    if (s.pendingEvent) gs.answerEvent(gs.pendingEvent().choices.findIndex((c) => !c.cost));
    while (pendingOffers(s)) { const o = gs.offer().find((u) => u.cost <= s.buffers.hydrogen); if (!o) break; gs.installUpgrade(o.key); }
    const sys = gs.currentSystem();
    for (let i = 0; i < 4 && !gs.isScanned() && s.resources.charge < gs.scanCost() && s.resources.fuel > 11 && !s.gameOver; i++) gs.drift();
    if (!s.gameOver && !gs.isScanned()) gs.scan({ match: player.scan });
    if (s.gameOver) break;
    for (const p of sys.planets) if (gs.lifeVisible(p) && !s.sampledPlanets[p.id]) gs.sample(p);
    if (gs.starAction()?.ok) gs.useStar();
    if (gs.isScanned()) {
      for (const p of sys.planets) {
        while (!s.gameOver) { const v = gs.drillPreview(p); if (v.blocked || v.risk > player.drill) break; gs.drillPass(p); if (!s.drill) break; }
        if (s.gameOver) break;
        if (s.drill) gs.haulDrill();
      }
    }
    if (s.gameOver) break;
    if (gs.unchartedNearby().length > 1 && s.resources.charge >= 3) gs.survey();
    for (let i = 0; i < 8 && !s.gameOver; i++) {
      const low = (s.resources.fuel < 26 && s.buffers.ore > 1) || (s.resources.oxygen < 18 && (s.buffers.ice > 1 || s.buffers.water > 1)) || (s.resources.food < 16 && s.buffers.water > 1);
      if (!low) break;
      gs.drift();
    }
    if (s.gameOver) break;
    const road = gs.roads().find((r) => r.canAfford);
    if (road) { run.chasing = road.family; gs.takeRoad(road.family); continue; }
    const left = gs.stillOutThere();
    const q = left.find((x) => x.family === run.chasing) || left.find((x) => x.pinpointed) || left[0];
    if (!q) break;
    run.chasing = q.family;
    const goal = q.pinpointed ? getSystem(gs.baseSeedInt, gs.originId(q.family)) : null;
    const wedge = bearings(s, gs.baseSeedInt).find((b) => b.family === q.family);
    let best = null;
    for (const id of new Set([...Object.keys(s.discoveries), ...(goal ? [goal.id] : [])])) {
      if (id === sys.id) continue;
      const pv = gs.previewJump(id);
      if (!pv.canAfford) continue;
      const t = getSystem(gs.baseSeedInt, id);
      const clues = gs.clues(id);
      let v = (s.stats.systemsVisited.includes(id) ? -60 : 0) - pv.cost.fuel * 0.5 - (pv.fuelAfter < 5 ? 10 : 0) + (clues.includes('odd') ? 26 : 0) + (clues.includes('metals') ? 5 : 0) + (clues.includes('water') ? 4 : 0);
      if (goal) v += (distanceLy(sys.pos, goal.pos) - distanceLy(t.pos, goal.pos)) * 2;
      else if (wedge) v += Math.cos(Math.atan2(t.pos.y - wedge.pos.y, t.pos.x - wedge.pos.x) - wedge.angle) * 12;
      if (goal && id === goal.id) v = 1e4;
      if (!best || v > best.v) best = { id, v };
    }
    if (best) gs.jump(best.id);
    else if (s.buffers.ore > 0.5) gs.drift();
    else if (gs.canBurn()) gs.burnHydrogen();
    else if (!gs.beacon().ok) gs.drift();
  }
  return { ...run, origins: total() };
}
