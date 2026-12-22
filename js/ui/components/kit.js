// The handful of pieces every screen is built from.
import { el } from './dom.js';
import { icon, badge as resBadge } from './icons.js';

const chips = (note) => [].concat(note || []).reduce((n, q) => n + (q?.querySelectorAll?.('.amount').length || 0), 0);

// With three or more amounts the label goes on one line and the amounts on the next.
export const button = (label, onClick, {
  kind = '', iconName, disabled = false, note, title, short,
} = {}) => el('button', {
  className: `btn ${kind}${chips(note) > 2 ? ' stacked' : ''}`, disabled, onClick, title, type: 'button',
}, [
  el('span', { className: 'btn-head' }, [
    iconName ? el('span', { className: 'btn-icon', html: icon(iconName, 20) }) : null,
    // `short` takes over on phones, where three buttons share one row
    el('span', { className: `btn-label${short ? ' long' : ''}`, text: label }),
    short ? el('span', { className: 'btn-label short', text: short }) : null,
  ]),
  note ? el('span', { className: 'btn-note' }, [].concat(note)) : null,
]);

export const iconOnly = (iconName, label, onClick, { badge = false, className = '' } = {}) => el('button', {
  className: `round ${className}`, onClick, title: label, 'aria-label': label, type: 'button', html: `${icon(iconName, 20)}${badge ? '<i class="badge"></i>' : ''}`,
});

const RES_LABEL = {
  fuel: 'fuel', charge: 'charge', oxygen: 'oxygen', food: 'food', ore: 'ore', ice: 'ice', water: 'water', hydrogen: 'hydrogen', cycle: 'cycle',
};

/** A run of signed amounts, e.g. −9 fuel, +12 ore. `amounts` maps resource to signed number. */
export function amounts(map, { plain = false, zeros = false } = {}) {
  return el('span', { className: 'amounts' }, Object.entries(map).filter(([, v]) => zeros || Math.abs(v) >= 0.05).map(([k, v]) => {
    const n = Math.abs(v) < 10 && v % 1 ? Math.abs(v).toFixed(1).replace(/\.0$/, '') : Math.round(Math.abs(v));
    const sign = plain ? '' : v < 0 ? '−' : '+';
    return el('span', { className: `amount res-${k}${!plain && v < 0 ? ' down' : ''}`, title: RES_LABEL[k] }, [
      el('span', { html: resBadge(k) }),
      el('span', { text: `${sign}${n}` }),
      el('span', { className: 'sr', text: ` ${RES_LABEL[k]}` }),
    ]);
  }));
}

export const para = (text, className = '') => el('p', { className, text });

/** Label on the left, value on the right. */
export const fact = (label, value) => el('div', { className: 'fact' }, [el('dt', { text: label }), el('dd', {}, [value])]);

/** A full-height page over the scene, with a title and a way back. */
export function page(title, onBack, children, { wide = false, footer = null, className = '' } = {}) {
  return el('section', { className: `page ${wide ? 'wide' : ''} ${className}` }, [
    el('header', { className: 'page-head' }, [iconOnly('back', 'Back', onBack), el('h1', { text: title })]),
    el('div', { className: 'page-body' }, children),
    footer ? el('footer', { className: 'page-foot' }, footer) : null,
  ]);
}

/** Tab strip; `render(key)` returns the nodes for a tab. */
export function tabs(defs, render) {
  const strip = el('div', { className: 'tabs', role: 'tablist' });
  const body = el('div', { className: 'tab-body' });
  const pick = (key) => {
    strip.replaceChildren(...defs.map(([k, label]) => el('button', {
      className: `tab${k === key ? ' on' : ''}`, role: 'tab', 'aria-selected': String(k === key), text: label, onClick: () => pick(k), type: 'button',
    })));
    body.dataset.tab = key;
    body.replaceChildren(...[].concat(render(key)));
  };
  pick(defs[0][0]);
  return [strip, body];
}

/** One-of-several choice. */
export function choices(options, value, onPick) {
  const wrap = el('div', { className: 'choices' });
  const draw = (current) => wrap.replaceChildren(...options.map((o) => el('button', {
    className: `choice${o.key === current ? ' on' : ''}`, 'aria-pressed': String(o.key === current), disabled: o.disabled, type: 'button', onClick: () => { onPick(o.key); draw(o.key); },
  }, [el('b', { text: o.label }), o.note ? el('span', { text: o.note }) : null])));
  draw(value);
  return wrap;
}

const GHOST_CLICK_GUARD_MS = 300;
const open = []; // dialogs on screen, the top one last
let watcher = null;
/** `fn` runs whenever a dialog opens or closes. */
export const onDialogs = (fn) => { watcher = fn; };
export const openDialogs = () => open.length;
/** Closes the top dialog, if it may be waved away. */
export const closeDialog = () => { const top = open.at(-1); if (top?.dismissable) top.close(); };
export const closeAllDialogs = () => [...open].reverse().forEach((d) => d.close());

/** A dialog over everything. `build(close)` returns its content. */
export function dialog(build, { className = '', dismissable = true } = {}) {
  const openedAt = performance.now();
  const previous = document.activeElement;
  const box = el('div', { className: `dialog ${className}`, role: 'dialog', 'aria-modal': 'true' });
  const veil = el('div', { className: 'veil' }, [box]);
  const self = { dismissable, close: null };
  const close = () => {
    if (!open.includes(self)) return;
    open.splice(open.indexOf(self), 1);
    veil.remove();
    document.removeEventListener('keydown', onKey);
    previous?.focus?.();
    watcher?.();
  };
  self.close = close;
  function onKey(e) { if (e.key === 'Escape' && dismissable && open.at(-1) === self) close(); }
  // On touch, the tap that opened this can land a second "click" on whatever is now under the finger.
  veil.addEventListener('click', (e) => { if (performance.now() - openedAt < GHOST_CLICK_GUARD_MS && e.detail) { e.stopPropagation(); e.preventDefault(); } }, true);
  if (dismissable) veil.addEventListener('click', (e) => { if (e.target === veil) close(); });
  document.addEventListener('keydown', onKey);
  box.append(...[].concat(build(close)).filter(Boolean));
  document.body.appendChild(veil);
  open.push(self);
  watcher?.();
  (box.querySelector('.btn.primary:not(:disabled)') || box.querySelector('button'))?.focus({ preventScroll: true });
  return { close, box };
}

export function confirm(title, text, label, onYes) {
  dialog((close) => [
    el('h2', { text: title }), para(text),
    el('div', { className: 'actions' }, [button('Cancel', close), button(label, () => { close(); onYes(); }, { kind: 'danger' })]),
  ]);
}

/** Runs `draw(ctx, w, h, seconds)` on a canvas every frame while it stays in the page. */
export function liveCanvas(className, draw) {
  const canvas = el('canvas', { className });
  const g = canvas.getContext('2d');
  const start = performance.now();
  const still = window.matchMedia('(prefers-reduced-motion: reduce)').matches;
  let seen = false;
  const loop = () => {
    if (!canvas.isConnected) { if (!seen) requestAnimationFrame(loop); return; }
    seen = true;
    const dpr = Math.min(2, window.devicePixelRatio || 1);
    const w = canvas.clientWidth;
    const h = canvas.clientHeight;
    if (canvas.width !== Math.round(w * dpr) || canvas.height !== Math.round(h * dpr)) { canvas.width = Math.round(w * dpr); canvas.height = Math.round(h * dpr); }
    g.setTransform(dpr, 0, 0, dpr, 0, 0);
    g.clearRect(0, 0, w, h);
    if (w && h) draw(g, w, h, still ? 2 : (performance.now() - start) / 1000);
    requestAnimationFrame(loop);
  };
  requestAnimationFrame(loop);
  return canvas;
}

/** Draws a still canvas once it has a width, and again whenever that changes. Otherwise turning a phone stretches it. */
export function redrawOnResize(canvas, draw) {
  let width = 0;
  new ResizeObserver(() => {
    if (!canvas.clientWidth || canvas.clientWidth === width) return;
    width = canvas.clientWidth;
    draw();
  }).observe(canvas);
}

export async function copyText(text, btn) {
  const label = btn.querySelector('.btn-label');
  const before = label.textContent;
  try { await navigator.clipboard.writeText(text); label.textContent = 'Copied'; } catch { label.textContent = 'Could not copy'; }
  setTimeout(() => { label.textContent = before; }, 1600);
}
