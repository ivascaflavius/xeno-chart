// Opens the real page at five screen sizes and plays a little: npm run test:browser
// Needs `npm install` and, once, `npx playwright install chromium`.
// To use an installed Chrome instead: BROWSER=chrome npm run test:browser
// A picture of anything that fails is left in tests/out.
import fs from 'node:fs';
import os from 'node:os';
import path from 'node:path';
import assert from 'node:assert/strict';
import { fileURLToPath } from 'node:url';
import { chromium } from 'playwright';
import { serve } from '../tools/serve.mjs';
import { APP_VERSION } from '../js/version.js';

const OUT = path.join(path.dirname(fileURLToPath(import.meta.url)), 'out');
const SIZES = {
  'small phone': [360, 640, true], phone: [390, 844, true], 'phone on its side': [780, 360, true], tablet: [744, 1133, true], ultrawide: [1720, 720, false],
};
const only = process.argv.slice(2).join(' ');
const server = await serve(0);
const home = `http://localhost:${server.address().port}/`;
// GitHub's machines have no graphics card, so WebGL is drawn in software.
const browser = await chromium.launch({ channel: process.env.BROWSER || undefined, args: ['--use-angle=swiftshader', '--enable-unsafe-swiftshader', '--ignore-gpu-blocklist'] });
let failed = 0;

async function open([width, height, touch], { before, url = home, serviceWorkers = 'block' } = {}) {
  const context = await browser.newContext({ viewport: { width, height }, hasTouch: touch, isMobile: touch, serviceWorkers });
  const page = await context.newPage();
  page.errors = [];
  page.on('pageerror', (e) => page.errors.push(e.message));
  page.on('console', (m) => { if (m.type() === 'error') page.errors.push(m.text()); });
  if (before) await page.addInitScript(before);
  await page.goto(url);
  await page.waitForFunction(() => window.xeno && !document.getElementById('boot'), null, { timeout: 90000 });
  await page.evaluate(() => { window.xeno.gs.global.graphics.mode = 'low'; });
  return page;
}
async function test(name, run) {
  if (only && !name.includes(only)) return;
  let page;
  try {
    page = await run((p) => { page = p; return p; });
    console.log(`ok    ${name}`);
  } catch (e) {
    failed += 1;
    console.log(`FAIL  ${name}\n      ${String(e.message).split('\n').slice(0, 8).join('\n      ')}`);
    fs.mkdirSync(OUT, { recursive: true });
    await page?.screenshot({ path: path.join(OUT, `${name.replace(/[^a-z0-9]+/gi, '-')}.png`) }).catch(() => {});
  } finally { await page?.context().close(); }
}

/** Anything a finger cannot use: cut off by the edge or by its own panel, covered, or too small. */
const problems = (page, touch) => page.evaluate((finger) => {
  const out = [];
  const name = (n) => (n.getAttribute('aria-label') || n.textContent).trim().slice(0, 40);
  if (document.documentElement.scrollWidth > window.innerWidth) out.push('the page is wider than the screen');
  const top = [...document.querySelectorAll('.veil')].at(-1);
  for (const n of (top || document).querySelectorAll('button, a[href], input:not(.sr)')) {
    const r = n.getBoundingClientRect();
    if (!r.width || !r.height || n.closest('.zoom.cramped, .toasts, #boot')) continue;
    if (r.left < -1 || r.right > window.innerWidth + 1) out.push(`${name(n)}: past the edge of the screen`);
    for (let p = n.parentElement; p && p !== document.body; p = p.parentElement) {
      const s = getComputedStyle(p);
      if (s.overflowX === 'visible' || p.matches('.tabs, .filters')) continue;
      const b = p.getBoundingClientRect();
      if (r.right > b.right + 1 || r.left < b.left - 1) out.push(`${name(n)}: cut off by ${p.className || p.tagName}`);
      break;
    }
    if (!finger || n.disabled) continue;
    // A switch or a strip can be pressed over a larger area than it shows.
    const hit = n.closest('label') || n;
    const box = hit.getBoundingClientRect();
    const more = getComputedStyle(hit, '::after');
    const extra = more.position === 'absolute' ? -parseFloat(more.top || 0) - parseFloat(more.bottom || 0) : 0;
    if (n.matches('.grip, a')) continue; // the whole top of the sheet can be pulled
    if (box.height + extra < 43.5 || box.width < 43.5) out.push(`${name(n)}: ${Math.round(box.width)} by ${Math.round(box.height + extra)} is small for a finger`);
  }
  return [...new Set(out)];
}, touch);
const settle = (page, ms = 400) => page.waitForTimeout(ms);
const start = (page, seedInput = 'balance-3', options = {}) => page.evaluate(([seed, o]) => {
  const { gs } = window.xeno;
  gs.global.tutorialDone = true;
  gs.global.runsStarted = 3;
  gs.startNewExpedition({ seedInput: seed, slot: 0, ...o });
}, [seedInput, options]);
const ready = (page) => page.waitForFunction(() => !window.xeno.stage.busy(), null, { timeout: 30000 });

for (const [label, size] of Object.entries(SIZES)) {
  await test(`every screen fits on a ${label}`, async (use) => {
    const page = use(await open(size));
    const bad = [];
    const look = async (where) => { await settle(page); for (const p of await problems(page, size[2])) bad.push(`${where}: ${p}`); };
    const show = async (screen) => { await page.evaluate((s) => window.xeno.gs.show(s), screen); await look(screen.toLowerCase()); };
    await look('title');
    for (const s of ['NEW_EXPEDITION', 'SLOTS', 'SETTINGS', 'ACHIEVEMENTS', 'CREDITS']) await show(s);
    await start(page);
    await look('map');
    await page.evaluate(() => { const { gs } = window.xeno; gs.scan({ match: 0.95 }); gs.focus('system'); });
    await look('system');
    await page.evaluate(() => { const { gs } = window.xeno; gs.focus('planet', { planetId: gs.currentSystem().planets.find((p) => Object.keys(p.minerals).length).id }); });
    await look('planet');
    await page.evaluate(() => { const { gs } = window.xeno; gs.drillPass(gs.selectedPlanet()); gs.focus('planet', { planetId: gs.selectedPlanetId }); });
    await look('drilling');
    await page.evaluate(() => {
      const { gs } = window.xeno;
      gs.haulDrill();
      for (const p of gs.currentSystem().planets) if (gs.lifeVisible(p)) gs.sample(p);
      gs.survey();
      gs.focus('galaxy', { systemId: Object.keys(gs.save.discoveries).find((id) => id !== gs.save.position.systemId && gs.previewJump(id).canAfford) });
    });
    await look('jump card');
    for (const s of ['SHIP', 'CODEX', 'JOURNAL', 'PAUSED', 'HELP']) await show(s);
    await page.evaluate(() => window.xeno.gs.finishRun());
    await look('ending');
    assert.deepEqual([...new Set(bad)], []);
    assert.deepEqual(page.errors, []);
    return page;
  });
}

await test('a first turn can be played by touch alone', async (use) => {
  const page = use(await open(SIZES.phone));
  await start(page);
  await ready(page);
  await page.getByRole('button', { name: /^Scan/ }).first().tap();
  await settle(page);
  await page.getByRole('button', { name: 'Auto-tune' }).tap();
  await page.waitForFunction(() => window.xeno.gs.isScanned());
  await ready(page);
  await page.getByRole('button', { name: /Fill the hold/ }).first().tap();
  await page.waitForFunction(() => window.xeno.gs.save.stats.totalHauled > 0);
  await ready(page);
  await page.getByRole('button', { name: 'Back to map' }).first().tap();
  await page.waitForFunction(() => window.xeno.gs.view === 'galaxy');
  await page.waitForFunction(() => { const b = [...document.querySelectorAll('.trio .btn')].find((n) => n.textContent.includes('Survey')); return b && !b.disabled; });
  await page.locator('.trio .btn', { hasText: 'Survey' }).tap();
  await page.waitForFunction(() => Object.keys(window.xeno.gs.save.discoveries).length > 1);
  await ready(page);
  await page.evaluate(() => { const { gs } = window.xeno; gs.focus('galaxy', { systemId: Object.keys(gs.save.discoveries).find((id) => id !== gs.save.position.systemId && gs.previewJump(id).canAfford) }); });
  await page.getByRole('button', { name: 'Pin' }).tap();
  assert.equal(await page.evaluate(() => Object.values(window.xeno.gs.save.marks)[0]), 'pin');
  await page.getByRole('button', { name: /^Jump/ }).tap();
  await page.waitForFunction(() => window.xeno.gs.save.stats.jumpsMade === 1);
  assert.deepEqual(page.errors, []);
  return page;
});

await test('nothing behind a planet shows through it', async (use) => {
  const page = use(await open(SIZES.phone));
  await start(page);
  const seen = await page.evaluate(async () => {
    const { gs, stage } = window.xeno;
    gs.scan({ match: 0.95 });
    const planet = gs.currentSystem().planets.find((p) => p.moonCount > 0);
    gs.focus('planet', { planetId: planet.id });
    await new Promise((done) => { setTimeout(done, 5000); });
    const chart = document.getElementById('chart');
    const g = chart.getContext('2d');
    // Whatever colour was used last must not matter to what gets cleared.
    g.fillStyle = 'rgba(255,255,255,.1)';
    await new Promise((done) => { requestAnimationFrame(() => requestAnimationFrame(done)); });
    const k = chart.width / chart.clientWidth;
    const dock = document.querySelector('.dock').getBoundingClientRect().top;
    const hud = document.querySelector('.hud').getBoundingClientRect().bottom;
    const [x, y] = [chart.clientWidth / 2, (hud + dock) / 2];
    // The far half of a moon's orbit crosses this strip, just above the middle of the planet.
    const strip = g.getImageData((x - 25) * k, (y - 75) * k, 50 * k, 65 * k).data;
    let ink = 0;
    for (let i = 3; i < strip.length; i += 4) if (strip[i] > 0) ink += 1;
    return { ink, view: stage.view() };
  });
  assert.equal(seen.view, 'planet');
  assert.equal(seen.ink, 0);
  assert.deepEqual(page.errors, []);
  return page;
});

await test('the back gesture takes one step at a time, then leaves', async (use) => {
  const page = use(await open(SIZES.phone));
  const at = () => page.evaluate(() => { const { gs } = window.xeno; return gs.screen === 'FLIGHT' ? gs.view : gs.screen; });
  const back = async () => { await page.evaluate(() => window.history.back()); await settle(page); };
  await start(page);
  await page.evaluate(() => { const { gs } = window.xeno; gs.scan({ match: 0.95 }); gs.focus('system'); });
  await settle(page);
  await page.evaluate(() => { const { gs } = window.xeno; gs.focus('planet', { planetId: gs.currentSystem().planets[0].id }); });
  await page.evaluate(() => window.xeno.gs.show('CODEX'));
  await settle(page);
  assert.equal(await at(), 'CODEX');
  await back(); assert.equal(await at(), 'planet');
  await back(); assert.equal(await at(), 'system');
  await back(); assert.equal(await at(), 'galaxy');
  await page.locator('.quest').tap(); // a dialog counts as a step
  await settle(page);
  assert.equal(await page.locator('.veil').count(), 1);
  await back();
  assert.equal(await page.locator('.veil').count(), 0);
  assert.equal(await at(), 'galaxy');
  await back(); assert.equal(await at(), 'MAIN_MENU');
  assert.equal(await page.evaluate(() => window.history.state?.xv || 0), 0, 'the next one leaves the game');
  assert.deepEqual(page.errors, []);
  return page;
});

await test('it asks before a jump the crew cannot breathe through', async (use) => {
  const page = use(await open(SIZES.phone));
  await start(page);
  await page.evaluate(() => {
    const { gs } = window.xeno;
    gs.survey();
    gs.save.resources.oxygen = 1;
    gs.save.buffers.ice = 0;
    gs.save.buffers.water = 0;
    gs.focus('galaxy', { systemId: Object.keys(gs.save.discoveries).find((id) => id !== gs.save.position.systemId && gs.previewJump(id).canAfford) });
  });
  await ready(page);
  assert.match(await page.locator('.dock').innerText(), /arrive with no oxygen/);
  await page.getByRole('button', { name: /^Jump/ }).tap();
  await settle(page);
  assert.equal(await page.evaluate(() => window.xeno.gs.save.stats.jumpsMade), 0);
  await page.getByRole('button', { name: 'Jump anyway' }).tap();
  await page.waitForFunction(() => window.xeno.gs.save.stats.jumpsMade === 1);
  return page;
});

await test('it says so when the browser cannot save', async (use) => {
  const page = use(await open(SIZES.phone, {
    before: () => { Storage.prototype.setItem = () => { throw new DOMException('full', 'QuotaExceededError'); }; },
  }));
  await start(page);
  await settle(page);
  assert.equal(await page.locator('.save-bar').count(), 1);
  const [file] = await Promise.all([page.waitForEvent('download'), page.locator('.save-bar').getByRole('button', { name: 'Export' }).tap()]);
  assert.match(file.suggestedFilename(), /\.json$/);
  assert.deepEqual(page.errors, []);
  return page;
});

await test('it starts when the browser forbids storage', async (use) => {
  const page = use(await open(SIZES.phone, {
    before: () => { for (const k of ['getItem', 'setItem', 'removeItem']) Storage.prototype[k] = () => { throw new DOMException('no', 'SecurityError'); }; },
  }));
  await start(page);
  await settle(page);
  assert.equal(await page.evaluate(() => window.xeno.gs.screen), 'FLIGHT');
  assert.deepEqual(page.errors, []);
  return page;
});

await test('the weekly galaxy flies under its condition', async (use) => {
  const page = use(await open(SIZES.phone));
  await page.getByRole('button', { name: /^Weekly/ }).tap();
  await settle(page); // a dialog ignores taps for a moment, in case they were meant for what was there before
  await page.locator('.veil').getByRole('button', { name: 'Launch' }).tap();
  await settle(page);
  const s = await page.evaluate(() => { const { save } = window.xeno.gs; return { week: save.weekId, twist: save.twist }; });
  assert.match(s.week, /^\d{4}-W\d\d$/);
  assert.ok(s.twist);
  assert.deepEqual(page.errors, []);
  return page;
});

// Publishes new versions of a copy of the game while a player has it open.
await test('a newer version is noticed, offered and switched to', async (use) => {
  const site = fs.mkdtempSync(path.join(os.tmpdir(), 'xeno-voyage-'));
  const root = path.dirname(path.dirname(fileURLToPath(import.meta.url)));
  for (const f of ['index.html', 'sw.js', 'manifest.webmanifest', 'favicon.svg', 'css', 'js', 'assets']) fs.cpSync(path.join(root, f), path.join(site, f), { recursive: true });
  const live = await serve(0, '127.0.0.1', site);
  try {
    const page = use(await open(SIZES.phone, { url: `http://localhost:${live.address().port}/`, serviceWorkers: 'allow' }));
    const check = async () => { await page.getByRole('button', { name: 'Check for updates' }).tap(); };
    const settings = () => page.evaluate(() => window.xeno.gs.show('SETTINGS'));
    const offer = page.locator('.update-offer .btn');
    await page.waitForFunction(() => navigator.serviceWorker.controller, null, { timeout: 30000 });
    await start(page);
    await settings();
    await page.getByText(`You are playing ${APP_VERSION}.`).waitFor();
    await check();
    await page.getByText('This is the newest version.').waitFor();

    // GitHub Pages marks every file as new on every publish. That is not an update.
    const later = new Date(Date.now() + 60000);
    for (const f of fs.readdirSync(site, { recursive: true })) fs.utimesSync(path.join(site, f), later, later);
    await settings();
    await check();
    await page.getByText('This is the newest version.').waitFor();

    // A real one, found in the middle of an expedition.
    fs.writeFileSync(path.join(site, 'js/version.js'), "export const APP_VERSION = '99.0.0';\n");
    fs.appendFileSync(path.join(site, 'assets/icons/icon-512.png'), 'x'); // the page itself never loads this one
    await page.evaluate(async () => { window.xeno.gs.show('FLIGHT'); await (await import('./js/pwa.js')).checkForUpdate(); });
    // If saving fails while the bar is up, updating must not throw the expedition away.
    await page.evaluate(() => { window.xeno.gs.unsaved = true; window.notReloaded = true; });
    await page.locator('.new-version').getByRole('button', { name: 'Update' }).tap();
    await settle(page);
    assert.equal(await page.evaluate(() => window.notReloaded), true);
    await settings();
    await page.getByText(/updating would lose it/).waitFor();
    await page.evaluate(() => { window.xeno.gs.unsaved = false; });
    assert.equal(await page.locator('.new-version').count(), 0);
    await page.evaluate(() => window.xeno.gs.show('MAIN_MENU'));
    await settle(page);
    assert.match(await offer.innerText(), /Update to 99\.0\.0/);
    assert.deepEqual(await problems(page, true), []);
    await Promise.all([page.waitForEvent('load'), offer.tap()]);
    await page.waitForFunction(() => window.xeno && !document.getElementById('boot'), null, { timeout: 90000 });
    assert.equal(await offer.isVisible(), false);
    assert.ok(await page.evaluate(() => window.xeno.gs.peekSave(0)), 'the expedition is still there');
    await settings();
    await page.getByText('You are playing 99.0.0.').waitFor();
    await check();
    await page.getByText('This is the newest version.').waitFor();
    assert.deepEqual(page.errors, []);

    // And it still opens with no connection.
    await page.context().setOffline(true);
    await page.reload();
    await page.waitForFunction(() => window.xeno && !document.getElementById('boot'), null, { timeout: 90000 });
    await settings();
    await page.getByText('You are playing 99.0.0.').waitFor();
    await check();
    await page.getByText(/Could not check/).waitFor();
    return page;
  } finally {
    live.close();
    live.closeAllConnections();
    fs.rmSync(site, { recursive: true, force: true });
  }
});

await browser.close();
server.close();
console.log(failed ? `\n${failed} failed` : '\nAll good.');
process.exit(failed ? 1 : 0);
