// Things that happen: drilling, hauls, collapses, probes, arrivals and jumps.
// Part of stage.js. `st` is what all the parts share: see createStage().
import { drawShip, hullHex } from '../shipArt.js';
import { starCss } from '../looks.js';
import { ARRIVAL_NAMES, BRASS, CORAL, DISPLAY, FONT, INK, VELLUM, clamp, ease, lerp, rgba, smooth } from './common.js';

export function addEffects(st) {
  const { gs, g, toPx, freeH, planetPos, text, centre } = st;

  /** The drill rig while it works, and the small camp it leaves behind. */
  function drawSite(planet, x, y, r) {
    const { save } = gs;
    const working = save.drill?.planetId === planet.id;
    const sealed = save.sealedSites[planet.id];
    if ((!working && !sealed) || st.probe) return;
    const gas = planet.class === 'gas-giant' || planet.class === 'ice-giant';
    const s = clamp(r / 16, 5, 15);
    g.save();
    g.translate(x, y);
    g.rotate(0.62); // standing on the limb, near enough
    if (gas) {
      // a scoop on a long tether, bobbing in the cloud tops
      g.translate(0, Math.sin(st.clock * 1.4) * s * 0.3);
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
        const bob = st.beam ? Math.sin(st.clock * 22) * s * 0.18 : 0;
        g.strokeStyle = BRASS;
        g.beginPath(); g.moveTo(0, -s * 1.5 + bob); g.lineTo(0, s * 0.1); g.stroke();
      }
      // two huts
      g.fillStyle = '#aeb4c6';
      g.beginPath(); g.arc(s * 1.05, 0, s * 0.32, Math.PI, 0); g.fill();
      g.beginPath(); g.arc(-s * 1.1, s * 0.06, s * 0.24, Math.PI, 0); g.fill();
    }
    const on = working ? 0.6 + 0.4 * Math.sin(st.clock * 7) : Math.max(0, Math.sin(st.clock * 2.2)) ** 6;
    g.fillStyle = sealed === 'collapsed' ? `rgba(255,122,102,${on})` : `rgba(255,216,140,${on})`;
    g.shadowColor = sealed === 'collapsed' ? CORAL : BRASS;
    g.shadowBlur = 8;
    g.beginPath(); g.arc(gas ? 0 : working ? 0 : s * 1.05, gas ? -s * 0.5 : working ? -s * 2 : -s * 0.42, Math.max(1.2, s * 0.13), 0, 7); g.fill();
    g.restore();
  }

  /** The sampler: drops from the ship, brakes, touches down, drills a core and lifts off again. */
  function drawProbe(sx, sy, ix, iy, r) {
    const { k, color } = st.probe;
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
      g.beginPath(); g.moveTo(-s * 0.35, s * 0.6); g.lineTo(0, s * (2.4 + Math.sin(st.clock * 50) * 0.4)); g.lineTo(s * 0.35, s * 0.6); g.fill();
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
    if (!st.arrival || st.scene !== 'flight') return;
    const { k, cls, name } = st.arrival;
    const c = toPx(gs.currentSystem().pos);
    const D = Math.hypot(st.W, st.H);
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
      g.fillRect(0, 0, st.W, st.H);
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
        const a = st.clock * (cls === 'NS' ? 5.2 : 2.6) + side;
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
      g.fillRect(0, 0, st.W, st.H);
    } else {
      // giants and close pairs: a wash of light, and long flares
      const two = cls === 'BIN';
      const gr = g.createRadialGradient(c.x, c.y, 0, c.x, c.y, D * 0.6);
      gr.addColorStop(0, rgba(col, 0.6 * out));
      gr.addColorStop(0.35, rgba(col, 0.22 * out));
      gr.addColorStop(1, rgba(col, 0));
      g.fillStyle = gr;
      g.fillRect(0, 0, st.W, st.H);
      const n = cls === 'WD' ? 4 : 7;
      for (let i = 0; i < n; i++) {
        const a = (i / n) * Math.PI * 2 + (two ? st.clock * 0.5 : 0.4);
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
      const y = clamp(c.y - Math.min(freeH() * 0.34, 210), st.insets.t + 40, st.H);
      g.globalAlpha = show;
      g.textAlign = 'center';
      g.shadowColor = INK;
      g.shadowBlur = 16;
      g.fillStyle = VELLUM;
      g.font = `400 ${clamp(st.W * 0.055, 30, 52)}px ${DISPLAY}`;
      g.fillText(ARRIVAL_NAMES[cls], c.x, y);
      g.fillStyle = BRASS;
      g.font = `600 14px ${FONT}`;
      g.fillText(name, c.x, y + 24);
    }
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
    const { k, saved, from } = st.cargo;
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
    const { k, kind, lost, saved } = st.cargo;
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
      g.fillRect(0, 0, st.W, st.H);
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
    const { color, k } = st.beam;
    const fade = Math.sin(Math.PI * clamp(k, 0, 1));
    g.save();
    g.globalCompositeOperation = 'lighter';
    g.lineCap = 'round';
    for (const [w, a] of [[16, 0.1], [7, 0.24], [2.2, 0.95]]) {
      g.strokeStyle = color;
      g.globalAlpha = a * fade;
      g.lineWidth = w * (0.85 + 0.15 * Math.sin(st.clock * 40));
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
    if (st.beam.debris) {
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

  function drawWarp() {
    if (!st.warp) return;
    const c = centre();
    if (st.warp.power > 0.01) {
      g.save();
      g.globalCompositeOperation = 'lighter';
      g.lineCap = 'round';
      const R = Math.hypot(st.W, st.H) * 0.62;
      for (let i = 0; i < 190; i++) {
        const a = i * 2.39996;
        const f = ((i * 0.618 + st.warp.t * (0.75 + (i % 7) * 0.11)) % 1) ** 2;
        const r0 = 26 + f * R;
        const r1 = r0 + (18 + f * 330) * st.warp.power;
        g.globalAlpha = st.warp.power * Math.min(1, f * 5) * (0.35 + (i % 5) * 0.14);
        g.strokeStyle = i % 3 ? st.warp.color : '#ffffff';
        g.lineWidth = 0.7 + f * 2.4;
        g.beginPath();
        g.moveTo(c.x + Math.cos(a) * r0, c.y + Math.sin(a) * r0);
        g.lineTo(c.x + Math.cos(a) * r1, c.y + Math.sin(a) * r1);
        g.stroke();
      }
      g.restore();
    }
    if (!st.warp.cut) {
      const size = lerp(10, Math.min(st.W, st.H) * 0.052, smooth(0, 0.9, st.warp.t));
      const jit = st.warp.power * 1.6;
      drawShip(g, c.x + Math.sin(st.warp.t * 70) * jit, c.y + Math.cos(st.warp.t * 83) * jit, size, {
        angle: Math.atan2(st.warp.dy, st.warp.dx) + Math.PI / 2, hull: hullHex(gs.save.hullColor), shipClass: gs.save.shipClass, upgrades: gs.save.upgrades, thrust: 0.3 + st.warp.power * 1.6, t: st.clock,
      });
    }
    if (st.warp.flash > 0) {
      g.fillStyle = `rgba(255,250,238,${st.warp.flash ** 1.5 * 0.92})`;
      g.fillRect(0, 0, st.W, st.H);
    }
  }

  Object.assign(st, { drawSite, drawProbe, drawArrival, drawGather, drawCargo, drawBeam, drawWarp });
}
