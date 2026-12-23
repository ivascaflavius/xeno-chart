// Installing, playing offline, and saying so when a newer version is out.
// The service worker itself is sw.js at the root of the site.
import { el } from './ui/components/dom.js';
import { button } from './ui/components/kit.js';
import { APP_VERSION } from './version.js';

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

/** Runs `fn` whenever installing becomes possible or stops being so, or an update is found. Returns a way to stop listening. */
export function onPwaChange(fn) { watchers.add(fn); return () => watchers.delete(fn); }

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

// --- Updates ---
let update = null; // { version } once something newer is live; no version if nobody gave it a number
let safeToReload = () => true;

/** Asks the service worker, and gives up after a while. Null means there was no answer. */
function ask(message, patience) {
  const worker = navigator.serviceWorker?.controller;
  if (!worker) return Promise.resolve(null);
  return new Promise((done) => {
    const { port1, port2 } = new MessageChannel();
    port1.onmessage = (e) => done(e.data);
    setTimeout(() => done(null), patience);
    worker.postMessage(message, [port2]);
  });
}

export const updateReady = () => update;
export const updateLabel = () => (update?.version ? `Update to ${update.version}` : 'Update the game');
/** False while the expedition exists only in this page, and a reload would lose it. */
export const canUpdate = () => document.body.dataset.screen === 'MAIN_MENU' || safeToReload();

/** Resolves with 'ready', 'current', or 'unknown' when there is no connection or no service worker. */
export async function checkForUpdate({ quick = false } = {}) {
  if (update) return 'ready';
  lastCheck = Date.now();
  const answer = await ask({ type: 'check', version: APP_VERSION, quick }, 15000);
  if (!answer) return 'unknown';
  if (!answer.update) return 'current';
  update = { version: answer.version };
  tell();
  offerUpdate();
  return 'ready';
}
/** The same, at most every half hour. For moments when nobody is in the middle of something. */
export function lookForUpdate() { if (Date.now() - lastCheck >= CHECK_EVERY) checkForUpdate(); }

/** Fetches the whole new version first, so what is kept for offline play is never half old. */
export async function applyUpdate() {
  await ask({ type: 'store' }, 10000);
  window.location.reload();
}
/** A button that updates, and shows that it is busy. */
export const updateButton = (label, options) => {
  const node = button(label, () => {
    // Saving may have failed since this was offered. Settings then says why it waits.
    if (!canUpdate()) { document.querySelector('.new-version')?.remove(); tell(); return; }
    node.disabled = true;
    node.querySelector('.btn-label').textContent = 'Updating';
    applyUpdate();
  }, options);
  return node;
};

/** The title screen and Settings have their own button for this, which stays after "Later". */
function offerUpdate() {
  if (document.querySelector('.new-version') || ['MAIN_MENU', 'SETTINGS'].includes(document.body.dataset.screen) || !canUpdate()) return;
  const bar = el('div', { className: 'update-bar new-version', role: 'status' }, [
    el('span', { text: `${update.version ? `Version ${update.version}` : 'A new version'} is ready. Your expedition is saved.` }),
    updateButton('Update', { kind: 'primary' }),
    button('Later', () => bar.remove(), { kind: 'quiet', title: 'It stays on the title screen and in Settings' }),
  ]);
  document.body.append(bar);
}

/** `saved` says whether the expedition would survive a reload. */
export function startPwa({ saved } = {}) {
  if (saved) safeToReload = saved;
  if (!('serviceWorker' in navigator)) return;
  navigator.serviceWorker.register('./sw.js').catch(() => { /* private mode, or plain http: play on without it */ });
  // A slow connection may have opened the stored copy, which can be an old one.
  checkForUpdate({ quick: true });
  // Coming back to a tab that has been open a while: ask whether anything changed.
  document.addEventListener('visibilitychange', () => { if (!document.hidden) lookForUpdate(); });
}
