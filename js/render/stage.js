// The live scene behind the whole game. One camera covers everything, from
// forty light-years across down to a single planet, so moving between galaxy,
// system and planet is always a zoom and never a cut.
//
// Two stacked canvases: WebGL for sky, stars and worlds; 2D on top for the
// chart itself (rings, bearings, labels, the ship). The stage only reads game
// state. Taps come back out through `handlers`.
//
// This file owns the loop and what the rest of the game may ask of the scene.
// The drawing lives in scene/: camera, sky, system, map, effects, input.

import { GRID_SPACING_LY as GRID_LY } from '../data/constants.js';
import { candidates, deduces, nearness } from '../systems/origin.js';
import { chemColor } from './lifeArt.js';
import { createQuality, ratios } from './quality.js';
import { createRenderer } from './gl/renderer.js';
import { distanceLy } from '../procgen/galaxy.js';
import { galaxyShape, isSpiral } from '../procgen/shape.js';
import { starCss } from './looks.js';
import { useRenderer } from './thumbs.js';
import { addCamera } from './scene/camera.js';
import { addSky } from './scene/sky.js';
import { addGalaxyArt } from './scene/galaxyArt.js';
import { addEffects } from './scene/effects.js';
import { addSystem } from './scene/system.js';
import { addMap } from './scene/map.js';
import { addInput } from './scene/input.js';
import { BRASS, GALAXY_MAX, INK, clamp, galaxyMin, reducedMotion, smooth } from './scene/common.js';

export function createStage(glCanvas, canvas, gs, handlers) {
  const renderer = createRenderer(glCanvas);
  const quality = createQuality(() => gs.global.graphics, () => gs.persistGlobal());
  const g = canvas.getContext('2d');

  // What the parts in scene/ share. Each one adds its functions to it, and a
  // part may use another's: at once when it was added earlier, else through st.
  const st = {
    gs,
    canvas,
    g,
    renderer,
    quality,
    handlers,
    lit: false, // WebGL is there and its shaders are ready
    W: 1,
    H: 1,
    clock: 0,
    mode: 'menu',
    scene: 'menu', // 'menu' | 'flight'
    cam: { x: 0, y: 0, s: 14 },
    move: null, // camera flight in progress
    galaxyScale: 15,
    galaxyPos: null, // where the player left the chart, in ly
    userZoom: 1,
    insets: { l: 0, r: 0, t: 0, b: 0 },
    hover: null,
    hits: [],
    warp: null,
    surveyFx: null,
    scanFx: null,
    beam: null,
    cargo: null, // a haul rising to the ship, or a collapse spilling it
    menuLook: 0,
    probe: null, // a sampler on its way down
    arrival: null, // the entrance of a special star
    home: 0, // how close to the Origin the sky feels
  };
  addCamera(st);
  addSky(st);
  addGalaxyArt(st);
  addEffects(st);
  addSystem(st);
  addMap(st);
  addInput(st);
  const {
    centre, freeH, freeW, fly, stepCamera, stepWarp, targetFor, toPx,
    drawMenu, drawSky, paintPictures, drawArrival, drawWarp, drawSystem, drawGalaxy, drawRule, canSteer, zoomBy,
  } = st;

  let last = 0;
  let touched = 0; // when the player last did something, on the frame clock
  const REST_AFTER = 4000; // then every other frame is enough for a scene that only drifts
  let nudged = true;
  const nudge = () => { nudged = true; };
  for (const type of ['pointerdown', 'pointermove', 'wheel', 'keydown']) window.addEventListener(type, nudge, { passive: true });
  let insetTarget = { ...st.insets };
  let shake = 0;

  function resize() {
    const w = canvas.clientWidth;
    const h = canvas.clientHeight;
    if (!w || !h) return;
    const { gl: glDpr, chart: dpr } = ratios(quality.spec, w, h, window.devicePixelRatio || 1);
    st.W = w;
    st.H = h;
    const bw = Math.round(w * dpr);
    const bh = Math.round(h * dpr);
    if (canvas.width !== bw || canvas.height !== bh) { canvas.width = bw; canvas.height = bh; }
    const gw = Math.round(w * glDpr);
    const gh = Math.round(h * glDpr);
    if (glCanvas.width !== gw || glCanvas.height !== gh) { glCanvas.width = gw; glCanvas.height = gh; }
  }

  // Pages cover the scene, so there is no point in drawing it sixty times a
  // second under a blur. One last frame is kept as a small, soft picture.
  const still = document.createElement('canvas');
  still.id = 'still';
  still.setAttribute('aria-hidden', 'true');
  still.hidden = true;
  canvas.after(still);
  let covered = false;
  let paused = false;
  let onReady = null;
  const moving = () => !!(st.warp || st.surveyFx || st.scanFx || st.beam || st.cargo || st.probe);

  function freeze() {
    // Shrinking in halves averages the picture, which is what makes it look blurred.
    let from = [glCanvas, canvas];
    const small = Math.max(28, st.W / 14); // each of its pixels covers fourteen on screen
    let w = Math.max(small, st.W / 2);
    let h = Math.round((w * st.H) / st.W);
    while (true) {
      const c = w <= small ? still : document.createElement('canvas');
      c.width = Math.max(1, Math.round(w));
      c.height = Math.max(1, Math.round(h));
      const q = c.getContext('2d');
      q.fillStyle = INK;
      q.fillRect(0, 0, c.width, c.height);
      for (const f of from) q.drawImage(f, 0, 0, c.width, c.height);
      if (c === still) break;
      from = [c];
      w = Math.max(small, w / 2);
      h = (w * st.H) / st.W;
    }
    paused = true;
    still.hidden = false;
    document.body.classList.add('scene-still');
  }

  /** Runs again. Under a page the old picture stays up until the next one replaces it. */
  function resume() {
    if (!covered) { still.hidden = true; document.body.classList.remove('scene-still'); }
    if (!paused) return;
    paused = false;
    last = 0;
    quality.rest();
    requestAnimationFrame(frame);
  }
  let meter = null;

  function drawMeter(resting) {
    if (!gs.global.graphics.fps) { meter?.remove(); meter = null; return; }
    if (!meter) { meter = document.createElement('div'); meter.id = 'meter'; document.body.append(meter); }
    const label = `${resting ? 'resting' : `${quality.fps || '…'} fps`}, ${quality.level}, ${glCanvas.width} × ${glCanvas.height}`;
    if (meter.textContent !== label) meter.textContent = label;
  }

  function frame(now) {
    if (paused) return;
    // About sixty a second on faster screens. At 60 Hz this never skips one.
    if (quality.capped && last && now - last < 10.5) { requestAnimationFrame(frame); return; }
    if (!st.lit && renderer && !renderer.failed) {
      st.lit = renderer.poll();
      if (st.lit) useRenderer(renderer);
      else if (onReady) { requestAnimationFrame(frame); return; } // the loading screen is still up
    } else if (st.lit && renderer.gl.isContextLost()) st.lit = false;
    // Nobody is touching anything and nothing is under way: about thirty a second.
    if (nudged || moving() || st.move || st.arrival || onReady) { nudged = false; touched = now; }
    const resting = now - touched > REST_AFTER;
    if (resting && last && now - last < 30) { requestAnimationFrame(frame); return; }
    const raw = last ? (now - last) / 1000 : 0.016;
    last = now;
    const dt = Math.min(0.05, raw);
    st.clock += dt;
    // Slow on purpose says nothing about what the device can do.
    if (resting) quality.rest(); else quality.frame(raw, (canvas.clientWidth * canvas.clientHeight) || 1);
    resize();
    drawMeter(resting);

    for (const k of ['l', 'r', 't', 'b']) st.insets[k] += (insetTarget[k] - st.insets[k]) * (1 - Math.exp(-dt * 8));
    for (const [fx, d] of [[st.surveyFx, 1.5], [st.scanFx, 1.8], [st.beam, st.beam?.d || 1], [st.cargo, st.cargo?.d || 1], [st.probe, 2.7], [st.arrival, 3.4]]) if (fx) fx.k += dt / d;
    if (st.arrival?.k >= 1) st.arrival = null;
    if (st.probe?.k >= 1) { const f = st.probe; st.probe = null; f.done?.(); }
    if (st.scene === 'flight' && gs.save) st.home += (nearness(gs.save, gs.baseSeedInt) - st.home) * (1 - Math.exp(-dt * 1.2));
    if (st.cargo?.k >= 1) { const f = st.cargo; st.cargo = null; f.done?.(); }
    if (st.surveyFx?.k >= 1) { const f = st.surveyFx; st.surveyFx = null; f.done?.(); }
    if (st.scanFx?.k >= 1) { const f = st.scanFx; st.scanFx = null; f.done?.(); }
    if (st.beam?.k >= 1) { const f = st.beam; st.beam = null; f.done?.(); }
    shake = Math.max(0, shake - dt * 1.6);

    const ratio = canvas.width / st.W;
    g.setTransform(ratio, 0, 0, ratio, 0, 0);
    g.clearRect(0, 0, st.W, st.H);
    if (!st.lit) { g.fillStyle = INK; g.fillRect(0, 0, st.W, st.H); }
    st.hits = [];

    if (st.scene === 'flight' && gs.save) {
      if (st.warp) stepWarp(dt); else stepCamera(dt);
      paintPictures();
      if (shake > 0) {
        const c = 14 * shake * shake;
        g.translate(Math.sin(st.clock * 91) * c, Math.cos(st.clock * 77) * c);
      }
      drawSky();
      const deep = Math.log(st.cam.s);
      const chart = 1 - smooth(Math.log(70), Math.log(420), deep);
      const local = smooth(Math.log(100), Math.log(620), deep);
      if (local > 0.01 && !(st.warp && !st.warp.cut)) drawSystem(local);
      if (chart > 0.01) {
        const showing = chart * (st.warp ? 1 - Math.min(1, st.warp.power * 1.4 + (st.warp.cut ? 1 : 0)) : 1);
        if (showing > 0.01) drawGalaxy(showing);
        if (!st.warp) drawRule(chart);
      }
      if (st.arrival && !(st.warp && !st.warp.cut)) drawArrival();
      drawWarp();
    } else {
      drawSky();
      drawMenu();
    }
    if (onReady) { const f = onReady; onReady = null; quality.rest(); f(); }
    if (covered && !moving()) { freeze(); return; }
    requestAnimationFrame(frame);
  }

  requestAnimationFrame(frame);

  return {
    /** Shows the title scene. */
    showMenu() {
      if (st.scene !== 'menu') st.menuLook += 1;
      st.scene = 'menu';
      st.warp = null;
      insetTarget = { l: 0, r: 0, t: 0, b: 0 };
    },
    /** Shows the current run. With `launch`, starts close in and pulls back to the chart. */
    showFlight({ launch = false } = {}) {
      if (st.scene === 'flight' && !launch) return;
      st.scene = 'flight';
      st.hits = []; // nothing from the last galaxy can be tapped in this one
      st.hover = null;
      st.warp = null;
      st.surveyFx = null;
      st.scanFx = null;
      st.beam = null;
      st.cargo = null;
      st.probe = null;
      st.arrival = null;
      st.home = nearness(gs.save, gs.baseSeedInt);
      st.galaxyPos = null;
      st.galaxyScale = clamp(Math.min(freeW(), freeH()) / (gs.sensorRange() * 2.5), 8, 26);
      st.mode = gs.view;
      if (launch && st.mode === 'galaxy') {
        const t = targetFor('system');
        st.cam = { x: t.x, y: t.y, s: t.s };
        st.move = { from: { ...st.cam }, t: 0, d: reducedMotion() ? 0.01 : 2.4 };
      } else {
        st.cam = targetFor(st.mode);
        st.move = null;
      }
    },
    /** Follows gs.view, flying there if it changed. */
    sync() {
      if (st.scene === 'flight' && !st.warp && gs.view !== st.mode) fly(gs.view, 1.25);
    },
    /** Another planet of the same system. */
    hop() { st.move = { from: { ...st.cam }, t: 0, d: reducedMotion() ? 0.01 : 0.9 }; },
    setInsets(next) { insetTarget = next; },
    /** Back to the ship. `reach` zooms to fit that many light-years around it. */
    recentre(reach = gs.sensorRange()) {
      st.galaxyPos = null;
      st.userZoom = 1;
      if (gs.view === 'galaxy') st.galaxyScale = clamp(Math.min(freeW(), freeH()) / (reach * 2.5), 5, 26);
      st.mode = gs.view;
      st.move = { from: { ...st.cam }, t: 0, d: reducedMotion() ? 0.01 : 0.6 };
    },
    /** The zoom buttons: one step in or out around the middle of the view. */
    zoomStep(factor) {
      if (!canSteer() || st.move) return;
      if (st.mode === 'galaxy' && factor > 1 && st.cam.s >= GALAXY_MAX * 0.97) { handlers.onDive('system'); return; }
      zoomBy(factor, centre());
      if (st.mode === 'galaxy') st.move = { from: { ...st.cam }, t: 0, d: reducedMotion() ? 0.01 : 0.35 };
    },
    /** Pulls all the way out to see the whole spiral. */
    wholeGalaxy() {
      st.galaxyPos = isSpiral(gs.baseSeedInt) ? { x: 0, y: 0 } : null;
      const extLy = galaxyShape(gs.baseSeedInt).R * GRID_LY * 1.08;
      st.galaxyScale = isSpiral(gs.baseSeedInt) ? clamp(Math.min(freeW(), freeH()) / (extLy * 2), galaxyMin(gs.baseSeedInt), 4) : galaxyMin(gs.baseSeedInt);
      st.mode = 'galaxy';
      st.move = { from: { ...st.cam }, t: 0, d: reducedMotion() ? 0.01 : 1.8 };
    },
    view: () => st.mode,
    /** Zooms the chart out far enough to see where the bearings cross. */
    overview() {
      st.galaxyPos = null;
      st.galaxyScale = clamp(Math.min(freeW(), freeH() * 1.4) / 260, galaxyMin(gs.baseSeedInt), 6);
      st.mode = 'galaxy';
      st.move = { from: { ...st.cam }, t: 0, d: reducedMotion() ? 0.01 : 1.6 };
    },
    jump(fromPos, target, { onArrive, onDone }) {
      const d = distanceLy(fromPos, target.pos) || 1;
      st.warp = {
        t: 0, from: fromPos, to: { ...target.pos }, start: { ...st.cam }, dx: (target.pos.x - fromPos.x) / d, dy: (target.pos.y - fromPos.y) / d, pan: 0, power: 0, flash: 0, color: starCss(target.star.class), cls: target.star.class, name: target.name, onArrive, onDone,
      };
      st.move = null;
    },
    survey(ids, range, done) {
      if (reducedMotion()) { done?.(); return; }
      st.surveyFx = { k: 0, fresh: new Set(ids), range, done };
    },
    scan(done) {
      if (reducedMotion()) { done?.(); return; }
      st.scanFx = { k: 0, done };
    },
    drill(done) { st.beam = { k: 0, d: reducedMotion() ? 0.05 : 0.85, color: BRASS, debris: true, done }; },
    sample(life, done) {
      if (reducedMotion()) { done?.(); return; }
      st.probe = { k: 0, color: chemColor(life.biochemistry), done };
    },
    /** Zooms the chart to hold every star that still fits, or the bearings if there are too many. */
    showCandidates() {
      const list = deduces(gs.save) ? candidates(gs.save, gs.baseSeedInt) : [];
      if (!list.length || list.length > 60) { this.overview(); return; }
      const here = gs.currentSystem().pos;
      const xs = [here.x, ...list.map((c) => c.pos.x)];
      const ys = [here.y, ...list.map((c) => c.pos.y)];
      const span = (v) => Math.max(...v) - Math.min(...v) + 14;
      st.galaxyPos = { x: (Math.min(...xs) + Math.max(...xs)) / 2, y: (Math.min(...ys) + Math.max(...ys)) / 2 };
      st.galaxyScale = clamp(Math.min(freeW() / span(xs), freeH() / span(ys)), galaxyMin(gs.baseSeedInt), 22);
      st.mode = 'galaxy';
      st.move = { from: { ...st.cam }, t: 0, d: reducedMotion() ? 0.01 : 1.6 };
    },
    /** The shaft gives way: shake, cracks, and the lost part of the hopper falling back in. */
    collapse(lost, saved, done) {
      if (reducedMotion()) { done?.(); return; }
      shake = 1;
      st.cargo = {
        kind: 'collapse', k: 0, d: 2.6, lost, saved, done,
      };
    },
    /** Crates rising from the planet into the hold. */
    haul(saved, done) {
      if (reducedMotion()) { done?.(); return; }
      st.cargo = {
        kind: 'haul', k: 0, d: 1.8, lost: {}, saved, done,
      };
    },
    /** Crates from every planet in `from` to the ship. */
    gather(from, saved, done) {
      if (reducedMotion()) { done?.(); return; }
      st.cargo = {
        kind: 'gather', k: 0, d: 2.4, lost: {}, saved, from, done,
      };
    },
    busy: moving,
    /** Tells the stage a page is over it. It finishes what is moving, then rests. */
    cover(yes) { covered = yes; resume(); },
    /** Calls back after the first full frame. `progress()` is 0..1 until then. */
    whenReady(fn) { onReady = fn; },
    progress: () => (renderer && !renderer.failed ? renderer.progress() : 1),
    get level() { return quality.level; },
    screenPos: (pos) => toPx(pos),
    get hits() { return st.hits; },
  };
}
