// How hard the scene works. Three levels, picked by the player or found by
// watching how long frames take. The level that worked is remembered with the
// size of window it was found for, so the next visit starts there.

export const LEVELS = ['low', 'medium', 'high'];

// gl: most pixels the WebGL canvas may have. dpr: sharpest the chart lines get
// (never below one, or text blurs). extras: dust, bloom and other soft light.
const SPEC = {
  high: { gl: 7e6, glDpr: 1.6, dpr: 2, extras: true, nebula: 4 },
  medium: { gl: 2.4e6, glDpr: 1.25, dpr: 1.5, extras: true, nebula: 5 },
  low: { gl: 1e6, glDpr: 1, dpr: 1, extras: false, nebula: 6 },
};
const RETRY_AFTER = 7 * 24 * 3600 * 1000; // a level found once is tried a step higher a week later
const WARM_UP = 1.2; // seconds ignored after the scene appears or comes back
const WINDOW = 50; // frames per verdict
const SLOW = 0.0215; // a typical frame longer than this misses 60 a second often enough to notice

const median = (list) => [...list].sort((a, b) => a - b)[list.length >> 1];

/** `settings()` returns global.graphics; `save()` stores it. */
export function createQuality(settings, save) {
  let level = null; // what Auto has settled on
  let foundFor = 0;
  let warm = 0;
  let strikes = 0;
  let frames = [];
  let fps = 0;
  let from = null; // { level, typical } when Auto began stepping down
  let held = false; // the frame rate is limited by something other than the scene

  const auto = () => settings().mode === 'auto';
  let wasAuto = auto();

  /**
   * Low power mode on a phone holds every page to 30 frames a second. That looks
   * like a scene too heavy to draw, except that drawing less changes nothing.
   */
  const limited = (typical) => from && typical > 0.031 && typical < 0.036 && Math.abs(typical - from.typical) < 0.002;

  function start(area) {
    from = null;
    held = false;
    const s = settings();
    const same = s.area && Math.abs(s.area - area) / area < 0.25;
    foundFor = area;
    if (same && LEVELS.includes(s.level)) {
      const i = LEVELS.indexOf(s.level);
      level = Date.now() - (s.at || 0) > RETRY_AFTER ? LEVELS[Math.min(2, i + 1)] : s.level;
    } else level = 'high';
  }
  function remember() {
    Object.assign(settings(), { level, area: foundFor, at: Date.now() });
    save();
  }

  return {
    get level() { return auto() ? level || 'high' : settings().mode; },
    get spec() { return SPEC[this.level] || SPEC.high; },
    get fps() { return fps; },
    get capped() { return !!settings().cap; },
    /** Forget the last few frames: the scene was paused, resized or just appeared. */
    rest() { warm = 0; frames = []; strikes = 0; },
    /** Feeds one frame's length in seconds. Drops a level after two slow windows in a row. */
    frame(seconds, area) {
      if (!foundFor || Math.abs(area - foundFor) / foundFor > 0.25) { start(area); this.rest(); }
      if (seconds > 0.4) { this.rest(); return; } // the tab was away
      if (auto() !== wasAuto) { wasAuto = auto(); if (wasAuto) start(area); this.rest(); }
      warm += seconds;
      if (warm < WARM_UP) return;
      frames.push(seconds);
      if (frames.length < WINDOW) return;
      const typical = median(frames);
      fps = Math.round(1 / typical);
      frames = [];
      if (!auto()) return;
      if (held) { if (typical < 0.028) held = false; else return; }
      strikes = typical > SLOW ? strikes + 1 : 0;
      if (strikes < 2) return;
      const i = LEVELS.indexOf(level);
      if (i > 0) {
        if (!from) from = { level, typical };
        level = LEVELS[i - 1];
        remember();
      } else if (limited(typical)) {
        // Low was no faster than where it started, so the scene was never the reason.
        level = from.level;
        from = null;
        held = true;
        remember();
      }
      this.rest();
    },
  };
}

/** Pixel ratios for a window of w by h: { gl, chart }. */
export function ratios(spec, w, h, device = 1) {
  const chart = Math.max(1, Math.min(spec.dpr, device));
  const gl = Math.min(spec.glDpr, device, Math.sqrt(spec.gl / (w * h)));
  return { gl, chart: Math.min(chart, Math.max(1, device)) };
}
