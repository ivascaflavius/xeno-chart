import { HULL_COLORS } from '../data/constants.js';

export const hullHex = (key) => (HULL_COLORS.find((c) => c.key === key) || HULL_COLORS[0]).color;

function rgb(hex) {
  const n = parseInt(hex.slice(1), 16);
  return [n >> 16 & 255, n >> 8 & 255, n & 255];
}
/** Lighter (k > 0) or darker (k < 0) version of a hex color. */
function shade(hex, k, a = 1) {
  const f = (v) => Math.max(0, Math.min(255, Math.round(k > 0 ? v + (255 - v) * k : v * (1 + k))));
  const [r, g, b] = rgb(hex);
  return `rgba(${f(r)},${f(g)},${f(b)},${a})`;
}

// Mirrored hull outline, nose up, in units where the ship is 2 tall.
const HULLS = {
  standard: [[0, -1], [0.08, -0.9], [0.14, -0.62], [0.19, -0.32], [0.23, 0.08], [0.6, 0.46], [0.64, 0.66], [0.27, 0.6], [0.21, 0.82], [0, 0.86]],
  scanner: [[0, -0.94], [0.06, -0.87], [0.1, -0.52], [0.16, -0.2], [0.2, 0.18], [0.47, 0.42], [0.48, 0.62], [0.23, 0.58], [0.17, 0.82], [0, 0.86]],
  efficient: [[0, -1], [0.05, -0.92], [0.12, -0.52], [0.16, 0], [0.2, 0.28], [0.78, 0.72], [0.8, 0.86], [0.25, 0.66], [0.18, 0.84], [0, 0.88]],
};

function outline(g, pts, s) {
  g.beginPath();
  pts.forEach(([x, y], i) => g[i ? 'lineTo' : 'moveTo'](x * s, y * s));
  for (let i = pts.length - 2; i > 0; i--) g.lineTo(-pts[i][0] * s, pts[i][1] * s);
  g.closePath();
}

/**
 * The player's ship from above. `size` is half its length in pixels, `angle`
 * its heading (0 = up), `light` the screen direction the light comes from,
 * `thrust` 0..1 the engine plume. Installed upgrades show on the hull, and a
 * module knocked offline leaves a scorch mark.
 */
export function drawShip(g, x, y, size, {
  angle = 0, light = -Math.PI * 0.75, hull = '#c7cbd6', shipClass = 'standard', thrust = 0.2, t = 0, upgrades = [], damaged = false,
} = {}) {
  const s = size;
  const pts = HULLS[shipClass] || HULLS.standard;
  const has = (k) => upgrades.includes(k);
  const detail = s > 22;
  const fine = s > 44;
  const rel = light - angle + Math.PI / 2; // light direction in the ship's own frame
  const lx = Math.cos(rel);
  const ly = Math.sin(rel);
  g.save();
  g.translate(x, y);
  g.rotate(angle);

  // engine plumes
  const plume = s * (0.25 + thrust * 1.5) * (0.92 + 0.08 * Math.sin(t * 31));
  g.globalCompositeOperation = 'lighter';
  const nozzles = shipClass === 'efficient' ? [-0.12, 0, 0.12] : [-0.1, 0.1];
  for (const ex of nozzles) {
    const grad = g.createLinearGradient(0, s * 0.84, 0, s * 0.84 + plume);
    grad.addColorStop(0, 'rgba(255,244,220,0.95)');
    grad.addColorStop(0.22, 'rgba(255,176,90,0.65)');
    grad.addColorStop(0.6, 'rgba(255,100,70,0.22)');
    grad.addColorStop(1, 'rgba(255,90,60,0)');
    g.fillStyle = grad;
    g.beginPath();
    g.moveTo((ex - 0.06) * s, s * 0.84);
    g.quadraticCurveTo(ex * s, s * 0.84 + plume * 1.9, (ex + 0.06) * s, s * 0.84);
    g.fill();
  }
  if (detail) {
    const halo = g.createRadialGradient(0, s * 0.9, 0, 0, s * 0.9, s * 0.45);
    halo.addColorStop(0, `rgba(255,170,90,${0.18 + thrust * 0.2})`);
    halo.addColorStop(1, 'rgba(255,170,90,0)');
    g.fillStyle = halo;
    g.fillRect(-s * 0.5, s * 0.45, s, s * 0.9);
  }
  g.globalCompositeOperation = 'source-over';

  // engine bells, under the hull's tail
  if (detail) {
    for (const ex of nozzles) {
      const bell = g.createLinearGradient((ex - 0.06) * s, 0, (ex + 0.06) * s, 0);
      bell.addColorStop(0, '#2a2c38');
      bell.addColorStop(0.5, '#6f7385');
      bell.addColorStop(1, '#1c1e28');
      g.fillStyle = bell;
      g.beginPath();
      g.moveTo((ex - 0.045) * s, s * 0.76);
      g.lineTo((ex + 0.045) * s, s * 0.76);
      g.lineTo((ex + 0.07) * s, s * 0.9);
      g.lineTo((ex - 0.07) * s, s * 0.9);
      g.fill();
      g.fillStyle = `rgba(255,200,130,${0.5 + thrust * 0.4})`;
      g.fillRect((ex - 0.05) * s, s * 0.885, s * 0.1, s * 0.02);
    }
  }

  // side tanks / cargo pods
  if (has('deep-tank') || has('wide-hold')) {
    for (const side of [-1, 1]) {
      const pod = g.createLinearGradient(side * s * 0.4, 0, side * s * 0.26, 0);
      pod.addColorStop(0, shade(hull, -0.7));
      pod.addColorStop(1, shade(hull, -0.25));
      g.fillStyle = pod;
      g.beginPath();
      g.roundRect(side * s * 0.33 - s * 0.07, s * 0.05, s * 0.14, s * 0.5, s * 0.07);
      g.fill();
      if (detail) {
        g.strokeStyle = shade(hull, -0.8, 0.8);
        g.lineWidth = s * 0.008;
        for (const py of [0.18, 0.3, 0.42]) { g.beginPath(); g.moveTo(side * s * 0.26, py * s); g.lineTo(side * s * 0.4, py * s); g.stroke(); }
      }
    }
  }

  // hull, shaded toward the light
  const body = g.createLinearGradient(-lx * s * 0.7, -ly * s * 0.7, lx * s * 0.7, ly * s * 0.7);
  body.addColorStop(0, shade(hull, -0.72));
  body.addColorStop(0.45, shade(hull, -0.2));
  body.addColorStop(0.78, shade(hull, 0.2));
  body.addColorStop(1, shade(hull, 0.5));
  g.fillStyle = body;
  outline(g, pts, s);
  g.fill();
  // the spine catches the light along its length
  const spine = g.createLinearGradient(-s * 0.14, 0, s * 0.14, 0);
  spine.addColorStop(0, 'rgba(255,255,255,0)');
  spine.addColorStop(0.5 + lx * 0.25, `rgba(255,255,255,${0.12 + Math.max(0, -ly) * 0.15})`);
  spine.addColorStop(1, 'rgba(255,255,255,0)');
  g.fillStyle = spine;
  g.fillRect(-s * 0.14, -s * 0.9, s * 0.28, s * 1.7);
  if (s > 9) {
    g.lineWidth = Math.max(0.6, s * 0.012);
    g.strokeStyle = shade(hull, 0.55, 0.9);
    g.stroke();
  }

  if (detail) {
    g.save();
    outline(g, pts, s);
    g.clip();
    // panel lines, with rivets when close
    g.strokeStyle = 'rgba(6,10,26,0.42)';
    g.lineWidth = s * 0.009;
    for (const py of [-0.46, -0.18, 0.1, 0.36, 0.58]) {
      g.beginPath();
      g.moveTo(-s, py * s + s * 0.09);
      g.lineTo(0, py * s);
      g.lineTo(s, py * s + s * 0.09);
      g.stroke();
      if (fine) {
        g.fillStyle = 'rgba(6,10,26,0.35)';
        for (let i = -6; i <= 6; i++) g.fillRect(i * s * 0.05 - s * 0.004, py * s + Math.abs(i) * s * 0.0075 + s * 0.015, s * 0.008, s * 0.008);
      }
    }
    g.beginPath();
    g.moveTo(0, -s);
    g.lineTo(0, s);
    g.stroke();
    // radiator fins on the wings
    g.strokeStyle = shade(hull, -0.55, 0.85);
    g.lineWidth = s * 0.012;
    for (const side of [-1, 1]) {
      for (let i = 0; i < 6; i++) {
        const wy = 0.3 + i * 0.055;
        g.beginPath();
        g.moveTo(side * s * 0.27, wy * s);
        g.lineTo(side * s * (0.36 + i * 0.035), (wy + 0.07) * s);
        g.stroke();
      }
    }
    // scorch from a module knocked offline
    if (damaged) {
      const burn = g.createRadialGradient(s * 0.12, s * 0.2, 0, s * 0.12, s * 0.2, s * 0.32);
      burn.addColorStop(0, 'rgba(10,6,4,0.9)');
      burn.addColorStop(0.5, 'rgba(40,20,10,0.55)');
      burn.addColorStop(1, 'rgba(40,20,10,0)');
      g.fillStyle = burn;
      g.fillRect(-s, -s, s * 2, s * 2);
    }
    g.restore();
    if (damaged) {
      g.globalCompositeOperation = 'lighter';
      for (let i = 0; i < 6; i++) {
        const f = (t * 1.7 + i * 0.37) % 1;
        g.fillStyle = `rgba(255,170,80,${1 - f})`;
        g.fillRect(s * (0.12 + Math.sin(i * 5.1) * 0.12 * f), s * (0.2 - f * 0.3), s * 0.02, s * 0.02);
      }
      g.globalCompositeOperation = 'source-over';
    }
    // cockpit canopy
    const glass = g.createLinearGradient(-s * 0.06, -s * 0.78, s * 0.06, -s * 0.5);
    glass.addColorStop(0, '#0a1430');
    glass.addColorStop(0.55, '#2b5a8f');
    glass.addColorStop(1, '#8fd0ff');
    g.fillStyle = glass;
    g.beginPath();
    g.ellipse(0, -s * 0.62, s * 0.055, s * 0.16, 0, 0, 7);
    g.fill();
    g.fillStyle = 'rgba(255,255,255,0.55)';
    g.beginPath();
    g.ellipse(-s * 0.018 + lx * s * 0.015, -s * 0.68, s * 0.012, s * 0.05, 0, 0, 7);
    g.fill();
    // lit windows down the spine
    g.fillStyle = shade(hull, -0.75);
    g.beginPath();
    g.roundRect(-s * 0.05, -s * 0.4, s * 0.1, s * 0.86, s * 0.03);
    g.fill();
    for (let i = 0; i < 7; i++) {
      const on = Math.sin(t * 0.7 + i * 2.1) > -0.6;
      g.fillStyle = on ? `rgba(255,214,140,${0.6 + 0.3 * Math.sin(t * 2 + i * 1.4)})` : 'rgba(80,70,60,0.6)';
      g.fillRect(-s * 0.022, s * (-0.36 + i * 0.11), s * 0.044, s * 0.045);
    }
    // antenna mast with a blinking tip
    g.strokeStyle = shade(hull, 0.3);
    g.lineWidth = s * 0.012;
    g.beginPath();
    g.moveTo(s * 0.1, -s * 0.12);
    g.lineTo(s * 0.2, -s * 0.34);
    g.stroke();
    g.fillStyle = Math.sin(t * 3.1) > 0.7 ? '#ffe2a0' : 'rgba(255,226,160,0.25)';
    g.beginPath();
    g.arc(s * 0.2, -s * 0.34, s * 0.016, 0, 7);
    g.fill();
    // running lights at the wing tips
    for (const [side, color] of [[-1, '#ff6b57'], [1, '#6ff0c0']]) {
      const [wx, wy] = pts[5];
      g.fillStyle = color;
      g.shadowColor = color;
      g.shadowBlur = s * 0.14;
      g.globalAlpha = Math.sin(t * 2.4) > 0.2 ? 1 : 0.35;
      g.beginPath();
      g.arc(side * wx * s, wy * s, s * 0.022, 0, 7);
      g.fill();
    }
    g.globalAlpha = 1;
    g.shadowBlur = 0;
  } else {
    g.fillStyle = '#ffd98c';
    g.beginPath();
    g.ellipse(0, -s * 0.6, s * 0.05, s * 0.14, 0, 0, 7);
    g.fill();
  }

  // sensor dish
  if (shipClass === 'scanner' || has('long-eyes')) {
    g.strokeStyle = shade(hull, 0.45);
    g.lineWidth = Math.max(0.7, s * 0.024);
    g.beginPath();
    g.arc(0, -s * 0.22, s * 0.2, Math.PI * 1.12, Math.PI * 1.88);
    g.stroke();
    if (detail) {
      g.lineWidth = s * 0.01;
      g.beginPath();
      g.moveTo(0, -s * 0.22);
      g.lineTo(0, -s * 0.42);
      g.stroke();
    }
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
