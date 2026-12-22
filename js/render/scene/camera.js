// Where the camera is: galaxy, system or planet, and every flight between them.
// Part of stage.js. `st` is what all the parts share: see createStage().
import { planetLook, planetRadius } from '../looks.js';
import { ARRIVAL_NAMES, SU, clamp, ease, lerp, orbitAngle, orbitRadius, reducedMotion, smooth, systemExtent } from './common.js';

export function addCamera(st) {
  const { gs } = st;
  const freeW = () => Math.max(80, st.W - st.insets.l - st.insets.r);
  const freeH = () => Math.max(80, st.H - st.insets.t - st.insets.b);
  const centre = () => ({ x: st.insets.l + freeW() / 2, y: st.insets.t + freeH() / 2 });
  const tilt = () => clamp(freeH() / freeW() * 0.72, 0.34, 0.86);

  function toPx(pos) {
    const c = centre();
    return { x: c.x + (pos.x - st.cam.x) * st.cam.s, y: c.y + (pos.y - st.cam.y) * st.cam.s };
  }

  function planetPos(sys, planet) {
    const a = orbitAngle(sys, planet.index, st.clock);
    const r = orbitRadius(sys, planet.index) * SU;
    return { x: sys.pos.x + Math.cos(a) * r, y: sys.pos.y + Math.sin(a) * r * tilt(), a };
  }

  function targetFor(m) {
    const sys = gs.currentSystem();
    if (m === 'galaxy') return { ...(st.galaxyPos || sys.pos), s: st.galaxyScale };
    if (m === 'system') {
      const ext = systemExtent(sys) * SU;
      return { ...sys.pos, s: Math.min(freeW() * 0.47 / ext, freeH() * 0.47 / (ext * tilt())) * st.userZoom };
    }
    const planet = gs.selectedPlanet();
    if (!planet) return targetFor('system');
    const p = planetPos(sys, planet);
    const look = planetLook(planet, gs.baseSeedInt);
    const px = Math.min(freeW(), freeH()) * (look.uRing ? 0.235 : 0.31) * st.userZoom;
    return { x: p.x, y: p.y, s: px / (planetRadius(planet) * SU) };
  }

  /** Flies the camera. Interpolates scale in log space and keeps the point of interest on a straight screen path. */
  function fly(to, seconds) {
    if (st.mode !== to) st.userZoom = 1;
    st.mode = to;
    st.move = { from: { ...st.cam }, t: 0, d: reducedMotion() ? 0.01 : seconds };
  }

  function stepCamera(dt) {
    const target = targetFor(st.mode);
    if (!st.move) {
      const k = st.mode === 'galaxy' ? 1 : 1 - Math.exp(-dt * 9);
      st.cam = { x: st.mode === 'galaxy' ? target.x : target.x, y: target.y, s: Math.exp(lerp(Math.log(st.cam.s), Math.log(target.s), k)) };
      return;
    }
    st.move.t += dt;
    const e = ease(clamp(st.move.t / st.move.d, 0, 1));
    const { from } = st.move;
    const s = Math.exp(lerp(Math.log(from.s), Math.log(target.s), e));
    if (target.s >= from.s) {
      const k = (from.s * (1 - e)) / s;
      st.cam = { x: target.x + (from.x - target.x) * k, y: target.y + (from.y - target.y) * k, s };
    } else {
      const k = (target.s * e) / s;
      st.cam = { x: from.x + (target.x - from.x) * k, y: from.y + (target.y - from.y) * k, s };
    }
    if (st.move.t >= st.move.d) st.move = null;
  }

  function stepWarp(dt) {
    st.warp.t += dt;
    const { t, from, to } = st.warp;
    const quick = reducedMotion();
    const T1 = quick ? 0.05 : 0.75;
    const T2 = quick ? 0.35 : 2.35;
    if (!st.warp.cut) {
      const k = ease(clamp((t - T1) / (T2 - T1), 0, 1));
      const align = smooth(0, T1, t);
      st.cam = {
        x: lerp(lerp(st.warp.start.x, from.x, align), to.x, k),
        y: lerp(lerp(st.warp.start.y, from.y, align), to.y, k),
        s: Math.exp(lerp(Math.log(st.warp.start.s), Math.log(24), align)),
      };
      st.warp.power = quick ? 0 : smooth(T1 * 0.7, T1 + 0.5, t);
      st.warp.pan += st.warp.power * dt * 2600;
      if (t >= T2) {
        // The cut hides inside the flash: from here the new star swells into view.
        st.warp.cut = true;
        st.warp.flash = quick ? 0 : 1;
        st.galaxyPos = null;
        st.cam = { ...to, s: 90 };
        st.mode = 'system';
        st.userZoom = 1;
        st.move = { from: { ...st.cam }, t: 0, d: quick ? 0.01 : 1.9 };
        if (ARRIVAL_NAMES[st.warp.cls] && !quick) st.arrival = { k: 0, cls: st.warp.cls, name: st.warp.name };
        st.warp.onArrive?.();
      }
    } else {
      st.warp.power = Math.max(0, st.warp.power - dt * 3.2);
      st.warp.flash = Math.max(0, st.warp.flash - dt * 1.7);
      stepCamera(dt);
      if (!st.move && st.warp.flash <= 0) {
        const done = st.warp.onDone;
        st.warp = null;
        done?.();
      }
    }
  }

  Object.assign(st, { freeW, freeH, centre, tilt, toPx, planetPos, targetFor, fly, stepCamera, stepWarp });
}
