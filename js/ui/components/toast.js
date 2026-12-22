import { el } from './dom.js';
import { icon } from './icons.js';

// Small news. One card at a time, and it never blocks a tap. Several finds from
// the same scan share it as short names in a row, so the star stays in view.
const HOLD = { minor: 2200, notable: 3000, rare: 4200 };
let root = null;
let queue = [];
let showing = false;

export function toast(item) {
  queue.push(item);
  if (!showing) setTimeout(next, 60);
}

export function clearToasts() {
  queue = [];
  root?.replaceChildren();
  showing = false;
}

function next() {
  if (showing || queue.length === 0) return;
  if (!root) {
    root = el('div', { className: 'toasts', role: 'status' });
    document.body.appendChild(root);
  }
  showing = true;
  const batch = queue.splice(0, 3);
  const tier = batch.some((b) => b.tier === 'rare') ? 'rare' : batch.some((b) => b.tier === 'notable') ? 'notable' : 'minor';
  const several = batch.length > 1;
  const card = el('button', { className: `toast ${tier}${several ? ' several' : ''}`, type: 'button' }, batch.map((b) => el('span', { className: 'toast-line' }, [
    b.image ? el('img', { src: b.image, alt: '' }) : el('span', { className: 'toast-icon', html: icon(b.iconName || 'star', 18) }),
    el('span', {}, [el('b', { text: b.title }), b.body ? el('span', { className: several ? 'sr' : '', text: b.body }) : null]),
  ])));
  let gone = false;
  const leave = () => {
    if (gone) return;
    gone = true;
    card.classList.add('leaving');
    setTimeout(() => { card.remove(); showing = false; next(); }, 220);
  };
  card.addEventListener('click', leave);
  root.appendChild(card);
  setTimeout(leave, HOLD[tier] + (batch.length - 1) * 700);
}
