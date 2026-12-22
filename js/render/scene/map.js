// The map: stars, bearings, candidates, rings and the ruled border.
// Part of stage.js. `st` is what all the parts share: see createStage().
import { bearings, candidates, deduces, isFound, knownOrigins } from '../../systems/origin.js';
import { hintsAtLife } from '../../systems/clues.js';
import { hasTrait } from '../../systems/setup.js';
import { FAR_SIGHT } from '../../data/constants.js';
import { distanceLy, getSystem, getSystemsInRadius } from '../../procgen/galaxy.js';
import { drawShip, hullHex } from '../shipArt.js';
import { hexToRgb, starCss } from '../looks.js';
import { maxJumpRangeLy } from '../../systems/travel.js';
import { BIO, BRASS, CORAL, FONT, VELLUM, clamp, rgba, smooth } from './common.js';

export function addMap(st) {
  const { gs, g, toPx, centre, text, freeW, freeH, drawWholeGalaxy, drawDust } = st;

  const arrivals = new Map(); // system id -> clock when it lit up
  let detected = { key: '', list: [] };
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

  function drawBearings() {
    const { save } = gs;
    const known = knownOrigins(save, gs.baseSeedInt);
    const solved = new Set(known.map((o) => o.family));
    g.save();
    g.globalCompositeOperation = 'lighter';
    const fade = (b, a) => (solved.has(b.family) ? a * 0.45 : a);
    for (const b of bearings(save, gs.baseSeedInt)) {
      const p = toPx(b.pos);
      const near = b.near * st.cam.s;
      const len = Math.min(b.far, 155) * st.cam.s;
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
      const on = p.x > st.insets.l + 20 && p.x < st.W - st.insets.r - 20 && p.y > st.insets.t + 20 && p.y < st.H - st.insets.b - 20;
      if (on) {
        for (let i = 0; i < 3; i++) {
          const f = (st.clock * 0.35 + i / 3) % 1;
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
      text(`${name} ${ly.toFixed(0)} ly`, clamp(x, st.insets.l + 70, st.W - st.insets.r - 70), y + (Math.sin(a) > 0 ? -16 : 26), o.color, 13, 'center', 600);
    });
  }

  /** The stars that could still be home, once the evidence has thinned them out. */
  function drawCandidates() {
    const { save } = gs;
    if (!deduces(save) || save.originFound) return;
    const list = candidates(save, gs.baseSeedInt);
    if (list.length < 2 || list.length > 60) return;
    g.save();
    const s = clamp(st.cam.s * 0.5 + 3.5, 4, 13);
    for (const c of list) {
      const p = toPx(c.pos);
      if (p.x < -20 || p.y < -20 || p.x > st.W + 20 || p.y > st.H + 20) continue;
      if (save.marks[c.id] === 'out') continue; // the player has ruled this one out
      const beat = 0.62 + 0.38 * Math.sin(st.clock * 2.2 + c.pos.x);
      // surveyed and still standing: solid corners. Not surveyed yet: a faint outline
      g.strokeStyle = rgba(BIO, c.surveyed ? 0.6 + 0.4 * beat : 0.38);
      g.lineWidth = c.surveyed ? 2 : 1.1;
      g.beginPath();
      g.moveTo(p.x, p.y - s); g.lineTo(p.x + s, p.y); g.lineTo(p.x, p.y + s); g.lineTo(p.x - s, p.y); g.closePath();
      g.stroke();
      if (!save.discoveries[c.id]) {
        g.fillStyle = rgba(BIO, 0.5);
        g.beginPath(); g.arc(p.x, p.y, 1.6, 0, 7); g.fill();
        st.hits.push({ type: 'system', id: c.id, x: p.x, y: p.y, r: 20 });
      }
    }
    g.restore();
  }

  /** The player's own notes: a brass flag, or a cross through the star. */
  function drawMarks() {
    for (const [id, kind] of Object.entries(gs.save.marks)) {
      const sys = getSystem(gs.baseSeedInt, id);
      if (!sys) continue;
      const p = toPx(sys.pos);
      if (p.x < -30 || p.y < -30 || p.x > st.W + 30 || p.y > st.H + 30) continue;
      g.lineCap = 'round';
      if (kind === 'out') {
        for (const [w, color] of [[5, 'rgba(6,10,26,.8)'], [2, CORAL]]) {
          g.strokeStyle = color;
          g.lineWidth = w;
          g.beginPath();
          g.moveTo(p.x - 7, p.y - 7); g.lineTo(p.x + 7, p.y + 7);
          g.moveTo(p.x + 7, p.y - 7); g.lineTo(p.x - 7, p.y + 7);
          g.stroke();
        }
      } else {
        g.strokeStyle = VELLUM;
        g.lineWidth = 1.6;
        g.beginPath(); g.moveTo(p.x, p.y - 4); g.lineTo(p.x, p.y - 27); g.stroke();
        g.fillStyle = BRASS;
        g.beginPath(); g.moveTo(p.x, p.y - 28); g.lineTo(p.x + 14, p.y - 23); g.lineTo(p.x, p.y - 17); g.fill();
      }
      g.lineCap = 'butt';
      if (!gs.save.discoveries[id]) st.hits.push({ type: 'system', id, x: p.x, y: p.y, r: 22 });
    }
  }

  function drawGalaxy(alpha) {
    const { save } = gs;
    const sys = gs.currentSystem();
    const here = toPx(sys.pos);
    // up close the arms stay on as a soft glow behind the chart
    drawWholeGalaxy(alpha * (1 - smooth(1.2, 3.2, st.cam.s)));
    drawWholeGalaxy(alpha * 0.34 * smooth(1.6, 5, st.cam.s), true);
    drawDust(alpha);
    g.save();
    g.globalAlpha = alpha;
    drawBearings();

    const visited = save.stats.systemsVisited;
    if (visited.length > 1 && st.cam.s > 3) {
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

    const range = gs.sensorRange() * st.cam.s;
    g.strokeStyle = 'rgba(143,196,255,.4)';
    g.lineWidth = 1;
    g.beginPath();
    g.arc(here.x, here.y, range, 0, 7);
    g.stroke();
    if (hasTrait(save, 'far-sight')) {
      g.strokeStyle = 'rgba(143,196,255,.22)';
      g.setLineDash([1, 6]);
      g.beginPath();
      g.arc(here.x, here.y, range * FAR_SIGHT, 0, 7);
      g.stroke();
      g.setLineDash([]);
    }
    const reach = maxJumpRangeLy(save, sys.star) * st.cam.s;
    g.strokeStyle = 'rgba(227,179,91,.6)';
    g.setLineDash([2, 7]);
    g.lineWidth = 1.6;
    g.beginPath();
    g.arc(here.x, here.y, reach, 0, 7);
    g.stroke();
    g.setLineDash([]);
    if (reach > 40 && here.y - reach > st.insets.t + 14) text('Fuel reach', here.x, here.y - reach - 7, 'rgba(227,179,91,.85)', 12, 'center');
    if (Math.abs(range - reach) > 26) text('Survey range', here.x, here.y + range + 16, 'rgba(143,196,255,.75)', 12, 'center');

    const known = save.discoveries;
    for (const stub of detectedNow(sys)) {
      if (known[stub.id]) continue;
      const p = toPx(stub.pos);
      g.strokeStyle = st.hover?.id === stub.id ? VELLUM : 'rgba(168,178,214,.7)';
      g.lineWidth = 1.2;
      g.beginPath();
      g.arc(p.x, p.y, 3.4, 0, 7);
      g.stroke();
      st.hits.push({ type: 'system', id: stub.id, x: p.x, y: p.y, r: 22 });
    }

    const size = clamp(st.cam.s * 2.6 + 8, 9, 66);
    const far = st.cam.s < 5;
    for (const id of Object.keys(known)) {
      const s = getSystem(gs.baseSeedInt, id);
      if (!s) continue;
      const p = toPx(s.pos);
      if (p.x < -60 || p.y < -60 || p.x > st.W + 60 || p.y > st.H + 60) continue;
      let k = 1;
      if (st.surveyFx?.fresh.has(id)) {
        if (st.surveyFx.k * st.surveyFx.range < distanceLy(sys.pos, s.pos)) continue;
        if (!arrivals.has(id)) arrivals.set(id, st.clock);
      }
      if (arrivals.has(id)) {
        const f = (st.clock - arrivals.get(id)) / 0.7;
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
      const d = size * k * ({ O: 1.25, B: 1.15, BG: 1.4, RG: 1.4, M: 0.82, WD: 0.7, ROGUE: 0.55 }[s.star.class] || 1) * (0.96 + 0.04 * Math.sin(st.clock * 2 + s.gx * 9 + s.gy * 5));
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
        g.globalAlpha = alpha * (0.35 + 0.3 * Math.sin(st.clock * 3 + s.gx));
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
      const hint = save.rules >= 4 && !gs.isScanned(id) && !been && hintsAtLife(gs.clues(id));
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
      if ((far && !isHere && !selected && st.hover?.id !== id) || (been && far && !isHere)) { st.hits.push({ type: 'system', id, x: p.x, y: p.y, r: 14 }); continue; }
      if (isHere || selected || st.hover?.id === id || st.cam.s > 27) {
        text(s.name, p.x, p.y + 25, selected ? BRASS : isHere ? VELLUM : 'rgba(240,233,214,.72)', isHere || selected ? 14 : 12, 'center', isHere || selected ? 600 : 500);
      }
      st.hits.push({ type: 'system', id, x: p.x, y: p.y, r: 24 });
    }

    drawMarks();

    if (gs.selectedSystemId && !st.warp) {
      const t = getSystem(gs.baseSeedInt, gs.selectedSystemId);
      const p = toPx(t.pos);
      const ok = gs.previewJump(t.id).canAfford;
      g.strokeStyle = ok ? BRASS : CORAL;
      g.lineWidth = 1.8;
      g.setLineDash([7, 6]);
      g.lineDashOffset = -st.clock * 18;
      g.beginPath();
      g.moveTo(here.x, here.y);
      g.lineTo(p.x, p.y);
      g.stroke();
      g.setLineDash([]);
      const q = 15 + Math.sin(st.clock * 3) * 1.5;
      for (let i = 0; i < 4; i++) {
        const a = i * Math.PI / 2 + Math.PI / 4;
        g.beginPath();
        g.arc(p.x, p.y, q, a - 0.38, a + 0.38);
        g.stroke();
      }
    }

    if (st.surveyFx) {
      const r = st.surveyFx.k * st.surveyFx.range * st.cam.s;
      const fade = 1 - smooth(0.75, 1, st.surveyFx.k);
      for (const [lw, al] of [[14, 0.08], [5, 0.2], [1.6, 0.95]]) {
        g.strokeStyle = `rgba(143,196,255,${al * fade})`;
        g.lineWidth = lw;
        g.beginPath();
        g.arc(here.x, here.y, r, 0, 7);
        g.stroke();
      }
    }

    if (st.cam.s < 5) {
      const f = (st.clock * 0.6) % 1;
      g.strokeStyle = `rgba(240,233,214,${1 - f})`;
      g.lineWidth = 1.5;
      g.beginPath();
      g.arc(here.x, here.y, 6 + f * 26, 0, 7);
      g.stroke();
      text('You are here', here.x, here.y + 40, VELLUM, 13, 'center', 600);
    }
    if (!st.warp) {
      const t = gs.selectedSystemId ? getSystem(gs.baseSeedInt, gs.selectedSystemId).pos : null;
      const angle = t ? Math.atan2(t.y - sys.pos.y, t.x - sys.pos.x) + Math.PI / 2 : 0.6;
      drawShip(g, here.x + 15, here.y - 13, 10, {
        angle, hull: hullHex(save.hullColor), shipClass: save.shipClass, thrust: 0.25, t: st.clock,
      });
    }
    g.restore();
  }

  /** The chart's ruled border: light-years along each edge, sliding as you pan. */
  function drawRule(alpha) {
    const step = st.cam.s > 30 ? 5 : st.cam.s > 10 ? 10 : st.cam.s > 4 ? 20 : st.cam.s > 1.5 ? 50 : 100;
    const c = centre();
    g.save();
    g.globalAlpha = alpha * 0.8;
    g.strokeStyle = 'rgba(227,179,91,.38)';
    g.fillStyle = 'rgba(227,179,91,.72)';
    g.lineWidth = 1;
    g.font = `500 11px ${FONT}`;
    const minor = step / 5;
    const edge = 7;
    g.strokeRect(edge - 0.5, edge - 0.5, st.W - edge * 2 + 1, st.H - edge * 2 + 1);
    const run = (from, to, base, at, horizontal) => {
      for (let v = Math.ceil(from / minor) * minor; v < to; v += minor) {
        const px = base + (v - at) * st.cam.s;
        const major = Math.abs(v / step - Math.round(v / step)) < 0.01;
        const len = major ? 9 : 4;
        g.beginPath();
        if (horizontal) {
          if (px < edge || px > st.W - edge) continue;
          g.moveTo(px, edge); g.lineTo(px, edge + len);
          g.moveTo(px, st.H - edge); g.lineTo(px, st.H - edge - len);
        } else {
          if (px < edge || px > st.H - edge) continue;
          g.moveTo(edge, px); g.lineTo(edge + len, px);
          g.moveTo(st.W - edge, px); g.lineTo(st.W - edge - len, px);
        }
        g.stroke();
        if (major && horizontal && px > st.insets.l + 24 && px < st.W - st.insets.r - 24 && st.H > 560) {
          g.textAlign = 'center';
          g.fillText(String(Math.round(v)), px, st.H - edge - 14);
        }
      }
    };
    run(st.cam.x - c.x / st.cam.s, st.cam.x + (st.W - c.x) / st.cam.s, c.x, st.cam.x, true);
    run(st.cam.y - c.y / st.cam.s, st.cam.y + (st.H - c.y) / st.cam.s, c.y, st.cam.y, false);
    g.restore();
  }

  Object.assign(st, { drawGalaxy, drawRule });
}
