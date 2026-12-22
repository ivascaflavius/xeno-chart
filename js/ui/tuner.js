import { el } from './components/dom.js';
import { button, dialog, para, liveCanvas, amounts } from './components/kit.js';
import { rngFor } from '../procgen/prng.js';
import {
  SCAN_GOOD_MATCH, SCAN_CLEAN_MATCH, AUTO_TUNE_EXTRA_CHARGE, CLEAN_SCAN_HYDROGEN,
} from '../data/constants.js';
import { hasUpgrade } from '../systems/upgrades.js';
import { getAmount } from '../systems/resources.js';
import { helpButton } from './help.js';

/** 0..1 for a point on the pad. Pitch (x) matters a little more than phase (y). */
export const matchOf = (a, b) => Math.max(0, 1 - Math.hypot((a.x - b.x) * 2.3, (a.y - b.y) * 1.9));

const wave = (s, u) => {
  const x = u * (2.4 + s.x * 6) * 6.283 + s.y * 6.283;
  return Math.sin(x) * 0.8 + Math.sin(x * 2 + 0.6) * 0.3;
};

/**
 * The close scan. Drag one point around a pad: left and right is pitch, up
 * and down is phase. The static clears and the pad glows as you close in.
 * Lift your finger on a clean lock and it locks by itself.
 */
export function openTuner(gs, onScan) {
  const { save } = gs;
  const sys = gs.currentSystem();
  const rng = rngFor(gs.baseSeedInt, sys.id, 'signal', save.scanQuality[sys.id] || 'first');
  const target = { x: 0.12 + rng.float() * 0.76, y: 0.12 + rng.float() * 0.76 };
  const mine = { x: target.x > 0.5 ? 0.12 : 0.88, y: target.y > 0.5 ? 0.15 : 0.85 };
  const autoCost = gs.scanCost(true);
  const canAuto = getAmount(save, 'charge') >= autoCost;
  const sure = hasUpgrade(save, 'true-pitch');

  dialog((close) => {
    let done = false;
    const finish = (opts) => { if (done) return; done = true; close(); onScan(opts); };
    const word = el('strong', { text: 'Static' });
    const meaning = el('span', {});
    const status = el('p', { className: 'lock', 'aria-live': 'polite' }, [word, meaning]);
    let lastBand = 0;
    const refresh = () => {
      const m = matchOf(mine, target);
      let band = 0;
      let text = ['Static', 'Drag the point. The closer you get, the more the static clears.', 'rough'];
      if (m >= SCAN_CLEAN_MATCH) { band = 3; text = ['Clean', `Life, wormholes, richer deposits, sharper bearings, and ${CLEAN_SCAN_HYDROGEN} hydrogen. Lift to lock.`, 'clean']; } else if (m >= SCAN_GOOD_MATCH) { band = 2; text = ['Good', 'Shows life and wormholes, and sharpens bearings a little.', 'good']; } else if (m > 0.4) { band = 1; text = ['Rough', 'Only planets and deposits. Life stays hidden.', 'rough']; }
      [word.textContent, meaning.textContent] = text;
      status.className = `lock ${text[2]}`;
      if (band > lastBand && navigator.vibrate && gs.global.haptics?.enabled) navigator.vibrate(band === 3 ? [12, 40, 12] : 8);
      lastBand = band;
    };

    const scope = liveCanvas('scope', (g, w, h, t) => {
      const m = matchOf(mine, target);
      const mid = h / 2;
      const amp = h * 0.33;
      g.strokeStyle = 'rgba(227,179,91,.14)';
      g.lineWidth = 1;
      for (let i = 1; i < 10; i++) { g.beginPath(); g.moveTo((i / 10) * w, 0); g.lineTo((i / 10) * w, h); g.stroke(); }
      const line = (s, color, width, noise) => {
        g.strokeStyle = color;
        g.lineWidth = width;
        g.beginPath();
        for (let x = 0; x <= w; x += 2) {
          const n = noise ? (Math.sin(x * 12.9 + Math.floor(t * 20) * 7.1) + Math.sin(x * 4.7 - Math.floor(t * 20) * 3.3)) * noise : 0;
          g[x ? 'lineTo' : 'moveTo'](x, mid - (wave(s, x / w) + n) * amp);
        }
        g.stroke();
      };
      line(target, 'rgba(240,233,214,.7)', 1.5, (1 - m) * 0.45);
      const clean = m >= SCAN_CLEAN_MATCH;
      g.shadowBlur = 8 + m * 14;
      g.shadowColor = clean ? '#6ff0c0' : '#e3b35b';
      line(mine, clean ? '#6ff0c0' : '#e3b35b', 2.4, 0);
      g.shadowBlur = 0;
    });

    // The pad. Only the glow under your finger hints where the signal is.
    const pad = liveCanvas('pad', (g, w, h, t) => {
      const m = matchOf(mine, target);
      g.strokeStyle = 'rgba(227,179,91,.18)';
      g.lineWidth = 1;
      for (let i = 1; i < 6; i++) {
        g.beginPath(); g.moveTo((i / 6) * w, 0); g.lineTo((i / 6) * w, h); g.stroke();
        g.beginPath(); g.moveTo(0, (i / 6) * h); g.lineTo(w, (i / 6) * h); g.stroke();
      }
      const x = mine.x * w;
      const y = mine.y * h;
      const clean = m >= SCAN_CLEAN_MATCH;
      const color = clean ? '111,240,192' : m >= SCAN_GOOD_MATCH ? '227,179,91' : '143,152,189';
      const R = 18 + m * 70;
      const gr = g.createRadialGradient(x, y, 0, x, y, R);
      gr.addColorStop(0, `rgba(${color},${0.15 + m * 0.5})`);
      gr.addColorStop(1, `rgba(${color},0)`);
      g.fillStyle = gr;
      g.fillRect(x - R, y - R, R * 2, R * 2);
      for (let i = 0; i < 2; i++) {
        const f = (t * (0.6 + m) + i / 2) % 1;
        g.strokeStyle = `rgba(${color},${(1 - f) * (0.25 + m * 0.6)})`;
        g.beginPath(); g.arc(x, y, 10 + f * 30, 0, 7); g.stroke();
      }
      g.fillStyle = clean ? '#6ff0c0' : '#f0e9d6';
      g.beginPath(); g.arc(x, y, 9, 0, 7); g.fill();
      g.strokeStyle = '#060a1a';
      g.lineWidth = 2;
      g.stroke();
    });
    pad.setAttribute('role', 'slider');
    pad.setAttribute('aria-label', 'Signal tuning pad. Arrow keys move the point.');
    pad.tabIndex = 0;
    const moveTo = (e) => {
      const r = pad.getBoundingClientRect();
      mine.x = Math.max(0, Math.min(1, (e.clientX - r.left) / r.width));
      mine.y = Math.max(0, Math.min(1, (e.clientY - r.top) / r.height));
      refresh();
    };
    let dragging = false;
    pad.addEventListener('pointerdown', (e) => { dragging = true; try { pad.setPointerCapture(e.pointerId); } catch { /* fine */ } moveTo(e); });
    pad.addEventListener('pointermove', (e) => { if (dragging) moveTo(e); });
    pad.addEventListener('pointerup', () => {
      dragging = false;
      if (matchOf(mine, target) >= SCAN_CLEAN_MATCH) setTimeout(() => finish({ match: matchOf(mine, target) }), 260);
    });
    pad.addEventListener('pointercancel', () => { dragging = false; });
    pad.addEventListener('keydown', (e) => {
      const step = e.shiftKey ? 0.01 : 0.04;
      const d = { ArrowLeft: [-step, 0], ArrowRight: [step, 0], ArrowUp: [0, -step], ArrowDown: [0, step] }[e.key];
      if (!d) return;
      e.preventDefault();
      mine.x = Math.max(0, Math.min(1, mine.x + d[0]));
      mine.y = Math.max(0, Math.min(1, mine.y + d[1]));
      refresh();
    });
    refresh();
    return [
      el('div', { className: 'title-row' }, [el('h2', { text: `Tune to ${sys.name}` }), helpButton('scan')]),
      scope,
      el('div', { className: 'pad-wrap' }, [el('span', { className: 'axis y', text: 'Phase' }), pad, el('span', { className: 'axis x', text: 'Pitch' })]),
      status,
      el('div', { className: 'actions' }, [
        button('Auto-tune', () => finish({ auto: true }), {
          disabled: !canAuto, title: sure ? 'Lands a clean signal' : 'Always lands a good signal, never clean, and bearings stay wide', note: [amounts({ charge: -autoCost }), ` ${sure ? 'clean' : 'good'}`],
        }),
        button('Lock signal', () => finish({ match: matchOf(mine, target) }), { kind: 'primary' }),
      ]),
      para(`Auto-tune costs ${AUTO_TUNE_EXTRA_CHARGE} extra charge and never sharpens bearings.`, 'fine'),
    ];
  }, { className: 'tuner' });
}
