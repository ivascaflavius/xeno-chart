// Wires rules, scene, interface and sound together. No game logic lives here.
import { GameState } from './state/gameState.js';
import { createStage } from './render/stage.js';
import * as flight from './ui/screens/flight.js';
import * as ship from './ui/screens/ship.js';
import * as logs from './ui/screens/logs.js';
import * as menus from './ui/screens/menus.js';
import { help } from './ui/help.js';
import { nearness } from './systems/origin.js';
import { startPwa } from './pwa.js';
import { startBack } from './ui/back.js';
import { APP_VERSION } from './version.js';
import { showSaveState } from './ui/saveAlert.js';
import {
  closeAllDialogs, closeDialog, openDialogs, onDialogs,
} from './ui/components/kit.js';
import { toast, clearToasts } from './ui/components/toast.js';
import {
  configure as configureAudio, unlock, playWarning, playGameOverCue, playStinger,
} from './audio/audioManager.js';
import { setMood } from './audio/music.js';
import { configure as configureHaptics, vibrateWarning, vibrateGameOver } from './audio/hapticsManager.js';

const SCREENS = {
  MAIN_MENU: menus.mainMenu,
  NEW_EXPEDITION: menus.newExpedition,
  SLOTS: menus.slots,
  SETTINGS: menus.settings,
  PAUSED: menus.paused,
  GAME_OVER: menus.gameOver,
  SHIP: ship.render,
  CODEX: logs.codex,
  JOURNAL: logs.journal,
  ACHIEVEMENTS: logs.achievements,
  HELP: (gs, stage, root) => help(gs, stage, root, {
    onGuide: () => menus.launch(gs, { seedInput: String(Math.floor(Math.random() * 1e9)), tutorial: true }),
  }),
  CREDITS: logs.credits,
  FLIGHT: flight.render,
};
// These keep whatever scene is already behind them.
const OVERLAYS = new Set(['SETTINGS', 'HELP', 'CREDITS', 'ACHIEVEMENTS']);
const OVER_FLIGHT = new Set(['PAUSED', 'SHIP', 'CODEX', 'JOURNAL', 'GAME_OVER', 'FLIGHT']);

function showFatalError(err) {
  console.error('Xeno-Voyage fatal error:', err);
  const ui = document.getElementById('ui');
  document.getElementById('boot')?.remove();
  document.querySelectorAll('.veil').forEach((v) => v.remove()); // or the Reload button sits under a dialog
  if (!ui || ui.dataset.failed) return;
  ui.dataset.failed = '1';
  ui.className = 'on-page';
  ui.innerHTML = '<section class="page"><h1>Something broke</h1><p>Your expedition is saved. Reload to pick it up again.</p><button class="btn primary" type="button">Reload</button><p class="dim report"></p></section>';
  // Something to quote when reporting it.
  ui.querySelector('.report').textContent = `Version ${APP_VERSION}. ${err?.message || err || 'Unknown error'}`;
  ui.querySelector('button').addEventListener('click', () => window.location.reload());
}
window.addEventListener('error', (e) => showFatalError(e.error || e.message));
window.addEventListener('unhandledrejection', (e) => showFatalError(e.reason));

/** Moves the loading screen along while the shaders compile, and lifts it on the first full frame. */
function loading(stage, then) {
  const cover = document.getElementById('boot');
  const bar = cover?.querySelector('.bar i');
  const step = setInterval(() => { if (bar) bar.style.transform = `scaleX(${0.3 + 0.7 * stage.progress()})`; }, 120);
  stage.whenReady(() => {
    clearInterval(step);
    clearTimeout(window.bootTimer);
    if (cover) {
      cover.classList.add('done');
      setTimeout(() => cover.remove(), 600);
    }
    then();
  });
}

function boot() {
  const ui = document.getElementById('ui');
  const gs = new GameState();
  let live = null;
  let lastPlanet = null;

  const stage = createStage(document.getElementById('sky'), document.getElementById('chart'), gs, {
    onTap(hit) {
      if (!live || live.isLocked()) return;
      if (!hit) { if (gs.view === 'galaxy' && gs.selectedSystemId) gs.focus('galaxy'); return; }
      if (hit.type === 'planet') gs.focus('planet', { planetId: hit.id });
      else if (hit.type === 'system') {
        if (hit.id === gs.save.position.systemId) gs.focus('system');
        else gs.focus('galaxy', { systemId: hit.id });
      }
    },
    onDive(view) { if (live && !live.isLocked()) gs.focus(view); },
  });

  gs.on('screen', () => {
    const { screen } = gs;
    closeAllDialogs();
    if (screen !== 'FLIGHT') clearToasts();
    if (screen === 'MAIN_MENU') stage.showMenu();
    if (screen === 'GAME_OVER' || screen === 'FLIGHT') {
      ui.classList.remove('busy', 'warping');
      stage.showFlight({ launch: !!gs.justLaunched });
      if (screen === 'FLIGHT') stage.sync();
    }
    live = null;
    lastPlanet = gs.selectedPlanetId;
    ui.className = screen === 'FLIGHT' ? 'on-flight' : screen === 'MAIN_MENU' ? 'on-title' : 'on-page';
    document.body.dataset.screen = screen;
    ui.scrollTop = 0;
    const result = SCREENS[screen](gs, stage, ui);
    if (screen === 'FLIGHT') live = result;
    stage.cover(!['FLIGHT', 'MAIN_MENU'].includes(screen));
    if (screen !== 'FLIGHT' && !OVERLAYS.has(screen) && !OVER_FLIGHT.has(screen)) stage.setInsets({ l: 0, r: 0, t: 0, b: 0 });
    gs.justLaunched = false;
    if (screen === 'GAME_OVER' && gs.justEnded) {
      gs.justEnded = false;
      if (gs.save.originFound) playStinger('landmark');
      else { playGameOverCue(); vibrateGameOver(); }
    }
    mood();
  });
  gs.on('change', () => {
    if (gs.screen !== 'FLIGHT' || !live) return;
    if (gs.view === 'planet' && lastPlanet && lastPlanet !== gs.selectedPlanetId) stage.hop();
    lastPlanet = gs.selectedPlanetId;
    live.draw();
    stage.sync();
    mood();
  });
  gs.on('celebrate', (c) => { toast(c); if (c.tier === 'rare') playStinger('rare'); });
  gs.on('warning', () => { playWarning(); vibrateWarning(); });
  gs.on('saved', (ok) => showSaveState(gs, ok));
  gs.on('settings', () => { configureAudio(gs.global.audio); configureHaptics(gs.global.haptics); });

  function mood() {
    const flying = gs.save && gs.screen !== 'MAIN_MENU';
    setMood({ star: flying ? gs.currentSystem().star.class : 'menu', danger: flying && gs.save.lifeSupportCountdown !== null ? 1 : 0, home: flying ? nearness(gs.save, gs.baseSeedInt) : 0 });
  }

  configureAudio(gs.global.audio);
  configureHaptics(gs.global.haptics);
  window.addEventListener('resize', () => live?.fit());
  document.addEventListener('pointerdown', unlock);
  document.addEventListener('keydown', unlock);
  /** One step out. `atMap` is what that means on the map, with nothing left to close. */
  function stepBack(atMap) {
    if (gs.screen === 'FLIGHT') {
      if (!live || live.isLocked()) return;
      if (gs.view === 'planet') gs.focus('system');
      else if (gs.view === 'system' || gs.selectedSystemId) gs.focus('galaxy');
      else gs.show(atMap);
    } else if (!['MAIN_MENU', 'GAME_OVER'].includes(gs.screen)) gs.back();
  }
  document.addEventListener('keydown', (e) => { if (e.key === 'Escape' && !openDialogs()) stepBack('PAUSED'); });
  const syncBack = startBack({
    depth() {
      const flying = gs.view === 'planet' ? 3 : gs.view === 'system' || gs.selectedSystemId ? 2 : 1;
      const page = gs.history.length + (gs.history.includes('FLIGHT') ? 3 : 0);
      return openDialogs() + ({ MAIN_MENU: 0, GAME_OVER: 1, FLIGHT: flying }[gs.screen] ?? Math.max(1, page));
    },
    back() {
      if (openDialogs()) closeDialog();
      // The run is saved, so the title screen is the natural way out of the map.
      else if (gs.screen === 'GAME_OVER') gs.show('MAIN_MENU');
      else stepBack('MAIN_MENU');
    },
  });
  onDialogs(syncBack);
  gs.on('screen', syncBack);
  gs.on('change', syncBack);
  gs.show('MAIN_MENU');
  loading(stage, () => setTimeout(() => startPwa({ saved: () => !gs.unsaved }), 2500)); // storing the game for offline play can wait until it runs
  // For the browser console and automated play-throughs.
  window.xeno = { gs, stage };
}

try { boot(); } catch (err) { showFatalError(err); }
