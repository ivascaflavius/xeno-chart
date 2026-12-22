// The end of the search: every species you sampled, joined into one tree with
// the first life at its root. Drawn live in the finale, and once more, still,
// as a picture to keep or send.
import { drawLife, chemColor } from './lifeArt.js';
import { LIFE_FAMILIES } from '../data/constants.js';
import { familyOf } from '../procgen/origins.js';
import { score, allFound, originsFound } from '../systems/origin.js';

const clamp01 = (v) => Math.max(0, Math.min(1, v));
const ease = (t) => 1 - (1 - clamp01(t)) ** 3;
const ORDER = LIFE_FAMILIES.map((f) => f.key);
const PROGENITORS = new Set(LIFE_FAMILIES.map((f) => f.first));

/** The sampled species, grouped by family, without the progenitors themselves. */
function leavesOf(save) {
  return Object.values(save.lifeDiscoveries)
    .filter((d) => !PROGENITORS.has(d.speciesName))
    .sort((a, b) => ORDER.indexOf(familyOf(a.biochemistry)) - ORDER.indexOf(familyOf(b.biochemistry)))
    .slice(-16);
}

const ROOT = {
  speciesName: 'Vita prima', biochemistry: 'carbon-rna', stage: 'complex', isOrigin: true,
};

/** The tree inside a circle of radius R. Branches grow over the first three seconds. */
export function drawTree(g, cx, cy, R, save, t, { names = true } = {}) {
  const leaves = leavesOf(save);
  const n = leaves.length;
  const small = R * Math.min(0.17, 1.05 / Math.max(5, n));
  g.save();
  leaves.forEach((life, i) => {
    const grow = ease((t - 0.7 - i * 0.12) / 1.5);
    if (grow <= 0) return;
    const a = (i / Math.max(1, n)) * Math.PI * 2 - Math.PI / 2;
    const far = R * (n > 9 && i % 2 ? 0.66 : 0.84);
    const color = chemColor(life.biochemistry);
    const carbon = familyOf(life.biochemistry) === 'carbon';
    const x = cx + Math.cos(a) * far;
    const y = cy + Math.sin(a) * far;
    const bend = a + 0.55;
    const mx = cx + Math.cos(bend) * far * 0.5;
    const my = cy + Math.sin(bend) * far * 0.5;
    g.globalCompositeOperation = 'lighter';
    for (const [w, al] of [[7, 0.12], [1.8, 0.85]]) {
      g.strokeStyle = color;
      g.globalAlpha = al * (carbon ? 1 : 0.6);
      g.lineWidth = w;
      // other families never touch the root: they came from somewhere else
      g.setLineDash(carbon ? [] : [3, 6]);
      g.beginPath();
      const start = carbon ? 0.2 : 0.55;
      for (let k = 0; k <= 24; k++) {
        const f = start + (1 - start) * (k / 24) * grow * 0.9;
        const q = 1 - f;
        const px = q * q * cx + 2 * q * f * mx + f * f * x;
        const py = q * q * cy + 2 * q * f * my + f * f * y;
        g[k ? 'lineTo' : 'moveTo'](px, py);
      }
      g.stroke();
    }
    g.setLineDash([]);
    g.globalAlpha = ease((grow - 0.6) / 0.4);
    drawLife(g, x, y, small, life, t);
    if (names && grow > 0.9 && R > 130) {
      g.globalCompositeOperation = 'source-over';
      g.globalAlpha = ease((grow - 0.9) * 10) * 0.9;
      g.lineWidth = 4;
      g.lineJoin = 'round';
      g.strokeStyle = 'rgba(6,16,34,.85)';
      g.fillStyle = '#f0e9d6';
      g.font = '500 11px "Albert Sans", system-ui, sans-serif';
      g.textAlign = 'center';
      g.strokeText(life.speciesName, x, y + small + 12);
      g.fillText(life.speciesName, x, y + small + 12);
    }
  });
  g.globalAlpha = 1;
  g.globalCompositeOperation = 'source-over';
  drawLife(g, cx, cy, R * 0.3 * (0.25 + 0.75 * ease(t / 1.6)), ROOT, t);
  g.restore();
}

/**
 * All four families, joined. Each cradle grows its own species, and a strand
 * from each runs to one small star in the middle: where the ship set out.
 */
export function drawConvergence(g, cx, cy, R, save, t, { home = '' } = {}) {
  const near = leavesOf(save);
  const small = R < 170;
  g.save();
  LIFE_FAMILIES.forEach((f, i) => {
    const grow = ease((t - i * 0.45) / 1.4);
    if (grow <= 0) return;
    const a = -Math.PI * 0.75 + (i * Math.PI) / 2;
    const x = cx + Math.cos(a) * R * 0.66;
    const y = cy + Math.sin(a) * R * 0.66;
    const cr = R * 0.23;
    // its own species, on a ring around it
    const mine = near.filter((d) => familyOf(d.biochemistry) === f.key).slice(-5);
    mine.forEach((life, k) => {
      const b = a + (mine.length === 1 ? 0 : (k / (mine.length - 1) - 0.5) * 2.5);
      const lx = x + Math.cos(b) * R * 0.31;
      const ly = y + Math.sin(b) * R * 0.31;
      const s = ease((t - 0.9 - i * 0.45 - k * 0.1) / 0.9);
      if (s <= 0) return;
      g.globalCompositeOperation = 'lighter';
      g.globalAlpha = 0.55 * s;
      g.strokeStyle = f.color;
      g.lineWidth = 1.2;
      g.beginPath(); g.moveTo(x + Math.cos(b) * cr * 0.5, y + Math.sin(b) * cr * 0.5); g.lineTo(lx, ly); g.stroke();
      g.globalAlpha = s;
      drawLife(g, lx, ly, R * 0.075, life, t);
    });
    // the strand to the middle, braided from two waves, drawn once all four stand
    const run = ease((t - 2.6 - i * 0.2) / 1.6);
    if (run > 0) {
      g.globalCompositeOperation = 'lighter';
      const dx = cx - x;
      const dy = cy - y;
      const d = Math.hypot(dx, dy);
      for (const side of [1, -1]) {
        for (const [w, al] of [[6, 0.12], [1.6, 0.9]]) {
          g.globalAlpha = al;
          g.lineWidth = w;
          g.strokeStyle = f.color;
          g.beginPath();
          for (let k = 0; k <= 40; k++) {
            const q = 0.26 + (0.74 * k * run) / 40;
            const off = Math.sin(q * 15 - t * 1.3) * R * 0.026 * side * (1 - q * 0.6);
            const px = x + dx * q - (dy / d) * off;
            const py = y + dy * q + (dx / d) * off;
            g[k ? 'lineTo' : 'moveTo'](px, py);
          }
          g.stroke();
        }
      }
    }
    g.globalAlpha = 1;
    drawLife(g, x, y, cr * (0.3 + 0.7 * grow), {
      speciesName: f.first, biochemistry: f.chem, stage: 'complex', isOrigin: true,
    }, t);
  });
  const lit = ease((t - 4.1) / 1);
  if (lit > 0) {
    g.globalCompositeOperation = 'lighter';
    const beat = 0.85 + 0.15 * Math.sin(t * 2);
    const gr = g.createRadialGradient(cx, cy, 0, cx, cy, R * 0.2);
    gr.addColorStop(0, `rgba(255,250,235,${lit})`);
    gr.addColorStop(0.14, `rgba(255,236,190,${0.8 * lit * beat})`);
    gr.addColorStop(1, 'rgba(255,220,150,0)');
    g.fillStyle = gr;
    g.fillRect(cx - R * 0.2, cy - R * 0.2, R * 0.4, R * 0.4);
    if (home) {
      g.globalCompositeOperation = 'source-over';
      g.globalAlpha = lit;
      g.font = `600 ${small ? 12 : 14}px "Albert Sans", system-ui, sans-serif`;
      g.textAlign = 'center';
      g.lineWidth = 4;
      g.lineJoin = 'round';
      g.strokeStyle = 'rgba(6,16,34,.85)';
      g.fillStyle = '#f0e9d6';
      g.strokeText(home, cx, cy + R * 0.17);
      g.fillText(home, cx, cy + R * 0.17);
    }
  }
  g.restore();
}

/** A 1200 by 630 picture of a run, for keeping or sending. */
export async function pictureOf(save, home = '') {
  await document.fonts?.ready;
  const c = document.createElement('canvas');
  c.width = 1200;
  c.height = 630;
  const g = c.getContext('2d');
  const bg = g.createRadialGradient(850, 315, 40, 850, 315, 900);
  bg.addColorStop(0, '#10324a');
  bg.addColorStop(0.45, '#0b1534');
  bg.addColorStop(1, '#060a1a');
  g.fillStyle = bg;
  g.fillRect(0, 0, 1200, 630);
  for (let i = 0; i < 260; i++) {
    g.fillStyle = `rgba(255,245,230,${0.15 + ((i * 0.37) % 1) * 0.55})`;
    g.fillRect(((i * 0.7549) % 1) * 1200, ((i * 0.5698) % 1) * 630, 1 + (i % 9 === 0), 1 + (i % 9 === 0));
  }
  const whole = allFound(save);
  if (whole) drawConvergence(g, 860, 315, 300, save, 9, { home }); else drawTree(g, 860, 315, 285, save, 9, { names: true });
  g.textAlign = 'left';
  g.fillStyle = '#e3b35b';
  g.font = '400 30px Forum, Georgia, serif';
  g.fillText('Xeno-Voyage', 64, 92);
  g.fillStyle = '#f0e9d6';
  let size = 72;
  do { g.font = `400 ${size}px Forum, Georgia, serif`; size -= 4; } while (g.measureText(save.galaxyName).width > 470 && size > 30);
  g.fillText(save.galaxyName, 60, 250);
  g.font = '400 32px Forum, Georgia, serif';
  g.fillStyle = save.originFound ? '#6ff0c0' : '#a6aecb';
  g.fillText(whole ? 'Four beginnings, one hand' : save.originFound ? 'Where it all began, found' : 'The Origin is still out there', 62, 302);
  g.font = '500 24px "Albert Sans", system-ui, sans-serif';
  g.fillStyle = '#f0e9d6';
  const n = originsFound(save).length;
  [`${save.stats.jumpsMade} jumps, ${save.stats.systemsVisited.length} systems`, ...(n > 1 && !whole ? [`${n} of 4 Origins found`] : []), `${save.stats.lifeFound} species sampled`, `Score ${score(save).toLocaleString('en')}`].forEach((l, i) => g.fillText(l, 64, 382 + i * 38));
  g.fillStyle = '#a6aecb';
  g.font = '500 20px "Albert Sans", system-ui, sans-serif';
  g.fillText(`${save.shipName}, seed ${save.seed}`, 64, 566);
  return new Promise((done) => { c.toBlob(done, 'image/png'); });
}

/** Offers the picture to the share sheet where there is one, otherwise downloads it. */
export async function sharePicture(save, home = '') {
  const blob = await pictureOf(save, home);
  const name = `xeno-voyage-${save.galaxyName.replace(/[^a-z0-9]+/gi, '-').toLowerCase()}.png`;
  const file = new File([blob], name, { type: 'image/png' });
  if (navigator.canShare?.({ files: [file] }) && window.matchMedia('(pointer: coarse)').matches) {
    try { await navigator.share({ files: [file] }); } catch { /* closed the sheet */ }
    return;
  }
  const url = URL.createObjectURL(blob);
  const a = document.createElement('a');
  a.href = url;
  a.download = name;
  a.click();
  setTimeout(() => URL.revokeObjectURL(url), 2000);
}
