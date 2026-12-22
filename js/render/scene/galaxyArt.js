// The whole spiral seen from outside, painted a little at a time after launch.
// Part of stage.js. `st` is what all the parts share: see createStage().
import { GRID_SPACING_LY as GRID_LY } from '../../data/constants.js';
import { armness, coreFactor, galaxyShape, isSpiral } from '../../procgen/shape.js';
import { getSystemPosition, hasSystemAt } from '../../procgen/galaxy.js';
import { smooth } from './common.js';

export function addGalaxyArt(st) {
  const { gs, toPx, g } = st;

  // Both pictures of the spiral come from the density field that places the
  // stars. That is too much work for one frame, so they are painted a few rows
  // at a time after launch, and fade in if someone zooms out before they are done.
  const pictures = { seed: null, glow: null, stars: null, job: null };

  /** The arms with no stars or grain in them, soft enough to stretch across the whole screen. */
  function* paintGlow(seed) {
    const { R } = galaxyShape(seed);
    const N = 256;
    const ext = R * 1.18;
    const c = document.createElement('canvas');
    c.width = N;
    c.height = N;
    const q = c.getContext('2d');
    const img = q.createImageData(N, N);
    for (let j = 0; j < N; j++) {
      for (let i = 0; i < N; i++) {
        const gx = ((i + 0.5) / N * 2 - 1) * ext;
        const gy = ((j + 0.5) / N * 2 - 1) * ext;
        const disc = Math.max(0, 1 - Math.hypot(gx, gy) / (R * 1.08));
        const core = coreFactor(gx, gy);
        const b = Math.min(1, armness(seed, gx, gy) * (0.35 + 0.65 * disc) + core);
        const k = (j * N + i) * 4;
        img.data[k] = 120 + 135 * core;
        img.data[k + 1] = 138 + 70 * core;
        img.data[k + 2] = 235 - 60 * core;
        img.data[k + 3] = 255 * b;
      }
      yield;
    }
    q.putImageData(img, 0, 0);
    pictures.glow = { canvas: c, extLy: ext * GRID_LY, since: st.clock };
  }

  /** The spiral seen from outside, with every real system as a point. */
  function* paintStars(seed) {
    const { R } = galaxyShape(seed);
    const N = 420;
    const ext = R * 1.18;
    const c = document.createElement('canvas');
    c.width = N;
    c.height = N;
    const q = c.getContext('2d');
    const img = q.createImageData(N, N);
    const hash = (x, y) => { const v = Math.sin(x * 127.1 + y * 311.7 + seed % 97) * 43758.5453; return v - Math.floor(v); };
    for (let j = 0; j < N; j++) {
      for (let i = 0; i < N; i++) {
        const gx = ((i + 0.5) / N * 2 - 1) * ext;
        const gy = ((j + 0.5) / N * 2 - 1) * ext;
        const r = Math.hypot(gx, gy);
        const arm = armness(seed, gx, gy);
        // dust lane along the inner edge of each arm
        const lane = armness(seed, gx * 1.04 + gy * 0.06, gy * 1.04 - gx * 0.06);
        const core = coreFactor(gx, gy);
        const disc = Math.max(0, 1 - r / (R * 1.08));
        const grain = 0.75 + 0.5 * hash(i >> 1, j >> 1);
        const core2 = Math.exp(-((r / 5) ** 2));
        let b = (0.06 * disc + 0.85 * arm * disc * grain) * (1 - 0.55 * Math.max(0, lane - arm)) + 0.45 * core + 0.7 * core2;
        b = Math.min(1.4, b);
        const warm = Math.min(1, core * 1.4 + 0.15);
        const k = (j * N + i) * 4;
        const pink = arm > 0.6 && hash(i >> 2, j >> 2) > 0.93 ? 0.6 : 0;
        img.data[k] = Math.min(255, 255 * b * (0.62 + 0.38 * warm + pink));
        img.data[k + 1] = Math.min(255, 255 * b * (0.66 + 0.2 * warm));
        img.data[k + 2] = Math.min(255, 255 * b * (0.95 - 0.35 * warm + pink * 0.4));
        img.data[k + 3] = Math.min(255, 255 * Math.min(1, b * 1.3));
      }
      yield;
    }
    q.putImageData(img, 0, 0);
    // every real system as a point
    const px = (v) => ((v / ext + 1) / 2) * N;
    q.fillStyle = 'rgba(255,248,235,0.55)';
    const lim = Math.ceil(R * 1.1);
    for (let gx = -lim; gx <= lim; gx++) {
      for (let gy = -lim; gy <= lim; gy++) {
        if (gx * gx + gy * gy > lim * lim || !hasSystemAt(seed, gx, gy)) continue;
        const pos = getSystemPosition(seed, gx, gy);
        q.fillRect(px(pos.x / GRID_LY) - 0.5, px(pos.y / GRID_LY) - 0.5, 1, 1);
      }
      yield;
    }
    pictures.stars = { canvas: c, extLy: ext * GRID_LY, since: st.clock };
  }

  function* paintBoth(seed) {
    yield* paintGlow(seed);
    yield* paintStars(seed);
  }

  /** A few milliseconds of painting per frame until both are done. */
  function paintPictures() {
    const seed = gs.baseSeedInt;
    if (!isSpiral(seed)) return;
    if (pictures.seed !== seed) Object.assign(pictures, { seed, glow: null, stars: null, job: paintBoth(seed) });
    if (!pictures.job || st.warp) return;
    const until = performance.now() + 3;
    while (performance.now() < until) if (pictures.job.next().done) { pictures.job = null; return; }
  }

  function drawWholeGalaxy(alpha, glow = false) {
    const pic = glow ? pictures.glow : pictures.stars;
    if (!pic || alpha <= 0.01 || pictures.seed !== gs.baseSeedInt) return;
    const { canvas: img, extLy, since } = pic;
    const a = toPx({ x: -extLy, y: -extLy });
    const size = extLy * 2 * st.cam.s;
    g.save();
    g.globalAlpha = alpha * 0.85 * smooth(0, 0.6, st.clock - since);
    g.globalCompositeOperation = 'lighter';
    g.drawImage(img, a.x, a.y, size, size);
    g.restore();
  }

  Object.assign(st, { paintPictures, drawWholeGalaxy });
}
