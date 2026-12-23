// Headless checks of the rules. No dependencies: npm test
import fs from 'node:fs';
import path from 'node:path';
import { fileURLToPath } from 'node:url';
import assert from 'node:assert/strict';
import {
  newRun, play, PLAYERS, getSystem, distanceLy, originProgress, bearings, candidates,
} from './headless.mjs';
import {
  fitOf, score, allFound, planetsCounted,
} from '../js/systems/origin.js';
import { capFor } from '../js/systems/resources.js';
import { computeJumpCost } from '../js/systems/travel.js';
import { SIGNS_OF_LIFE } from '../js/systems/clues.js';
import { weekId, weeklyTwist, streakOf } from '../js/systems/calendar.js';
import { TWISTS } from '../js/data/twists.js';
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
import { APP_VERSION } from '../js/version.js';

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
  const listed = new Set([...sw.matchAll(/^ {2}'([^']+)',\r?$/gm)].map((m) => m[1]));
  const walk = (dir) => fs.readdirSync(path.join(root, dir), { withFileTypes: true }).flatMap((e) => (e.isDirectory() ? walk(`${dir}/${e.name}`) : [`${dir}/${e.name}`]));
  const onDisk = [...walk('js'), ...walk('css'), ...walk('assets')].filter((f) => /\.(js|css|woff2|svg|png)$/.test(f) && !f.includes('/share') && !f.includes('/shots/'));
  for (const f of onDisk) assert.ok(listed.has(f), `add ${f} to sw.js`);
  for (const f of listed) assert.ok(f === './' || fs.existsSync(path.join(root, f)), `${f} is listed but missing`);
});
test('what gets published has every file the game needs', () => {
  const workflow = fs.readFileSync(path.join(root, '.github/workflows/pages.yml'), 'utf8');
  const copied = workflow.match(/cp -r (.+) _site\//)[1].split(' ');
  const needed = [...fs.readFileSync(path.join(root, 'sw.js'), 'utf8').matchAll(/^ {2}'([^'/]+)[^']*',\r?$/gm)].map((m) => m[1]).filter((f) => f !== '.');
  for (const f of ['index.html', 'sw.js', ...needed]) assert.ok(copied.includes(f), `add ${f} to .github/workflows/pages.yml`);
});
test('the version is the same everywhere', () => {
  const json = (f) => JSON.parse(fs.readFileSync(path.join(root, f), 'utf8')).version;
  assert.equal(json('package.json'), APP_VERSION);
  assert.equal(json('package-lock.json'), APP_VERSION);
  // sw.js reads the live version out of the file with this
  assert.equal(fs.readFileSync(path.join(root, 'js/version.js'), 'utf8').match(/APP_VERSION = '([^']+)'/)?.[1], APP_VERSION);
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
  // a phone saving power holds everything to 30 frames a second, however little is drawn
  const saving = { mode: 'auto', level: null, area: 0, at: 0 };
  assert.equal(run(saving, 1 / 30, 5e6).level, 'high');
  assert.equal(saving.level, 'high');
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
test('air costs more far from home, until an Origin is found', () => {
  const gs = newRun('deep');
  const s = gs.save;
  const far = getSystemsInRadius(gs.baseSeedInt, gs.currentSystem().pos, 100).map((x) => ({ ...x, d: distanceLy(x.pos, gs.currentSystem().pos) })).sort((a, b) => b.d - a.d)[0];
  assert.ok(gs.farCost(far.id) >= 8);
  assert.equal(gs.farCost(gs.unchartedNearby()[0].id), 0);
  s.originFound = true;
  assert.equal(gs.farCost(far.id), 0);
  s.originFound = false;
  s.rules = 4; // runs from before keep their costs
  assert.equal(gs.farCost(far.id), 0);
});
test('the jump card promises what the ship arrives with', () => {
  for (const seed of seeds(20, 'arrive')) {
    const gs = newRun(seed);
    Object.assign(gs.save.resources, { oxygen: 7, food: 5 });
    const id = gs.unchartedNearby().map((x) => x.id).find((x) => gs.previewJump(x).canAfford);
    if (!id) continue;
    const said = gs.arrivalAfter(gs.previewJump(id).cost);
    gs.jump(id);
    for (const k of ['fuel', 'oxygen', 'food']) assert.ok(Math.abs(gs.save.resources[k] - said[k]) < 1e-9, `${seed} ${k}`);
  }
});
test('each ship has a rule of its own, and older runs keep the old ships', () => {
  const at = (shipClass) => newRun('ships', { shipClass });
  const [std, scan, haul] = ['standard', 'scanner', 'efficient'].map(at);
  assert.ok(std.save.buffers.ice > 0 && scan.save.buffers.ice === 0);
  std.save.moduleDisabled = { key: 'reactor', cyclesLeft: 3 };
  assert.ok(std.canRepair());
  assert.ok(capFor(scan.save, 'ore') < capFor(std.save, 'ore'));
  assert.ok(capFor(haul.save, 'oxygen') < capFor(std.save, 'oxygen') && haul.save.resources.oxygen <= capFor(haul.save, 'oxygen'));
  // the long-hauler pays the same for every light-year
  const cost = (gs, ly) => computeJumpCost(gs.save, ly, null).fuel;
  assert.ok(Math.abs((cost(haul, 40) - cost(haul, 30)) - (cost(haul, 12) - cost(haul, 2))) < 1e-9);
  assert.ok(cost(std, 40) - cost(std, 30) > cost(std, 12) - cost(std, 2));
  scan.save.rules = 4;
  assert.equal(capFor(scan.save, 'ore'), 30);
});
test('the scanner ship counts planets from afar, and only truly', () => {
  let ruledOut = 0;
  for (const seed of seeds(12, 'far')) {
    const gs = newRun(seed, { shipClass: 'scanner' });
    gs.survey();
    for (const { id, pos } of getSystemsInRadius(gs.baseSeedInt, gs.currentSystem().pos, gs.sensorRange() * 2)) {
      if (gs.save.discoveries[id]) continue;
      const three = getSystem(gs.baseSeedInt, id).planets.length === 3;
      assert.ok(planetsCounted(gs.save, pos));
      const { fits } = fitOf(gs.save, gs.baseSeedInt, id);
      if (!three) { assert.ok(!fits); ruledOut += 1; }
    }
    assert.ok(fitOf(gs.save, gs.baseSeedInt, gs.originId()).fits);
  }
  assert.ok(ruledOut > 50, String(ruledOut));
});
test('conditions do what they say, and never touch older runs', () => {
  const at = (twist) => newRun('twist', { twist });
  assert.equal(capFor(at('thin-air').save, 'oxygen'), 22);
  const silent = at('radio-silence');
  assert.equal(silent.beaconMax(), 0);
  silent.save.stranded = true;
  assert.ok(!silent.beacon().ok);
  assert.ok(!silent.commissionOffer().some((c) => c.key === 'no-beacons'));
  const quiet = at('quiet-sky');
  quiet.survey();
  for (const id of Object.keys(quiet.save.discoveries)) assert.ok(!quiet.clues(id).some((c) => SIGNS_OF_LIFE.includes(c)));
  const old = at('old-charts');
  assert.ok(Object.keys(old.save.discoveries).length > 8 && old.save.resources.fuel < 20);
  const thin = at('thin-air');
  thin.save.rules = 4;
  assert.equal(capFor(thin.save, 'oxygen'), 30);
  const plain = at(null);
  assert.equal(score({ ...plain.save, originFound: true, twist: 'thin-air' }) - score({ ...plain.save, originFound: true }), 150);
  for (const t of TWISTS) assert.ok(ACHIEVEMENTS.some((a) => a.key === t.unlock), t.key);
  // under every one of them the search can still be won
  for (const t of TWISTS) assert.ok(seeds(8, 'tw').some((x) => play(x, PLAYERS.careful, { twist: t.key }).save.originFound), t.key);
});
test('days, weeks and streaks are counted right', () => {
  assert.equal(weekId(new Date(2026, 11, 22)), '2026-W52');
  assert.equal(weekId(new Date(2027, 0, 1)), '2026-W53');
  assert.equal(weekId(new Date(2027, 0, 4)), '2027-W01');
  const weeks = Array.from({ length: 160 }, (_, i) => weeklyTwist(`weekly-${weekId(new Date(2026, 11, 21 + i * 7))}`));
  weeks.forEach((t, i) => { assert.ok(t); assert.notEqual(t, weeks[i - 1], `week ${i}`); });
  assert.equal(new Set(weeks).size, TWISTS.length);
  const played = { '2026-12-20': 1, '2026-12-21': 1, '2026-12-22': 1, '2026-12-18': 1 };
  assert.equal(streakOf(played, new Date(2026, 11, 22)), 3);
  assert.equal(streakOf(played, new Date(2026, 11, 23)), 3); // today is still open
  assert.equal(streakOf(played, new Date(2026, 11, 24)), 0);
  const gs = newRun('weekly-2026-W52', { twist: 'nonsense' });
  assert.equal(gs.save.twist, weeklyTwist('weekly-2026-W52'));
  gs.save.originFound = true;
  gs.finishRun();
  assert.ok(gs.global.weekly['2026-W52'].score > 0);
});
test('notes on the map are only notes', () => {
  const gs = newRun('marks');
  const before = JSON.stringify(gs.save);
  gs.mark(gs.originId(), 'out');
  assert.ok(fitOf(gs.save, gs.baseSeedInt, gs.originId()).fits);
  gs.mark(gs.originId(), 'pin');
  assert.equal(gs.save.marks[gs.originId()], 'pin');
  gs.mark(gs.originId(), 'pin');
  assert.equal(JSON.stringify({ ...gs.save, lastPlayedAt: 0 }), JSON.stringify({ ...JSON.parse(before), lastPlayedAt: 0 }));
});
test('a save that fails is reported once, and so is the next that works', () => {
  const gs = newRun('full');
  const said = [];
  gs.on('saved', (ok) => said.push(ok));
  const { setItem } = localStorage;
  try {
    localStorage.setItem = () => { throw new Error('full'); };
    gs.persistSave(); gs.persistSave();
  } finally { localStorage.setItem = setItem; }
  gs.persistSave(); gs.persistSave();
  assert.deepEqual(said, [false, true]);
});
test('most sensible players find the Origin', () => {
  const won = runs.filter((r) => r.save.originFound).length / runs.length;
  assert.ok(won > 0.7, `${Math.round(won * 100)}%`);
});

console.log(failed ? `\n${failed} failed` : '\nAll good.');
process.exit(failed ? 1 : 0);
