// Keeps the game playable offline.
//
// The network comes first, so a player who is online always gets the version
// that is live. Every file fetched is kept, and used when there is no connection.
//
// FILES is what is stored on the first visit. `npm test` fails if a file is
// added to the game and not to this list.
const CACHE = 'xeno-voyage';
const PATIENCE = 4000; // how long a page load waits for the network before going offline
const OFFLINE_FOR = 20000; // then everything comes from the cache for a while, so versions never mix
const FILES = [
  './',
  'favicon.svg',
  'manifest.webmanifest',
  'assets/fonts/albert-sans-latin-ext-wght-normal.woff2',
  'assets/fonts/albert-sans-latin-wght-normal.woff2',
  'assets/fonts/forum-latin-400-normal.woff2',
  'css/styles.css',
  'js/audio/audioManager.js',
  'js/audio/hapticsManager.js',
  'js/audio/music.js',
  'js/data/commissions.js',
  'js/data/constants.js',
  'js/data/events.js',
  'js/data/lore.js',
  'js/data/question.js',
  'js/data/schema.js',
  'js/data/starActions.js',
  'js/data/twists.js',
  'js/data/upgrades.js',
  'js/data/wordBanks.js',
  'js/main.js',
  'js/procgen/galaxy.js',
  'js/procgen/habitability.js',
  'js/procgen/life.js',
  'js/procgen/names.js',
  'js/procgen/origins.js',
  'js/procgen/planets.js',
  'js/procgen/prng.js',
  'js/procgen/shape.js',
  'js/procgen/stars.js',
  'js/procgen/stats.js',
  'js/pwa.js',
  'js/render/constants.js',
  'js/render/finaleArt.js',
  'js/render/gl/renderer.js',
  'js/render/gl/shaders.js',
  'js/render/lifeArt.js',
  'js/render/looks.js',
  'js/render/quality.js',
  'js/render/scene/camera.js',
  'js/render/scene/common.js',
  'js/render/scene/effects.js',
  'js/render/scene/galaxyArt.js',
  'js/render/scene/input.js',
  'js/render/scene/map.js',
  'js/render/scene/sky.js',
  'js/render/scene/system.js',
  'js/render/shipArt.js',
  'js/render/stage.js',
  'js/render/thumbs.js',
  'js/save/saveManager.js',
  'js/state/gameState.js',
  'js/systems/calendar.js',
  'js/systems/clues.js',
  'js/systems/commissions.js',
  'js/systems/drill.js',
  'js/systems/events.js',
  'js/systems/hazards.js',
  'js/systems/modules.js',
  'js/systems/origin.js',
  'js/systems/perks.js',
  'js/systems/records.js',
  'js/systems/resources.js',
  'js/systems/roads.js',
  'js/systems/setup.js',
  'js/systems/travel.js',
  'js/systems/tuning.js',
  'js/systems/upgrades.js',
  'js/ui/back.js',
  'js/ui/charts.js',
  'js/ui/components/dom.js',
  'js/ui/components/icons.js',
  'js/ui/components/kit.js',
  'js/ui/components/toast.js',
  'js/ui/help.js',
  'js/ui/moments.js',
  'js/ui/routeMap.js',
  'js/ui/saveAlert.js',
  'js/ui/screens/flight.js',
  'js/ui/screens/logs.js',
  'js/ui/screens/menus.js',
  'js/ui/screens/ship.js',
  'js/ui/tuner.js',
  'js/ui/tutorial.js',
  'js/version.js',
  'assets/icons/icon-32.png',
  'assets/icons/icon-180.png',
  'assets/icons/icon-192.png',
  'assets/icons/icon-512.png',
  'assets/icons/maskable-192.png',
  'assets/icons/maskable-512.png',
  'assets/icons/monochrome-512.png',
];
let offlineUntil = 0;

const fresh = (url) => fetch(url, { cache: 'no-cache' });
const keep = async (request, response) => {
  if (response.ok && response.type === 'basic') await (await caches.open(CACHE)).put(request, response.clone());
  return response;
};

/** Stores the whole game as it is live now, or nothing at all. */
async function store() {
  const files = await Promise.all(FILES.map(async (f) => { const r = await fresh(f); if (!r.ok) throw new Error(f); return [f, r]; }));
  const cache = await caches.open(CACHE);
  await Promise.all(files.map(([f, r]) => cache.put(f, r)));
  offlineUntil = 0;
}

self.addEventListener('install', (e) => e.waitUntil(store().then(() => self.skipWaiting())));
self.addEventListener('activate', (e) => e.waitUntil((async () => {
  await caches.delete('xeno-chart'); // what the game was called before
  await self.clients.claim();
})()));

async function answer(request) {
  const page = request.mode === 'navigate';
  // The game reads ?seed= itself: every address with one is the same page.
  const cached = () => caches.match(page ? './' : request, { ignoreSearch: true });
  if (Date.now() < offlineUntil) { const hit = await cached(); if (hit) return hit; }
  try {
    if (!page) return await keep(request, await fresh(request));
    const late = new Promise((_, no) => { setTimeout(() => no(new Error('slow')), PATIENCE); });
    const response = await Promise.race([fresh(request.url), late]);
    return await keep('./', response);
  } catch (err) {
    const hit = await cached();
    if (!hit) throw err;
    if (page) offlineUntil = Date.now() + OFFLINE_FOR;
    return hit;
  }
}

self.addEventListener('fetch', (e) => {
  const url = new URL(e.request.url);
  if (e.request.method === 'GET' && url.origin === self.location.origin && url.href.startsWith(self.registration.scope)) e.respondWith(answer(e.request));
});

const mark = (r) => r.headers.get('etag') || r.headers.get('last-modified');
const same = (a, b) => { const [x, y] = [new Uint8Array(a), new Uint8Array(b)]; return x.length === y.length && x.every((v, i) => v === y[i]); };

/**
 * Has this file changed? GitHub Pages marks every file as new on every publish,
 * so a new mark alone proves nothing and the contents decide.
 */
async function changed(cache, f) {
  const [now, had] = await Promise.all([fresh(f), cache.match(f)]);
  if (!now.ok) throw new Error(f);
  if (!had) return true;
  if (mark(now) === mark(had)) return false;
  const copy = now.clone();
  if (!same(await now.arrayBuffer(), await had.arrayBuffer())) return true;
  await cache.put(f, copy); // the same file under its new mark, so the next check is cheap
  return false;
}

/**
 * Is something newer live than the game that asks? `running` is its version.
 * `quick` looks at the number only; otherwise a change nobody gave a number counts too.
 */
async function look({ version: running, quick }) {
  const response = await fresh('js/version.js');
  if (!response.ok) throw new Error('version');
  const version = (await response.text()).match(/APP_VERSION = '([^']+)'/)?.[1] || null;
  if (version && running && version !== running) return { update: true, version };
  if (quick) return { update: false };
  const cache = await caches.open(CACHE);
  const news = await Promise.all(FILES.map((f) => changed(cache, f)));
  return { update: news.some(Boolean), version: null };
}

self.addEventListener('message', (e) => {
  // A game from before 5.1 that is still open asks like this.
  if (e.data === 'check') { e.waitUntil(look({}).then((r) => { if (r.update) e.source.postMessage('update-ready'); }, () => {})); return; }
  const work = { check: look, store }[e.data?.type];
  const reply = (result) => e.ports[0]?.postMessage(result);
  if (work) e.waitUntil(work(e.data).then((r) => reply(r || true), () => reply(null)));
});
