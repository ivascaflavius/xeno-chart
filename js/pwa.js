// Installing, playing offline, and saying so when a newer version is out.
// The service worker itself is sw.js at the root of the site.
import { el } from './ui/components/dom.js';
import { button } from './ui/components/kit.js';

const CHECK_EVERY = 30 * 60 * 1000;
let prompt = null;
let lastCheck = Date.now();

const standalone = () => window.matchMedia('(display-mode: standalone)').matches || navigator.standalone === true;
const isApple = () => /iPad|iPhone|iPod/.test(navigator.userAgent) || (navigator.platform === 'MacIntel' && navigator.maxTouchPoints > 1);

window.addEventListener('beforeinstallprompt', (e) => { e.preventDefault(); prompt = e; });
window.addEventListener('appinstalled', () => { prompt = null; });

export const canInstall = () => !!prompt && !standalone();
export async function install() {
  const p = prompt;
  prompt = null;
  await p?.prompt();
}
/** Safari has no install prompt, so say where the button is. */
export const installHint = () => (!standalone() && isApple() ? 'To install: tap Share, then Add to Home Screen.' : null);

function offerUpdate() {
  if (document.querySelector('.update-bar')) return;
  const bar = el('div', { className: 'update-bar', role: 'status' }, [
    el('span', { text: 'A new version is ready. Your expedition is saved.' }),
    button('Update', () => window.location.reload(), { kind: 'primary' }),
    button('Later', () => bar.remove(), { kind: 'quiet' }),
  ]);
  document.body.append(bar);
}

export function startPwa() {
  if (!('serviceWorker' in navigator)) return;
  navigator.serviceWorker.register('./sw.js').catch(() => { /* private mode, or plain http: play on without it */ });
  navigator.serviceWorker.addEventListener('message', (e) => { if (e.data === 'update-ready') offerUpdate(); });
  // Coming back to a tab that has been open a while: ask whether anything changed.
  document.addEventListener('visibilitychange', () => {
    if (document.hidden || Date.now() - lastCheck < CHECK_EVERY) return;
    lastCheck = Date.now();
    navigator.serviceWorker.controller?.postMessage('check');
  });
}
