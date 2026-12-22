// A star system up close: orbits, worlds, moons, and the ship among them.
// Part of stage.js. `st` is what all the parts share: see createStage().
import { BINARY_COMPANION_ID } from '../constants.js';
import { drawShip, hullHex } from '../shipArt.js';
import { habitableIndexRange } from '../../procgen/habitability.js';
import { chemColor } from '../lifeArt.js';
import { hexToRgb, planetLook, planetRadius, starCss, starLook, starRadius } from '../looks.js';
import { rngFor } from '../../procgen/prng.js';
import { BIO, BRASS, SU, VELLUM, clamp, lerp, orbitRadius, smooth, systemExtent } from './common.js';

export function addSystem(st) {
  const {
    gs, toPx, tilt, g, text, planetPos, erase, starBody, planetBody, bloom, freeW, freeH, drawSite, drawProbe,
    drawBeam, drawCargo, drawGather,
  } = st;

  function revealOf(sys, planet) {
    if (!gs.isScanned(sys.id)) return 0;
    if (!st.scanFx) return 1;
    return smooth(0, 3.5, st.scanFx.k * (systemExtent(sys) + 8) - orbitRadius(sys, planet.index));
  }

  function drawSystem(alpha) {
    const sys = gs.currentSystem();
    const su = st.cam.s * SU;
    const c = toPx(sys.pos);
    const tl = tilt();
    const { star } = sys;
    const sr = starRadius(star) * su;

    // Chart lines first, so bodies can punch through them.
    g.save();
    g.globalAlpha = alpha;
    const zone = habitableIndexRange(sys.planets.length, star.class);
    if ((st.mode !== 'planet' || st.move) && zone.lo >= 0 && star.stable) {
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
      if (st.mode === 'system' && !st.move && !st.arrival) text('Habitable zone', c.x, c.y - outer * tl - 7, 'rgba(111,240,192,.85)', 12, 'center', 600);
    }
    if (st.mode !== 'planet' || st.move) {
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
          const a = i * 2.39996 + st.clock * 0.012;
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
          const w = st.clock * 0.25;
          const d = sr * 1.35;
          const two = [[star.massRoll > 0.5 ? 'G' : 'K', 1, 1], [star.companion.class, 0.82, -1]].sort((m, n) => Math.sin(w) * (m[2] - n[2]));
          const pair = two.map(([cls, k, side]) => ({ x: c.x + Math.cos(w) * d * side, y: c.y + Math.sin(w) * d * side * tl, r: sr * k, cls }));
          // gas pulled from the smaller star onto the bigger one
          const [big, small] = pair[0].r > pair[1].r ? pair : [pair[1], pair[0]];
          g.save();
          g.globalCompositeOperation = 'lighter';
          for (let i = 0; i < 40; i++) {
            const f = (i / 40 + st.clock * 0.25) % 1;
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
      const focused = st.mode === 'planet' && planet.id === gs.selectedPlanetId;
      const light = [-Math.cos(a), -Math.sin(a) * tl, Math.max(focused ? 0.42 : 0.12, -Math.sin(a) * Math.sqrt(1 - tl * tl))];
      const look = planetLook(planet, gs.baseSeedInt);
      const reveal = revealOf(sys, planet);
      if (focused) { moonOrbits(planet, px, r, reveal, -1); drawMoons(planet, px, r, light, reveal, -1); }
      erase(px.x, px.y, r);
      planetBody(px.x, px.y, r, look, light, reveal, { ...lifeOn(planet, reveal), ...(focused ? eclipse(planet, light) : {}) });
      if (planet.binaryCompanion && reveal > 0) {
        const w = st.clock * 0.2;
        const kr = r * 0.72;
        const bx = px.x + Math.cos(w) * r * 2.1;
        const by = px.y + Math.sin(w) * r * 2.1 * tl;
        erase(bx, by, kr);
        planetBody(bx, by, kr, planetLook({ ...planet.binaryCompanion, id: planet.id + BINARY_COMPANION_ID }, gs.baseSeedInt), light, reveal);
      }
      if (focused) { moonOrbits(planet, px, r, reveal, 1); drawMoons(planet, px, r, light, reveal, 1); }
      if (st.mode === 'system') {
        st.hits.push({ type: 'planet', id: planet.id, x: px.x, y: px.y, r: Math.max(24, r * 1.5) });
        if (!st.move && !st.warp) planetLabel(sys, planet, px, r, reveal, alpha);
      }
    }
    if (st.mode === 'system') drawComet(sys, c, su, tl, alpha);
    if (gs.wormholeKnownHere() && st.mode === 'system') drawWormhole(sys, c, su, tl, alpha);
    drawLocalShip(sys, c, su, tl, alpha);
    if (st.scanFx) {
      const r = st.scanFx.k * (systemExtent(sys) + 8) * su;
      const fade = 1 - smooth(0.7, 1, st.scanFx.k);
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
    const M = st.clock * 0.055 + rng.float() * 6.28;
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

  /** Where a moon is, in planet radii: x to the right, y up, z toward us. */
  function moonAt(planet, i) {
    const a = i * 2.2 + 0.7 + st.clock * (0.12 / (1 + i * 0.4));
    const d = (planetLook(planet, gs.baseSeedInt).uRing ? 2.35 : 1.5) + i * 0.34;
    return { pos: [Math.cos(a) * d, -Math.sin(a) * d * 0.3, Math.sin(a) * d * 0.954], r: 0.085 + 0.035 * ((i * 7 + planet.index) % 3) };
  }

  /** The moon whose shadow falls on the planet right now, if there is one. */
  function eclipse(planet, light) {
    const n = Math.hypot(...light) || 1;
    const L = [light[0] / n, -light[1] / n, light[2] / n];
    for (let i = 0; i < planet.moonCount; i++) {
      const m = moonAt(planet, i);
      const along = m.pos[0] * L[0] + m.pos[1] * L[1] + m.pos[2] * L[2];
      const off = Math.sqrt(Math.max(0, Math.hypot(...m.pos) ** 2 - along * along));
      if (along > 0 && off < 1 + m.r) return { moon: m.pos, moonR: m.r };
    }
    return {};
  }

  const LIFE_SHOWS = {
    microbial: 0.35, simple: 0.55, complex: 0.8, intelligent: 0.9,
  };
  /** Life big enough to see from up here, once a scan has shown it. An Origin world has a look of its own. */
  function lifeOn(planet, reveal) {
    if (!gs.lifeVisible(planet) || planet.isOriginWorld) return {};
    return { life: LIFE_SHOWS[planet.life.stage] * reveal, lifeColor: hexToRgb(chemColor(planet.life.biochemistry)) };
  }

  function drawMoons(planet, px, r, light, reveal, side) {
    if (reveal < 0.5) return;
    for (let i = 0; i < planet.moonCount; i++) {
      const m = moonAt(planet, i);
      if (Math.sign(m.pos[2]) !== side) continue;
      planetBody(px.x + m.pos[0] * r, px.y - m.pos[1] * r, m.r * r, planetLook({ id: `${planet.id}:m${i}`, class: i % 2 ? 'dwarf' : 'barren', sizeRoll: 0.5 }, gs.baseSeedInt), light, 1);
    }
  }

  function planetLabel(sys, planet, px, r, reveal, alpha) {
    const y = px.y + Math.max(r, 5) * (planetLook(planet, gs.baseSeedInt).uRing ? 1.35 : 1) + 17;
    g.save();
    g.globalAlpha = alpha;
    text(String.fromCharCode(65 + planet.index), px.x, y, st.hover?.id === planet.id ? BRASS : VELLUM, 13, 'center', 600);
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
    const x = clamp(c.x + Math.cos(a) * d, st.insets.l + 46, st.W - st.insets.r - 46);
    const y = clamp(c.y + Math.sin(a) * d * tl, st.insets.t + 40, st.H - st.insets.b - 50);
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
      g.ellipse(0, 0, 5 + i * 4.4, (5 + i * 4.4) * 0.62, st.clock * (0.9 - i * 0.12) + i, 0, 5.2);
      g.stroke();
    }
    g.restore();
    text('Wormhole', x, y + 40, '#cdb8ff', 13, 'center', 500);
    st.hits.push({ type: 'wormhole', x, y, r: 34 });
  }

  /** The ship near whatever you are looking at. */
  function drawLocalShip(sys, c, su, tl, alpha) {
    if (st.warp) return;
    const planet = st.mode === 'planet' ? gs.selectedPlanet() : null;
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
      y = p.y - r * 0.92 + Math.sin(st.clock * 0.8) * 3;
      angle = -Math.PI * 0.66;
      light = Math.atan2(c.y - p.y, c.x - p.x);
      drawSite(planet, p.x + r * 0.5, p.y - r * 0.42, r);
      if (st.probe) drawProbe(x, y, p.x + r * 0.5, p.y - r * 0.42, r);
      if (st.beam) drawBeam(x, y, p.x + r * 0.5, p.y - r * 0.42, size);
      if (st.cargo && st.cargo.kind !== 'gather') drawCargo(x, y, p.x + r * 0.5, p.y - r * 0.42, p, r, size);
    } else {
      const a = st.clock * 0.03 + 2.4;
      const d = (starRadius(sys.star) * 1.5 + 2.4) * su;
      x = c.x + Math.cos(a) * d;
      y = c.y + Math.sin(a) * d * tl;
      size = clamp(su * 0.75, 5, 13);
      angle = Math.atan2(Math.cos(a) * tl, -Math.sin(a)) + Math.PI / 2;
      light = Math.atan2(c.y - y, c.x - x);
      if (st.cargo?.kind === 'gather') drawGather(sys, x, y);
    }
    g.save();
    g.globalAlpha = alpha;
    drawShip(g, x, y, size, {
      angle, light, damaged: !!gs.save.moduleDisabled, hull: hullHex(gs.save.hullColor), shipClass: gs.save.shipClass, upgrades: gs.save.upgrades, thrust: planet ? 0.1 : 0.25, t: st.clock,
    });
    g.restore();
  }

  Object.assign(st, { drawSystem });
}
