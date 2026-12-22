// Numbers, colours and small sums that every part of the scene uses.
import { hexToRgb, starRadius } from '../looks.js';
import { isSpiral } from '../../procgen/shape.js';

export const SU = 0.004; // light-years per system unit: a sun-like star is about 2.3 units wide
export const galaxyMin = (seed) => (isSpiral(seed) ? 0.42 : 1.6);
export const GALAXY_MAX = 64;
export const FONT = '"Albert Sans", system-ui, sans-serif';
export const DISPLAY = 'Forum, Georgia, serif';

// What each kind of star is called as you arrive, for the ones worth announcing.
export const ARRIVAL_NAMES = {
  BH: 'Black hole', NS: 'Pulsar', MAG: 'Magnetar', SNR: 'Supernova remnant', BIN: 'Two suns', RG: 'Red giant', BG: 'Blue giant', O: 'Blue giant', WD: 'White dwarf', ROGUE: 'Rogue planet',
};
export const INK = '#060a1a';
export const VELLUM = '#f0e9d6';
export const BRASS = '#e3b35b';
export const BIO = '#6ff0c0';
export const CORAL = '#ff6b57';

export const clamp = (v, lo, hi) => Math.max(lo, Math.min(hi, v));
export const lerp = (a, b, t) => a + (b - a) * t;
export const ease = (t) => (t < 0.5 ? 4 * t * t * t : 1 - ((-2 * t + 2) ** 3) / 2);
export const smooth = (a, b, x) => { const t = clamp((x - a) / (b - a), 0, 1); return t * t * (3 - 2 * t); };

export const reducedMotion = () => window.matchMedia('(prefers-reduced-motion: reduce)').matches;

/** Orbit radius of planet `index`, in system units, clear of the star. */
// A binary pair swings wide of its own stars, so its planets start further out.
export const orbitRadius = (sys, index) => starRadius(sys.star) * (sys.star.class === 'BIN' ? 4.2 : 1.7) + 3.6 + index * 4.3;
export const orbitAngle = (sys, index, t) => {
  const phase = ((sys.gx * 73 + sys.gy * 151 + index * 97) % 360) * (Math.PI / 180);
  return phase + t * (0.05 / (1 + index * 0.55));
};
export const systemExtent = (sys) => (sys.planets.length ? orbitRadius(sys, sys.planets.length - 1) + 2.4 : starRadius(sys.star) * 3.2);

/** A hex colour with an alpha. */
export const rgba = (hex, al) => {
  const [r, gg, b] = hexToRgb(hex).map((v) => Math.round(v * 255));
  return `rgba(${r},${gg},${b},${al})`;
};
