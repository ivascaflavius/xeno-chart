import { el } from './components/dom.js';
import { button, dialog, para, liveCanvas } from './components/kit.js';
import { rngFor } from '../procgen/prng.js';
import { SCAN_GOOD_MATCH, SCAN_CLEAN_MATCH } from '../data/constants.js';
import { hasUpgrade } from '../systems/upgrades.js';

const KNOBS = [['pitch', 'Pitch'], ['phase', 'Phase'], ['shape', 'Shape']];

/** 0..1. Pitch matters most; phase and shape finish the job. */
export function matchOf(a, b) {
  const d = Math.hypot((a.pitch - b.pitch) * 2.4, (a.phase - b.phase) * 1.15, (a.shape - b.shape) * 0.75);
  return Math.max(0, 1 - d);
}

const wave = (s, u) => {
  const x = u * (2.2 + s.pitch * 6.5) * 6.283 + s.phase * 6.283;
  return Math.sin(x) * (1 - s.shape * 0.45) + Math.sin(x * 2 + 0.6) * s.shape * 0.62;
};

/**
 * The close scan. A signal comes in under static; three sliders shape your
 * own wave until the two lie on top of each other, and the static clears as
 * they do.
 */
export function openTuner(gs, onScan) {
  const sys = gs.currentSystem();
  const rng = rngFor(gs.baseSeedInt, sys.id, 'signal', gs.save.scanQuality[sys.id] || 'first');
  const target = { pitch: 0.12 + rng.float() * 0.76, phase: 0.12 + rng.float() * 0.76, shape: rng.float() };
  const mine = { pitch: 0.5, phase: 0.5, shape: 0.5 };
  if (matchOf(mine, target) > 0.6) mine.pitch = target.pitch > 0.5 ? 0.12 : 0.88;

  dialog((close) => {
    const word = el('strong', { text: 'Static' });
    const meaning = el('span', {});
    const done = (opts) => { close(); onScan(opts); };
    const lock = button('Lock signal', () => done({ match: matchOf(mine, target) }), { kind: 'primary' });

    const refresh = () => {
      const m = matchOf(mine, target);
      const [w, t, c] = m >= SCAN_CLEAN_MATCH ? ['Clean', 'Everything, plus richer deposits and 4 charge back.', 'clean']
        : m >= SCAN_GOOD_MATCH ? ['Good', 'Shows life and wormholes too.', 'good']
          : m > 0.35 ? ['Rough', 'Only planets and deposits. Life stays hidden.', 'rough']
            : ['Static', 'Move pitch until the peaks line up.', 'rough'];
      word.textContent = w;
      meaning.textContent = t;
      word.parentElement.className = `lock ${c}`;
    };

    const scope = liveCanvas('scope', (g, w, h, t) => {
      const m = matchOf(mine, target);
      const mid = h / 2;
      const amp = h * 0.32;
      g.strokeStyle = 'rgba(227,179,91,.16)';
      g.lineWidth = 1;
      for (let i = 1; i < 10; i++) { g.beginPath(); g.moveTo((i / 10) * w, 0); g.lineTo((i / 10) * w, h); g.stroke(); }
      g.beginPath(); g.moveTo(0, mid); g.lineTo(w, mid); g.stroke();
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
      line(target, 'rgba(240,233,214,.75)', 1.6, (1 - m) * 0.17);
      const clean = m >= SCAN_CLEAN_MATCH;
      g.shadowBlur = 10 + m * 14;
      g.shadowColor = clean ? '#6ff0c0' : '#e3b35b';
      line(mine, clean ? '#6ff0c0' : '#e3b35b', 2.6, 0);
      g.shadowBlur = 0;
    });

    const sliders = KNOBS.map(([key, label]) => {
      const input = el('input', {
        type: 'range', min: '0', max: '1', step: '0.002', value: mine[key], 'aria-label': label, onInput: () => { mine[key] = Number(input.value); refresh(); },
      });
      return el('label', { className: 'knob' }, [el('span', { text: label }), input]);
    });
    const status = el('p', { className: 'lock', 'aria-live': 'polite' }, [word, meaning]);
    refresh();
    return [
      el('h2', { text: `Tune to ${sys.name}` }),
      para('Lay the gold wave over the pale one.', 'dim'),
      scope, status, ...sliders,
      el('div', { className: 'actions' }, [
        button('Auto-tune', () => done({ auto: true }), { title: hasUpgrade(gs.save, 'true-pitch') ? 'Lands a clean signal' : 'Always lands a good signal, never a clean one', note: hasUpgrade(gs.save, 'true-pitch') ? 'clean' : 'good' }),
        lock,
      ]),
    ];
  }, { className: 'tuner' });
}
