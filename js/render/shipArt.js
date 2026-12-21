import { HULL_COLORS } from '../data/constants.js';

export const hullHex = (key) => (HULL_COLORS.find((c) => c.key === key) || HULL_COLORS[0]).color;

function shade(hex, k) {
  const n = parseInt(hex.slice(1), 16);
  const f = (v) => Math.max(0, Math.min(255, Math.round(k > 0 ? v + (255 - v) * k : v * (1 + k))));
  return `rgb(${f(n >> 16 & 255)},${f(n >> 8 & 255)},${f(n & 255)})`;
}

// Mirrored hull outline, nose up, in units where the ship is 2 tall.
const HULLS = {
  standard: [[0, -1], [0.1, -0.86], [0.15, -0.55], [0.2, -0.3], [0.24, 0.1], [0.62, 0.5], [0.64, 0.68], [0.26, 0.6], [0.2, 0.84], [0, 0.88]],
  scanner: [[0, -0.92], [0.07, -0.86], [0.11, -0.5], [0.17, -0.18], [0.2, 0.2], [0.46, 0.44], [0.46, 0.62], [0.22, 0.58], [0.16, 0.84], [0, 0.88]],
  efficient: [[0, -1], [0.06, -0.9], [0.13, -0.5], [0.17, 0], [0.2, 0.3], [0.78, 0.74], [0.8, 0.86], [0.24, 0.66], [0.17, 0.86], [0, 0.9]],
};

function outline(g, pts, s) {
  g.beginPath();
  pts.forEach(([x, y], i) => g[i ? 'lineTo' : 'moveTo'](x * s, y * s));
  for (let i = pts.length - 2; i > 0; i--) g.lineTo(-pts[i][0] * s, pts[i][1] * s);
  g.closePath();
}

/**
 * The player's ship from above. `size` is half its length in pixels, `angle`
 * its heading (0 = up), `thrust` 0..1 the engine plume. Installed upgrades
 * show on the hull.
 */
export function drawShip(g, x, y, size, {
  angle = 0, hull = '#c7cbd6', shipClass = 'standard', thrust = 0.2, t = 0, upgrades = [],
} = {}) {
  const s = size;
  const pts = HULLS[shipClass] || HULLS.standard;
  const has = (k) => upgrades.includes(k);
  g.save();
  g.translate(x, y);
  g.rotate(angle);

  const plume = s * (0.25 + thrust * 1.5) * (0.92 + 0.08 * Math.sin(t * 31));
  g.globalCompositeOperation = 'lighter';
  for (const ex of [-0.1, 0.1]) {
    const grad = g.createLinearGradient(0, s * 0.84, 0, s * 0.84 + plume);
    grad.addColorStop(0, 'rgba(255,240,210,0.95)');
    grad.addColorStop(0.25, 'rgba(255,170,80,0.65)');
    grad.addColorStop(1, 'rgba(255,90,60,0)');
    g.fillStyle = grad;
    g.beginPath();
    g.moveTo((ex - 0.065) * s, s * 0.84);
    g.quadraticCurveTo(ex * s, s * 0.84 + plume * 1.9, (ex + 0.065) * s, s * 0.84);
    g.fill();
  }
  g.globalCompositeOperation = 'source-over';

  if (has('deep-tank') || has('wide-hold')) {
    for (const side of [-1, 1]) {
      g.fillStyle = shade(hull, -0.5);
      g.beginPath();
      g.ellipse(side * s * 0.33, s * 0.3, s * 0.075, s * 0.24, 0, 0, 7);
      g.fill();
    }
  }
  const body = g.createLinearGradient(-s * 0.6, 0, s * 0.6, 0);
  body.addColorStop(0, shade(hull, -0.62));
  body.addColorStop(0.42, shade(hull, -0.08));
  body.addColorStop(0.52, shade(hull, 0.45));
  body.addColorStop(1, shade(hull, -0.55));
  g.fillStyle = body;
  outline(g, pts, s);
  g.fill();
  if (s > 9) {
    g.lineWidth = Math.max(0.6, s * 0.012);
    g.strokeStyle = shade(hull, 0.55);
    g.stroke();
  }
  if (s > 22) {
    g.save();
    outline(g, pts, s);
    g.clip();
    g.strokeStyle = 'rgba(6,10,26,0.42)';
    g.lineWidth = s * 0.01;
    for (const py of [-0.42, -0.12, 0.16, 0.42, 0.62]) {
      g.beginPath();
      g.moveTo(-s, py * s + s * 0.09);
      g.lineTo(0, py * s);
      g.lineTo(s, py * s + s * 0.09);
      g.stroke();
    }
    g.fillStyle = 'rgba(6,10,26,0.2)';
    for (const side of [-1, 1]) g.fillRect(side * s * 0.4 - s * 0.02, s * 0.2, s * 0.04, s * 0.6);
    g.restore();
    g.fillStyle = shade(hull, -0.72);
    g.beginPath();
    g.roundRect(-s * 0.055, -s * 0.05, s * 0.11, s * 0.56, s * 0.03);
    g.fill();
    for (let i = 0; i < 4; i++) {
      g.fillStyle = `rgba(255,214,140,${0.55 + 0.35 * Math.sin(t * 2 + i * 1.4)})`;
      g.fillRect(-s * 0.024, s * (0.02 + i * 0.12), s * 0.048, s * 0.05);
    }
    // running lights
    for (const [side, color] of [[-1, '#ff6b57'], [1, '#6ff0c0']]) {
      const [wx, wy] = pts[5];
      g.fillStyle = color;
      g.shadowColor = color;
      g.shadowBlur = s * 0.12;
      g.globalAlpha = Math.sin(t * 2.4) > 0.2 ? 1 : 0.35;
      g.beginPath();
      g.arc(side * wx * s, wy * s, s * 0.022, 0, 7);
      g.fill();
    }
    g.globalAlpha = 1;
    g.shadowBlur = 0;
  }
  g.fillStyle = '#ffd98c';
  g.beginPath();
  g.ellipse(0, -s * 0.6, s * 0.05, s * 0.14, 0, 0, 7);
  g.fill();
  if (shipClass === 'scanner' || has('long-eyes')) {
    g.strokeStyle = shade(hull, 0.4);
    g.lineWidth = Math.max(0.7, s * 0.025);
    g.beginPath();
    g.arc(0, -s * 0.24, s * 0.2, Math.PI * 1.12, Math.PI * 1.88);
    g.stroke();
  }
  if (has('ram-scoop') && s > 12) {
    g.strokeStyle = 'rgba(143,196,255,0.7)';
    g.lineWidth = s * 0.02;
    g.beginPath();
    g.arc(0, -s * 1.02, s * 0.17, Math.PI * 1.1, Math.PI * 1.9);
    g.stroke();
  }
  g.restore();
}
