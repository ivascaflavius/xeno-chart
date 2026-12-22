// Installing, playing offline, and saying so when a newer version is out.
// The service worker itself is sw.js at the root of the site.
import { el } from './ui/components/dom.js';
import { button } from './ui/components/kit.js';

const CHECK_EVERY = 30 * 60 * 1000;
let prompt = window.installPrompt || null; // index.html catches it if it came early
let lastCheck = Date.now();
const watchers = new Set();
const tell = () => watchers.forEach((fn) => fn());

// Remembered per browser. A page cannot simply ask "am I installed?", so this
// is pieced together from every sign there is.
const KEY = 'xeno-voyage-installed';
const remembered = () => { try { return localStorage.getItem(KEY) === '1'; } catch { return false; } };
const remember = (yes) => { try { if (yes) localStorage.setItem(KEY, '1'); else localStorage.removeItem(KEY); } catch { /* private mode */ } };

const mode = (name) => window.matchMedia(`(display-mode: ${name})`).matches;
/** This window is the installed app. The manifest asks for full screen first, so that counts too. */
const isApp = () => mode('standalone') || mode('fullscreen') || mode('minimal-ui') || navigator.standalone === true;
const isApple = () => /iPad|iPhone|iPod/.test(navigator.userAgent) || (navigator.platform === 'MacIntel' && navigator.maxTouchPoints > 1);

// Browsers only offer to install what is not installed, so an offer also means it was removed.
const offered = () => { remember(false); tell(); };
if (prompt) remember(false);
window.addEventListener('beforeinstallprompt', (e) => { e.preventDefault(); prompt = e; offered(); });
window.addEventListener('appinstalled', () => { prompt = null; remember(true); tell(); });
// Chrome and Edge can be asked outright, through related_applications in the manifest.
navigator.getInstalledRelatedApps?.().then((apps) => { if (apps.length && !prompt) { remember(true); tell(); } }, () => { /* not allowed here */ });

/** Runs `fn` whenever installing becomes possible or stops being so. Returns a way to stop listening. */
export function onInstallChange(fn) { watchers.add(fn); return () => watchers.delete(fn); }

/**
 * How this player could install the game: 'prompt' (the browser will ask),
 * 'apple' (by hand, through Share), 'menu' (perhaps, in the browser's own
 * menu), or null when it is installed already.
 */
export function installWay() {
  if (isApp()) return null;
  if (prompt) return 'prompt';
  if (remembered()) return null;
  return isApple() ? 'apple' : 'menu';
}
export async function install() {
  const p = prompt;
  prompt = null; // each one can be used once; the browser sends another if they change their mind
  await p?.prompt();
  tell();
}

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
