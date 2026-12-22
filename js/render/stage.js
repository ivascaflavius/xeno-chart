// The live scene behind the whole game. One camera covers everything, from
// forty light-years across down to a single planet, so moving between galaxy,
// system and planet is always a zoom and never a cut.
//
// Two stacked canvases: WebGL for sky, stars and worlds; 2D on top for the
// chart itself (rings, bearings, labels, the ship). The stage only reads game
// state. Taps come back out through `handlers`.

import { createRenderer } from './gl/renderer.js';
import { createQuality, ratios } from './quality.js';
import { useRenderer } from './thumbs.js';
import {
  planetLook, starLook, starCss, starRadius, planetRadius, hexToRgb,
} from './looks.js';
import { drawShip, hullHex } from './shipArt.js';
import { chemColor } from './lifeArt.js';
import { getSystem, getSystemsInRadius, distanceLy } from '../procgen/galaxy.js';
import { habitableIndexRange } from '../procgen/habitability.js';
import { maxJumpRangeLy } from '../systems/travel.js';
import {
  bearings, knownOrigins, isFound, candidates, deduces, nearness,
} from '../systems/origin.js';
import { cluesFor, hintsAtLife } from '../systems/clues.js';
import { rngFor } from '../procgen/prng.js';
import {
  galaxyShape, armness, coreFactor, isSpiral,
} from '../procgen/shape.js';
import { hasSystemAt, getSystemPosition } from '../procgen/galaxy.js';
import { GRID_SPACING_LY as GRID_LY } from '../data/constants.js';
import { BINARY_COMPANION_ID } from './constants.js';

const SU = 0.004; // light-years per system unit: a sun-like star is about 2.3 units wide
const galaxyMin = (seed) => (isSpiral(seed) ? 0.42 : 1.6);
const GALAXY_MAX = 64;
const FONT = '"Albert Sans", system-ui, sans-serif';
const DISPLAY = 'Forum, Georgia, serif';

// What each kind of star is called as you arrive, for the ones worth announcing.
const ARRIVAL_NAMES = {
  BH: 'Black hole', NS: 'Pulsar', MAG: 'Magnetar', SNR: 'Supernova remnant', BIN: 'Two suns', RG: 'Red giant', BG: 'Blue giant', O: 'Blue giant', WD: 'White dwarf', ROGUE: 'Rogue planet',
};
const INK = '#060a1a';
const VELLUM = '#f0e9d6';
const BRASS = '#e3b35b';
const BIO = '#6ff0c0';
const CORAL = '#ff6b57';

const clamp = (v, lo, hi) => Math.max(lo, Math.min(hi, v));
const lerp = (a, b, t) => a + (b - a) * t;
const ease = (t) => (t < 0.5 ? 4 * t * t * t : 1 - ((-2 * t + 2) ** 3) / 2);
const smooth = (a, b, x) => { const t = clamp((x - a) / (b - a), 0, 1); return t * t * (3 - 2 * t); };

const reducedMotion = () => window.matchMedia('(prefers-reduced-motion: reduce)').matches;

/** Orbit radius of planet `index`, in system units, clear of the star. */
// A binary pair swings wide of its own stars, so its planets start further out.
const orbitRadius = (sys, index) => starRadius(sys.star) * (sys.star.class === 'BIN' ? 4.2 : 1.7) + 3.6 + index * 4.3;
const orbitAngle = (sys, index, t) => {
  const phase = ((sys.gx * 73 + sys.gy * 151 + index * 97) % 360) * (Math.PI / 180);
  return phase + t * (0.05 / (1 + index * 0.55));
};
const systemExtent = (sys) => (sys.planets.length ? orbitRadius(sys, sys.planets.length - 1) + 2.4 : starRadius(sys.star) * 3.2);

export function createStage(glCanvas, canvas, gs, handlers) {
  const renderer = createRenderer(glCanvas);
  let lit = false; // WebGL is there and its shaders are ready
  const quality = createQuality(() => gs.global.graphics, () => gs.persistGlobal());
  const g = canvas.getContext('2d');
  const mask = document.createElement('canvas');
  mask.width = 192;
  mask.height = 192;
  const mg = mask.getContext('2d');

  let W = 1;
  let H = 1;
  let clock = 0;
  let last = 0;
  let mode = 'menu';
  let scene = 'menu'; // 'menu' | 'flight'
  let cam = { x: 0, y: 0, s: 14 };
  let move = null; // camera flight in progress
  let galaxyScale = 15;
  let galaxyPos = null; // where the player left the chart, in ly
  let userZoom = 1;
  let insets = { l: 0, r: 0, t: 0, b: 0 };
  let insetTarget = { ...insets };
  let hover = null;
  let hits = [];
  let warp = null;
  let surveyFx = null;
  let scanFx = null;
  let beam = null;
  let cargo = null; // a haul rising to the ship, or a collapse spilling it
  let shake = 0;
  let menuLook = 0;
  let probe = null; // a sampler on its way down
  let arrival = null; // the entrance of a special star
  let home = 0; // how close to the Origin the sky feels
  const arrivals = new Map(); // system id -> clock when it lit up
  let detected = { key: '', list: [] };

  // --- geometry ---

  const freeW = () => Math.max(80, W - insets.l - insets.r);
  const freeH = () => Math.max(80, H - insets.t - insets.b);
  const centre = () => ({ x: insets.l + freeW() / 2, y: insets.t + freeH() / 2 });
  const tilt = () => clamp(freeH() / freeW() * 0.72, 0.34, 0.86);
  function toPx(pos) {
    const c = centre();
    return { x: c.x + (pos.x - cam.x) * cam.s, y: c.y + (pos.y - cam.y) * cam.s };
  }
  function planetPos(sys, planet) {
    const a = orbitAngle(sys, planet.index, clock);
    const r = orbitRadius(sys, planet.index) * SU;
    return { x: sys.pos.x + Math.cos(a) * r, y: sys.pos.y + Math.sin(a) * r * tilt(), a };
  }
  function targetFor(m) {
    const sys = gs.currentSystem();
    if (m === 'galaxy') return { ...(galaxyPos || sys.pos), s: galaxyScale };
    if (m === 'system') {
      const ext = systemExtent(sys) * SU;
      return { ...sys.pos, s: Math.min(freeW() * 0.47 / ext, freeH() * 0.47 / (ext * tilt())) * userZoom };
    }
    const planet = gs.selectedPlanet();
    if (!planet) return targetFor('system');
    const p = planetPos(sys, planet);
    const look = planetLook(planet, gs.baseSeedInt);
    const px = Math.min(freeW(), freeH()) * (look.uRing ? 0.235 : 0.31) * userZoom;
    return { x: p.x, y: p.y, s: px / (planetRadius(planet) * SU) };
  }

  /** Flies the camera. Interpolates scale in log space and keeps the point of interest on a straight screen path. */
  function fly(to, seconds) {
    if (mode !== to) userZoom = 1;
    mode = to;
    move = { from: { ...cam }, t: 0, d: reducedMotion() ? 0.01 : seconds };
  }
  function stepCamera(dt) {
    const target = targetFor(mode);
    if (!move) {
      const k = mode === 'galaxy' ? 1 : 1 - Math.exp(-dt * 9);
      cam = { x: mode === 'galaxy' ? target.x : target.x, y: target.y, s: Math.exp(lerp(Math.log(cam.s), Math.log(target.s), k)) };
      return;
    }
    move.t += dt;
    const e = ease(clamp(move.t / move.d, 0, 1));
    const { from } = move;
    const s = Math.exp(lerp(Math.log(from.s), Math.log(target.s), e));
    if (target.s >= from.s) {
      const k = (from.s * (1 - e)) / s;
      cam = { x: target.x + (from.x - target.x) * k, y: target.y + (from.y - target.y) * k, s };
    } else {
      const k = (target.s * e) / s;
      cam = { x: from.x + (target.x - from.x) * k, y: from.y + (target.y - from.y) * k, s };
    }
    if (move.t >= move.d) move = null;
  }

  // --- sky ---

  /** The nebula keeps true scale on the chart, then nearly stops growing once you dive into a system. */
  const skyScale = () => (cam.s <= 40 ? cam.s : 40 * (cam.s / 40) ** 0.1);

  function drawMask() {
    mg.globalCompositeOperation = 'source-over';
    mg.fillStyle = '#000';
    mg.fillRect(0, 0, 192, 192);
    if (scene === 'menu') {
      mg.fillStyle = '#aaa';
      mg.fillRect(0, 0, 192, 192);
      return;
    }
    const s = skyScale();
    const c = centre();
    const blob = (x, y, range, level) => {
      const px = ((c.x + (x - cam.x) * s) / W) * 192;
      const py = ((c.y + (y - cam.y) * s) / H) * 192;
      const rx = (range * s / W) * 192;
      const ry = (range * s / H) * 192;
      if (px + rx < 0 || py + ry < 0 || px - rx > 192 || py - ry > 192 || rx < 0.5) return;
      mg.save();
      mg.translate(px, py);
      mg.scale(rx, ry);
      const grad = mg.createRadialGradient(0, 0, 0.35, 0, 0, 1.12);
      grad.addColorStop(0, `rgba(255,255,255,${level})`);
      grad.addColorStop(1, 'rgba(255,255,255,0)');
      mg.fillStyle = grad;
      mg.fillRect(-1.2, -1.2, 2.4, 2.4);
      mg.restore();
    };
    const list = gs.save.scanHistory;
    list.forEach((h, i) => {
      const k = surveyFx && i === list.length - 1 ? surveyFx.k : 1;
      blob(h.x, h.y, h.range * k, 0.85);
    });
    const here = gs.currentSystem().pos;
    blob(here.x, here.y, gs.sensorRange(), 0.16);
  }

  function drawSky() {
    const s = skyScale();
    const focus = scene === 'menu' ? 0.35 : smooth(Math.log(60), Math.log(1500), Math.log(cam.s));
    const c = centre();
    const tint = scene === 'menu' ? [0.9, 0.55, 0.3] : hexToRgb(starCss(gs.currentSystem().star.class));
    const camX = scene === 'menu' ? clock * 0.12 : cam.x + (W / 2 - c.x) / s;
    const camY = scene === 'menu' ? 11 : cam.y + (H / 2 - c.y) / s;
    const pan = scene === 'menu' ? [clock * 26, 0] : [camX * 15 + (warp ? warp.pan * warp.dx : 0), camY * 15 + (warp ? warp.pan * warp.dy : 0)];
    if (lit) {
      drawMask();
      renderer.begin(W, H);
      renderer.sky({
        cam: [camX, camY], half: [W / 2 / (scene === 'menu' ? 26 : s), H / 2 / (scene === 'menu' ? 26 : s)], pan, time: clock, seed: scene === 'menu' ? 4.2 : (gs.baseSeedInt % 997) / 7, mask, tint, focus, home: scene === 'menu' ? 0 : home, coarse: quality.spec.nebula,
      });
    }
  }

  // --- bodies ---

  /** WebGL when it is there, otherwise a plain shaded disc so the game stays playable. */
  function planetBody(x, y, r, look, light, reveal) {
    if (r < 0.6 || x + r * 3 < 0 || y + r * 3 < 0 || x - r * 3 > W || y - r * 3 > H) return;
    if (lit) { renderer.planet(x, y, r, look, { light, time: clock, reveal }); return; }
    const rgb = (v, k) => `rgb(${v.map((q) => Math.round(q * 255 * k)).join(',')})`;
    const gr = g.createRadialGradient(x + light[0] * r * 0.5, y + light[1] * r * 0.5, r * 0.1, x, y, r);
    gr.addColorStop(0, reveal > 0.5 ? rgb(look.uA, 1) : '#2a3354');
    gr.addColorStop(1, reveal > 0.5 ? rgb(look.uB, 0.35) : '#0c1228');
    g.fillStyle = gr;
    g.beginPath();
    g.arc(x, y, r, 0, 7);
    g.fill();
  }
  function starBody(x, y, r, look) {
    if (r < 0.6 || x + r * 6 < 0 || y + r * 6 < 0 || x - r * 6 > W || y - r * 6 > H) return;
    if (lit) { renderer.star(x, y, r, look, { time: clock }); return; }
    const c = `rgba(${look.uA.map((q) => Math.round(q * 255)).join(',')},`;
    const gr = g.createRadialGradient(x, y, r * 0.3, x, y, r * 2.4);
    gr.addColorStop(0, `${c}1)`);
    gr.addColorStop(0.4, `${c}.8)`);
    gr.addColorStop(1, `${c}0)`);
    g.fillStyle = gr;
    g.beginPath();
    g.arc(x, y, r * 2.4, 0, 7);
    g.fill();
  }

  function revealOf(sys, planet) {
    if (!gs.isScanned(sys.id)) return 0;
    if (!scanFx) return 1;
    return smooth(0, 3.5, scanFx.k * (systemExtent(sys) + 8) - orbitRadius(sys, planet.index));
  }

  function drawSystem(alpha) {
    const sys = gs.currentSystem();
    const su = cam.s * SU;
    const c = toPx(sys.pos);
    const tl = tilt();
    const { star } = sys;
    const sr = starRadius(star) * su;

    // Chart lines first, so bodies can punch through them.
    g.save();
    g.globalAlpha = alpha;
    const zone = habitableIndexRange(sys.planets.length, star.class);
    if ((mode !== 'planet' || move) && zone.lo >= 0 && star.stable) {
      // the temperate band, where water stays liquid
      const inner = (orbitRadius(sys, zone.lo) - 2.15) * su;
      const outer = (orbitRadius(sys, zone.hi) + 2.15) * su;
      g.fillStyle = 'rgba(111,240,192,.075)';
      g.beginPath();
      g.ellipse(c.x, c.y, outer, outer * tl, 0, 0, Math.PI * 2);
      g.ellipse(c.x, c.y, Math.max(1, inner), Math.max(1, inner) * tl, 0, Math.PI * 2, 0, true);
      g.fill('evenodd');
      g.setLineDash([2, 6]);
      g.strokeStyle = 'rgba(111,240,192,.32)';
      g.lineWidth = 1;
      for (const rr of [inner, outer]) { g.beginPath(); g.ellipse(c.x, c.y, rr, rr * tl, 0, 0, 7); g.stroke(); }
      g.setLineDash([]);
      if (mode === 'system' && !move && !arrival) text('Habitable zone', c.x, c.y - outer * tl - 7, 'rgba(111,240,192,.85)', 12, 'center', 600);
    }
    if (mode !== 'planet' || move) {
      for (const p of sys.planets) {
        const r = orbitRadius(sys, p.index) * su;
        const temperate = p.index >= zone.lo && p.index <= zone.hi;
        g.strokeStyle = temperate ? 'rgba(111,240,192,.34)' : 'rgba(143,152,189,.24)';
        g.lineWidth = temperate ? 1.4 : 1;
        g.beginPath();
        g.ellipse(c.x, c.y, r, r * tl, 0, 0, 7);
        g.stroke();
      }
      if (sys.hazard?.type === 'asteroid-field') {
        const r0 = (systemExtent(sys) - 0.6) * su;
        g.fillStyle = 'rgba(200,178,150,.55)';
        for (let i = 0; i < 170; i++) {
          const a = i * 2.39996 + clock * 0.012;
          const r = r0 * (1 + 0.045 * Math.sin(i * 12.9));
          g.fillRect(c.x + Math.cos(a) * r, c.y + Math.sin(a) * r * tl, 1 + (i % 3) * 0.7, 1 + (i % 3) * 0.7);
        }
      }
    }
    g.restore();

    const bodies = sys.planets.map((planet) => {
      const pos = planetPos(sys, planet);
      return { planet, px: toPx(pos), a: pos.a, depth: Math.sin(pos.a) };
    });
    bodies.push({ star: true, depth: 0 });
    bodies.sort((a, b) => a.depth - b.depth);

    for (const b of bodies) {
      if (b.star) {
        if (star.class === 'BIN' && star.companion) {
          const w = clock * 0.25;
          const d = sr * 1.35;
          const two = [[star.massRoll > 0.5 ? 'G' : 'K', 1, 1], [star.companion.class, 0.82, -1]].sort((m, n) => Math.sin(w) * (m[2] - n[2]));
          const pair = two.map(([cls, k, side]) => ({ x: c.x + Math.cos(w) * d * side, y: c.y + Math.sin(w) * d * side * tl, r: sr * k, cls }));
          // gas pulled from the smaller star onto the bigger one
          const [big, small] = pair[0].r > pair[1].r ? pair : [pair[1], pair[0]];
          g.save();
          g.globalCompositeOperation = 'lighter';
          for (let i = 0; i < 40; i++) {
            const f = (i / 40 + clock * 0.25) % 1;
            const bend = Math.sin(f * Math.PI) * sr * 0.9;
            const nx = -(big.y - small.y);
            const ny = big.x - small.x;
            const nl = Math.hypot(nx, ny) || 1;
            g.fillStyle = `rgba(255,190,120,${0.55 * Math.sin(f * Math.PI) * alpha})`;
            g.beginPath();
            g.arc(lerp(small.x, big.x, f) + (nx / nl) * bend, lerp(small.y, big.y, f) + (ny / nl) * bend, 1.4 + f * 1.5, 0, 7);
            g.fill();
          }
          g.restore();
          for (const [cls, k, side] of two) {
            const bx = c.x + Math.cos(w) * d * side;
            const by = c.y + Math.sin(w) * d * side * tl;
            erase(bx, by, sr * k);
            starBody(bx, by, sr * k, starLook(cls, 0.5, sys.id + side));
          }
        } else if (star.class === 'ROGUE') {
          erase(c.x, c.y, sr);
          planetBody(c.x, c.y, sr, planetLook({ id: `${sys.id}:rogue`, class: 'ice', sizeRoll: 0.5 }, gs.baseSeedInt), [-0.7, -0.5, 0.15], gs.isScanned(sys.id) ? 1 : 0.35);
        } else {
          erase(c.x, c.y, sr * (star.class === 'BH' ? 1.5 : 1));
          starBody(c.x, c.y, sr, starLook(star.class, star.massRoll, sys.id));
          bloom(c.x, c.y, sr, starCss(star.class), alpha);
        }
        continue;
      }
      const { planet, px, a } = b;
      const r = Math.max(2.6, planetRadius(planet) * su);
      const focused = mode === 'planet' && planet.id === gs.selectedPlanetId;
      const light = [-Math.cos(a), -Math.sin(a) * tl, Math.max(focused ? 0.42 : 0.12, -Math.sin(a) * Math.sqrt(1 - tl * tl))];
      const look = planetLook(planet, gs.baseSeedInt);
      const reveal = revealOf(sys, planet);
      if (focused) { moonOrbits(planet, px, r, reveal, -1); drawMoons(planet, px, r, light, reveal, -1); }
      erase(px.x, px.y, r);
      planetBody(px.x, px.y, r, look, light, reveal);
      if (planet.binaryCompanion && reveal > 0) {
        const w = clock * 0.2;
        const kr = r * 0.72;
        const bx = px.x + Math.cos(w) * r * 2.1;
        const by = px.y + Math.sin(w) * r * 2.1 * tl;
        erase(bx, by, kr);
        planetBody(bx, by, kr, planetLook({ ...planet.binaryCompanion, id: planet.id + BINARY_COMPANION_ID }, gs.baseSeedInt), light, reveal);
      }
      if (focused) { moonOrbits(planet, px, r, reveal, 1); drawMoons(planet, px, r, light, reveal, 1); }
      if (mode === 'system') {
        hits.push({ type: 'planet', id: planet.id, x: px.x, y: px.y, r: Math.max(24, r * 1.5) });
        if (!move && !warp) planetLabel(sys, planet, px, r, reveal, alpha);
      }
    }
    if (mode === 'system') drawComet(sys, c, su, tl, alpha);
    if (gs.wormholeKnownHere() && mode === 'system') drawWormhole(sys, c, su, tl, alpha);
    drawLocalShip(sys, c, su, tl, alpha);
    if (scanFx) {
      const r = scanFx.k * (systemExtent(sys) + 8) * su;
      const fade = 1 - smooth(0.7, 1, scanFx.k);
      for (const [lw, al] of [[10, 0.1], [4, 0.25], [1.5, 0.9]]) {
        g.strokeStyle = `rgba(143,196,255,${al * fade})`;
        g.lineWidth = lw;
        g.beginPath();
        g.ellipse(c.x, c.y, r, r * tl, 0, 0, 7);
        g.stroke();
      }
    }
  }

  /** About a third of systems have a comet. Its tail always points away from the star. */
  function drawComet(sys, c, su, tl, alpha) {
    const rng = rngFor(gs.baseSeedInt, sys.id, 'comet');
    if (!sys.star.stable || !rng.chance(0.36)) return;
    const a = (systemExtent(sys) * 0.62) * su;
    const ecc = 0.72;
    const tiltA = rng.float() * 6.28;
    // Kepler's equation, two steps is plenty: quick near the star, slow far out
    const M = clock * 0.055 + rng.float() * 6.28;
    let E = M + ecc * Math.sin(M);
    E = M + ecc * Math.sin(E);
    const ox = a * (Math.cos(E) - ecc);
    const oy = a * Math.sqrt(1 - ecc * ecc) * Math.sin(E);
    const x = c.x + ox * Math.cos(tiltA) - oy * Math.sin(tiltA);
    const y = c.y + (ox * Math.sin(tiltA) + oy * Math.cos(tiltA)) * tl;
    const d = Math.hypot(x - c.x, y - c.y) || 1;
    const near = clamp(1.25 - d / (a * 1.7), 0.18, 1);
    const ux = (x - c.x) / d;
    const uy = (y - c.y) / d;
    const len = 26 + 120 * near;
    g.save();
    g.globalCompositeOperation = 'lighter';
    for (const [bend, w, col] of [[0, 3.5, '170,215,255'], [0.2, 7, '255,236,205']]) {
      const tx = x + (ux - uy * bend) * len;
      const ty = y + (uy + ux * bend) * len;
      const gr = g.createLinearGradient(x, y, tx, ty);
      gr.addColorStop(0, `rgba(${col},${0.55 * near * alpha})`);
      gr.addColorStop(1, `rgba(${col},0)`);
      g.fillStyle = gr;
      g.beginPath();
      g.moveTo(x - uy * 1.4, y + ux * 1.4);
      g.lineTo(tx - uy * w, ty + ux * w);
      g.lineTo(tx + uy * w, ty - ux * w);
      g.lineTo(x + uy * 1.4, y - ux * 1.4);
      g.fill();
    }
    g.fillStyle = `rgba(235,246,255,${alpha})`;
    g.beginPath();
    g.arc(x, y, 1.6 + near, 0, 7);
    g.fill();
    g.restore();
  }

  /** The drill rig while it works, and the small camp it leaves behind. */
  function drawSite(planet, x, y, r) {
    const { save } = gs;
    const working = save.drill?.planetId === planet.id;
    const sealed = save.sealedSites[planet.id];
    if ((!working && !sealed) || probe) return;
    const gas = planet.class === 'gas-giant' || planet.class === 'ice-giant';
    const s = clamp(r / 16, 5, 15);
    g.save();
    g.translate(x, y);
    g.rotate(0.62); // standing on the limb, near enough
    if (gas) {
      // a scoop on a long tether, bobbing in the cloud tops
      g.translate(0, Math.sin(clock * 1.4) * s * 0.3);
      g.fillStyle = sealed === 'collapsed' ? '#6d4a48' : '#c9ccd8';
      g.beginPath();
      g.ellipse(0, 0, s * 1.3, s * 0.42, 0, 0, 7);
      g.fill();
      g.fillStyle = '#20263c';
      g.fillRect(-s * 0.9, -s * 0.1, s * 1.8, s * 0.2);
    } else {
      g.fillStyle = 'rgba(6,8,18,.5)';
      g.beginPath();
      g.ellipse(0, s * 0.1, s * 1.7, s * 0.45, 0, 0, 7);
      g.fill();
      if (sealed === 'collapsed') {
        g.fillStyle = 'rgba(255,122,102,.35)';
        g.beginPath();
        g.ellipse(0, 0, s * 0.9, s * 0.25, 0, 0, 7);
        g.fill();
      }
      if (working) {
        // derrick
        g.strokeStyle = '#d7dbe6';
        g.lineWidth = Math.max(1, s * 0.11);
        g.lineJoin = 'round';
        g.beginPath();
        g.moveTo(-s * 0.55, 0); g.lineTo(0, -s * 2); g.lineTo(s * 0.55, 0);
        for (let i = 1; i < 4; i++) { const w = s * 0.55 * (1 - i / 4); g.moveTo(-w, -s * i * 0.5); g.lineTo(w, -s * i * 0.5); }
        g.stroke();
        const bob = beam ? Math.sin(clock * 22) * s * 0.18 : 0;
        g.strokeStyle = BRASS;
        g.beginPath(); g.moveTo(0, -s * 1.5 + bob); g.lineTo(0, s * 0.1); g.stroke();
      }
      // two huts
      g.fillStyle = '#aeb4c6';
      g.beginPath(); g.arc(s * 1.05, 0, s * 0.32, Math.PI, 0); g.fill();
      g.beginPath(); g.arc(-s * 1.1, s * 0.06, s * 0.24, Math.PI, 0); g.fill();
    }
    const on = working ? 0.6 + 0.4 * Math.sin(clock * 7) : Math.max(0, Math.sin(clock * 2.2)) ** 6;
    g.fillStyle = sealed === 'collapsed' ? `rgba(255,122,102,${on})` : `rgba(255,216,140,${on})`;
    g.shadowColor = sealed === 'collapsed' ? CORAL : BRASS;
    g.shadowBlur = 8;
    g.beginPath(); g.arc(gas ? 0 : working ? 0 : s * 1.05, gas ? -s * 0.5 : working ? -s * 2 : -s * 0.42, Math.max(1.2, s * 0.13), 0, 7); g.fill();
    g.restore();
  }

  /** The sampler: drops from the ship, brakes, touches down, drills a core and lifts off again. */
  function drawProbe(sx, sy, ix, iy, r) {
    const { k, color } = probe;
    const down = ease(clamp(k / 0.42, 0, 1));
    const up = ease(clamp((k - 0.74) / 0.26, 0, 1));
    const f = down - up;
    const bow = Math.sin(f * Math.PI) * r * 0.16;
    const x = lerp(sx, ix, f) + bow;
    const y = lerp(sy, iy, f) - bow * 0.6;
    const s = clamp(r / 24, 5, 11);
    const landed = k > 0.42 && k < 0.74;
    g.save();
    if (landed) {
      const q = (k - 0.42) / 0.32;
      const glow = Math.sin(q * Math.PI);
      g.globalCompositeOperation = 'lighter';
      const gr = g.createRadialGradient(ix, iy, 0, ix, iy, s * 6);
      gr.addColorStop(0, rgba(color, 0.55 * glow));
      gr.addColorStop(1, rgba(color, 0));
      g.fillStyle = gr;
      g.fillRect(ix - s * 6, iy - s * 6, s * 12, s * 12);
      for (let i = 0; i < 14; i++) {
        const p = (q * 1.8 + i / 14) % 1;
        g.fillStyle = rgba(color, glow * (1 - p));
        g.beginPath();
        g.arc(ix + Math.sin(i * 4.1 + p * 5) * s * 1.6 * (1 - p), iy - p * s * 4.4, 1.7, 0, 7);
        g.fill();
      }
      for (let i = 0; i < 2; i++) {
        const p = (q * 2 + i / 2) % 1;
        g.strokeStyle = rgba(color, 0.7 * (1 - p));
        g.lineWidth = 1.5;
        g.beginPath(); g.ellipse(ix, iy, p * s * 5, p * s * 1.7, 0.6, 0, 7); g.stroke();
      }
      g.globalCompositeOperation = 'source-over';
    }
    g.translate(x, y);
    g.rotate(0.55);
    // braking burn on the way down, launch burn on the way up
    const burn = (k > 0.24 && k < 0.43) || (k > 0.73 && k < 0.9) ? 1 : 0;
    if (burn) {
      const fl = g.createLinearGradient(0, s * 0.6, 0, s * 3);
      fl.addColorStop(0, 'rgba(255,240,210,.95)');
      fl.addColorStop(1, 'rgba(255,130,60,0)');
      g.fillStyle = fl;
      g.beginPath(); g.moveTo(-s * 0.35, s * 0.6); g.lineTo(0, s * (2.4 + Math.sin(clock * 50) * 0.4)); g.lineTo(s * 0.35, s * 0.6); g.fill();
    }
    g.strokeStyle = '#d7dbe6';
    g.lineWidth = Math.max(1, s * 0.13);
    g.beginPath(); g.moveTo(-s * 0.5, s * 0.3); g.lineTo(-s * 0.95, s); g.moveTo(s * 0.5, s * 0.3); g.lineTo(s * 0.95, s); g.stroke();
    g.fillStyle = '#e8e4d8';
    g.beginPath(); g.moveTo(-s * 0.6, s * 0.55); g.lineTo(-s * 0.45, -s * 0.5); g.arc(0, -s * 0.5, s * 0.45, Math.PI, 0); g.lineTo(s * 0.6, s * 0.55); g.fill();
    g.fillStyle = k > 0.6 ? color : '#1b2340';
    g.beginPath(); g.arc(0, -s * 0.35, s * 0.22, 0, 7); g.fill();
    g.restore();
  }

  /** The entrance a special star makes, over the first seconds of an arrival. */
  function drawArrival() {
    if (!arrival || scene !== 'flight') return;
    const { k, cls, name } = arrival;
    const c = toPx(gs.currentSystem().pos);
    const D = Math.hypot(W, H);
    const out = 1 - smooth(0.55, 1, k);
    const col = starCss(cls);
    g.save();
    g.globalCompositeOperation = 'lighter';
    if (cls === 'BH') {
      // everything falls inward
      g.globalCompositeOperation = 'source-over';
      const dark = g.createRadialGradient(c.x, c.y, D * 0.05, c.x, c.y, D * 0.62);
      dark.addColorStop(0, 'rgba(0,0,0,0)');
      dark.addColorStop(1, `rgba(0,0,0,${0.92 * out})`);
      g.fillStyle = dark;
      g.fillRect(0, 0, W, H);
      g.globalCompositeOperation = 'lighter';
      for (let i = 0; i < 90; i++) {
        const f = (i * 0.618 + k * 1.3) % 1;
        const r = D * 0.6 * (1 - f) ** 1.6 + 20;
        const a = ((i * 0.7549) % 1) * 6.283 + 5 * f * f;
        g.strokeStyle = `rgba(255,${170 + (i % 3) * 25},${100 + (i % 5) * 20},${0.75 * out * f})`;
        g.lineWidth = 1 + f * 1.4;
        g.beginPath(); g.arc(c.x, c.y, r, a, a + 0.12 + f * 0.5); g.stroke();
      }
    } else if (cls === 'NS' || cls === 'MAG') {
      for (const side of [0, Math.PI]) {
        const a = clock * (cls === 'NS' ? 5.2 : 2.6) + side;
        const gr = g.createRadialGradient(c.x, c.y, 0, c.x, c.y, D * 0.7);
        gr.addColorStop(0, rgba(col, 0.75 * out));
        gr.addColorStop(1, rgba(col, 0));
        g.fillStyle = gr;
        g.beginPath(); g.moveTo(c.x, c.y); g.arc(c.x, c.y, D * 0.7, a - 0.075, a + 0.075); g.fill();
      }
      for (let i = 0; i < 4; i++) {
        const f = (k * 2.4 + i / 4) % 1;
        g.strokeStyle = rgba(col, 0.55 * (1 - f) * out);
        g.lineWidth = 2;
        g.beginPath();
        if (cls === 'MAG') { g.ellipse(c.x - f * D * 0.2, c.y, f * D * 0.2, f * D * 0.34, 0, 0, 7); g.ellipse(c.x + f * D * 0.2, c.y, f * D * 0.2, f * D * 0.34, 0, 0, 7); } else g.arc(c.x, c.y, f * D * 0.5, 0, 7);
        g.stroke();
      }
    } else if (cls === 'SNR') {
      for (let i = 0; i < 5; i++) {
        const r = D * (0.06 + 0.5 * smooth(0, 1, k * 1.15 - i * 0.07));
        g.strokeStyle = i % 2 ? `rgba(120,230,240,${0.16 * out})` : `rgba(255,120,170,${0.16 * out})`;
        g.lineWidth = 34 - i * 6;
        g.beginPath();
        for (let j = 0; j <= 72; j++) {
          const a = (j / 72) * Math.PI * 2;
          const rr = r * (1 + 0.07 * Math.sin(a * 5 + i * 2) + 0.04 * Math.sin(a * 11 - i));
          g[j ? 'lineTo' : 'moveTo'](c.x + Math.cos(a) * rr, c.y + Math.sin(a) * rr);
        }
        g.stroke();
      }
    } else if (cls === 'ROGUE') {
      // the lights go out, then your own lamps find it
      g.globalCompositeOperation = 'source-over';
      const rad = D * 0.7 * smooth(0.15, 1, k) + 30;
      const lamp = g.createRadialGradient(c.x, c.y, rad * 0.35, c.x, c.y, rad);
      lamp.addColorStop(0, 'rgba(2,3,10,0)');
      lamp.addColorStop(1, `rgba(2,3,10,${0.96 * (1 - smooth(0.7, 1, k))})`);
      g.fillStyle = lamp;
      g.fillRect(0, 0, W, H);
    } else {
      // giants and close pairs: a wash of light, and long flares
      const two = cls === 'BIN';
      const gr = g.createRadialGradient(c.x, c.y, 0, c.x, c.y, D * 0.6);
      gr.addColorStop(0, rgba(col, 0.6 * out));
      gr.addColorStop(0.35, rgba(col, 0.22 * out));
      gr.addColorStop(1, rgba(col, 0));
      g.fillStyle = gr;
      g.fillRect(0, 0, W, H);
      const n = cls === 'WD' ? 4 : 7;
      for (let i = 0; i < n; i++) {
        const a = (i / n) * Math.PI * 2 + (two ? clock * 0.5 : 0.4);
        const len = D * (0.18 + 0.12 * Math.sin(i * 5.3 + 1)) * smooth(0, 0.35, k) * out;
        const l = g.createLinearGradient(c.x, c.y, c.x + Math.cos(a) * len, c.y + Math.sin(a) * len);
        l.addColorStop(0, rgba(two && i % 2 ? '#ff9a6c' : col, 0));
        l.addColorStop(0.35, rgba(two && i % 2 ? '#ff9a6c' : col, 0.24 * out));
        l.addColorStop(1, rgba(col, 0));
        g.strokeStyle = l;
        g.lineWidth = cls === 'WD' ? 3 : 16;
        g.lineCap = 'round';
        g.beginPath(); g.moveTo(c.x, c.y); g.lineTo(c.x + Math.cos(a) * len, c.y + Math.sin(a) * len); g.stroke();
      }
    }
    g.globalCompositeOperation = 'source-over';
    // its name, set like a chapter heading
    const show = smooth(0.12, 0.3, k) * (1 - smooth(0.8, 1, k));
    if (show > 0.01) {
      const y = clamp(c.y - Math.min(freeH() * 0.34, 210), insets.t + 40, H);
      g.globalAlpha = show;
      g.textAlign = 'center';
      g.shadowColor = INK;
      g.shadowBlur = 16;
      g.fillStyle = VELLUM;
      g.font = `400 ${clamp(W * 0.055, 30, 52)}px ${DISPLAY}`;
      g.fillText(ARRIVAL_NAMES[cls], c.x, y);
      g.fillStyle = BRASS;
      g.font = `600 14px ${FONT}`;
      g.fillText(name, c.x, y + 24);
    }
    g.restore();
  }

  /** A soft glow around a star, painted over the scene so it washes gently across nearby worlds. */
  function bloom(x, y, r, color, alpha) {
    if (r < 1 || !quality.spec.extras) return;
    const R = r * 7;
    const gr = g.createRadialGradient(x, y, r * 0.9, x, y, R);
    gr.addColorStop(0, rgba(color, 0.22 * alpha));
    gr.addColorStop(0.3, rgba(color, 0.07 * alpha));
    gr.addColorStop(1, rgba(color, 0));
    g.save();
    g.globalCompositeOperation = 'lighter';
    g.fillStyle = gr;
    g.fillRect(x - R, y - R, R * 2, R * 2);
    g.restore();
  }

  /** Clears chart lines where a solid body will show through from the canvas below. */
  function erase(x, y, r) {
    if (!lit || r < 1) return;
    g.save();
    g.globalCompositeOperation = 'destination-out';
    g.beginPath();
    g.arc(x, y, r, 0, 7);
    g.fill();
    g.restore();
  }

  /** Dashed moon orbits, the half behind the planet or the half in front. */
  function moonOrbits(planet, px, r, reveal, side) {
    if (reveal < 0.5 || !planet.moonCount) return;
    const ring = planetLook(planet, gs.baseSeedInt).uRing;
    g.save();
    g.setLineDash([3, 6]);
    g.lineWidth = 1;
    g.strokeStyle = 'rgba(240,233,214,.26)';
    for (let i = 0; i < planet.moonCount; i++) {
      const d = r * ((ring ? 2.35 : 1.5) + i * 0.34);
      g.beginPath();
      if (side < 0) g.ellipse(px.x, px.y, d, d * 0.3, 0, Math.PI, Math.PI * 2);
      else g.ellipse(px.x, px.y, d, d * 0.3, 0, 0, Math.PI);
      g.stroke();
    }
    g.restore();
  }

  function drawMoons(planet, px, r, light, reveal, side) {
    if (reveal < 0.5) return;
    const look0 = planetLook(planet, gs.baseSeedInt);
    for (let i = 0; i < planet.moonCount; i++) {
      const a = i * 2.2 + 0.7 + clock * (0.12 / (1 + i * 0.4));
      if (Math.sign(Math.sin(a)) !== side) continue;
      const d = r * ((look0.uRing ? 2.35 : 1.5) + i * 0.34);
      const mr = r * (0.085 + 0.035 * ((i * 7 + planet.index) % 3));
      const x = px.x + Math.cos(a) * d;
      const y = px.y + Math.sin(a) * d * 0.3;
      planetBody(x, y, mr, planetLook({ id: `${planet.id}:m${i}`, class: i % 2 ? 'dwarf' : 'barren', sizeRoll: 0.5 }, gs.baseSeedInt), light, 1);
    }
  }

  function planetLabel(sys, planet, px, r, reveal, alpha) {
    const y = px.y + Math.max(r, 5) * (planetLook(planet, gs.baseSeedInt).uRing ? 1.35 : 1) + 17;
    g.save();
    g.globalAlpha = alpha;
    text(String.fromCharCode(65 + planet.index), px.x, y, hover?.id === planet.id ? BRASS : VELLUM, 13, 'center', 600);
    if (reveal > 0.9) {
      const marks = [];
      if (gs.lifeVisible(planet)) marks.push(gs.save.sampledPlanets[planet.id] ? 'rgba(111,240,192,.4)' : BIO);
      if (!gs.save.sealedSites[planet.id] && Object.keys(planet.minerals).length) marks.push(BRASS);
      marks.forEach((color, i) => {
        g.fillStyle = color;
        g.beginPath();
        g.arc(px.x + (i - (marks.length - 1) / 2) * 9, y + 9, 2.6, 0, 7);
        g.fill();
      });
    }
    g.restore();
  }

  function drawWormhole(sys, c, su, tl, alpha) {
    const a = ((sys.gx * 31 + sys.gy * 17) % 360) * (Math.PI / 180);
    const d = (systemExtent(sys) + 1.6) * su;
    const x = clamp(c.x + Math.cos(a) * d, insets.l + 46, W - insets.r - 46);
    const y = clamp(c.y + Math.sin(a) * d * tl, insets.t + 40, H - insets.b - 50);
    g.save();
    g.translate(x, y);
    g.globalCompositeOperation = 'lighter';
    const gr = g.createRadialGradient(0, 0, 2, 0, 0, 34);
    gr.addColorStop(0, `rgba(185,140,255,${0.55 * alpha})`);
    gr.addColorStop(1, 'rgba(90,60,220,0)');
    g.fillStyle = gr;
    g.fillRect(-34, -34, 68, 68);
    for (let i = 0; i < 5; i++) {
      g.strokeStyle = `rgba(${200 - i * 12},${165 - i * 8},255,${alpha * (0.95 - i * 0.16)})`;
      g.lineWidth = 1.5;
      g.beginPath();
      g.ellipse(0, 0, 5 + i * 4.4, (5 + i * 4.4) * 0.62, clock * (0.9 - i * 0.12) + i, 0, 5.2);
      g.stroke();
    }
    g.restore();
    text('Wormhole', x, y + 40, '#cdb8ff', 13, 'center', 500);
    hits.push({ type: 'wormhole', x, y, r: 34 });
  }

  /** The ship near whatever you are looking at. */
  function drawLocalShip(sys, c, su, tl, alpha) {
    if (warp) return;
    const planet = mode === 'planet' ? gs.selectedPlanet() : null;
    let x;
    let y;
    let size;
    let angle;
    let light;
    if (planet) {
      const p = toPx(planetPos(sys, planet));
      const r = planetRadius(planet) * su;
      size = clamp(Math.min(freeW(), freeH()) * 0.052, 17, 38);
      x = p.x + r * 1.02 + size * 0.7;
      y = p.y - r * 0.92 + Math.sin(clock * 0.8) * 3;
      angle = -Math.PI * 0.66;
      light = Math.atan2(c.y - p.y, c.x - p.x);
      drawSite(planet, p.x + r * 0.5, p.y - r * 0.42, r);
      if (probe) drawProbe(x, y, p.x + r * 0.5, p.y - r * 0.42, r);
      if (beam) drawBeam(x, y, p.x + r * 0.5, p.y - r * 0.42, size);
      if (cargo && cargo.kind !== 'gather') drawCargo(x, y, p.x + r * 0.5, p.y - r * 0.42, p, r, size);
    } else {
      const a = clock * 0.03 + 2.4;
      const d = (starRadius(sys.star) * 1.5 + 2.4) * su;
      x = c.x + Math.cos(a) * d;
      y = c.y + Math.sin(a) * d * tl;
      size = clamp(su * 0.75, 5, 13);
      angle = Math.atan2(Math.cos(a) * tl, -Math.sin(a)) + Math.PI / 2;
      light = Math.atan2(c.y - y, c.x - x);
      if (cargo?.kind === 'gather') drawGather(sys, x, y);
    }
    g.save();
    g.globalAlpha = alpha;
    drawShip(g, x, y, size, {
      angle, light, damaged: !!gs.save.moduleDisabled, hull: hullHex(gs.save.hullColor), shipClass: gs.save.shipClass, upgrades: gs.save.upgrades, thrust: planet ? 0.1 : 0.25, t: clock,
    });
    g.restore();
  }

  const CARGO_COLOR = {
    ore: '#d6a27c', ice: '#cfe6ff', water: '#5fb0f0', hydrogen: '#d3b2ff',
  };

  function crate(x, y, s, color, alpha) {
    g.globalAlpha = alpha;
    g.fillStyle = color;
    g.strokeStyle = 'rgba(6,10,26,.85)';
    g.lineWidth = 1.2;
    g.beginPath();
    g.roundRect(x - s, y - s * 0.75, s * 2, s * 1.5, s * 0.3);
    g.fill();
    g.stroke();
    g.beginPath();
    g.moveTo(x - s, y);
    g.lineTo(x + s, y);
    g.stroke();
  }

  /** Crates streaming in from several planets at once. */
  function drawGather(sys, sx, sy) {
    const { k, saved, from } = cargo;
    const kinds = Object.entries(saved).filter(([, v]) => v >= 0.5).map(([m]) => m);
    g.save();
    from.forEach((id, n) => {
      const planet = sys.planets.find((p) => p.id === id);
      if (!planet) return;
      const p = toPx(planetPos(sys, planet));
      g.strokeStyle = `rgba(143,196,255,${0.35 * Math.sin(Math.PI * k)})`;
      g.lineWidth = 1.5;
      g.beginPath(); g.moveTo(p.x, p.y); g.lineTo(sx, sy); g.stroke();
      const own = Object.keys(planet.minerals).filter((m) => kinds.includes(m));
      for (let i = 0; i < 6; i++) {
        const f = clamp((k - n * 0.09 - i * 0.055) / 0.42, 0, 1);
        if (f <= 0 || f >= 1) continue;
        const e = ease(f);
        crate(lerp(p.x, sx, e), lerp(p.y, sy, e) - Math.sin(e * Math.PI) * 26, 4.5, CARGO_COLOR[own[i % own.length]] || BRASS, 1);
      }
    });
    g.globalAlpha = clamp((1 - k) * 4, 0, 1) * clamp(k * 5 - 1.5, 0, 1);
    text(Object.entries(saved).filter(([, v]) => v >= 0.5).map(([m, v]) => `+${Math.round(v)} ${m}`).join('  '), sx, sy - 24 - k * 12, VELLUM, 16, 'center', 600);
    g.restore();
  }

  /** Crates of each mineral: risen to the ship on a haul; on a collapse, most fall back and only some escape. */
  function drawCargo(sx, sy, ix, iy, centre, r, size) {
    const { k, kind, lost, saved } = cargo;
    const u = clamp(r / 80, 1, 2.6); // effects grow with the planet on screen
    const crates = [];
    const push = (map, fate) => {
      for (const [m, v] of Object.entries(map)) {
        const n = Math.max(1, Math.min(9, Math.round(v / 3)));
        for (let i = 0; i < n; i++) crates.push({ m, fate, i, n });
      }
    };
    push(saved, 'up');
    push(lost, 'down');
    g.save();
    if (kind === 'haul') {
      // tractor beam
      const fade = Math.sin(Math.PI * clamp(k * 1.1, 0, 1));
      const grad = g.createLinearGradient(ix, iy, sx, sy);
      grad.addColorStop(0, `rgba(143,196,255,${0.05 * fade})`);
      grad.addColorStop(1, `rgba(143,196,255,${0.3 * fade})`);
      g.fillStyle = grad;
      const nx = -(sy - iy);
      const ny = sx - ix;
      const nl = Math.hypot(nx, ny) || 1;
      g.beginPath();
      const bw = 26 * u;
      g.moveTo(sx + (nx / nl) * 6, sy + (ny / nl) * 6);
      g.lineTo(ix + (nx / nl) * bw, iy + (ny / nl) * bw);
      g.lineTo(ix - (nx / nl) * bw, iy - (ny / nl) * bw);
      g.lineTo(sx - (nx / nl) * 6, sy - (ny / nl) * 6);
      g.fill();
      // sparks drifting up the beam
      g.globalCompositeOperation = 'lighter';
      for (let i = 0; i < 18; i++) {
        const t = (k * 1.6 + i / 18) % 1;
        const side = Math.sin(i * 7.3) * bw * (1 - t) * 0.8;
        const px = lerp(ix, sx, t) + (nx / nl) * side;
        const py = lerp(iy, sy, t) + (ny / nl) * side;
        g.fillStyle = `rgba(190,222,255,${0.7 * fade * Math.sin(Math.PI * t)})`;
        g.beginPath();
        g.arc(px, py, 1.4 * u, 0, 7);
        g.fill();
      }
      g.globalCompositeOperation = 'source-over';
      // a glowing pad where the load lifts off
      const pad = g.createRadialGradient(ix, iy, 0, ix, iy, 30 * u);
      pad.addColorStop(0, `rgba(190,222,255,${0.45 * fade})`);
      pad.addColorStop(1, 'rgba(190,222,255,0)');
      g.fillStyle = pad;
      g.fillRect(ix - 30 * u, iy - 30 * u, 60 * u, 60 * u);
    } else {
      // the ground gives way: a flash, cracks across the surface, a dust plume
      const flash = Math.max(0, 1 - k * 4);
      g.fillStyle = `rgba(255,122,102,${0.35 * flash})`;
      g.fillRect(0, 0, W, H);
      g.save();
      g.beginPath();
      g.arc(centre.x, centre.y, r, 0, 7);
      g.clip();
      // the ground sinks: a dark crater opens and stays a while
      const hole = 26 * u * Math.min(1, k * 2.5);
      const fadeOut = clamp((1 - k) * 2.5, 0, 1);
      const sink = g.createRadialGradient(ix, iy, 0, ix, iy, hole * 1.8);
      sink.addColorStop(0, `rgba(8,4,6,${0.85 * fadeOut})`);
      sink.addColorStop(0.5, `rgba(40,14,10,${0.55 * fadeOut})`);
      sink.addColorStop(1, 'rgba(40,14,10,0)');
      g.fillStyle = sink;
      g.fillRect(ix - hole * 2, iy - hole * 2, hole * 4, hole * 4);
      const crackA = 0.95 * fadeOut;
      for (const [w, a] of [[7 * u, 0.18], [2.2 * u, 1]]) {
        g.strokeStyle = `rgba(255,140,80,${crackA * a})`;
        g.lineWidth = w;
        g.lineCap = 'round';
        for (let i = 0; i < 11; i++) {
          let ang = i * 0.57 + 0.3;
          let x = ix;
          let y = iy;
          g.beginPath();
          g.moveTo(x, y);
          const len = r * (0.5 + (i % 3) * 0.15) * Math.min(1, k * 2.4);
          for (let j = 0; j < 6; j++) {
            ang += Math.sin(i * 3.1 + j * 1.7) * 0.55;
            x += Math.cos(ang) * len / 6;
            y += Math.sin(ang) * len / 6;
            g.lineTo(x, y);
          }
          g.stroke();
        }
      }
      // molten glow at the bottom of the shaft
      const glow = g.createRadialGradient(ix, iy, 0, ix, iy, 14 * u);
      glow.addColorStop(0, `rgba(255,170,90,${0.9 * fadeOut * Math.min(1, k * 4)})`);
      glow.addColorStop(1, 'rgba(255,120,60,0)');
      g.fillStyle = glow;
      g.fillRect(ix - 14 * u, iy - 14 * u, 28 * u, 28 * u);
      g.restore();
      // rock chunks thrown out
      g.fillStyle = 'rgba(120,96,74,1)';
      for (let i = 0; i < 14; i++) {
        const a = -Math.PI / 2 + Math.sin(i * 2.9) * 1.4;
        const v = (30 + (i % 4) * 14) * u;
        const t = clamp(k * 1.5, 0, 1);
        const px = ix + Math.cos(a) * v * t;
        const py = iy + Math.sin(a) * v * t + t * t * 40 * u;
        g.globalAlpha = 1 - t;
        g.beginPath();
        g.arc(px, py, (1.5 + (i % 3)) * u, 0, 7);
        g.fill();
      }
      g.globalAlpha = 1;
      for (let i = 0; i < 16; i++) {
        const a = -Math.PI / 2 + Math.sin(i * 2.3) * 1.2;
        const d = (10 + k * (40 + (i % 5) * 16)) * u;
        const pr = (8 + k * (18 + (i % 4) * 6)) * u;
        const grd = g.createRadialGradient(ix + Math.cos(a) * d, iy + Math.sin(a) * d, 0, ix + Math.cos(a) * d, iy + Math.sin(a) * d, pr);
        grd.addColorStop(0, `rgba(184,154,114,${0.42 * (1 - k)})`);
        grd.addColorStop(1, 'rgba(184,154,114,0)');
        g.fillStyle = grd;
        g.fillRect(ix + Math.cos(a) * d - pr, iy + Math.sin(a) * d - pr, pr * 2, pr * 2);
      }
      for (let i = 0; i < 3; i++) {
        const f = clamp(k * 2.2 - i * 0.15, 0, 1);
        g.strokeStyle = `rgba(255,122,102,${0.8 * (1 - f)})`;
        g.lineWidth = 2.5;
        g.beginPath();
        g.arc(ix, iy, (6 + f * 70) * u, 0, 7);
        g.stroke();
      }
    }
    for (const c of crates) {
      const delay = (c.i / Math.max(1, c.n)) * 0.35 + (c.fate === 'down' ? 0 : 0.1);
      const f = clamp((k - delay) / 0.55, 0, 1);
      if (f <= 0) continue;
      const spread = (c.i - (c.n - 1) / 2) * 9 * u;
      let x;
      let y;
      let alpha = 1;
      if (c.fate === 'up') {
        const e = ease(f);
        x = lerp(ix + spread, sx, e);
        y = lerp(iy, sy, e) - Math.sin(e * Math.PI) * 14 * u;
        alpha = f < 0.95 ? 1 : (1 - f) * 20;
      } else {
        // flung up, then swallowed by the shaft
        const up = Math.sin(f * Math.PI);
        x = ix + spread * 2 * f + Math.sin(c.i * 5.1) * 8 * f;
        y = iy - up * (34 + (c.i % 3) * 14) * u + f * f * 16 * u;
        alpha = 1 - f * f;
      }
      // lost crates shrink as they fall back into the hole
      const sz = (c.fate === 'down' ? 6 * (1 - f * 0.6) : 6) * Math.min(u, 1.8);
      crate(x, y, sz, CARGO_COLOR[c.m] || '#e3b35b', alpha);
    }
    g.globalAlpha = 1;
    // what it amounted to
    const tag = (map, sign, color, x, y) => {
      const parts = Object.entries(map).filter(([, v]) => v >= 0.5).map(([m, v]) => `${sign}${Math.round(v)} ${m}`);
      if (!parts.length) return;
      const rise = clamp(k * 1.4, 0, 1) * 24;
      g.globalAlpha = clamp((1 - k) * 3, 0, 1) * clamp(k * 4, 0, 1);
      text(parts.join('  '), x, y - rise, color, 18, 'center', 600);
      g.globalAlpha = 1;
    };
    if (kind === 'collapse') tag(lost, '−', CORAL, ix, iy - 50 * u);
    tag(saved, '+', VELLUM, sx, sy - size - 10);
    if (kind === 'haul' && k > 0.55) {
      const f = (k - 0.55) / 0.45;
      g.strokeStyle = `rgba(143,196,255,${0.8 * (1 - f)})`;
      g.lineWidth = 2;
      g.beginPath();
      g.arc(sx, sy, size * (0.8 + f * 0.8), 0, 7);
      g.stroke();
    }
    g.restore();
  }

  function drawBeam(x0, y0, x1, y1) {
    const { color, k } = beam;
    const fade = Math.sin(Math.PI * clamp(k, 0, 1));
    g.save();
    g.globalCompositeOperation = 'lighter';
    g.lineCap = 'round';
    for (const [w, a] of [[16, 0.1], [7, 0.24], [2.2, 0.95]]) {
      g.strokeStyle = color;
      g.globalAlpha = a * fade;
      g.lineWidth = w * (0.85 + 0.15 * Math.sin(clock * 40));
      g.beginPath();
      g.moveTo(x0, y0);
      g.lineTo(x1, y1);
      g.stroke();
    }
    for (let i = 0; i < 26; i++) {
      const f = (i * 0.381 + k * 1.6) % 1;
      const w = Math.sin(i * 7.3) * 11 * (1 - f);
      g.globalAlpha = fade * (1 - Math.abs(f - 0.5));
      g.fillStyle = i % 4 ? color : '#fff';
      g.beginPath();
      g.arc(lerp(x1, x0, f) + w, lerp(y1, y0, f) + w * 0.6, 1.8, 0, 7);
      g.fill();
    }
    if (beam.debris) {
      // rock thrown up from the bore
      for (let i = 0; i < 34; i++) {
        const seedA = i * 2.3999;
        const f = (k * 1.7 + i * 0.137) % 1;
        const dist = f * (26 + (i % 5) * 7);
        g.globalAlpha = fade * (1 - f);
        g.fillStyle = i % 3 ? '#b89a72' : '#ffd38a';
        g.fillRect(x1 + Math.cos(seedA) * dist, y1 + Math.sin(seedA) * dist - f * f * 12, 2.2 - f, 2.2 - f);
      }
    }
    const gr = g.createRadialGradient(x1, y1, 0, x1, y1, 38);
    gr.addColorStop(0, '#fff');
    gr.addColorStop(0.25, color);
    gr.addColorStop(1, 'rgba(0,0,0,0)');
    g.globalAlpha = fade * 0.8;
    g.fillStyle = gr;
    g.fillRect(x1 - 38, y1 - 38, 76, 76);
    g.restore();
  }

  // --- the chart ---

  function text(str, x, y, color, size = 13, align = 'left', weight = 500) {
    g.font = `${weight} ${size}px ${FONT}`;
    g.textAlign = align;
    g.lineWidth = 3;
    g.lineJoin = 'round';
    g.strokeStyle = 'rgba(6,10,26,.75)';
    g.strokeText(str, x, y);
    g.fillStyle = color;
    g.fillText(str, x, y);
  }

  const sprites = new Map();
  function starSprite(color) {
    if (sprites.has(color)) return sprites.get(color);
    const c = document.createElement('canvas');
    c.width = 96;
    c.height = 96;
    const q = c.getContext('2d');
    const [r, gg, b] = hexToRgb(color).map((v) => Math.round(v * 255));
    const gr = q.createRadialGradient(48, 48, 0, 48, 48, 48);
    gr.addColorStop(0, '#fff');
    gr.addColorStop(0.09, '#fff');
    gr.addColorStop(0.17, `rgba(${r},${gg},${b},.95)`);
    gr.addColorStop(0.36, `rgba(${r},${gg},${b},.24)`);
    gr.addColorStop(1, `rgba(${r},${gg},${b},0)`);
    q.fillStyle = gr;
    q.fillRect(0, 0, 96, 96);
    for (const [w, h] of [[92, 1.2], [1.2, 92]]) {
      const l = q.createLinearGradient(48 - w / 2, 48 - h / 2, 48 + w / 2, 48 + h / 2);
      l.addColorStop(0, `rgba(${r},${gg},${b},0)`);
      l.addColorStop(0.5, `rgba(${r},${gg},${b},.8)`);
      l.addColorStop(1, `rgba(${r},${gg},${b},0)`);
      q.fillStyle = l;
      q.fillRect(48 - w / 2, 48 - h / 2, w, h);
    }
    sprites.set(color, c);
    return c;
  }

  function detectedNow(here) {
    const range = gs.sensorRange();
    const key = `${gs.baseSeedInt}|${here.id}|${range}`;
    if (detected.key !== key) detected = { key, list: getSystemsInRadius(gs.baseSeedInt, here.pos, range) };
    return detected.list;
  }

  const rgba = (hex, al) => {
    const [r, gg, b] = hexToRgb(hex).map((v) => Math.round(v * 255));
    return `rgba(${r},${gg},${b},${al})`;
  };

  function drawBearings() {
    const { save } = gs;
    const known = knownOrigins(save, gs.baseSeedInt);
    const solved = new Set(known.map((o) => o.family));
    g.save();
    g.globalCompositeOperation = 'lighter';
    const fade = (b, a) => (solved.has(b.family) ? a * 0.45 : a);
    for (const b of bearings(save, gs.baseSeedInt)) {
      const p = toPx(b.pos);
      const near = b.near * cam.s;
      const len = Math.min(b.far, 155) * cam.s;
      const gr = g.createRadialGradient(p.x, p.y, near, p.x, p.y, len);
      gr.addColorStop(0, rgba(b.color, fade(b, 0.13)));
      gr.addColorStop(0.65, rgba(b.color, fade(b, 0.075)));
      // a wedge with a known far edge stops there; the others fade out
      gr.addColorStop(1, rgba(b.color, b.age?.key === 'ancient' ? fade(b, 0.1) : 0));
      g.fillStyle = gr;
      g.beginPath();
      if (near > 0) g.arc(p.x, p.y, near, b.angle + b.spread, b.angle - b.spread, true); else g.moveTo(p.x, p.y);
      g.arc(p.x, p.y, len, b.angle - b.spread, b.angle + b.spread);
      g.closePath();
      g.fill();
      g.strokeStyle = rgba(b.color, fade(b, 0.24));
      g.lineWidth = 1;
      g.stroke();
      if (near > 0) {
        // the stretch it has ruled out: just a thread back to the sample
        g.setLineDash([2, 6]);
        g.beginPath(); g.moveTo(p.x, p.y); g.lineTo(p.x + Math.cos(b.angle) * near, p.y + Math.sin(b.angle) * near); g.stroke();
        g.setLineDash([]);
      }
    }
    g.restore();
    drawCandidates();
    const c = centre();
    const here = gs.currentSystem();
    known.forEach((o, n) => {
      const found = isFound(save, o.family);
      const pos = getSystem(gs.baseSeedInt, o.id).pos;
      const p = toPx(pos);
      const name = o.family === 'carbon' ? 'Origin' : `${o.label} origin`;
      const on = p.x > insets.l + 20 && p.x < W - insets.r - 20 && p.y > insets.t + 20 && p.y < H - insets.b - 20;
      if (on) {
        for (let i = 0; i < 3; i++) {
          const f = (clock * 0.35 + i / 3) % 1;
          g.strokeStyle = rgba(o.color, (1 - f) * (found ? 0.35 : 0.8));
          g.lineWidth = 1.6;
          g.beginPath();
          g.arc(p.x, p.y, 9 + f * 34, 0, 7);
          g.stroke();
        }
        text(found ? `${name}, sampled` : name, p.x, p.y - 20, o.color, 15, 'center', 600);
        return;
      }
      // off the chart: an arrow at its edge
      const a = Math.atan2(p.y - c.y, p.x - c.x);
      const k = Math.min((freeW() / 2 - 34 - n * 4) / Math.abs(Math.cos(a) || 1e-6), (freeH() / 2 - 34 - n * 4) / Math.abs(Math.sin(a) || 1e-6));
      const x = c.x + Math.cos(a) * k;
      const y = c.y + Math.sin(a) * k;
      g.save();
      g.translate(x, y);
      g.rotate(a);
      g.fillStyle = o.color;
      g.beginPath();
      g.moveTo(12, 0);
      g.lineTo(-6, 8);
      g.lineTo(-2, 0);
      g.lineTo(-6, -8);
      g.fill();
      g.restore();
      const ly = distanceLy(here.pos, pos);
      text(`${name} ${ly.toFixed(0)} ly`, clamp(x, insets.l + 70, W - insets.r - 70), y + (Math.sin(a) > 0 ? -16 : 26), o.color, 13, 'center', 600);
    });
  }

  /** The stars that could still be home, once the evidence has thinned them out. */
  function drawCandidates() {
    const { save } = gs;
    if (!deduces(save) || save.originFound) return;
    const list = candidates(save, gs.baseSeedInt);
    if (list.length < 2 || list.length > 60) return;
    g.save();
    const s = clamp(cam.s * 0.5 + 3.5, 4, 13);
    for (const c of list) {
      const p = toPx(c.pos);
      if (p.x < -20 || p.y < -20 || p.x > W + 20 || p.y > H + 20) continue;
      const beat = 0.62 + 0.38 * Math.sin(clock * 2.2 + c.pos.x);
      // surveyed and still standing: solid corners. Not surveyed yet: a faint outline
      g.strokeStyle = rgba(BIO, c.surveyed ? 0.6 + 0.4 * beat : 0.38);
      g.lineWidth = c.surveyed ? 2 : 1.1;
      g.beginPath();
      g.moveTo(p.x, p.y - s); g.lineTo(p.x + s, p.y); g.lineTo(p.x, p.y + s); g.lineTo(p.x - s, p.y); g.closePath();
      g.stroke();
      if (!save.discoveries[c.id]) {
        g.fillStyle = rgba(BIO, 0.5);
        g.beginPath(); g.arc(p.x, p.y, 1.6, 0, 7); g.fill();
        hits.push({ type: 'system', id: c.id, x: p.x, y: p.y, r: 20 });
      }
    }
    g.restore();
  }

  // --- the whole galaxy, seen from outside ---

  // Both pictures of the spiral come from the density field that places the
  // stars. That is too much work for one frame, so they are painted a few rows
  // at a time after launch, and fade in if someone zooms out before they are done.
  const pictures = { seed: null, glow: null, stars: null, job: null };

  /** The arms with no stars or grain in them, soft enough to stretch across the whole screen. */
  function* paintGlow(seed) {
    const { R } = galaxyShape(seed);
    const N = 256;
    const ext = R * 1.18;
    const c = document.createElement('canvas');
    c.width = N;
    c.height = N;
    const q = c.getContext('2d');
    const img = q.createImageData(N, N);
    for (let j = 0; j < N; j++) {
      for (let i = 0; i < N; i++) {
        const gx = ((i + 0.5) / N * 2 - 1) * ext;
        const gy = ((j + 0.5) / N * 2 - 1) * ext;
        const disc = Math.max(0, 1 - Math.hypot(gx, gy) / (R * 1.08));
        const core = coreFactor(gx, gy);
        const b = Math.min(1, armness(seed, gx, gy) * (0.35 + 0.65 * disc) + core);
        const k = (j * N + i) * 4;
        img.data[k] = 120 + 135 * core;
        img.data[k + 1] = 138 + 70 * core;
        img.data[k + 2] = 235 - 60 * core;
        img.data[k + 3] = 255 * b;
      }
      yield;
    }
    q.putImageData(img, 0, 0);
    pictures.glow = { canvas: c, extLy: ext * GRID_LY, since: clock };
  }

  /** The spiral seen from outside, with every real system as a point. */
  function* paintStars(seed) {
    const { R } = galaxyShape(seed);
    const N = 420;
    const ext = R * 1.18;
    const c = document.createElement('canvas');
    c.width = N;
    c.height = N;
    const q = c.getContext('2d');
    const img = q.createImageData(N, N);
    const hash = (x, y) => { const v = Math.sin(x * 127.1 + y * 311.7 + seed % 97) * 43758.5453; return v - Math.floor(v); };
    for (let j = 0; j < N; j++) {
      for (let i = 0; i < N; i++) {
        const gx = ((i + 0.5) / N * 2 - 1) * ext;
        const gy = ((j + 0.5) / N * 2 - 1) * ext;
        const r = Math.hypot(gx, gy);
        const arm = armness(seed, gx, gy);
        // dust lane along the inner edge of each arm
        const lane = armness(seed, gx * 1.04 + gy * 0.06, gy * 1.04 - gx * 0.06);
        const core = coreFactor(gx, gy);
        const disc = Math.max(0, 1 - r / (R * 1.08));
        const grain = 0.75 + 0.5 * hash(i >> 1, j >> 1);
        const core2 = Math.exp(-((r / 5) ** 2));
        let b = (0.06 * disc + 0.85 * arm * disc * grain) * (1 - 0.55 * Math.max(0, lane - arm)) + 0.45 * core + 0.7 * core2;
        b = Math.min(1.4, b);
        const warm = Math.min(1, core * 1.4 + 0.15);
        const k = (j * N + i) * 4;
        const pink = arm > 0.6 && hash(i >> 2, j >> 2) > 0.93 ? 0.6 : 0;
        img.data[k] = Math.min(255, 255 * b * (0.62 + 0.38 * warm + pink));
        img.data[k + 1] = Math.min(255, 255 * b * (0.66 + 0.2 * warm));
        img.data[k + 2] = Math.min(255, 255 * b * (0.95 - 0.35 * warm + pink * 0.4));
        img.data[k + 3] = Math.min(255, 255 * Math.min(1, b * 1.3));
      }
      yield;
    }
    q.putImageData(img, 0, 0);
    // every real system as a point
    const px = (v) => ((v / ext + 1) / 2) * N;
    q.fillStyle = 'rgba(255,248,235,0.55)';
    const lim = Math.ceil(R * 1.1);
    for (let gx = -lim; gx <= lim; gx++) {
      for (let gy = -lim; gy <= lim; gy++) {
        if (gx * gx + gy * gy > lim * lim || !hasSystemAt(seed, gx, gy)) continue;
        const pos = getSystemPosition(seed, gx, gy);
        q.fillRect(px(pos.x / GRID_LY) - 0.5, px(pos.y / GRID_LY) - 0.5, 1, 1);
      }
      yield;
    }
    pictures.stars = { canvas: c, extLy: ext * GRID_LY, since: clock };
  }

  function* paintBoth(seed) {
    yield* paintGlow(seed);
    yield* paintStars(seed);
  }
  /** A few milliseconds of painting per frame until both are done. */
  function paintPictures() {
    const seed = gs.baseSeedInt;
    if (!isSpiral(seed)) return;
    if (pictures.seed !== seed) Object.assign(pictures, { seed, glow: null, stars: null, job: paintBoth(seed) });
    if (!pictures.job || warp) return;
    const until = performance.now() + 3;
    while (performance.now() < until) if (pictures.job.next().done) { pictures.job = null; return; }
  }

  /** Motes drifting past at different depths, so panning the chart feels like moving through something. */
  function drawDust(alpha) {
    if (reducedMotion() || !quality.spec.extras) return;
    g.save();
    g.globalCompositeOperation = 'lighter';
    const n = Math.round(clamp((W * H) / 15000, 24, 80));
    for (let i = 0; i < n; i++) {
      const depth = 0.35 + ((i * 0.381) % 1) * 1.1;
      const wrap = (v, m) => ((v % m) + m) % m;
      const x = wrap(i * 397.3 - cam.x * cam.s * depth + clock * (3 + depth * 5), W + 60) - 30;
      const y = wrap(i * 251.9 - cam.y * cam.s * depth + Math.sin(clock * 0.2 + i) * 14, H + 60) - 30;
      const tw = 0.5 + 0.5 * Math.sin(clock * (0.5 + depth) + i * 2);
      g.fillStyle = i % 4 ? `rgba(170,190,240,${0.28 * tw * alpha})` : `rgba(255,215,160,${0.34 * tw * alpha})`;
      g.beginPath(); g.arc(x, y, 0.6 + depth * 0.9, 0, 7); g.fill();
    }
    // now and then, something burns up
    const slot = Math.floor(clock / 9);
    const f = (clock % 9) / 0.9;
    if (f < 1) {
      const sx = ((slot * 0.754) % 1) * W;
      const sy = ((slot * 0.569) % 1) * H * 0.6;
      const x = sx + f * 190;
      const y = sy + f * 70;
      const l = g.createLinearGradient(x, y, x - 90, y - 33);
      l.addColorStop(0, `rgba(255,250,235,${0.85 * Math.sin(f * Math.PI) * alpha})`);
      l.addColorStop(1, 'rgba(255,250,235,0)');
      g.strokeStyle = l;
      g.lineWidth = 1.6;
      g.beginPath(); g.moveTo(x, y); g.lineTo(x - 90, y - 33); g.stroke();
    }
    g.restore();
  }

  function drawWholeGalaxy(alpha, glow = false) {
    const pic = glow ? pictures.glow : pictures.stars;
    if (!pic || alpha <= 0.01 || pictures.seed !== gs.baseSeedInt) return;
    const { canvas: img, extLy, since } = pic;
    const a = toPx({ x: -extLy, y: -extLy });
    const size = extLy * 2 * cam.s;
    g.save();
    g.globalAlpha = alpha * 0.85 * smooth(0, 0.6, clock - since);
    g.globalCompositeOperation = 'lighter';
    g.drawImage(img, a.x, a.y, size, size);
    g.restore();
  }

  function drawGalaxy(alpha) {
    const { save } = gs;
    const sys = gs.currentSystem();
    const here = toPx(sys.pos);
    // up close the arms stay on as a soft glow behind the chart
    drawWholeGalaxy(alpha * (1 - smooth(1.2, 3.2, cam.s)));
    drawWholeGalaxy(alpha * 0.34 * smooth(1.6, 5, cam.s), true);
    drawDust(alpha);
    g.save();
    g.globalAlpha = alpha;
    drawBearings();

    const visited = save.stats.systemsVisited;
    if (visited.length > 1 && cam.s > 3) {
      // the leg you just flew, as a fading brass trail
      const a = toPx(getSystem(gs.baseSeedInt, visited[visited.length - 2]).pos);
      const trail = g.createLinearGradient(a.x, a.y, here.x, here.y);
      trail.addColorStop(0, 'rgba(227,179,91,0)');
      trail.addColorStop(1, 'rgba(227,179,91,.75)');
      g.strokeStyle = trail;
      g.lineWidth = 3;
      g.beginPath();
      g.moveTo(a.x, a.y);
      g.lineTo(here.x, here.y);
      g.stroke();
    }
    if (visited.length > 1) {
      g.strokeStyle = 'rgba(240,233,214,.3)';
      g.lineWidth = 1.2;
      g.beginPath();
      visited.forEach((id, i) => {
        const p = toPx(getSystem(gs.baseSeedInt, id).pos);
        g[i ? 'lineTo' : 'moveTo'](p.x, p.y);
      });
      g.stroke();
    }

    const range = gs.sensorRange() * cam.s;
    g.strokeStyle = 'rgba(143,196,255,.4)';
    g.lineWidth = 1;
    g.beginPath();
    g.arc(here.x, here.y, range, 0, 7);
    g.stroke();
    const reach = maxJumpRangeLy(save, sys.star) * cam.s;
    g.strokeStyle = 'rgba(227,179,91,.6)';
    g.setLineDash([2, 7]);
    g.lineWidth = 1.6;
    g.beginPath();
    g.arc(here.x, here.y, reach, 0, 7);
    g.stroke();
    g.setLineDash([]);
    if (reach > 40 && here.y - reach > insets.t + 14) text('Fuel reach', here.x, here.y - reach - 7, 'rgba(227,179,91,.85)', 12, 'center');
    if (Math.abs(range - reach) > 26) text('Survey range', here.x, here.y + range + 16, 'rgba(143,196,255,.75)', 12, 'center');

    const known = save.discoveries;
    for (const stub of detectedNow(sys)) {
      if (known[stub.id]) continue;
      const p = toPx(stub.pos);
      g.strokeStyle = hover?.id === stub.id ? VELLUM : 'rgba(168,178,214,.7)';
      g.lineWidth = 1.2;
      g.beginPath();
      g.arc(p.x, p.y, 3.4, 0, 7);
      g.stroke();
      hits.push({ type: 'system', id: stub.id, x: p.x, y: p.y, r: 22 });
    }

    const size = clamp(cam.s * 2.6 + 8, 9, 66);
    const far = cam.s < 5;
    for (const id of Object.keys(known)) {
      const s = getSystem(gs.baseSeedInt, id);
      if (!s) continue;
      const p = toPx(s.pos);
      if (p.x < -60 || p.y < -60 || p.x > W + 60 || p.y > H + 60) continue;
      let k = 1;
      if (surveyFx?.fresh.has(id)) {
        if (surveyFx.k * surveyFx.range < distanceLy(sys.pos, s.pos)) continue;
        if (!arrivals.has(id)) arrivals.set(id, clock);
      }
      if (arrivals.has(id)) {
        const f = (clock - arrivals.get(id)) / 0.7;
        if (f >= 1) arrivals.delete(id);
        else {
          k = 1 + (1 - f) * 1.1;
          g.strokeStyle = `rgba(143,196,255,${1 - f})`;
          g.lineWidth = 1.5;
          g.beginPath();
          g.arc(p.x, p.y, 6 + f * 22, 0, 7);
          g.stroke();
        }
      }
      const isHere = id === sys.id;
      const been = visited.includes(id);
      const d = size * k * ({ O: 1.25, B: 1.15, BG: 1.4, RG: 1.4, M: 0.82, WD: 0.7, ROGUE: 0.55 }[s.star.class] || 1) * (0.96 + 0.04 * Math.sin(clock * 2 + s.gx * 9 + s.gy * 5));
      const color = starCss(s.star.class);
      g.globalCompositeOperation = 'lighter';
      g.drawImage(starSprite(color), p.x - d / 2, p.y - d / 2, d, d);
      if (s.star.class === 'BIN') g.drawImage(starSprite('#ffb066'), p.x + d * 0.08, p.y - d * 0.36, d * 0.55, d * 0.55);
      g.globalCompositeOperation = 'source-over';
      if (s.star.class === 'BH') {
        g.fillStyle = '#000';
        g.beginPath();
        g.arc(p.x, p.y, 4.4, 0, 7);
        g.fill();
      }
      if (s.star.class === 'SNR' || s.star.class === 'MAG' || s.star.class === 'NS') {
        g.strokeStyle = color;
        g.globalAlpha = alpha * (0.35 + 0.3 * Math.sin(clock * 3 + s.gx));
        g.lineWidth = 1.2;
        g.beginPath();
        g.arc(p.x, p.y, 11, 0, 7);
        g.stroke();
        g.globalAlpha = alpha;
      }
      if (been && !isHere) {
        g.strokeStyle = 'rgba(240,233,214,.55)';
        g.lineWidth = 1;
        g.beginPath();
        g.arc(p.x, p.y, 8.5, 0, 7);
        g.stroke();
      }
      const marks = [];
      if (s.hazard) marks.push(CORAL);
      // an open ring for a hint of life, filled once a scan confirms it
      const hint = save.rules >= 4 && !gs.isScanned(id) && !been && hintsAtLife(cluesFor(gs.baseSeedInt, s));
      if (hint) {
        g.strokeStyle = BIO;
        g.lineWidth = 1.5;
        g.beginPath(); g.arc(p.x - 11, p.y - 9, 3, 0, 7); g.stroke();
      }
      if (gs.isScanned(id) && save.scanQuality[id] !== 'rough' && s.planets.some((q) => q.life)) {
        marks.push(s.planets.some((q) => q.life && !save.sampledPlanets[q.id]) ? BIO : 'rgba(111,240,192,.45)');
      }
      if (s.wormholeTo && (['good', 'clean'].includes(save.scanQuality[id]) || save.upgrades.includes('throat-anchor'))) marks.push('#b98cff');
      marks.forEach((m, i) => {
        g.fillStyle = m;
        g.beginPath();
        g.arc(p.x + 11 + i * 7, p.y - 9, 2.5, 0, 7);
        g.fill();
      });
      const selected = id === gs.selectedSystemId;
      if ((far && !isHere && !selected && hover?.id !== id) || (been && far && !isHere)) { hits.push({ type: 'system', id, x: p.x, y: p.y, r: 14 }); continue; }
      if (isHere || selected || hover?.id === id || cam.s > 27) {
        text(s.name, p.x, p.y + 25, selected ? BRASS : isHere ? VELLUM : 'rgba(240,233,214,.72)', isHere || selected ? 14 : 12, 'center', isHere || selected ? 600 : 500);
      }
      hits.push({ type: 'system', id, x: p.x, y: p.y, r: 24 });
    }

    if (gs.selectedSystemId && !warp) {
      const t = getSystem(gs.baseSeedInt, gs.selectedSystemId);
      const p = toPx(t.pos);
      const ok = gs.previewJump(t.id).canAfford;
      g.strokeStyle = ok ? BRASS : CORAL;
      g.lineWidth = 1.8;
      g.setLineDash([7, 6]);
      g.lineDashOffset = -clock * 18;
      g.beginPath();
      g.moveTo(here.x, here.y);
      g.lineTo(p.x, p.y);
      g.stroke();
      g.setLineDash([]);
      const q = 15 + Math.sin(clock * 3) * 1.5;
      for (let i = 0; i < 4; i++) {
        const a = i * Math.PI / 2 + Math.PI / 4;
        g.beginPath();
        g.arc(p.x, p.y, q, a - 0.38, a + 0.38);
        g.stroke();
      }
    }

    if (surveyFx) {
      const r = surveyFx.k * surveyFx.range * cam.s;
      const fade = 1 - smooth(0.75, 1, surveyFx.k);
      for (const [lw, al] of [[14, 0.08], [5, 0.2], [1.6, 0.95]]) {
        g.strokeStyle = `rgba(143,196,255,${al * fade})`;
        g.lineWidth = lw;
        g.beginPath();
        g.arc(here.x, here.y, r, 0, 7);
        g.stroke();
      }
    }

    if (cam.s < 5) {
      const f = (clock * 0.6) % 1;
      g.strokeStyle = `rgba(240,233,214,${1 - f})`;
      g.lineWidth = 1.5;
      g.beginPath();
      g.arc(here.x, here.y, 6 + f * 26, 0, 7);
      g.stroke();
      text('You are here', here.x, here.y + 40, VELLUM, 13, 'center', 600);
    }
    if (!warp) {
      const t = gs.selectedSystemId ? getSystem(gs.baseSeedInt, gs.selectedSystemId).pos : null;
      const angle = t ? Math.atan2(t.y - sys.pos.y, t.x - sys.pos.x) + Math.PI / 2 : 0.6;
      drawShip(g, here.x + 15, here.y - 13, 10, {
        angle, hull: hullHex(save.hullColor), shipClass: save.shipClass, thrust: 0.25, t: clock,
      });
    }
    g.restore();
  }

  /** The chart's ruled border: light-years along each edge, sliding as you pan. */
  function drawRule(alpha) {
    const step = cam.s > 30 ? 5 : cam.s > 10 ? 10 : cam.s > 4 ? 20 : cam.s > 1.5 ? 50 : 100;
    const c = centre();
    g.save();
    g.globalAlpha = alpha * 0.8;
    g.strokeStyle = 'rgba(227,179,91,.38)';
    g.fillStyle = 'rgba(227,179,91,.72)';
    g.lineWidth = 1;
    g.font = `500 11px ${FONT}`;
    const minor = step / 5;
    const edge = 7;
    g.strokeRect(edge - 0.5, edge - 0.5, W - edge * 2 + 1, H - edge * 2 + 1);
    const run = (from, to, base, at, horizontal) => {
      for (let v = Math.ceil(from / minor) * minor; v < to; v += minor) {
        const px = base + (v - at) * cam.s;
        const major = Math.abs(v / step - Math.round(v / step)) < 0.01;
        const len = major ? 9 : 4;
        g.beginPath();
        if (horizontal) {
          if (px < edge || px > W - edge) continue;
          g.moveTo(px, edge); g.lineTo(px, edge + len);
          g.moveTo(px, H - edge); g.lineTo(px, H - edge - len);
        } else {
          if (px < edge || px > H - edge) continue;
          g.moveTo(edge, px); g.lineTo(edge + len, px);
          g.moveTo(W - edge, px); g.lineTo(W - edge - len, px);
        }
        g.stroke();
        if (major && horizontal && px > insets.l + 24 && px < W - insets.r - 24 && H > 560) {
          g.textAlign = 'center';
          g.fillText(String(Math.round(v)), px, H - edge - 14);
        }
      }
    };
    run(cam.x - c.x / cam.s, cam.x + (W - c.x) / cam.s, c.x, cam.x, true);
    run(cam.y - c.y / cam.s, cam.y + (H - c.y) / cam.s, c.y, cam.y, false);
    g.restore();
  }

  // --- jump ---

  function stepWarp(dt) {
    warp.t += dt;
    const { t, from, to } = warp;
    const quick = reducedMotion();
    const T1 = quick ? 0.05 : 0.75;
    const T2 = quick ? 0.35 : 2.35;
    if (!warp.cut) {
      const k = ease(clamp((t - T1) / (T2 - T1), 0, 1));
      const align = smooth(0, T1, t);
      cam = {
        x: lerp(lerp(warp.start.x, from.x, align), to.x, k),
        y: lerp(lerp(warp.start.y, from.y, align), to.y, k),
        s: Math.exp(lerp(Math.log(warp.start.s), Math.log(24), align)),
      };
      warp.power = quick ? 0 : smooth(T1 * 0.7, T1 + 0.5, t);
      warp.pan += warp.power * dt * 2600;
      if (t >= T2) {
        // The cut hides inside the flash: from here the new star swells into view.
        warp.cut = true;
        warp.flash = quick ? 0 : 1;
        galaxyPos = null;
        cam = { ...to, s: 90 };
        mode = 'system';
        userZoom = 1;
        move = { from: { ...cam }, t: 0, d: quick ? 0.01 : 1.9 };
        if (ARRIVAL_NAMES[warp.cls] && !quick) arrival = { k: 0, cls: warp.cls, name: warp.name };
        warp.onArrive?.();
      }
    } else {
      warp.power = Math.max(0, warp.power - dt * 3.2);
      warp.flash = Math.max(0, warp.flash - dt * 1.7);
      stepCamera(dt);
      if (!move && warp.flash <= 0) {
        const done = warp.onDone;
        warp = null;
        done?.();
      }
    }
  }

  function drawWarp() {
    if (!warp) return;
    const c = centre();
    if (warp.power > 0.01) {
      g.save();
      g.globalCompositeOperation = 'lighter';
      g.lineCap = 'round';
      const R = Math.hypot(W, H) * 0.62;
      for (let i = 0; i < 190; i++) {
        const a = i * 2.39996;
        const f = ((i * 0.618 + warp.t * (0.75 + (i % 7) * 0.11)) % 1) ** 2;
        const r0 = 26 + f * R;
        const r1 = r0 + (18 + f * 330) * warp.power;
        g.globalAlpha = warp.power * Math.min(1, f * 5) * (0.35 + (i % 5) * 0.14);
        g.strokeStyle = i % 3 ? warp.color : '#ffffff';
        g.lineWidth = 0.7 + f * 2.4;
        g.beginPath();
        g.moveTo(c.x + Math.cos(a) * r0, c.y + Math.sin(a) * r0);
        g.lineTo(c.x + Math.cos(a) * r1, c.y + Math.sin(a) * r1);
        g.stroke();
      }
      g.restore();
    }
    if (!warp.cut) {
      const size = lerp(10, Math.min(W, H) * 0.052, smooth(0, 0.9, warp.t));
      const jit = warp.power * 1.6;
      drawShip(g, c.x + Math.sin(warp.t * 70) * jit, c.y + Math.cos(warp.t * 83) * jit, size, {
        angle: Math.atan2(warp.dy, warp.dx) + Math.PI / 2, hull: hullHex(gs.save.hullColor), shipClass: gs.save.shipClass, upgrades: gs.save.upgrades, thrust: 0.3 + warp.power * 1.6, t: clock,
      });
    }
    if (warp.flash > 0) {
      g.fillStyle = `rgba(255,250,238,${warp.flash ** 1.5 * 0.92})`;
      g.fillRect(0, 0, W, H);
    }
  }

  // --- menu ---

  const MENU_WORLDS = [
    { id: 'menu-a', class: 'gas-giant', sizeRoll: 0.8, ring: 1 },
    { id: 'menu-b', class: 'earth-like', sizeRoll: 0.8, ring: 0 },
    { id: 'menu-c', class: 'ice-giant', sizeRoll: 0.8, ring: 1 },
    { id: 'menu-d', class: 'super-earth', sizeRoll: 0.8, ring: 1 },
  ];
  function drawMenu() {
    const wide = W > H;
    const world = MENU_WORLDS[menuLook % MENU_WORLDS.length];
    const look = { ...planetLook(world, 11), uRing: world.ring, uTilt: -0.42 };
    const r = wide ? H * 0.34 : W * (world.ring ? 0.3 : 0.37);
    const x = wide ? W * 0.69 : W * 0.6;
    const y = wide ? H * 0.5 : H * (world.ring ? 0.24 : 0.29);
    planetBody(x, y, r, look, [-0.72, -0.42, 0.5], 1);
    const a = clock * 0.02;
    planetBody(x - r * 1.12 + Math.sin(a) * r * 0.12, y - r * 0.98 + Math.cos(a) * r * 0.06, r * 0.085, planetLook({ id: 'menu-m', class: 'barren', sizeRoll: 0.5 }, 11), [-0.72, -0.42, 0.5], 1);
    const s = wide ? H * 0.045 : W * 0.06;
    drawShip(g, x - r * 1.32 + Math.sin(clock * 0.35) * 9, y + r * 0.72 + Math.sin(clock * 0.62) * 6, s, {
      angle: 1.12 + Math.sin(clock * 0.3) * 0.04, hull: '#d9d3c4', shipClass: 'efficient', thrust: 0.55, t: clock, upgrades: ['long-eyes'],
    });
  }

  // --- loop ---

  function resize() {
    const w = canvas.clientWidth;
    const h = canvas.clientHeight;
    if (!w || !h) return;
    const { gl: glDpr, chart: dpr } = ratios(quality.spec, w, h, window.devicePixelRatio || 1);
    W = w;
    H = h;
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
  const moving = () => !!(warp || surveyFx || scanFx || beam || cargo || probe);

  function freeze() {
    // Shrinking in halves averages the picture, which is what makes it look blurred.
    let from = [glCanvas, canvas];
    const small = Math.max(28, W / 14); // each of its pixels covers fourteen on screen
    let w = Math.max(small, W / 2);
    let h = Math.round((w * H) / W);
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
      h = (w * H) / W;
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
  function drawMeter() {
    if (!gs.global.graphics.fps) { meter?.remove(); meter = null; return; }
    if (!meter) { meter = document.createElement('div'); meter.id = 'meter'; document.body.append(meter); }
    const label = `${quality.fps || '…'} fps, ${quality.level}, ${glCanvas.width} × ${glCanvas.height}`;
    if (meter.textContent !== label) meter.textContent = label;
  }

  function frame(now) {
    if (paused) return;
    // About sixty a second on faster screens. At 60 Hz this never skips one.
    if (quality.capped && last && now - last < 10.5) { requestAnimationFrame(frame); return; }
    if (!lit && renderer && !renderer.failed) {
      lit = renderer.poll();
      if (lit) useRenderer(renderer);
      else if (onReady) { requestAnimationFrame(frame); return; } // the loading screen is still up
    } else if (lit && renderer.gl.isContextLost()) lit = false;
    const raw = last ? (now - last) / 1000 : 0.016;
    last = now;
    const dt = Math.min(0.05, raw);
    clock += dt;
    quality.frame(raw, (canvas.clientWidth * canvas.clientHeight) || 1);
    resize();
    drawMeter();

    for (const k of ['l', 'r', 't', 'b']) insets[k] += (insetTarget[k] - insets[k]) * (1 - Math.exp(-dt * 8));
    for (const [fx, d] of [[surveyFx, 1.5], [scanFx, 1.8], [beam, beam?.d || 1], [cargo, cargo?.d || 1], [probe, 2.7], [arrival, 3.4]]) if (fx) fx.k += dt / d;
    if (arrival?.k >= 1) arrival = null;
    if (probe?.k >= 1) { const f = probe; probe = null; f.done?.(); }
    if (scene === 'flight' && gs.save) home += (nearness(gs.save, gs.baseSeedInt) - home) * (1 - Math.exp(-dt * 1.2));
    if (cargo?.k >= 1) { const f = cargo; cargo = null; f.done?.(); }
    if (surveyFx?.k >= 1) { const f = surveyFx; surveyFx = null; f.done?.(); }
    if (scanFx?.k >= 1) { const f = scanFx; scanFx = null; f.done?.(); }
    if (beam?.k >= 1) { const f = beam; beam = null; f.done?.(); }
    shake = Math.max(0, shake - dt * 1.6);

    const ratio = canvas.width / W;
    g.setTransform(ratio, 0, 0, ratio, 0, 0);
    g.clearRect(0, 0, W, H);
    if (!lit) { g.fillStyle = INK; g.fillRect(0, 0, W, H); }
    hits = [];

    if (scene === 'flight' && gs.save) {
      if (warp) stepWarp(dt); else stepCamera(dt);
      paintPictures();
      if (shake > 0) {
        const c = 14 * shake * shake;
        g.translate(Math.sin(clock * 91) * c, Math.cos(clock * 77) * c);
      }
      drawSky();
      const deep = Math.log(cam.s);
      const chart = 1 - smooth(Math.log(70), Math.log(420), deep);
      const local = smooth(Math.log(100), Math.log(620), deep);
      if (local > 0.01 && !(warp && !warp.cut)) drawSystem(local);
      if (chart > 0.01) {
        const showing = chart * (warp ? 1 - Math.min(1, warp.power * 1.4 + (warp.cut ? 1 : 0)) : 1);
        if (showing > 0.01) drawGalaxy(showing);
        if (!warp) drawRule(chart);
      }
      if (arrival && !(warp && !warp.cut)) drawArrival();
      drawWarp();
    } else {
      drawSky();
      drawMenu();
    }
    if (onReady) { const f = onReady; onReady = null; quality.rest(); f(); }
    if (covered && !moving()) { freeze(); return; }
    requestAnimationFrame(frame);
  }

  // --- input ---

  const pointers = new Map();
  let moved = 0;
  let pinch = null;
  const canSteer = () => scene === 'flight' && !warp && !surveyFx && gs.screen === 'FLIGHT';

  function hitAt(x, y) {
    let best = null;
    for (const h of hits) {
      const d = Math.hypot(h.x - x, h.y - y);
      if (d <= h.r && (!best || d < best.d)) best = { ...h, d };
    }
    return best;
  }
  function pointOf(e) {
    const r = canvas.getBoundingClientRect();
    return { x: e.clientX - r.left, y: e.clientY - r.top };
  }
  function zoomBy(factor, at) {
    if (mode === 'galaxy') {
      const c = centre();
      const next = clamp(cam.s * factor, galaxyMin(gs.baseSeedInt), GALAXY_MAX);
      const pos = galaxyPos || { ...gs.currentSystem().pos };
      // keep the point under the cursor still
      const wx = pos.x + (at.x - c.x) / cam.s;
      const wy = pos.y + (at.y - c.y) / cam.s;
      galaxyPos = { x: wx - (at.x - c.x) / next, y: wy - (at.y - c.y) / next };
      galaxyScale = next;
      if (factor > 1 && next >= GALAXY_MAX) {
        const h = toPx(gs.currentSystem().pos);
        if (Math.hypot(h.x - c.x, h.y - c.y) < Math.min(W, H) * 0.42) handlers.onDive('system');
      }
      return;
    }
    userZoom = clamp(userZoom * factor, 0.6, 2.2);
    if (factor < 1 && userZoom < 0.72) handlers.onDive(mode === 'planet' ? 'system' : 'galaxy');
  }

  canvas.addEventListener('pointerdown', (e) => {
    if (!canSteer()) return;
    try { canvas.setPointerCapture(e.pointerId); } catch { /* panning just stops at the edge */ }
    if (pointers.size === 0) moved = 0;
    pointers.set(e.pointerId, pointOf(e));
    if (pointers.size > 1) { moved = 99; pinch = null; }
  });
  canvas.addEventListener('pointermove', (e) => {
    const p = pointOf(e);
    if (!pointers.has(e.pointerId)) {
      if (e.pointerType === 'mouse' && canSteer()) {
        hover = hitAt(p.x, p.y);
        canvas.style.cursor = hover ? 'pointer' : 'grab';
      }
      return;
    }
    const prev = pointers.get(e.pointerId);
    pointers.set(e.pointerId, p);
    if (!canSteer() || move) return;
    if (pointers.size >= 2) {
      const [a, b] = [...pointers.values()];
      const d = Math.hypot(a.x - b.x, a.y - b.y);
      if (pinch) zoomBy(d / pinch, { x: (a.x + b.x) / 2, y: (a.y + b.y) / 2 });
      pinch = d;
      return;
    }
    moved += Math.hypot(p.x - prev.x, p.y - prev.y);
    if (mode === 'galaxy' && moved > 6) {
      const pos = galaxyPos || { ...gs.currentSystem().pos };
      galaxyPos = { x: pos.x - (p.x - prev.x) / cam.s, y: pos.y - (p.y - prev.y) / cam.s };
    }
  });
  const release = (e, tap) => {
    if (!pointers.has(e.pointerId)) return;
    const only = pointers.size === 1;
    pointers.delete(e.pointerId);
    pinch = null;
    if (tap && only && moved <= 8 && canSteer()) {
      const p = pointOf(e);
      handlers.onTap(hitAt(p.x, p.y));
    }
  };
  canvas.addEventListener('pointerup', (e) => release(e, true));
  canvas.addEventListener('pointercancel', (e) => release(e, false));
  canvas.addEventListener('wheel', (e) => {
    e.preventDefault();
    if (!canSteer() || move) return;
    zoomBy(Math.exp(-clamp(e.deltaY, -120, 120) * 0.0022), pointOf(e));
  }, { passive: false });

  requestAnimationFrame(frame);

  return {
    /** Shows the title scene. */
    showMenu() {
      if (scene !== 'menu') menuLook += 1;
      scene = 'menu';
      warp = null;
      insetTarget = { l: 0, r: 0, t: 0, b: 0 };
    },
    /** Shows the current run. With `launch`, starts close in and pulls back to the chart. */
    showFlight({ launch = false } = {}) {
      if (scene === 'flight' && !launch) return;
      scene = 'flight';
      hits = []; // nothing from the last galaxy can be tapped in this one
      hover = null;
      warp = null;
      surveyFx = null;
      scanFx = null;
      beam = null;
      cargo = null;
      probe = null;
      arrival = null;
      home = nearness(gs.save, gs.baseSeedInt);
      galaxyPos = null;
      galaxyScale = clamp(Math.min(freeW(), freeH()) / (gs.sensorRange() * 2.5), 8, 26);
      mode = gs.view;
      if (launch && mode === 'galaxy') {
        const t = targetFor('system');
        cam = { x: t.x, y: t.y, s: t.s };
        move = { from: { ...cam }, t: 0, d: reducedMotion() ? 0.01 : 2.4 };
      } else {
        cam = targetFor(mode);
        move = null;
      }
    },
    /** Follows gs.view, flying there if it changed. */
    sync() {
      if (scene === 'flight' && !warp && gs.view !== mode) fly(gs.view, 1.25);
    },
    /** Another planet of the same system. */
    hop() { move = { from: { ...cam }, t: 0, d: reducedMotion() ? 0.01 : 0.9 }; },
    setInsets(next) { insetTarget = next; },
    /** Back to the ship. `reach` zooms to fit that many light-years around it. */
    recentre(reach = gs.sensorRange()) {
      galaxyPos = null;
      userZoom = 1;
      if (gs.view === 'galaxy') galaxyScale = clamp(Math.min(freeW(), freeH()) / (reach * 2.5), 5, 26);
      mode = gs.view;
      move = { from: { ...cam }, t: 0, d: reducedMotion() ? 0.01 : 0.6 };
    },
    /** The zoom buttons: one step in or out around the middle of the view. */
    zoomStep(factor) {
      if (!canSteer() || move) return;
      if (mode === 'galaxy' && factor > 1 && cam.s >= GALAXY_MAX * 0.97) { handlers.onDive('system'); return; }
      zoomBy(factor, centre());
      if (mode === 'galaxy') move = { from: { ...cam }, t: 0, d: reducedMotion() ? 0.01 : 0.35 };
    },
    /** Pulls all the way out to see the whole spiral. */
    wholeGalaxy() {
      galaxyPos = isSpiral(gs.baseSeedInt) ? { x: 0, y: 0 } : null;
      const extLy = galaxyShape(gs.baseSeedInt).R * GRID_LY * 1.08;
      galaxyScale = isSpiral(gs.baseSeedInt) ? clamp(Math.min(freeW(), freeH()) / (extLy * 2), galaxyMin(gs.baseSeedInt), 4) : galaxyMin(gs.baseSeedInt);
      mode = 'galaxy';
      move = { from: { ...cam }, t: 0, d: reducedMotion() ? 0.01 : 1.8 };
    },
    view: () => mode,
    /** Zooms the chart out far enough to see where the bearings cross. */
    overview() {
      galaxyPos = null;
      galaxyScale = clamp(Math.min(freeW(), freeH() * 1.4) / 260, galaxyMin(gs.baseSeedInt), 6);
      mode = 'galaxy';
      move = { from: { ...cam }, t: 0, d: reducedMotion() ? 0.01 : 1.6 };
    },
    jump(fromPos, target, { onArrive, onDone }) {
      const d = distanceLy(fromPos, target.pos) || 1;
      warp = {
        t: 0, from: fromPos, to: { ...target.pos }, start: { ...cam }, dx: (target.pos.x - fromPos.x) / d, dy: (target.pos.y - fromPos.y) / d, pan: 0, power: 0, flash: 0, color: starCss(target.star.class), cls: target.star.class, name: target.name, onArrive, onDone,
      };
      move = null;
    },
    survey(ids, range, done) {
      if (reducedMotion()) { done?.(); return; }
      surveyFx = { k: 0, fresh: new Set(ids), range, done };
    },
    scan(done) {
      if (reducedMotion()) { done?.(); return; }
      scanFx = { k: 0, done };
    },
    drill(done) { beam = { k: 0, d: reducedMotion() ? 0.05 : 0.85, color: BRASS, debris: true, done }; },
    sample(life, done) {
      if (reducedMotion()) { done?.(); return; }
      probe = { k: 0, color: chemColor(life.biochemistry), done };
    },
    /** Zooms the chart to hold every star that still fits, or the bearings if there are too many. */
    showCandidates() {
      const list = deduces(gs.save) ? candidates(gs.save, gs.baseSeedInt) : [];
      if (!list.length || list.length > 60) { this.overview(); return; }
      const here = gs.currentSystem().pos;
      const xs = [here.x, ...list.map((c) => c.pos.x)];
      const ys = [here.y, ...list.map((c) => c.pos.y)];
      const span = (v) => Math.max(...v) - Math.min(...v) + 14;
      galaxyPos = { x: (Math.min(...xs) + Math.max(...xs)) / 2, y: (Math.min(...ys) + Math.max(...ys)) / 2 };
      galaxyScale = clamp(Math.min(freeW() / span(xs), freeH() / span(ys)), galaxyMin(gs.baseSeedInt), 22);
      mode = 'galaxy';
      move = { from: { ...cam }, t: 0, d: reducedMotion() ? 0.01 : 1.6 };
    },
    /** The shaft gives way: shake, cracks, and the lost part of the hopper falling back in. */
    collapse(lost, saved, done) {
      if (reducedMotion()) { done?.(); return; }
      shake = 1;
      cargo = {
        kind: 'collapse', k: 0, d: 2.6, lost, saved, done,
      };
    },
    /** Crates rising from the planet into the hold. */
    haul(saved, done) {
      if (reducedMotion()) { done?.(); return; }
      cargo = {
        kind: 'haul', k: 0, d: 1.8, lost: {}, saved, done,
      };
    },
    /** Crates from every planet in `from` to the ship. */
    gather(from, saved, done) {
      if (reducedMotion()) { done?.(); return; }
      cargo = {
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
    get hits() { return hits; },
  };
}
