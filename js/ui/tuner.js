import { el } from './components/dom.js';
import { button, dialog, para, liveCanvas, amounts } from './components/kit.js';
import { rngFor } from '../procgen/prng.js';
import {
  SCAN_GOOD_MATCH, SCAN_CLEAN_MATCH, AUTO_TUNE_EXTRA_CHARGE, CLEAN_SCAN_HYDROGEN,
} from '../data/constants.js';
import { hasUpgrade } from '../systems/upgrades.js';
import { getAmount } from '../systems/resources.js';
import { playTick } from '../audio/audioManager.js';
import { vibrateTick, vibrateLock } from '../audio/hapticsManager.js';
import { matchOf, warmthOf, bandOf } from '../systems/tuning.js';
import { helpButton } from './help.js';

const FINE_ZOOM = 3; // how far the pad closes in once the signal is good
const FINE_LEAVE = 0.55; // and the match below which it opens up again
const TREND = 0.012; // how much warmer or colder counts as a direction

const HEAT = [[0, [96, 140, 255]], [0.45, [120, 190, 255]], [0.7, [240, 214, 150]], [0.9, [255, 150, 70]], [1, [255, 110, 60]]];
function heat(w) {
  const i = Math.max(1, HEAT.findIndex(([at]) => at >= w));
  const [a, from] = HEAT[i - 1];
  const [b, to] = HEAT[i];
  const f = Math.min(1, Math.max(0, (w - a) / (b - a)));
  return from.map((v, k) => Math.round(v + (to[k] - v) * f)).join(',');
}
const MINT = '111,240,192';
const PLACE = [[0.35, 'Freezing'], [0.55, 'Cold'], [0.7, 'Cool'], [0.8, 'Warm'], [0.9, 'Hot'], [2, 'Very hot']];
const placeOf = (w) => PLACE.find(([below]) => w < below)[1];

const wave = (s, u) => {
  const x = u * (2.4 + s.x * 6) * 6.283 + s.y * 6.283;
  return Math.sin(x) * 0.8 + Math.sin(x * 2 + 0.6) * 0.3;
};
const clamp = (v, lo = 0, hi = 1) => Math.max(lo, Math.min(hi, v));

const BANDS = [
  { key: 'rough', word: 'Static', text: 'Drag the point and follow the heat. The static clears as you close in.' },
  { key: 'rough', word: 'Rough', text: 'Only planets and deposits. Life stays hidden.' },
  { key: 'good', word: 'Good', text: 'Shows life and wormholes. The pad has closed in: keep going for Clean.' },
  { key: 'clean', word: 'Clean', text: `Life, richer deposits, sharper bearings, ${CLEAN_SCAN_HYDROGEN} hydrogen. Lift to lock.` },
];

/**
 * The close scan. Drag one point around a pad: left and right is pitch, up
 * and down is phase. Colour, sound and touch say warmer or colder all the way
 * across. On a good signal the pad closes in and the point moves more slowly,
 * so a fingertip can land on something smaller than itself. Lift on a clean
 * signal and it locks by itself.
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
    let band = 0;
    let fine = false;
    let zoom = 1; // eases toward 1 or FINE_ZOOM
    const spot = { ...mine }; // where the point sits on the pad, 0..1. Zoomed in, that is not where it is in the signal
    let dragging = false;
    let moved = false;
    let mark = warmthOf(mine, target); // warmth when the trend last changed
    let nextTick = 0;

    const gauge = el('i');
    const place = el('b', { text: placeOf(mark) });
    const trend = el('span', { className: 'trend' });
    const heatRow = el('div', { className: 'heat' }, [place, el('span', { className: 'heat-bar' }, [gauge]), trend]);
    // All four answers take up the same space, one on top of the other. The
    // panel must never change height mid-drag: that would move the pad away
    // from under the finger, and the signal with it.
    const answers = BANDS.map((b) => el('p', { className: `lock ${b.key}` }, [el('strong', { text: b.word }), el('span', { text: b.text })]));
    const said = el('p', { className: 'sr', 'aria-live': 'polite' });
    const status = el('div', { className: 'locks' }, answers);
    const showBand = () => {
      answers.forEach((a, i) => { a.classList.toggle('on', i === band); a.setAttribute('aria-hidden', String(i !== band)); });
      said.textContent = `${BANDS[band].word}. ${BANDS[band].text}`;
    };
    // What the band says is what you get, slack included.
    const result = () => {
      const m = matchOf(mine, target);
      return Math.max(m, [0, 0, SCAN_GOOD_MATCH, SCAN_CLEAN_MATCH][band]);
    };

    const refresh = () => {
      const m = matchOf(mine, target);
      const w = warmthOf(mine, target);
      const next = bandOf(m, band);
      if (next !== band) {
        if (next === 3) vibrateLock(); else if (next > band) vibrateTick(1);
        band = next;
        showBand();
      }
      fine = fine ? m > FINE_LEAVE : m >= SCAN_GOOD_MATCH;
      if (Math.abs(w - mark) > (fine ? TREND / 2 : TREND)) {
        trend.textContent = w > mark ? 'Warmer' : 'Colder';
        trend.className = `trend ${w > mark ? 'up' : 'down'}`;
        mark = w;
      }
      const color = band === 3 ? MINT : heat(w);
      heatRow.style.setProperty('--heat', `rgb(${color})`);
      gauge.style.transform = `scaleX(${Math.max(0.03, w)})`;
      place.textContent = band === 3 ? 'Locked on' : placeOf(w);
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
      const color = band === 3 ? '#6ff0c0' : '#e3b35b';
      line(mine, color.replace('#6ff0c0', 'rgba(111,240,192,.22)').replace('#e3b35b', 'rgba(227,179,91,.2)'), 7 + m * 3, 0);
      line(mine, color, 2.4, 0);
    });

    // The pad. Nothing on it shows where the signal is, only how warm you are.
    const pad = liveCanvas('pad', (g, w, h, t) => {
      const still = zoom === (fine ? FINE_ZOOM : 1);
      if (!still) {
        const to = fine ? FINE_ZOOM : 1;
        zoom += (to - zoom) * 0.14;
        if (Math.abs(to - zoom) < 0.01) zoom = to;
      }
      if (!fine) {
        // opening up again: the point slides back to its true place
        const f = zoom === 1 ? 1 : 0.2;
        spot.x += (mine.x - spot.x) * f;
        spot.y += (mine.y - spot.y) * f;
      }
      const warm = warmthOf(mine, target);
      const color = band === 3 ? MINT : heat(warm);
      g.fillStyle = `rgba(${color},${0.05 + warm * 0.13})`;
      g.fillRect(0, 0, w, h);
      const left = mine.x - spot.x / zoom;
      const top = mine.y - spot.y / zoom;
      const X = (u) => (u - left) * zoom * w;
      const Y = (v) => (v - top) * zoom * h;
      const rule = (n, al) => {
        g.strokeStyle = `rgba(${color},${al})`;
        g.lineWidth = 1;
        g.beginPath();
        for (let i = 0; i <= n; i++) {
          g.moveTo(X(i / n), Y(0)); g.lineTo(X(i / n), Y(1));
          g.moveTo(X(0), Y(i / n)); g.lineTo(X(1), Y(i / n));
        }
        g.stroke();
      };
      rule(6, 0.22);
      if (zoom > 1.05) rule(24, 0.1 * (zoom - 1));
      const x = spot.x * w;
      const y = spot.y * h;
      const R = 22 + warm * 80;
      const gr = g.createRadialGradient(x, y, 0, x, y, R);
      gr.addColorStop(0, `rgba(${color},${0.2 + warm * 0.4})`);
      gr.addColorStop(1, `rgba(${color},0)`);
      g.fillStyle = gr;
      g.fillRect(x - R, y - R, R * 2, R * 2);
      for (let i = 0; i < 2; i++) {
        const f = (t * (0.4 + warm * 1.3) + i / 2) % 1;
        g.strokeStyle = `rgba(${color},${(1 - f) * (0.2 + warm * 0.65)})`;
        g.beginPath(); g.arc(x, y, 10 + f * 34, 0, 7); g.stroke();
      }
      g.fillStyle = band === 3 ? '#6ff0c0' : '#f0e9d6';
      g.beginPath(); g.arc(x, y, 9, 0, 7); g.fill();
      g.strokeStyle = '#060a1a';
      g.lineWidth = 2;
      g.stroke();
      if (zoom > 1.5) {
        g.font = '600 12px "Albert Sans", system-ui, sans-serif';
        g.textAlign = 'right';
        g.fillStyle = `rgba(${color},.9)`;
        g.fillText('Fine tuning', w - 8, 17);
      }
      // Ticks come faster the warmer it gets, and stop once it is clean.
      if (dragging && band < 3 && t >= nextTick) {
        nextTick = t + 0.62 - 0.52 * warm ** 1.5;
        vibrateTick(warm * 0.6);
        playTick(warm);
      }
    });
    pad.setAttribute('role', 'slider');
    pad.setAttribute('aria-label', 'Signal tuning pad. Arrow keys move the point.');
    pad.setAttribute('aria-valuemin', '0');
    pad.setAttribute('aria-valuemax', '100');
    pad.tabIndex = 0;

    /** Moves by a share of the pad. Zoomed in, the same drag covers less of the signal. */
    const nudge = (dx, dy) => {
      const gain = fine ? FINE_ZOOM : 1;
      const from = { ...mine };
      mine.x = clamp(mine.x + dx / gain);
      mine.y = clamp(mine.y + dy / gain);
      // the point stops short of the edge, and the pad slides under it instead
      spot.x = clamp(spot.x + (mine.x - from.x) * gain, 0.08, 0.92);
      spot.y = clamp(spot.y + (mine.y - from.y) * gain, 0.08, 0.92);
      if (!fine && zoom === 1) { spot.x = mine.x; spot.y = mine.y; }
      refresh();
      pad.setAttribute('aria-valuenow', String(Math.round(matchOf(mine, target) * 100)));
      pad.setAttribute('aria-valuetext', `${place.textContent}, ${BANDS[band].word}`);
    };
    let last = null;
    pad.addEventListener('pointerdown', (e) => {
      dragging = true;
      moved = false;
      try { pad.setPointerCapture(e.pointerId); } catch { /* fine */ }
      last = { x: e.clientX, y: e.clientY };
      if (fine) return; // the point stays put, so it is not hidden under the finger
      const r = pad.getBoundingClientRect();
      nudge((e.clientX - r.left) / r.width - mine.x, (e.clientY - r.top) / r.height - mine.y);
      moved = true;
    });
    pad.addEventListener('pointermove', (e) => {
      if (!dragging) return;
      const r = pad.getBoundingClientRect();
      const dx = e.clientX - last.x;
      const dy = e.clientY - last.y;
      if (!dx && !dy) return;
      last = { x: e.clientX, y: e.clientY };
      moved = true;
      nudge(dx / r.width, dy / r.height);
    });
    pad.addEventListener('pointerup', () => {
      dragging = false;
      if (moved && band === 3) { const match = result(); setTimeout(() => finish({ match }), 260); }
    });
    pad.addEventListener('pointercancel', () => { dragging = false; });
    pad.addEventListener('keydown', (e) => {
      const step = e.shiftKey ? 0.01 : 0.04;
      const d = { ArrowLeft: [-step, 0], ArrowRight: [step, 0], ArrowUp: [0, -step], ArrowDown: [0, step] }[e.key];
      if (!d) return;
      e.preventDefault();
      nudge(...d);
      if (band < 3) playTick(warmthOf(mine, target));
    });
    showBand();
    refresh();
    return [
      el('div', { className: 'title-row' }, [el('h2', { text: `Tune to ${sys.name}` }), helpButton('scan')]),
      scope,
      heatRow,
      el('div', { className: 'pad-wrap' }, [el('span', { className: 'axis y', text: 'Phase' }), pad, el('span', { className: 'axis x', text: 'Pitch' })]),
      status, said,
      el('div', { className: 'actions' }, [
        button('Auto-tune', () => finish({ auto: true }), {
          disabled: !canAuto, title: sure ? 'Lands a clean signal' : 'Always lands a good signal, never clean, and bearings stay wide', note: [amounts({ charge: -autoCost }), ` ${sure ? 'clean' : 'good'}`],
        }),
        button('Lock signal', () => finish({ match: result() }), { kind: 'primary' }),
      ]),
      para(`Auto-tune costs ${AUTO_TUNE_EXTRA_CHARGE} extra charge and never sharpens bearings.`, 'fine'),
    ];
  }, { className: 'tuner' });
}
