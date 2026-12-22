// The run as a line across the stars, still or replayed jump by jump.
import { el } from './components/dom.js';
import { redrawOnResize } from './components/kit.js';
import { getSystem } from '../procgen/galaxy.js';
import { starCss } from '../render/looks.js';

/** Every stop in order, revisits included: [{ id, hole, cycle }]. */
export function routeOf(save) {
  const out = [{ id: save.stats.systemsVisited[0], hole: false, cycle: 0 }];
  for (const e of save.journal) if (e.type === 'jump') out.push({ id: e.systemId, hole: e.iconName === 'wormhole', cycle: e.cycle });
  return out;
}

/**
 * A canvas of the route. `onStop(i)` hears about each stop during a replay.
 * Returns { node, play }.
 */
export function routeMap(save, seed, { height = 280, onStop } = {}) {
  const canvas = el('canvas', { className: 'chart route', style: `height:${height}px`, role: 'img', 'aria-label': `Your route through ${save.stats.systemsVisited.length} systems` });
  const stops = routeOf(save).map((s) => ({ ...s, sys: getSystem(seed, s.id) })).filter((s) => s.sys);
  const lived = new Set(Object.values(save.lifeDiscoveries).map((d) => d.systemId));
  const others = Object.keys(save.discoveries).map((id) => getSystem(seed, id)).filter(Boolean);
  const total = stops.length - 1;
  let at = total;
  let playing = false;
  let last = 0;
  let told = -1;

  const draw = () => {
    const dpr = Math.min(2, window.devicePixelRatio || 1);
    const w = canvas.clientWidth;
    const h = height;
    if (!w) return false;
    canvas.width = Math.round(w * dpr);
    canvas.height = Math.round(h * dpr);
    const g = canvas.getContext('2d');
    g.setTransform(dpr, 0, 0, dpr, 0, 0);
    const xs = stops.map((s) => s.sys.pos.x);
    const ys = stops.map((s) => s.sys.pos.y);
    const [x0, x1, y0, y1] = [Math.min(...xs), Math.max(...xs), Math.min(...ys), Math.max(...ys)];
    const k = Math.min((w - 90) / Math.max(20, x1 - x0), (h - 70) / Math.max(20, y1 - y0));
    const P = (p) => [w / 2 + (p.x - (x0 + x1) / 2) * k, h / 2 + (p.y - (y0 + y1) / 2) * k];
    for (const s of others) { const [x, y] = P(s.pos); g.fillStyle = 'rgba(166,174,203,.35)'; g.fillRect(x - 0.75, y - 0.75, 1.5, 1.5); }
    g.lineCap = 'round';
    for (let i = 1; i <= Math.ceil(at); i++) {
      const f = Math.min(1, at - (i - 1));
      const [ax, ay] = P(stops[i - 1].sys.pos);
      const [bx, by] = P(stops[i].sys.pos);
      g.strokeStyle = stops[i].hole ? '#b98cff' : '#e3b35b';
      g.lineWidth = 2;
      g.setLineDash(stops[i].hole ? [4, 5] : []);
      g.beginPath(); g.moveTo(ax, ay); g.lineTo(ax + (bx - ax) * f, ay + (by - ay) * f); g.stroke();
    }
    g.setLineDash([]);
    stops.forEach((s, i) => {
      if (i > at + 0.001) return;
      const [x, y] = P(s.sys.pos);
      g.fillStyle = '#0c1230';
      g.beginPath(); g.arc(x, y, 6.5, 0, 7); g.fill();
      g.fillStyle = starCss(s.sys.star.class);
      g.beginPath(); g.arc(x, y, 4.5, 0, 7); g.fill();
      if (lived.has(s.id)) { g.strokeStyle = '#6ff0c0'; g.lineWidth = 2; g.beginPath(); g.arc(x, y, 9, 0, 7); g.stroke(); }
    });
    g.font = '600 12px "Albert Sans", system-ui, sans-serif';
    g.lineWidth = 3;
    g.strokeStyle = '#0c1230';
    const label = (i, text) => {
      const [x, y] = P(stops[i].sys.pos);
      const up = y > h / 2;
      g.textAlign = x < 60 ? 'left' : x > w - 60 ? 'right' : 'center';
      g.strokeText(text, x, y + (up ? 23 : -14)); g.fillStyle = '#f0e9d6'; g.fillText(text, x, y + (up ? 23 : -14));
    };
    const now = Math.floor(at + 0.001);
    if (playing || total === 0) label(now, stops[now].sys.name);
    else { label(0, 'Start'); label(total, save.originFound && stops[total].sys.isOrigin ? 'The Origin' : stops[total].sys.name); }
    if (playing && now !== told) { told = now; onStop?.(now); }
    return true;
  };
  const tick = (t) => {
    if (!canvas.isConnected) return;
    if (playing) {
      // a frame's time can be a little before the moment play() was called
      at = Math.min(total, at + (Math.max(0, t - last) / 1000) * Math.max(1.1, total / 14));
      last = Math.max(last, t);
      draw();
      if (at >= total) { playing = false; onStop?.(total); draw(); } else requestAnimationFrame(tick);
    }
  };
  redrawOnResize(canvas, draw);
  return {
    node: canvas,
    play() {
      if (total < 1) return;
      if (window.matchMedia('(prefers-reduced-motion: reduce)').matches) { onStop?.(total); return; }
      at = 0; told = -1; playing = true; last = performance.now(); requestAnimationFrame(tick);
    },
  };
}
