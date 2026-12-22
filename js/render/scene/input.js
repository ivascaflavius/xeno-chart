// Fingers and mouse on the scene: tap, pan, pinch and wheel.
// Part of stage.js. `st` is what all the parts share: see createStage().
import { GALAXY_MAX, clamp, galaxyMin } from './common.js';

export function addInput(st) {
  const { gs, canvas, centre, toPx, handlers } = st;
  const pointers = new Map();
  let moved = 0;
  let pinch = null;
  const canSteer = () => st.scene === 'flight' && !st.warp && !st.surveyFx && gs.screen === 'FLIGHT';

  function hitAt(x, y) {
    let best = null;
    for (const h of st.hits) {
      const d = Math.hypot(h.x - x, h.y - y);
      if (d <= h.r && (!best || d < best.d)) best = { ...h, d };
    }
    return best;
  }

  function pointOf(e) {
    const r = canvas.getBoundingClientRect();
    return { x: e.clientX - r.left, y: e.clientY - r.top };
  }

  function zoomBy(factor, at) {
    if (st.mode === 'galaxy') {
      const c = centre();
      const next = clamp(st.cam.s * factor, galaxyMin(gs.baseSeedInt), GALAXY_MAX);
      const pos = st.galaxyPos || { ...gs.currentSystem().pos };
      // keep the point under the cursor still
      const wx = pos.x + (at.x - c.x) / st.cam.s;
      const wy = pos.y + (at.y - c.y) / st.cam.s;
      st.galaxyPos = { x: wx - (at.x - c.x) / next, y: wy - (at.y - c.y) / next };
      st.galaxyScale = next;
      if (factor > 1 && next >= GALAXY_MAX) {
        const h = toPx(gs.currentSystem().pos);
        if (Math.hypot(h.x - c.x, h.y - c.y) < Math.min(st.W, st.H) * 0.42) handlers.onDive('system');
      }
      return;
    }
    st.userZoom = clamp(st.userZoom * factor, 0.6, 2.2);
    if (factor < 1 && st.userZoom < 0.72) handlers.onDive(st.mode === 'planet' ? 'system' : 'galaxy');
  }
  canvas.addEventListener('pointerdown', (e) => {
    if (!canSteer()) return;
    try { canvas.setPointerCapture(e.pointerId); } catch { /* panning just stops at the edge */ }
    if (pointers.size === 0) moved = 0;
    pointers.set(e.pointerId, pointOf(e));
    if (pointers.size > 1) { moved = 99; pinch = null; }
  });
  canvas.addEventListener('pointermove', (e) => {
    const p = pointOf(e);
    if (!pointers.has(e.pointerId)) {
      if (e.pointerType === 'mouse' && canSteer()) {
        st.hover = hitAt(p.x, p.y);
        canvas.style.cursor = st.hover ? 'pointer' : 'grab';
      }
      return;
    }
    const prev = pointers.get(e.pointerId);
    pointers.set(e.pointerId, p);
    if (!canSteer() || st.move) return;
    if (pointers.size >= 2) {
      const [a, b] = [...pointers.values()];
      const d = Math.hypot(a.x - b.x, a.y - b.y);
      if (pinch) zoomBy(d / pinch, { x: (a.x + b.x) / 2, y: (a.y + b.y) / 2 });
      pinch = d;
      return;
    }
    moved += Math.hypot(p.x - prev.x, p.y - prev.y);
    if (st.mode === 'galaxy' && moved > 6) {
      const pos = st.galaxyPos || { ...gs.currentSystem().pos };
      st.galaxyPos = { x: pos.x - (p.x - prev.x) / st.cam.s, y: pos.y - (p.y - prev.y) / st.cam.s };
    }
  });
  const release = (e, tap) => {
    if (!pointers.has(e.pointerId)) return;
    const only = pointers.size === 1;
    pointers.delete(e.pointerId);
    pinch = null;
    if (tap && only && moved <= 8 && canSteer()) {
      const p = pointOf(e);
      handlers.onTap(hitAt(p.x, p.y));
    }
  };
  canvas.addEventListener('pointerup', (e) => release(e, true));
  canvas.addEventListener('pointercancel', (e) => release(e, false));
  canvas.addEventListener('wheel', (e) => {
    e.preventDefault();
    if (!canSteer() || st.move) return;
    zoomBy(Math.exp(-clamp(e.deltaY, -120, 120) * 0.0022), pointOf(e));
  }, { passive: false });

  Object.assign(st, { canSteer, zoomBy });
}
