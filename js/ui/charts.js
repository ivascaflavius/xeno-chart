// Small hand-drawn charts for the codex. Canvas, dark surface, hover or tap
// for a readout. Text is always vellum or dim, never the series color.
import { el } from './components/dom.js';
import { redrawOnResize } from './components/kit.js';
import { STAR_CLASSES } from '../data/constants.js';

const SURFACE = '#0c1230';
const INK = '#f0e9d6';
const DIM = '#a6aecb';
const GRID = 'rgba(143,152,189,.16)';
const FONT = '"Albert Sans", system-ui, sans-serif';
// Validated as a set on the dark surface (lightness, chroma, colour-blind separation).
export const SERIES = { fuel: '#d9822b', oxygen: '#3aa3d6', food: '#74ab33' };
const MINT = '#6ff0c0';
const BRASS = '#e3b35b';

function frame(title, note, height, draw, hit) {
  const canvas = el('canvas', { className: 'chart', style: `height:${height}px`, role: 'img', 'aria-label': title });
  const tip = el('div', { className: 'chart-tip', hidden: true });
  const fig = el('figure', { className: 'chart-figure' }, [el('figcaption', {}, [el('b', { text: title }), note ? el('span', { className: 'dim', text: note }) : null]), el('div', { className: 'chart-box' }, [canvas, tip])]);
  let hover = null;
  const render = () => {
    const dpr = Math.min(2, window.devicePixelRatio || 1);
    const w = canvas.clientWidth;
    if (!w) return;
    canvas.width = Math.round(w * dpr);
    canvas.height = Math.round(height * dpr);
    const g = canvas.getContext('2d');
    g.setTransform(dpr, 0, 0, dpr, 0, 0);
    g.font = `500 12px ${FONT}`;
    draw(g, w, height, hover);
  };
  const point = (e) => {
    const r = canvas.getBoundingClientRect();
    const found = hit(e.clientX - r.left, e.clientY - r.top, canvas.clientWidth, height);
    hover = found;
    tip.hidden = !found;
    if (found) {
      tip.replaceChildren(...found.lines.map((l, i) => el(i ? 'span' : 'b', { text: l })));
      tip.style.left = `${Math.min(canvas.clientWidth - 150, Math.max(0, found.x + 12))}px`;
      tip.style.top = `${Math.max(0, found.y - 40)}px`;
    }
    render();
  };
  canvas.addEventListener('pointermove', point);
  canvas.addEventListener('pointerdown', point);
  canvas.addEventListener('pointerleave', () => { hover = null; tip.hidden = true; render(); });
  redrawOnResize(canvas, render);
  return fig;
}

const axisText = (g, s, x, y, align = 'center') => { g.fillStyle = DIM; g.textAlign = align; g.fillText(s, x, y); };

/** Planets by surface temperature and size, both on log scales, with the temperate band shaded. */
export function planetScatter(planets) {
  const pad = { l: 46, r: 14, t: 14, b: 34 };
  const lx = (v) => Math.log10(Math.max(20, v));
  const ly = (v) => Math.log10(Math.max(0.04, v));
  const X0 = lx(20); const X1 = lx(3000); const Y0 = ly(0.04); const Y1 = ly(14);
  const pts = (w, h) => planets.map((p) => ({
    ...p,
    x: pad.l + ((lx(p.stats.surfaceTempK) - X0) / (X1 - X0)) * (w - pad.l - pad.r),
    y: h - pad.b - ((ly(p.stats.radiusEarth) - Y0) / (Y1 - Y0)) * (h - pad.t - pad.b),
    temperate: p.stats.surfaceTempK >= 230 && p.stats.surfaceTempK <= 330,
  }));
  const sx = (w, v) => pad.l + ((lx(v) - X0) / (X1 - X0)) * (w - pad.l - pad.r);
  const sy = (h, v) => h - pad.b - ((ly(v) - Y0) / (Y1 - Y0)) * (h - pad.t - pad.b);
  return frame('Every world you scanned', 'Size against surface temperature. Earth is the ring.', 280, (g, w, h, hover) => {
    g.fillStyle = 'rgba(111,240,192,.08)';
    g.fillRect(sx(w, 230), pad.t, sx(w, 330) - sx(w, 230), h - pad.t - pad.b);
    axisText(g, 'Temperate', (sx(w, 230) + sx(w, 330)) / 2, pad.t - 3);
    g.strokeStyle = GRID;
    for (const v of [30, 100, 300, 1000, 3000]) { g.beginPath(); g.moveTo(sx(w, v), pad.t); g.lineTo(sx(w, v), h - pad.b); g.stroke(); axisText(g, `${v} K`, v === 3000 ? w - 2 : sx(w, v), h - pad.b + 16, v === 3000 ? 'right' : 'center'); }
    for (const v of [0.1, 1, 10]) { g.beginPath(); g.moveTo(pad.l, sy(h, v)); g.lineTo(w - pad.r, sy(h, v)); g.stroke(); axisText(g, `${v}×`, pad.l - 8, sy(h, v) + 4, 'right'); }
    axisText(g, 'Earths wide', pad.l + 4, pad.t + 4, 'left');
    // Earth, for scale
    g.strokeStyle = INK;
    g.lineWidth = 1.5;
    g.beginPath(); g.arc(sx(w, 288), sy(h, 1), 7, 0, 7); g.stroke();
    for (const p of pts(w, h)) {
      g.fillStyle = p.temperate ? MINT : BRASS;
      g.strokeStyle = SURFACE;
      g.lineWidth = 2;
      g.beginPath(); g.arc(p.x, p.y, hover?.id === p.planet.id ? 6 : 4.5, 0, 7); g.fill(); g.stroke();
    }
    g.textAlign = 'left';
    const lgY = h - 6;
    for (const [i, [c, l]] of [[MINT, 'Temperate'], [BRASS, 'Too hot or cold']].entries()) {
      const x0 = pad.l + i * 110;
      g.fillStyle = c; g.beginPath(); g.arc(x0 + 4, lgY - 4, 4, 0, 7); g.fill();
      g.fillStyle = DIM; g.fillText(l, x0 + 13, lgY);
    }
  }, (x, y, w, h) => {
    let best = null;
    for (const p of pts(w, h)) { const d = Math.hypot(p.x - x, p.y - y); if (d < 16 && (!best || d < best.d)) best = { ...p, d }; }
    return best && { id: best.planet.id, x: best.x, y: best.y, lines: [best.name, `${best.planet.hotJupiter ? 'Hot Jupiter' : best.planet.label}`, `${best.stats.radiusEarth} Earths, ${best.stats.surfaceTempK} K`] };
  });
}

/** Horizontal bars, one series, each labelled with its value. `unit` names what is counted. */
export function bars(title, note, rows, unit) {
  const h = Math.max(60, rows.length * 26 + 10);
  const max = Math.max(1, ...rows.map((r) => r.n));
  const left = rows.some((r) => r.label.length > 12) ? 122 : 92;
  const geo = (w) => rows.map((r, i) => ({ ...r, y: 6 + i * 26, x0: left, x1: left + (r.n / max) * (w - left - 38) }));
  return frame(title, note, h, (g, w, hh, hover) => {
    for (const r of geo(w)) {
      axisText(g, r.label, left - 8, r.y + 15, 'right');
      g.fillStyle = hover?.label === r.label ? '#f3c979' : BRASS;
      if (r.n) { g.beginPath(); g.roundRect(r.x0, r.y + 3, Math.max(4, r.x1 - r.x0), 16, [0, 4, 4, 0]); g.fill(); }
      g.fillStyle = INK; g.textAlign = 'left'; g.fillText(String(r.n), r.x1 + 8, r.y + 15);
    }
  }, (x, y, w) => {
    const r = geo(w).find((q) => y >= q.y && y < q.y + 24);
    return r && { label: r.label, x, y, lines: [r.label, `${r.n} ${unit}`] };
  });
}

/** How many of each kind of star you have scanned. */
export function starBars(stars) {
  const counts = {};
  for (const s of stars) counts[s.sys.star.class] = (counts[s.sys.star.class] || 0) + 1;
  return bars('Stars you scanned', null, STAR_CLASSES.filter((c) => counts[c.key]).map((c) => ({ label: c.short, n: counts[c.key] })), 'scanned');
}

/** Score of each finished run, oldest first. `now` adds a line for the run in progress. */
export function pastRuns(runs, now = null) {
  const list = runs.slice(-24);
  const pad = { l: 44, r: 12, t: 16, b: 26 };
  const top = Math.max(100, now || 0, ...list.map((r) => r.score)) * 1.08;
  const step = top > 1600 ? 500 : top > 700 ? 250 : 100;
  const Y = (h, v) => h - pad.b - (v / top) * (h - pad.t - pad.b);
  const geo = (w) => { const slot = Math.min(56, (w - pad.l - pad.r) / list.length); return list.map((r, i) => ({ r, x: pad.l + i * slot + 1, w: Math.min(28, slot - 2), slot })); };
  const beaten = now === null ? 0 : runs.filter((r) => now > r.score).length;
  const best = Math.max(...runs.map((r) => r.score));
  const note = now === null ? `Best so far: ${best.toLocaleString('en')}. Mint tops found the Origin.` : `This run is ahead of ${beaten} of ${runs.length}. Mint tops found the Origin.`;
  return frame('Your finished runs, by score', note, 210, (g, w, h, hover) => {
    g.strokeStyle = GRID; g.lineWidth = 1;
    for (let v = 0; v <= top; v += step) { g.beginPath(); g.moveTo(pad.l, Y(h, v)); g.lineTo(w - pad.r, Y(h, v)); g.stroke(); axisText(g, String(v), pad.l - 7, Y(h, v) + 4, 'right'); }
    for (const b of geo(w)) {
      const y = Y(h, b.r.score);
      g.fillStyle = hover?.r === b.r ? '#f3c979' : BRASS;
      g.beginPath(); g.roundRect(b.x, y, b.w, h - pad.b - y, [4, 4, 0, 0]); g.fill();
      if (b.r.won || b.r.reason === 'origin') { g.fillStyle = MINT; g.beginPath(); g.arc(b.x + b.w / 2, y - 7, 3.5, 0, 7); g.fill(); }
    }
    if (now !== null) {
      g.strokeStyle = INK; g.setLineDash([5, 5]); g.beginPath(); g.moveTo(pad.l, Y(h, now)); g.lineTo(w - pad.r, Y(h, now)); g.stroke(); g.setLineDash([]);
      g.fillStyle = INK; g.textAlign = 'right'; g.fillText('This run', w - pad.r, Y(h, now) - 6);
    }
    axisText(g, 'oldest', pad.l, h - 8, 'left');
    if (list.length > 3) { const l = geo(w)[list.length - 1]; axisText(g, 'newest', l.x + l.w, h - 8, 'right'); }
  }, (x, y, w, h) => {
    const b = geo(w).find((q) => x >= q.x && x < q.x + q.slot);
    return b && { r: b.r, x: b.x + b.w, y: Math.max(44, Y(h, b.r.score)), lines: [`${b.r.galaxy}: ${b.r.score.toLocaleString('en')}`, `${b.r.jumps} jumps, ${b.r.species} species`, b.r.origins > 1 ? `Found ${b.r.origins} of 4 Origins` : b.r.won ? 'Found the Origin' : { origin: 'Found the Origin', 'life-support': 'Life support failed', deadlock: 'Ran adrift' }[b.r.reason] || ''] };
  });
}

/** Fuel, oxygen and food over the run, with each jump marked along the bottom. */
export function resourceLines(track) {
  const pad = { l: 34, r: 64, t: 12, b: 30 };
  const keys = [['f', 'fuel'], ['o', 'oxygen'], ['d', 'food']];
  const c0 = track[0]?.c || 0;
  const c1 = Math.max(c0 + 1, track[track.length - 1]?.c || 1);
  const top = Math.max(40, ...track.flatMap((t) => [t.f, t.o, t.d]));
  const X = (w, c) => pad.l + ((c - c0) / (c1 - c0)) * (w - pad.l - pad.r);
  const Y = (h, v) => h - pad.b - (v / top) * (h - pad.t - pad.b);
  return frame('Your tanks over the run', 'Ticks along the bottom are jumps.', 240, (g, w, h, hover) => {
    g.strokeStyle = GRID;
    for (const v of [0, 10, 20, 30, 40].filter((q) => q <= top)) { g.beginPath(); g.moveTo(pad.l, Y(h, v)); g.lineTo(w - pad.r, Y(h, v)); g.stroke(); axisText(g, String(v), pad.l - 6, Y(h, v) + 4, 'right'); }
    axisText(g, 'cycle', (pad.l + w - pad.r) / 2, h - 6);
    axisText(g, String(c0), pad.l, h - pad.b + 16, 'left');
    axisText(g, String(c1), w - pad.r, h - pad.b + 16, 'right');
    g.strokeStyle = 'rgba(240,233,214,.45)';
    for (const t of track) if (t.j) { g.beginPath(); g.moveTo(X(w, t.c), h - pad.b); g.lineTo(X(w, t.c), h - pad.b + 5); g.stroke(); }
    const ends = [];
    for (const [k, name] of keys) {
      g.strokeStyle = SERIES[name];
      g.lineWidth = 2;
      g.lineJoin = 'round';
      g.beginPath();
      track.forEach((t, i) => g[i ? 'lineTo' : 'moveTo'](X(w, t.c), Y(h, t[k])));
      g.stroke();
      const last = track[track.length - 1];
      if (last) ends.push({ name, y: Y(h, last[k]) });
    }
    // end labels, nudged apart
    ends.sort((a, b) => a.y - b.y);
    for (let i = 1; i < ends.length; i++) ends[i].y = Math.max(ends[i].y, ends[i - 1].y + 14);
    for (const e of ends) {
      g.fillStyle = SERIES[e.name]; g.fillRect(w - pad.r + 6, e.y - 4, 8, 3);
      g.fillStyle = INK; g.textAlign = 'left'; g.fillText(e.name, w - pad.r + 18, e.y + 1);
    }
    if (hover) {
      g.strokeStyle = 'rgba(240,233,214,.5)';
      g.beginPath(); g.moveTo(hover.x, pad.t); g.lineTo(hover.x, h - pad.b); g.stroke();
      for (const [k, name] of keys) {
        g.fillStyle = SERIES[name]; g.strokeStyle = SURFACE; g.lineWidth = 2;
        g.beginPath(); g.arc(hover.x, Y(h, hover.t[k]), 4, 0, 7); g.fill(); g.stroke();
      }
    }
  }, (x, y, w) => {
    if (!track.length || x < pad.l || x > w - pad.r) return null;
    const c = c0 + ((x - pad.l) / (w - pad.l - pad.r)) * (c1 - c0);
    const t = track.reduce((a, b) => (Math.abs(b.c - c) < Math.abs(a.c - c) ? b : a));
    return { t, x: X(w, t.c), y: 30, lines: [`Cycle ${t.c}${t.j ? ', jumped' : ''}`, `fuel ${t.f}, oxygen ${t.o}, food ${t.d}`] };
  });
}
