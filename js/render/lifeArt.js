// Living things, drawn as glowing line art on a 2D canvas. Shape comes from
// the life stage, color and texture from its chemistry, and everything else
// from the species name, so every species is its own animal.
import { deriveSeedInt, Rng } from '../procgen/prng.js';

const CHEM = {
  'carbon-dna': ['#6ff0c0', '#3fb8ff', '#eafff6'],
  'carbon-rna': ['#ffb86c', '#ff6f8f', '#fff3e0'],
  silicon: ['#9fc4ff', '#b48cff', '#ffffff'],
  'mirror-chirality': ['#ff7ad9', '#5ce8ff', '#fff0fb'],
  'invented-polymer': ['#c8f05c', '#ff9a3c', '#fdffe8'],
};
export const chemColor = (key) => (CHEM[key] || CHEM['carbon-dna'])[0];

function glow(g, color, blur) {
  g.strokeStyle = color;
  g.fillStyle = color;
  g.shadowColor = color;
  g.shadowBlur = blur;
}

function cells(g, R, rng, [a, b, c], t) {
  const n = rng.int(6, 10);
  const spots = [];
  for (let i = 0; i < n * 8 && spots.length < n; i++) {
    const r = R * (0.13 + rng.float() * 0.15);
    const ang = rng.float() * 7;
    const d = Math.sqrt(rng.float()) * (R * 0.95 - r);
    const p = { x: Math.cos(ang) * d, y: Math.sin(ang) * d, r, ph: rng.float() * 7, legs: rng.int(3, 9) };
    if (spots.every((q) => Math.hypot(q.x - p.x, q.y - p.y) > (q.r + p.r) * 1.12)) spots.push(p);
  }
  for (const s of spots) {
    const x = s.x + Math.sin(t * 0.7 + s.ph) * R * 0.03;
    const y = s.y + Math.cos(t * 0.6 + s.ph) * R * 0.03;
    glow(g, b, R * 0.04);
    g.lineWidth = R * 0.007;
    for (let k = 0; k < s.legs; k++) {
      const a0 = (k / s.legs) * 6.283 + s.ph;
      g.beginPath();
      for (let j = 0; j <= 10; j++) {
        const d = s.r * (1 + j * 0.055);
        const w = a0 + Math.sin(j * 0.7 - t * 4 + s.ph) * 0.035 * j;
        g[j ? 'lineTo' : 'moveTo'](x + Math.cos(w) * d, y + Math.sin(w) * d);
      }
      g.stroke();
    }
    g.beginPath();
    for (let k = 0; k <= 40; k++) {
      const w = (k / 40) * 6.283;
      const rr = s.r * (1 + 0.05 * Math.sin(w * 3 + t * 1.6 + s.ph) + 0.03 * Math.sin(w * 5 - t));
      g[k ? 'lineTo' : 'moveTo'](x + Math.cos(w) * rr, y + Math.sin(w) * rr);
    }
    glow(g, a, R * 0.08);
    g.globalAlpha = 0.16;
    g.fill();
    g.globalAlpha = 1;
    g.lineWidth = R * 0.013;
    g.stroke();
    glow(g, c, R * 0.06);
    g.globalAlpha = 0.85;
    g.beginPath();
    g.arc(x + s.r * 0.15 * Math.sin(s.ph), y + s.r * 0.15 * Math.cos(s.ph), s.r * 0.24, 0, 7);
    g.fill();
    g.globalAlpha = 1;
  }
}

function medusa(g, R, rng, [a, b, c], t) {
  const arms = rng.int(7, 13);
  const ribs = rng.int(5, 9);
  const squash = 0.62 + rng.float() * 0.25;
  const pulse = 1 + 0.07 * Math.sin(t * 1.7);
  const W = R * 0.62 * pulse;
  const H = R * squash * (2 - pulse);
  const top = -R * 0.72;
  for (let i = 0; i < arms; i++) {
    const u = (i / (arms - 1)) * 2 - 1;
    const len = R * (0.75 + 0.5 * rng.float()) * (1 - 0.3 * Math.abs(u));
    const ph = rng.float() * 6;
    glow(g, i % 3 ? b : a, R * 0.05);
    g.lineWidth = R * (i % 3 ? 0.009 : 0.02);
    g.globalAlpha = 0.85;
    g.beginPath();
    for (let j = 0; j <= 22; j++) {
      const v = j / 22;
      g[j ? 'lineTo' : 'moveTo'](u * W * 0.86 * (1 - v * 0.25) + Math.sin(v * 7 - t * 2.1 + ph) * R * 0.075 * v, top + H + v * len);
    }
    g.stroke();
  }
  g.globalAlpha = 1;
  glow(g, a, R * 0.12);
  g.beginPath();
  g.moveTo(-W, top + H);
  g.bezierCurveTo(-W * 1.08, top - H * 0.16, W * 1.08, top - H * 0.16, W, top + H);
  for (let i = 0; i < ribs; i++) {
    const x1 = W - ((i + 1) / ribs) * 2 * W;
    g.quadraticCurveTo(x1 + W / ribs, top + H + R * 0.09, x1, top + H);
  }
  g.globalAlpha = 0.17;
  g.fill();
  g.globalAlpha = 1;
  g.lineWidth = R * 0.016;
  g.stroke();
  glow(g, b, R * 0.05);
  g.lineWidth = R * 0.008;
  for (let i = 1; i < ribs; i++) {
    const u = (i / ribs) * 2 - 1;
    g.beginPath();
    g.moveTo(u * W * 0.12, top + H * 0.13);
    g.quadraticCurveTo(u * W * 1.05, top + H * 0.35, u * W, top + H * 0.98);
    g.stroke();
  }
  glow(g, c, R * 0.1);
  for (let i = 0; i < 4; i++) {
    g.beginPath();
    g.ellipse((i - 1.5) * W * 0.27, top + H * 0.52, W * 0.09, H * 0.11, 0, 0, 7);
    g.globalAlpha = 0.6 + 0.3 * Math.sin(t * 2 + i);
    g.fill();
  }
  g.globalAlpha = 1;
}

function swimmer(g, R, rng, [a, b, c], t) {
  const segs = 26;
  const fat = 0.17 + rng.float() * 0.12;
  const fins = rng.int(3, 7);
  const finLen = 0.35 + rng.float() * 0.4;
  const eyes = rng.int(1, 3);
  const bend = (v) => Math.sin(v * 4.4 - t * 2.2) * R * 0.11 * (0.25 + v);
  const X = (v) => -R * 0.86 + v * R * 1.72;
  const girth = (v) => R * fat * (Math.sin(Math.min(1, v * 1.25 + 0.12) * 3.14) ** 0.7 * (1 - v * 0.35) + 0.02);
  for (let i = 0; i < fins; i++) {
    const v = 0.18 + (i / fins) * 0.66;
    for (const side of [-1, 1]) {
      const len = R * finLen * (1 - v * 0.45);
      const sway = Math.sin(t * 2.6 + i * 0.8) * 0.18;
      const x = X(v);
      const y = bend(v) + side * girth(v) * 0.8;
      glow(g, b, R * 0.06);
      g.beginPath();
      g.moveTo(x - R * 0.05, y);
      g.quadraticCurveTo(x + len * 0.15, y + side * len * (0.7 + sway), x + len * 0.75, y + side * len * (0.85 + sway));
      g.quadraticCurveTo(x + len * 0.42, y + side * len * 0.35, x + R * 0.1, y);
      g.globalAlpha = 0.2;
      g.fill();
      g.globalAlpha = 0.9;
      g.lineWidth = R * 0.009;
      g.stroke();
    }
  }
  g.globalAlpha = 1;
  g.beginPath();
  for (let i = 0; i <= segs; i++) { const v = i / segs; g[i ? 'lineTo' : 'moveTo'](X(v), bend(v) - girth(v)); }
  for (let i = segs; i >= 0; i--) { const v = i / segs; g.lineTo(X(v), bend(v) + girth(v)); }
  g.closePath();
  glow(g, a, R * 0.1);
  g.globalAlpha = 0.2;
  g.fill();
  g.globalAlpha = 1;
  g.lineWidth = R * 0.016;
  g.stroke();
  glow(g, c, R * 0.05);
  g.lineWidth = R * 0.008;
  for (let i = 3; i < segs - 2; i += 2) {
    const v = i / segs;
    g.globalAlpha = 0.35 + 0.55 * Math.max(0, Math.sin(t * 3 - v * 9));
    g.beginPath();
    g.moveTo(X(v), bend(v) - girth(v) * 0.7);
    g.quadraticCurveTo(X(v) + R * 0.05, bend(v), X(v), bend(v) + girth(v) * 0.7);
    g.stroke();
  }
  g.globalAlpha = 1;
  glow(g, c, R * 0.12);
  for (let i = 0; i < eyes; i++) {
    for (const side of [-1, 1]) {
      const v = 0.1 + i * 0.05;
      g.beginPath();
      g.arc(X(v), bend(v) + side * girth(v) * 0.48, R * (0.034 - i * 0.008), 0, 7);
      g.fill();
    }
  }
}

function sigil(g, R, rng, [a, b, c], t) {
  // A civilization shows itself by its mark: turning rings of script around an eye.
  const rings = rng.int(3, 4);
  for (let k = 0; k < rings; k++) {
    const r = R * (0.42 + k * (0.5 / (rings - 1)));
    const n = rng.int(9, 20);
    const dir = k % 2 ? -1 : 1;
    glow(g, k % 2 ? b : a, R * 0.05);
    g.lineWidth = R * 0.014;
    for (let i = 0; i < n; i++) {
      const w = (i / n) * 6.283 + t * 0.12 * dir;
      const len = (0.4 + rng.float() * 0.42) * (6.283 / n);
      const type = rng.int(0, 3);
      g.beginPath();
      if (type === 0) g.arc(0, 0, r, w, w + len);
      else if (type === 1) { g.moveTo(Math.cos(w) * r * 0.94, Math.sin(w) * r * 0.94); g.lineTo(Math.cos(w) * r * 1.07, Math.sin(w) * r * 1.07); }
      else if (type === 2) g.arc(Math.cos(w + len / 2) * r, Math.sin(w + len / 2) * r, R * 0.028, 0, 7);
      else { g.arc(0, 0, r * 1.05, w, w + len); g.moveTo(Math.cos(w) * r * 0.95, Math.sin(w) * r * 0.95); g.arc(0, 0, r * 0.95, w, w + len * 0.6); }
      g.stroke();
    }
  }
  glow(g, a, R * 0.12);
  g.lineWidth = R * 0.018;
  const open = 0.2 + 0.03 * Math.sin(t) - (Math.sin(t * 0.7) > 0.985 ? 0.17 : 0);
  g.beginPath();
  g.moveTo(-R * 0.29, 0);
  g.quadraticCurveTo(0, -R * open * 1.5, R * 0.29, 0);
  g.quadraticCurveTo(0, R * open * 1.5, -R * 0.29, 0);
  g.globalAlpha = 0.2;
  g.fill();
  g.globalAlpha = 1;
  g.stroke();
  glow(g, c, R * 0.15);
  g.beginPath();
  g.arc(Math.sin(t * 0.5) * R * 0.05, 0, R * 0.075, 0, 7);
  g.fill();
}

function originTree(g, R, rng, [a, b, c], t) {
  const seedAngles = Array.from({ length: 64 }, () => rng.float());
  let k = 0;
  const branch = (x, y, ang, len, depth) => {
    if (depth === 0) {
      glow(g, c, R * 0.06);
      g.globalAlpha = 0.5 + 0.5 * Math.sin(t * 1.7 + x * 0.05 + y * 0.03);
      g.beginPath();
      g.arc(x, y, R * 0.014, 0, 7);
      g.fill();
      return;
    }
    const w = ang + Math.sin(t * 0.8 + depth) * 0.03;
    const x2 = x + Math.cos(w) * len;
    const y2 = y + Math.sin(w) * len;
    glow(g, depth > 3 ? a : b, R * 0.04);
    g.globalAlpha = 0.9;
    g.lineWidth = R * 0.0045 * depth;
    g.beginPath();
    g.moveTo(x, y);
    g.lineTo(x2, y2);
    g.stroke();
    const j = seedAngles[k % 64];
    k += 1;
    branch(x2, y2, w - 0.32 - j * 0.3, len * 0.76, depth - 1);
    branch(x2, y2, w + 0.32 + (1 - j) * 0.3, len * 0.76, depth - 1);
  };
  branch(0, R * 0.12, -Math.PI / 2, R * 0.25, 6);
  branch(0, R * 0.12, Math.PI / 2, R * 0.19, 6);
  g.globalAlpha = 1;
}

/** Draws a species centered at (x, y) inside radius R. `t` in seconds animates it. */
export function drawLife(g, x, y, R, life, t = 0) {
  const rng = new Rng(deriveSeedInt(7, life.speciesName || life.biochemistry, life.stage));
  const colors = CHEM[life.biochemistry] || CHEM['carbon-dna'];
  const shape = life.isOrigin || life.speciesName === 'Vita prima' ? originTree : {
    microbial: cells, simple: medusa, complex: swimmer, intelligent: sigil,
  }[life.stage] || cells;
  g.save();
  g.translate(x, y);
  g.globalCompositeOperation = 'lighter';
  g.lineCap = 'round';
  g.lineJoin = life.biochemistry === 'silicon' ? 'bevel' : 'round';
  if (life.biochemistry === 'silicon') g.setLineDash([R * 0.05, R * 0.018]); // grown, not grown over: faceted lines
  shape(g, R, rng, colors, t);
  if (life.biochemistry === 'mirror-chirality') {
    g.globalAlpha = 0.4;
    g.scale(-1.06, 1.06);
    shape(g, R, new Rng(deriveSeedInt(7, life.speciesName || life.biochemistry, life.stage)), [colors[1], colors[0], colors[2]], t);
  }
  g.restore();
}
