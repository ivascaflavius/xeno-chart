// Headless checks of the rules. No dependencies: npm test
import fs from 'node:fs';
import path from 'node:path';
import { fileURLToPath } from 'node:url';
import assert from 'node:assert/strict';
import {
  newRun, play, PLAYERS, getSystem, distanceLy, originProgress, bearings, candidates,
} from './headless.mjs';
import { fitOf, score, allFound } from '../js/systems/origin.js';
import { roadExit } from '../js/systems/roads.js';
import { playOn } from './headless.mjs';
import { veinPass } from '../js/systems/drill.js';
import { planetStats } from '../js/procgen/stats.js';
import { getSystemsInRadius } from '../js/procgen/galaxy.js';
import { ORIGIN_MAX_FROM_START_LY, STAR_CLASSES, PLANET_CLASSES, ACHIEVEMENTS } from '../js/data/constants.js';
import { EVENTS, FOLLOW_UPS, APPROACH } from '../js/data/events.js';
import { COMMISSIONS } from '../js/data/commissions.js';
import { normalizeSave, validateSave } from '../js/data/schema.js';
import { SCAN_CLEAN_MATCH } from '../js/data/constants.js';
import * as saveManager from '../js/save/saveManager.js';
import { bandOf } from '../js/systems/tuning.js';
import { createQuality, ratios } from '../js/render/quality.js';

const root = path.dirname(path.dirname(fileURLToPath(import.meta.url)));
let failed = 0;
function test(name, fn) {
  try { fn(); console.log(`ok    ${name}`); } catch (e) { failed += 1; console.log(`FAIL  ${name}\n      ${e.message.split('\n').slice(0, 4).join('\n      ')}`); }
}
const seeds = (n, tag = 's') => Array.from({ length: n }, (_, i) => `${tag}${i}`);

test('what the genomes say about the Origin is true on 400 charts', () => {
  for (const seed of seeds(400)) {
    const gs = newRun(seed);
    const o = getSystem(gs.baseSeedInt, gs.originId());
    assert.ok(o.star.stable && o.planets.length === 3, `${seed}: star or planet count`);
    assert.ok(distanceLy(o.pos, gs.currentSystem().pos) <= ORIGIN_MAX_FROM_START_LY, `${seed}: too far`);
  }
});

const runs = seeds(60, 'run').map((s) => play(s, PLAYERS.casual));
test('the Origin always fits the evidence, until it is found', () => {
  for (const { gs, save } of runs) {
    if (save.originFound) continue;
    if (!bearings(save, gs.baseSeedInt).some((b) => b.family === 'carbon')) continue;
    assert.ok(candidates(save, gs.baseSeedInt).some((c) => c.id === gs.originId()), save.seed);
  }
  for (const seed of seeds(25, 'step')) {
    // and at every step along the way
    const gs = newRun(seed);
    for (let i = 0; i < 12 && !gs.save.gameOver; i++) {
      if (gs.save.pendingEvent) gs.answerEvent(gs.pendingEvent().choices.findIndex((c) => !c.cost));
      gs.save.resources = { fuel: 40, charge: 40, oxygen: 30, food: 30 };
      if (!gs.isScanned() && gs.currentSystem().planets.length) gs.scan({ match: 0.95 });
      for (const p of gs.currentSystem().planets) if (gs.lifeVisible(p) && !gs.save.sampledPlanets[p.id] && !p.life.isOrigin) gs.sample(p);
      if (gs.starAction()?.fix) gs.useStar();
      gs.save.resources.charge = 40;
      gs.survey();
      if (bearings(gs.save, gs.baseSeedInt).some((b) => b.family === 'carbon')) assert.ok(fitOf(gs.save, gs.baseSeedInt, gs.originId()).fits, `${seed} jump ${i}`);
      const next = Object.keys(gs.save.discoveries).find((id) => !gs.save.stats.systemsVisited.includes(id) && id !== gs.originId() && gs.previewJump(id).canAfford);
      if (!next) break;
      gs.jump(next);
    }
  }
});
test('Expedition never gives the Origin away; Relaxed marks it at three bearings', () => {
  for (const { gs, save, log } of runs) {
    if (log.leftAtThree > 1 && log.sure !== null) assert.ok(log.sure >= log.threeBearings);
    const q = originProgress({ ...save, difficulty: 'relaxed', originFound: false }, gs.baseSeedInt);
    assert.equal(q.pinpointed, q.bearings >= 3);
  }
});
test('more evidence never brings a ruled-out star back', () => {
  const { gs, save } = runs.find((r) => bearings(r.save, r.gs.baseSeedInt).filter((b) => b.family === 'carbon').length >= 3);
  const ids = Object.keys(save.lifeDiscoveries);
  let before = null;
  for (let n = 1; n <= ids.length; n++) {
    const part = { ...save, createdAt: n, lifeDiscoveries: Object.fromEntries(ids.slice(0, n).map((k) => [k, save.lifeDiscoveries[k]])) };
    const now = new Set(candidates(part, gs.baseSeedInt).map((c) => c.id));
    if (before?.size) for (const id of now) assert.ok(before.has(id));
    before = now;
  }
});
test('the same seed and choices give the same run', () => {
  const strip = (s) => JSON.stringify({ ...s, createdAt: 0, lastPlayedAt: 0 });
  for (const s of ['alpha', 'beta', 'gamma']) assert.equal(strip(play(s).save), strip(play(s).save));
});
test('planets get colder with distance from their star', () => {
  const gs = newRun('warm');
  for (const { id } of getSystemsInRadius(gs.baseSeedInt, gs.currentSystem().pos, 150)) {
    const t = getSystem(gs.baseSeedInt, id).planets.map((p) => planetStats(p).surfaceTempK);
    for (let i = 1; i < t.length; i++) assert.ok(t[i] <= t[i - 1], `${id}: ${t.join(', ')}`);
  }
});
test('no encounter can trap a player with empty tanks', () => {
  for (const e of [...EVENTS, ...FOLLOW_UPS, ...APPROACH]) assert.ok(e.choices.some((c) => !c.cost), e.id);
  const flags = new Set(EVENTS.flatMap((e) => e.choices.map((c) => c.flag)).filter(Boolean));
  for (const e of FOLLOW_UPS) assert.ok(flags.has(e.needs), `${e.id} can never happen`);
  const ids = [...EVENTS, ...FOLLOW_UPS, ...APPROACH].map((e) => e.id);
  assert.equal(new Set(ids).size, ids.length);
});
test('tanks and holds never leave their limits', () => {
  for (const { save } of runs) for (const v of [...Object.values(save.resources), ...Object.values(save.buffers)]) assert.ok(Number.isFinite(v) && v >= 0 && v <= 60);
});
test('fill the hold matches doing it by hand', () => {
  let checked = 0;
  for (const seed of seeds(40, 'fill')) {
    const a = newRun(seed);
    a.scan({ match: 0.95 });
    const plan = a.planFill();
    if (!plan) continue;
    const b = newRun(seed);
    b.scan({ match: 0.95 });
    const r = a.fillHold();
    assert.ok(r.ok);
    assert.equal(a.planFill(), null, 'one tap does it all');
    assert.equal(new Set(r.worked).size, r.worked.length);
    if (r.collapses) continue;
    for (const [m, g] of Object.entries(plan.gain)) assert.ok(Math.abs(g - (r.hauled[m] || 0)) < 0.2, 'the button promises what it brings');
    for (const { planet, passes } of plan.sites) { for (let i = 0; i < passes; i++) if (b.drillPass(planet).collapsed) break; if (b.save.drill) b.haulDrill(); }
    assert.deepEqual(a.save.buffers, b.save.buffers);
    assert.equal(a.save.cycle, b.save.cycle);
    checked += 1;
  }
  assert.ok(checked > 20);
});
test('rich veins exist and pay', () => {
  const gs = newRun('vein');
  const all = getSystemsInRadius(gs.baseSeedInt, gs.currentSystem().pos, 120).flatMap(({ id }) => getSystem(gs.baseSeedInt, id).planets);
  const share = all.filter((p) => veinPass(gs.baseSeedInt, p.id) !== null).length / all.length;
  assert.ok(share > 0.15 && share < 0.3, String(share));
});
test('commissions can be taken before the first jump and settle once', () => {
  const gs = newRun('comm');
  const [offer] = gs.commissionOffer();
  assert.ok(gs.takeCommission(offer.key).ok);
  assert.ok(!gs.takeCommission(offer.key).ok);
  assert.equal(new Set(COMMISSIONS.map((c) => c.key)).size, COMMISSIONS.length);
  for (const c of COMMISSIONS) assert.ok(c.atOrigin || c.progress, c.key);
});
test('a star with no planets logs itself and offers something', () => {
  let lone = 0;
  for (const seed of seeds(12, 'lone')) {
    const gs = newRun(seed);
    for (const { id } of getSystemsInRadius(gs.baseSeedInt, gs.currentSystem().pos, 40)) {
      const t = getSystem(gs.baseSeedInt, id);
      if (t.planets.length || t.star.class === 'BH') continue;
      const at = newRun(seed);
      at.save.discoveries[id] = { tier: 'long' };
      at.save.resources.fuel = 400;
      at.save.resources.charge = 10;
      assert.ok(at.jump(id).ok);
      assert.ok(at.isScanned() && at.save.codex.stellar[t.star.class], `${seed} ${id}`);
      const before = Object.keys(at.save.discoveries).length;
      const long = at.starAction()?.reveal;
      assert.ok(at.useStar().ok, `${seed} ${id} ${t.star.class}`);
      if (long) assert.ok(at.save.resources.charge > 15 && Object.keys(at.save.discoveries).length > before);
      assert.equal(at.starAction(), null);
      lone += 1;
    }
  }
  assert.ok(lone > 20, String(lone));
});
test('hydrogen can be burned, but not from an empty bay', () => {
  const gs = newRun('burn');
  gs.save.resources.fuel = 1;
  assert.ok(!gs.burnHydrogen().ok);
  gs.save.buffers.hydrogen = 6;
  assert.ok(gs.burnHydrogen().ok);
  assert.ok(gs.save.resources.fuel > 5 && gs.save.buffers.hydrogen < 1.01);
});
test('saves from before version 4 load and keep their old rules', () => {
  const gs = newRun('old');
  const old = JSON.parse(JSON.stringify(gs.save));
  for (const k of ['rules', 'story', 'starsUsed', 'pulsarFixes', 'commission', 'tutorial']) delete old[k];
  for (const k of ['fuelSpent', 'lyByFuel', 'wormholeJumps', 'drillPasses', 'collapses', 'expectedCollapses']) delete old.stats[k];
  old.version = 3;
  assert.ok(validateSave(old));
  const s = normalizeSave(old);
  assert.equal(s.rules, 3);
  assert.equal(s.stats.collapses, 0);
  gs.importSave(s, 0);
  assert.equal(originProgress(gs.save, gs.baseSeedInt).deduce, false);
  const near = gs.unchartedNearby()[0];
  assert.equal(gs.previewJump(near.id).cost.oxygen, 2);
  assert.ok(gs.scan({ match: 0.95 }).ok);
});
{
  const { STAR_LORE, PLANET_LORE } = await import('../js/data/lore.js');
  test('every star and planet has a codex text and a hint', () => {
    for (const c of STAR_CLASSES) assert.ok(STAR_LORE[c.key]?.text && STAR_LORE[c.key]?.hint, c.key);
    for (const k of [...PLANET_CLASSES.map((c) => c.key), 'hot-jupiter', 'binary-planet']) assert.ok(PLANET_LORE[k]?.text && PLANET_LORE[k]?.hint, k);
    assert.equal(new Set(ACHIEVEMENTS.map((a) => a.key)).size, ACHIEVEMENTS.length);
  });
}
test('the offline list matches the files on disk', () => {
  const sw = fs.readFileSync(path.join(root, 'sw.js'), 'utf8');
  const listed = new Set([...sw.matchAll(/^ {2}'([^']+)',$/gm)].map((m) => m[1]));
  const walk = (dir) => fs.readdirSync(path.join(root, dir), { withFileTypes: true }).flatMap((e) => (e.isDirectory() ? walk(`${dir}/${e.name}`) : [`${dir}/${e.name}`]));
  const onDisk = [...walk('js'), ...walk('css'), ...walk('assets')].filter((f) => /\.(js|css|woff2|svg|png)$/.test(f) && !f.includes('/share') && !f.includes('/shots/'));
  for (const f of onDisk) assert.ok(listed.has(f), `add ${f} to sw.js`);
  for (const f of listed) assert.ok(f === './' || fs.existsSync(path.join(root, f)), `${f} is listed but missing`);
});
test('the page preloads every script the game imports, and nothing else', () => {
  const seen = new Set(['js/main.js']);
  for (const f of seen) {
    for (const [, target] of fs.readFileSync(path.join(root, f), 'utf8').matchAll(/from\s+'(\.[^']+)'/g)) seen.add(path.posix.join(path.posix.dirname(f), target));
  }
  const html = fs.readFileSync(path.join(root, 'index.html'), 'utf8');
  const listed = [...html.matchAll(/rel="modulepreload" href="\.\/([^"]+)"/g)].map((m) => m[1]);
  assert.deepEqual(listed.sort(), [...seen].sort());
});
test('saves from when the game was called Xeno-Chart move to the new name', () => {
  const real = globalThis.localStorage;
  const start = (limit = Infinity) => {
    const m = new Map();
    const size = (k, v) => [...m].reduce((n, [q, w]) => n + (q === k ? 0 : w.length), v.length);
    globalThis.localStorage = {
      getItem: (k) => m.get(k) ?? null, removeItem: (k) => m.delete(k), setItem: (k, v) => { if (size(k, String(v)) > limit) throw new Error('full'); m.set(k, String(v)); },
    };
    return m;
  };
  try {
    const gs = newRun('moving');
    const { save, global } = gs;
    const text = JSON.stringify(save);
    // all of it moves, nothing changes, nothing is left behind
    let m = start();
    m.set('xeno-chart:save:slot1', text);
    m.set('xeno-chart:global', JSON.stringify({ ...global, commanderName: 'Ada' }));
    assert.equal(JSON.stringify(saveManager.loadSave(1)), text);
    assert.equal(saveManager.loadGlobal().commanderName, 'Ada');
    assert.deepEqual([...m.keys()].sort(), ['xeno-voyage:global', 'xeno-voyage:save:slot1']);
    // a deleted expedition stays deleted
    m.set('xeno-chart:save:slot1', text);
    saveManager.deleteSave(1);
    assert.equal(saveManager.loadSave(1), null);
    // what is already under the new name wins
    m = start();
    m.set('xeno-chart:global', JSON.stringify({ ...global, commanderName: 'Old' }));
    m.set('xeno-voyage:global', JSON.stringify({ ...global, commanderName: 'New' }));
    assert.equal(saveManager.loadGlobal().commanderName, 'New');
    // no room for two copies: it still loads, and the next save finishes the move
    m = start(text.length * 1.5);
    m.set('xeno-chart:save:slot0', text);
    assert.equal(JSON.stringify(saveManager.loadSave(0)), text);
    assert.deepEqual([...m.keys()], ['xeno-chart:save:slot0']);
    assert.ok(saveManager.writeSave(0, JSON.parse(text)));
    assert.deepEqual([...m.keys()], ['xeno-voyage:save:slot0']);
    // no room at all: the old copy survives a failed save
    m = start(text.length + 5);
    m.set('xeno-chart:save:slot0', text);
    assert.equal(saveManager.writeSave(0, { ...JSON.parse(text), padding: 'x'.repeat(5000) }), false);
    assert.equal(m.get('xeno-chart:save:slot0'), text);
  } finally { globalThis.localStorage = real; }
});
test('a tuning band is lost a little below where it was won', () => {
  assert.equal(bandOf(SCAN_CLEAN_MATCH), 3);
  assert.equal(bandOf(SCAN_CLEAN_MATCH - 0.01), 2);
  assert.equal(bandOf(SCAN_CLEAN_MATCH - 0.01, 3), 3);
  assert.equal(bandOf(SCAN_CLEAN_MATCH - 0.05, 3), 2);
  assert.equal(bandOf(0), 0);
});
test('graphics settle on a level that keeps up, and remember it', () => {
  const run = (g, seconds, area) => { const q = createQuality(() => g, () => {}); for (let i = 0; i < 1200; i++) q.frame(seconds, area); return q; };
  const g = { mode: 'auto', level: null, area: 0, at: 0 };
  assert.equal(run(g, 1 / 60, 5e6).level, 'high');
  assert.equal(run(g, 1 / 25, 5e6).level, 'low');
  assert.equal(createQuality(() => g, () => {}).level, 'high'); // until it has seen the window
  assert.equal(run(g, 1 / 60, 5e6).level, 'low');
  assert.equal(run(g, 1 / 60, 1e6).level, 'high'); // another screen starts afresh
  assert.equal(run({ ...g, mode: 'medium' }, 1 / 25, 5e6).level, 'medium');
  const { gl, chart } = ratios({ gl: 2.4e6, glDpr: 1.25, dpr: 1.5 }, 3440, 1300, 1);
  assert.ok(gl < 1 && gl * gl * 3440 * 1300 < 2.41e6);
  assert.equal(chart, 1);
});
test('every import points at a real file', () => {
  const walk = (dir) => fs.readdirSync(path.join(root, dir), { withFileTypes: true }).flatMap((e) => (e.isDirectory() ? walk(`${dir}/${e.name}`) : [`${dir}/${e.name}`]));
  for (const f of walk('js')) {
    for (const [, target] of fs.readFileSync(path.join(root, f), 'utf8').matchAll(/from '(\.[^']+)'/g)) assert.ok(fs.existsSync(path.join(root, path.dirname(f), target)), `${f}: ${target}`);
  }
});
test('finding the Origin locks the win in', () => {
  const { gs, save } = runs.find((r) => r.save.originFound);
  const s = JSON.parse(JSON.stringify(save));
  const before = score(s);
  s.stats.jumpsMade += 30;
  assert.equal(score(s), before);
  assert.equal(s.stats.originJump, save.stats.originJump);
  gs.adopt(JSON.parse(JSON.stringify(save)), 0);
  const speed = gs.save.stats.originJump;
  gs.save.resources = { fuel: 40, charge: 40, oxygen: 0.5, food: 30 };
  gs.save.buffers = { ore: 0, ice: 0, water: 0, hydrogen: 0 };
  gs.save.pendingEvent = null;
  for (let i = 0; i < 12 && !gs.save.gameOver; i++) gs.drift();
  assert.ok(gs.save.gameOver && gs.save.originFound && gs.save.stats.originJump === speed);
  assert.ok(gs.global.runs.at(-1).won);
});
test('the old roads come out somewhere sensible on 150 charts', () => {
  for (const seed of seeds(150, 'road')) {
    const gs = newRun(seed);
    for (const f of ['carbon', 'silicon', 'mirror', 'polymer']) {
      const id = roadExit(gs.baseSeedInt, f);
      assert.ok(id, `${seed} ${f}`);
      const d = distanceLy(getSystem(gs.baseSeedInt, id).pos, getSystem(gs.baseSeedInt, gs.originId(f)).pos);
      assert.ok(d >= 6 && d <= 80, `${seed} ${f} ${d}`);
      assert.ok(!getSystem(gs.baseSeedInt, id).originFamily);
    }
  }
});
test('each Origin found points at the others, and two of them mark the rest', () => {
  const gs = newRun('cradle');
  const s = gs.save;
  s.originsFound.silicon = true;
  const at = (f) => originProgress(s, gs.baseSeedInt, f);
  assert.equal(at('mirror').bearings, 1);
  assert.ok(fitOf(s, gs.baseSeedInt, gs.originId()).fits);
  s.originsFound.mirror = true;
  assert.ok(at('polymer').pinpointed);
  for (const b of bearings(s, gs.baseSeedInt)) {
    const o = getSystem(gs.baseSeedInt, gs.originId(b.family)).pos;
    const gap = Math.atan2(o.y - b.pos.y, o.x - b.pos.x) - b.angle;
    assert.ok(Math.abs(Math.atan2(Math.sin(gap), Math.cos(gap))) <= b.spread + 1e-9);
  }
});
test('the longer game can be finished', () => {
  const won = seeds(24, 'on').map((x) => play(x)).filter((r) => r.save.originFound).map((r) => playOn(r));
  const all = won.filter((r) => allFound(r.save));
  assert.ok(all.length / won.length > 0.6, `${all.length} of ${won.length}`);
  all[0].gs.save.gameOver = false;
  all[0].gs.finishRun();
  assert.equal(all[0].save.gameOverReason, 'convergence');
});
test('most sensible players find the Origin', () => {
  const won = runs.filter((r) => r.save.originFound).length / runs.length;
  assert.ok(won > 0.7, `${Math.round(won * 100)}%`);
});

console.log(failed ? `\n${failed} failed` : '\nAll good.');
process.exit(failed ? 1 : 0);
