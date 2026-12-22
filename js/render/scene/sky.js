// The sky, single bodies, and the few drawing helpers everything else shares.
// Part of stage.js. `st` is what all the parts share: see createStage().
import { drawShip } from '../shipArt.js';
import { hexToRgb, planetLook, starCss } from '../looks.js';
import { FONT, clamp, reducedMotion, rgba, smooth } from './common.js';

export function addSky(st) {
  const { centre, gs, renderer, quality, g } = st;
  const mask = document.createElement('canvas');
  mask.width = 192;
  mask.height = 192;
  const mg = mask.getContext('2d');

  /** The nebula keeps true scale on the chart, then nearly stops growing once you dive into a system. */
  const skyScale = () => (st.cam.s <= 40 ? st.cam.s : 40 * (st.cam.s / 40) ** 0.1);

  function drawMask() {
    mg.globalCompositeOperation = 'source-over';
    mg.fillStyle = '#000';
    mg.fillRect(0, 0, 192, 192);
    if (st.scene === 'menu') {
      mg.fillStyle = '#aaa';
      mg.fillRect(0, 0, 192, 192);
      return;
    }
    const s = skyScale();
    const c = centre();
    const blob = (x, y, range, level) => {
      const px = ((c.x + (x - st.cam.x) * s) / st.W) * 192;
      const py = ((c.y + (y - st.cam.y) * s) / st.H) * 192;
      const rx = (range * s / st.W) * 192;
      const ry = (range * s / st.H) * 192;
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
      const k = st.surveyFx && i === list.length - 1 ? st.surveyFx.k : 1;
      blob(h.x, h.y, h.range * k, 0.85);
    });
    const here = gs.currentSystem().pos;
    blob(here.x, here.y, gs.sensorRange(), 0.16);
  }

  function drawSky() {
    const s = skyScale();
    const focus = st.scene === 'menu' ? 0.35 : smooth(Math.log(60), Math.log(1500), Math.log(st.cam.s));
    const c = centre();
    const tint = st.scene === 'menu' ? [0.9, 0.55, 0.3] : hexToRgb(starCss(gs.currentSystem().star.class));
    const camX = st.scene === 'menu' ? st.clock * 0.12 : st.cam.x + (st.W / 2 - c.x) / s;
    const camY = st.scene === 'menu' ? 11 : st.cam.y + (st.H / 2 - c.y) / s;
    const pan = st.scene === 'menu' ? [st.clock * 26, 0] : [camX * 15 + (st.warp ? st.warp.pan * st.warp.dx : 0), camY * 15 + (st.warp ? st.warp.pan * st.warp.dy : 0)];
    if (st.lit) {
      drawMask();
      renderer.begin(st.W, st.H);
      renderer.sky({
        cam: [camX, camY], half: [st.W / 2 / (st.scene === 'menu' ? 26 : s), st.H / 2 / (st.scene === 'menu' ? 26 : s)], pan, time: st.clock, seed: st.scene === 'menu' ? 4.2 : (gs.baseSeedInt % 997) / 7, mask, tint, focus, home: st.scene === 'menu' ? 0 : st.home, coarse: quality.spec.nebula,
      });
    }
  }

  /**
   * WebGL when it is there, otherwise a plain shaded disc so the game stays playable.
   * `extras` is what the shader can add to one world: life seen from orbit, and the shadow of a moon.
   */
  function planetBody(x, y, r, look, light, reveal, extras = {}) {
    if (r < 0.6 || x + r * 3 < 0 || y + r * 3 < 0 || x - r * 3 > st.W || y - r * 3 > st.H) return;
    if (st.lit) {
      renderer.planet(x, y, r, look, {
        light, time: st.clock, reveal, ...extras,
      });
      return;
    }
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
    if (r < 0.6 || x + r * 6 < 0 || y + r * 6 < 0 || x - r * 6 > st.W || y - r * 6 > st.H) return;
    if (st.lit) { renderer.star(x, y, r, look, { time: st.clock }); return; }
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
    if (!st.lit || r < 1) return;
    g.save();
    g.globalCompositeOperation = 'destination-out';
    // Clearing goes by the alpha of the fill, so a see-through colour left over from before would only half clear.
    g.globalAlpha = 1;
    g.fillStyle = '#000';
    g.beginPath();
    g.arc(x, y, r, 0, 7);
    g.fill();
    g.restore();
  }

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

  /** Motes drifting past at different depths, so panning the chart feels like moving through something. */
  function drawDust(alpha) {
    if (reducedMotion() || !quality.spec.extras) return;
    g.save();
    g.globalCompositeOperation = 'lighter';
    const n = Math.round(clamp((st.W * st.H) / 15000, 24, 80));
    for (let i = 0; i < n; i++) {
      const depth = 0.35 + ((i * 0.381) % 1) * 1.1;
      const wrap = (v, m) => ((v % m) + m) % m;
      const x = wrap(i * 397.3 - st.cam.x * st.cam.s * depth + st.clock * (3 + depth * 5), st.W + 60) - 30;
      const y = wrap(i * 251.9 - st.cam.y * st.cam.s * depth + Math.sin(st.clock * 0.2 + i) * 14, st.H + 60) - 30;
      const tw = 0.5 + 0.5 * Math.sin(st.clock * (0.5 + depth) + i * 2);
      g.fillStyle = i % 4 ? `rgba(170,190,240,${0.28 * tw * alpha})` : `rgba(255,215,160,${0.34 * tw * alpha})`;
      g.beginPath(); g.arc(x, y, 0.6 + depth * 0.9, 0, 7); g.fill();
    }
    // now and then, something burns up
    const slot = Math.floor(st.clock / 9);
    const f = (st.clock % 9) / 0.9;
    if (f < 1) {
      const sx = ((slot * 0.754) % 1) * st.W;
      const sy = ((slot * 0.569) % 1) * st.H * 0.6;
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
  const MENU_WORLDS = [
    { id: 'menu-a', class: 'gas-giant', sizeRoll: 0.8, ring: 1 },
    { id: 'menu-b', class: 'earth-like', sizeRoll: 0.8, ring: 0 },
    { id: 'menu-c', class: 'ice-giant', sizeRoll: 0.8, ring: 1 },
    { id: 'menu-d', class: 'super-earth', sizeRoll: 0.8, ring: 1 },
  ];

  function drawMenu() {
    const wide = st.W > st.H;
    const world = MENU_WORLDS[st.menuLook % MENU_WORLDS.length];
    const look = { ...planetLook(world, 11), uRing: world.ring, uTilt: -0.42 };
    const r = wide ? st.H * 0.34 : st.W * (world.ring ? 0.3 : 0.37);
    const x = wide ? st.W * 0.69 : st.W * 0.6;
    const y = wide ? st.H * 0.5 : st.H * (world.ring ? 0.24 : 0.29);
    planetBody(x, y, r, look, [-0.72, -0.42, 0.5], 1);
    const a = st.clock * 0.02;
    planetBody(x - r * 1.12 + Math.sin(a) * r * 0.12, y - r * 0.98 + Math.cos(a) * r * 0.06, r * 0.085, planetLook({ id: 'menu-m', class: 'barren', sizeRoll: 0.5 }, 11), [-0.72, -0.42, 0.5], 1);
    const s = wide ? st.H * 0.045 : st.W * 0.06;
    drawShip(g, x - r * 1.32 + Math.sin(st.clock * 0.35) * 9, y + r * 0.72 + Math.sin(st.clock * 0.62) * 6, s, {
      angle: 1.12 + Math.sin(st.clock * 0.3) * 0.04, hull: '#d9d3c4', shipClass: 'efficient', thrust: 0.55, t: st.clock, upgrades: ['long-eyes'],
    });
  }

  Object.assign(st, { drawSky, planetBody, starBody, bloom, erase, text, drawDust, drawMenu });
}
