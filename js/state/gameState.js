// The rules side of the game: owns the save, performs every action, and is the
// only place screens change. It never touches the DOM — actions return plain
// results and call listeners, so the whole game can be played headless.

import { createEmptySave, normalizeSave } from '../data/schema.js';
import { seedToInt } from '../procgen/prng.js';
import {
  getStartSystemId, getSystem, getSystemsInRadius, getOriginSystemId, distanceLy,
} from '../procgen/galaxy.js';
import { generateGalaxyName, generateShipName, planetDesignation } from '../procgen/names.js';
import {
  BASE_SENSOR_RANGE_LY, STARTING_RESOURCES, STARTING_BUFFERS, LONG_RANGE_SCAN_CHARGE_COST,
  CLOSE_RANGE_SCAN_CHARGE_COST, STAR_CLASSES, PLANET_CLASSES, ACHIEVEMENTS, MODULES, SAVE_SLOT_COUNT,
  DRIFT_OXYGEN_DRAW, DRIFT_FOOD_DRAW, DRILL_OXYGEN_DRAW,
  BURN_HYDROGEN_COST, BURN_HYDROGEN_FUEL, REPAIR_HYDROGEN_COST, PULSAR_FIX_MAX, FILL_MAX_RISK, FILL_OXYGEN_FLOOR, FILL_MIN_HAUL,
  SCAN_GOOD_MATCH, SCAN_CLEAN_MATCH, CLEAN_SCAN_CHARGE_REFUND, AUTO_TUNE_EXTRA_CHARGE, CLEAN_SCAN_HYDROGEN, LIFE_FAMILIES, STANDARD_SPARES,
} from '../data/constants.js';
import {
  trySpend, addAmount, getAmount, updateLifeSupport, capFor,
} from '../systems/resources.js';
import { runModules, disableModule } from '../systems/modules.js';
import {
  computeJumpCost, computeWormholeJumpCost, canAffordJump, performJump, updateStranded,
  sendDistressBeacon, effectiveSensorRange, wormholeKnown, beaconMax,
} from '../systems/travel.js';
import { closeScanChargeMultiplier } from '../systems/hazards.js';
import {
  previewPass, runPass, haul, canDrill,
} from '../systems/drill.js';
import { currentOffer, hasUpgrade } from '../systems/upgrades.js';
import { rollEvent, resolveChoice, eventById } from '../systems/events.js';
import {
  originProgress, score, isFound, genomeAge, deduces, originsFound, allFound, allProgress,
} from '../systems/origin.js';
import { cluesFor, SIGNS_OF_LIFE } from '../systems/clues.js';
import { hasTrait, hasTwist } from '../systems/setup.js';
import { dailyOf, weeklyOf, weeklyTwist, streakOf, dayId } from '../systems/calendar.js';
import { OLD_CHARTS_LY, OLD_CHARTS_FUEL } from '../data/twists.js';
import {
  commissionOffer, canTakeCommission, updateCommission, commissionDef,
} from '../systems/commissions.js';
import { hasPerk } from '../systems/perks.js';
import { roadsFrom } from '../systems/roads.js';
import { FRAGMENTS, PERKS } from '../data/question.js';
import { STAR_ACTIONS, LONG_LOOK } from '../data/starActions.js';
import { mergeLifetime } from '../systems/records.js';
import { setGalaxyModel } from '../procgen/shape.js';
import { familyOf } from '../procgen/origins.js';
import * as saveManager from '../save/saveManager.js';

const JOURNAL_MAX_ENTRIES = 1000;
const STAR_ACHIEVEMENTS = {
  NS: 'first-pulsar', BH: 'first-black-hole', MAG: 'first-magnetar', BIN: 'first-binary-star', RG: 'first-giant-star', BG: 'first-giant-star', SNR: 'first-supernova-remnant', ROGUE: 'first-rogue-planet',
};

export const listAmounts = (o) => Object.entries(o).map(([k, v]) => `${Math.round(v)} ${k}`).join(', ');

const total = (map) => Object.values(map).reduce((a, b) => a + b, 0);

export class GameState {
  constructor() {
    this.screen = 'MAIN_MENU';
    this.history = [];
    this.save = null;
    this.currentSlot = 0;
    this.baseSeedInt = null;
    this.global = saveManager.loadGlobal();
    // Where the camera is while flying: 'galaxy' | 'system' | 'planet'
    this.view = 'galaxy';
    this.selectedSystemId = null;
    this.selectedPlanetId = null;
    this.unsaved = false; // the last save did not go through
    this.listeners = { screen: [], change: [], celebrate: [], warning: [], settings: [], saved: [] };
  }

  on(type, fn) { this.listeners[type].push(fn); }

  emit(type, payload) { for (const fn of this.listeners[type]) fn(payload); }

  // --- Screens ---

  /** Every screen change goes through here. Remembers where it came from so back() works. */
  show(screenName, opts = {}) {
    if (screenName === 'MAIN_MENU' || screenName === 'GAME_OVER') this.history = [];
    else if (this.screen !== screenName) this.history.push(this.screen);
    this.screen = screenName;
    Object.assign(this, opts);
    this.emit('screen');
  }

  back() {
    this.screen = this.history.pop() || (this.save && !this.save.gameOver ? 'FLIGHT' : 'MAIN_MENU');
    this.emit('screen');
  }

  /** Moves the camera between galaxy, system and planet. */
  focus(view, { systemId = null, planetId = null } = {}) {
    if (systemId && !getSystem(this.baseSeedInt, systemId)) return;
    this.view = view;
    this.selectedSystemId = view === 'galaxy' ? systemId : null;
    this.selectedPlanetId = view === 'planet' ? planetId : null;
    this.emit('change');
  }

  // --- Saves ---

  persistSave() {
    if (!this.save) return;
    const failed = !saveManager.writeSave(this.currentSlot, this.save);
    if (failed === this.unsaved) return;
    this.unsaved = failed;
    this.emit('saved', !failed);
  }

  persistGlobal() {
    saveManager.writeGlobal(this.global);
  }

  applyGlobalSettings() {
    this.persistGlobal();
    this.emit('settings');
  }

  peekSave(slot) { return saveManager.loadSave(slot); }

  deleteSave(slot) { saveManager.deleteSave(slot); }

  firstEmptySlot() {
    for (let i = 0; i < SAVE_SLOT_COUNT; i++) if (!this.peekSave(i)) return i;
    return null;
  }

  /** The most recently played run that can still be continued. */
  latestSlot() {
    let best = null;
    for (let i = 0; i < SAVE_SLOT_COUNT; i++) {
      const s = this.peekSave(i);
      if (s && !s.gameOver && (!best || s.lastPlayedAt > best.at)) best = { slot: i, at: s.lastPlayedAt };
    }
    return best ? best.slot : null;
  }

  startNewExpedition({
    seedInput, difficulty = 'expedition', shipName, hullColor = 'default', shipClass = 'standard', slot, twist = null, tutorial = false,
  }) {
    const seed = String(seedInput ?? '').trim() || String(Math.floor(Math.random() * 1e9));
    const baseSeedInt = seedToInt(seed);
    setGalaxyModel(baseSeedInt, 'spiral');
    const startId = getStartSystemId(baseSeedInt);
    const save = createEmptySave();
    const dailyDate = dailyOf(seed);
    const weekId = weeklyOf(seed);
    Object.assign(save, {
      seed,
      dailyDate,
      weekId,
      twist: weekId ? weeklyTwist(seed) : dailyDate ? null : twist,
      difficulty,
      hullColor,
      shipClass,
      galaxyName: generateGalaxyName(baseSeedInt),
      shipName: (shipName && shipName.trim()) || generateShipName(baseSeedInt),
      createdAt: Date.now(),
      resources: { ...STARTING_RESOURCES },
      buffers: { ...STARTING_BUFFERS },
      sensorRange: BASE_SENSOR_RANGE_LY,
    });
    this.outfit(save, baseSeedInt, startId);
    if (tutorial || (!this.global.tutorialDone && !this.global.runsStarted && !dailyDate && !weekId)) save.tutorial = { seen: {} };
    save.position.systemId = startId;
    save.stats.systemsVisited = [startId];
    save.discoveries[startId] = { tier: 'long' };
    this.save = save;
    this.currentSlot = slot;
    this.baseSeedInt = baseSeedInt;
    this.offersAnnounced = undefined;
    this.global.runsStarted = (this.global.runsStarted || 0) + 1;
    this.persistGlobal();
    this.persistSave();
    this.view = 'galaxy';
    this.selectedSystemId = null;
    this.show('FLIGHT', { justLaunched: true });
  }

  /** What the ship and the condition change before the first action. */
  outfit(save, baseSeedInt, startId) {
    if (hasTrait(save, 'spares')) save.buffers = { ...save.buffers, ...STANDARD_SPARES };
    if (hasTwist(save, 'old-charts')) {
      const { pos } = getSystem(baseSeedInt, startId);
      for (const s of getSystemsInRadius(baseSeedInt, pos, OLD_CHARTS_LY)) save.discoveries[s.id] = { tier: 'long' };
      save.scanHistory.push({ x: pos.x, y: pos.y, range: OLD_CHARTS_LY });
      save.resources.fuel = OLD_CHARTS_FUEL;
    }
    for (const k of Object.keys(save.resources)) save.resources[k] = Math.min(save.resources[k], capFor(save, k));
    save.stats.minOxygen = save.resources.oxygen;
  }

  loadExpedition(slot) {
    const save = this.peekSave(slot);
    if (!save) return false;
    this.adopt(save, slot);
    if (!save.gameOver && this.isDeadlocked()) this.endRun('deadlock');
    else {
      this.view = 'galaxy';
      this.selectedSystemId = null;
      if (this.save.drill) {
        this.view = 'planet';
        this.selectedPlanetId = this.save.drill.planetId;
      }
      this.show(this.save.gameOver ? 'GAME_OVER' : 'FLIGHT', { justLaunched: true });
    }
    return true;
  }

  adopt(save, slot) {
    this.offersAnnounced = undefined;
    this.save = normalizeSave(save);
    this.currentSlot = slot;
    this.baseSeedInt = seedToInt(save.seed);
    setGalaxyModel(this.baseSeedInt, this.save.galaxyModel);
    if (!this.save.gameOver) this.logLoneStar();
  }

  importSave(save, slot) {
    this.adopt(save, slot);
    this.persistSave();
  }

  // --- Lookups ---

  currentSystem() { return getSystem(this.baseSeedInt, this.save.position.systemId); }

  selectedPlanet() { return this.currentSystem().planets.find((p) => p.id === this.selectedPlanetId) || null; }

  isScanned(systemId = this.save.position.systemId) { return this.save.discoveries[systemId]?.tier === 'close'; }

  sensorRange() { return effectiveSensorRange(this.save, this.currentSystem().hazard); }

  /** What a survey picked up about a star, or nothing before it is surveyed. */
  clues(systemId) {
    if (!this.save.discoveries[systemId]) return [];
    const all = cluesFor(this.baseSeedInt, getSystem(this.baseSeedInt, systemId));
    return hasTwist(this.save, 'quiet-sky') ? all.filter((c) => !SIGNS_OF_LIFE.includes(c)) : all;
  }

  /** The player's own note on a star: 'pin', 'out', or nothing. Setting the same one again clears it. */
  mark(systemId, kind) {
    const { marks } = this.save;
    if (marks[systemId] === kind) delete marks[systemId]; else marks[systemId] = kind;
    this.persistSave();
    this.emit('change');
  }

  /** Systems in survey range that are not on the chart yet. */
  unchartedNearby() {
    return getSystemsInRadius(this.baseSeedInt, this.currentSystem().pos, this.sensorRange())
      .filter((s) => !this.save.discoveries[s.id]);
  }

  scanCost(auto = false) {
    return CLOSE_RANGE_SCAN_CHARGE_COST * closeScanChargeMultiplier(this.save, this.currentSystem().hazard) + (auto ? AUTO_TUNE_EXTRA_CHARGE : 0);
  }

  wormholeKnownHere() { return wormholeKnown(this.save, this.currentSystem()); }

  offer() { return currentOffer(this.save, this.baseSeedInt); }

  // --- Records ---

  celebrate(tier, content) { this.emit('celebrate', { tier, ...content }); }

  unlockAchievement(key) {
    if (this.global.achievements[key]) return;
    this.global.achievements[key] = true;
    this.persistGlobal();
    const def = ACHIEVEMENTS.find((a) => a.key === key);
    this.celebrate(def.tier === 'landmark' ? 'rare' : def.tier, { title: def.label, body: def.description, iconName: def.iconName });
  }

  /** Records a first find. Returns true when it was new. */
  recordCodex(track, key) {
    if (this.save.codex[track][key]) return false;
    this.save.codex[track][key] = true;
    return true;
  }

  log(type, text, iconName, refs = {}) {
    this.save.journal.push({ cycle: this.save.cycle, type, text, iconName, ...refs });
    if (this.save.journal.length > JOURNAL_MAX_ENTRIES) this.save.journal.shift();
  }

  // --- The clock ---

  /** One cycle passes: modules run, life support is checked, endings resolve. Returns true if the run ended. */
  advanceCycle({ oxygen = 0, food = 0 } = {}) {
    addAmount(this.save, 'oxygen', -oxygen);
    addAmount(this.save, 'food', -food);
    this.save.cycle += 1;
    runModules(this.save, 1);
    return this.settle();
  }

  /** Re-checks stranding, life support and dead ends after any action. */
  settle({ lifeSupport = true } = {}) {
    const { save } = this;
    save.stats.minOxygen = Math.min(save.stats.minOxygen ?? 30, save.resources.oxygen);
    const last = save.track[save.track.length - 1];
    if (!last || last.c !== save.cycle) {
      save.track.push({
        c: save.cycle, f: Math.round(save.resources.fuel), o: Math.round(save.resources.oxygen), d: Math.round(save.resources.food), j: this.justJumped ? 1 : 0,
      });
      if (save.track.length > 600) save.track.splice(0, save.track.length - 600);
    }
    this.justJumped = false;
    this.checkCommission();
    const wasStranded = save.stranded;
    const wasCritical = save.lifeSupportCountdown !== null;
    updateStranded(save, this.baseSeedInt);
    if (lifeSupport) updateLifeSupport(save);
    if (wasStranded && !save.stranded) this.unlockAchievement('survive-stranding');
    if (!wasCritical && save.lifeSupportCountdown !== null) this.emit('warning');
    if (save.gameOver) {
      this.endRun(save.gameOverReason);
      return true;
    }
    if (this.isDeadlocked()) {
      this.endRun('deadlock');
      return true;
    }
    this.persistSave();
    return false;
  }

  checkCommission() {
    const settled = updateCommission(this.save);
    if (!settled) return;
    const def = commissionDef(this.save.commission.key);
    this.log('commission', settled === 'done' ? `Commission complete: ${def.label.toLowerCase()}` : `Commission lost: ${def.label.toLowerCase()}`, settled === 'done' ? 'check' : 'distress');
    if (settled === 'done') this.unlockAchievement('commission');
    this.celebrate(settled === 'done' ? 'notable' : 'minor', { title: settled === 'done' ? 'Commission complete' : 'Commission lost', body: def.label, iconName: settled === 'done' ? 'check' : 'distress' });
  }

  commissionOffer() { return canTakeCommission(this.save) ? commissionOffer(this.baseSeedInt, this.beaconMax() ? [] : ['no-beacons']) : []; }

  takeCommission(key) {
    if (!this.commissionOffer().some((c) => c.key === key)) return { ok: false };
    this.save.commission = { key, state: 'active' };
    this.log('commission', `Took a commission: ${commissionDef(key).label.toLowerCase()}`, 'check');
    this.persistSave();
    return { ok: true };
  }

  endRun(reason) {
    this.save.gameOver = true;
    this.save.gameOverReason = reason;
    const { save } = this;
    this.global.runs.push({
      galaxy: save.galaxyName, seed: save.seed, reason, origins: originsFound(save).length, won: save.originFound, score: score(save), jumps: save.stats.jumpsMade, systems: save.stats.systemsVisited.length, species: save.stats.lifeFound, ly: Math.round(save.stats.distanceTraveled), at: Date.now(),
    });
    this.global.runs.splice(0, this.global.runs.length - 60);
    this.persistGlobal();
    this.recordDated();
    this.updateLifetime();
    this.persistSave();
    this.show('GAME_OVER', { justEnded: true });
  }

  updateLifetime() {
    if (mergeLifetime(this.global, this.save, this.baseSeedInt)) this.persistGlobal();
  }

  /** Keeps the best result for a daily map or a weekly galaxy. */
  recordDated() {
    const { save, global } = this;
    const [book, key] = save.dailyDate ? [global.daily, save.dailyDate] : [global.weekly, save.weekId];
    if (!key) return;
    const result = { score: score(save), origin: save.originFound, jumps: save.stats.jumpsMade };
    if (!book[key] || result.score > book[key].score) book[key] = result;
    // A streak counts days played on the day, not old maps caught up on later.
    if (save.dailyDate === dayId()) global.playedOn[save.dailyDate] = true;
    this.persistGlobal();
    this.unlockAchievement(save.dailyDate ? 'daily-run' : 'weekly-run');
    if (this.streak() >= 3) this.unlockAchievement('streak');
  }

  /** Days in a row with a finished daily map. */
  streak() { return streakOf(this.global.playedOn); }

  /** True when no action could change anything: can't jump, survey, drill, refine or call for help. */
  isDeadlocked() {
    const { save } = this;
    if (save.gameOver || !save.stranded || save.pendingEvent || save.drill) return false;
    if (save.distressBeaconsUsed < this.beaconMax()) return false;
    if (getAmount(save, 'ore') > 0.5) return false; // drifting will refine it into fuel
    if (save.rules >= 4 && getAmount(save, 'hydrogen') >= BURN_HYDROGEN_COST) return false;
    if (this.starAction()?.ok && 'fuel' in (this.starAction().fx || {})) return false;
    if (this.unchartedNearby().length > 0 && getAmount(save, 'charge') >= LONG_RANGE_SCAN_CHARGE_COST) return false;
    const sys = this.currentSystem();
    if (!this.isScanned() && getAmount(save, 'charge') >= this.scanCost()) return false;
    if (this.isScanned() && sys.planets.some((p) => 'ore' in p.minerals && canDrill(save, p))) return false;
    return true;
  }

  beaconMax() { return beaconMax(this.save); }

  // --- Actions ---

  /** Long-range survey. Returns the newly charted system ids. */
  survey() {
    const fresh = this.unchartedNearby();
    if (fresh.length === 0 || !trySpend(this.save, 'charge', LONG_RANGE_SCAN_CHARGE_COST)) return { ok: false };
    const { pos } = this.currentSystem();
    const range = this.sensorRange();
    this.chart(fresh, pos, range, hasTrait(this.save, 'far-sight'));
    this.log('scan-long', `Surveyed ${range.toFixed(0)} ly and charted ${fresh.length} system${fresh.length === 1 ? '' : 's'}`, 'scan');
    this.advanceCycle();
    return { ok: true, ids: fresh.map((s) => s.id), range };
  }

  /** `far` marks a survey that also counted planets further out: see planetsCounted(). */
  chart(stubs, pos, range, far = false) {
    for (const s of stubs) if (!this.save.discoveries[s.id]) this.save.discoveries[s.id] = { tier: 'long' };
    this.save.scanHistory.push({ x: pos.x, y: pos.y, range, ...(far ? { far: true } : {}) });
    if (Object.keys(this.save.discoveries).length >= 10) this.unlockAchievement('ten-systems-mapped');
  }

  /**
   * Close-range scan of the current system. `match` (0..1) is how well the
   * player tuned the signal; `auto` uses the ship's own tuner, which is
   * dependable but never better than good without an upgrade.
   */
  scan({ match = 0, auto = false } = {}) {
    const { save } = this;
    const sys = this.currentSystem();
    if (!trySpend(save, 'charge', this.scanCost(auto))) return { ok: false };
    let quality = 'rough';
    if (auto) quality = hasUpgrade(save, 'true-pitch') ? 'clean' : 'good';
    else if (match >= SCAN_CLEAN_MATCH) quality = 'clean';
    else if (match >= SCAN_GOOD_MATCH) quality = 'good';
    // The first life is loud enough to hear through any static.
    else if (sys.originFamily) quality = 'good';

    const rank = { rough: 0, good: 1, clean: 2 };
    const before = save.scanQuality[sys.id];
    if (!before || rank[quality] > rank[before]) save.scanQuality[sys.id] = quality;
    save.discoveries[sys.id] = { tier: 'close' };
    let streak = 0;
    if (!auto && quality !== 'rough' && !(save.handTuned[sys.id] === 'clean' && quality === 'good')) save.handTuned[sys.id] = quality;
    if (quality === 'clean') {
      addAmount(save, 'charge', CLEAN_SCAN_CHARGE_REFUND);
      if (!auto) {
        addAmount(save, 'hydrogen', CLEAN_SCAN_HYDROGEN);
        this.unlockAchievement('clean-scan');
        save.cleanStreak += 1;
        streak = save.cleanStreak;
        save.stats.bestStreak = Math.max(save.stats.bestStreak || 0, streak);
        if (streak >= 5) this.unlockAchievement('clean-streak');
      }
    }
    if (quality !== 'clean' || auto) save.cleanStreak = 0;

    const finds = [];
    const find = (track, key, label, weight) => {
      if (this.recordCodex(track, key)) finds.push({ track, key, label, rare: weight <= 2 });
    };
    const starDef = STAR_CLASSES.find((c) => c.key === sys.star.class);
    find('stellar', sys.star.class, sys.star.label, starDef.weight);
    if (STAR_ACHIEVEMENTS[sys.star.class]) this.unlockAchievement(STAR_ACHIEVEMENTS[sys.star.class]);
    for (const p of sys.planets) {
      find('planetary', p.class, PLANET_CLASSES.find((c) => c.key === p.class).label, PLANET_CLASSES.find((c) => c.key === p.class).weight);
      if (p.hotJupiter) { find('planetary', 'hot-jupiter', 'Hot Jupiter', 1); this.unlockAchievement('first-hot-jupiter'); }
      if (p.binaryCompanion) { find('planetary', 'binary-planet', 'Binary planet', 1); this.unlockAchievement('first-binary-planet'); }
      if (p.class === 'ocean' || p.class === 'earth-like') this.unlockAchievement('first-habitable-planet');
      if (p.moonCount >= 3) this.unlockAchievement('first-many-moons');
    }
    const wormhole = this.wormholeKnownHere();
    if (wormhole) this.unlockAchievement('first-wormhole');
    if (!before) this.log('scan-close', `Scanned ${sys.name}`, 'closeScan', { systemId: sys.id });
    this.advanceCycle();
    return {
      ok: true, quality, auto, streak, finds, wormhole, life: quality === 'rough' ? 0 : sys.planets.filter((p) => p.life && !save.sampledPlanets[p.id]).length,
    };
  }

  /**
   * With no planets there is no signal to tune, so a lone star is logged on
   * sight, free: codex, wormhole and all. Returns what was new.
   */
  logLoneStar() {
    const { save } = this;
    const sys = this.currentSystem();
    if (save.rules < 4 || sys.planets.length || this.isScanned()) return [];
    save.discoveries[sys.id] = { tier: 'close' };
    save.scanQuality[sys.id] = 'good';
    if (STAR_ACHIEVEMENTS[sys.star.class]) this.unlockAchievement(STAR_ACHIEVEMENTS[sys.star.class]);
    if (this.wormholeKnownHere()) this.unlockAchievement('first-wormhole');
    this.log('scan-close', `Logged ${sys.name}, alone in the dark`, 'star', { systemId: sys.id });
    return this.recordCodex('stellar', sys.star.class) ? [{ track: 'stellar', key: sys.star.class, label: sys.star.label, rare: STAR_CLASSES.find((c) => c.key === sys.star.class).weight <= 2 }] : [];
  }

  /** Life shows only on a scan tuned at least well. */
  lifeVisible(planet) { return !!planet.life && ['good', 'clean'].includes(this.save.scanQuality[this.save.position.systemId]); }

  drillPreview(planet) { return previewPass(this.save, planet, { ...this.drillOptions(), seed: this.baseSeedInt }); }

  drillOptions() { return { gentle: this.currentSystem().isStartSystem }; }

  drillPass(planet) {
    const { save } = this;
    const result = runPass(save, planet, this.baseSeedInt, this.drillOptions());
    if (!result.ok) return result;
    save.stats.drillPasses += 1;
    save.stats.expectedCollapses += result.risk;
    if (result.collapsed) save.stats.collapses += 1;
    if (result.vein) this.unlockAchievement('rich-vein');
    if (result.collapsed) this.logHaul(planet, result.hauled, true, result.passes);
    this.advanceCycle({ oxygen: DRILL_OXYGEN_DRAW });
    return result;
  }

  /** Brings the hopper aboard and packs up the rig. Takes no time. */
  haulDrill() {
    const planet = this.currentSystem().planets.find((p) => p.id === this.save.drill?.planetId);
    if (!planet) return { ok: false };
    const { hauled, passes } = haul(this.save);
    this.logHaul(planet, hauled, false, passes);
    if (passes >= 5) this.unlockAchievement('deep-drill');
    this.settle({ lifeSupport: false });
    return { ok: true, hauled };
  }

  /**
   * Which sites "fill the hold" would work, using only passes that are safe or
   * nearly so. The modules run while the rig does, which frees up room, so it
   * keeps going round until no unworked site is worth the trip or air runs low.
   */
  planFill() {
    const { save } = this;
    if (save.drill || !this.isScanned()) return null;
    const sim = JSON.parse(JSON.stringify(this.runningParts()));
    const { planets } = this.currentSystem();
    const sites = [];
    const gain = {};
    let passes = 0;
    for (let found = true; found;) {
      found = false;
      for (const planet of planets) {
        const trial = JSON.parse(JSON.stringify(sim));
        let n = 0;
        while (trial.resources.oxygen - DRILL_OXYGEN_DRAW >= FILL_OXYGEN_FLOOR) {
          const v = previewPass(trial, planet, { ...this.drillOptions(), seed: this.baseSeedInt });
          if (v.blocked || v.risk > FILL_MAX_RISK || total(v.gain) < 2) break;
          if (!trial.drill) trial.drill = { planetId: planet.id, pass: 0, hopper: {} };
          for (const [m, g] of Object.entries(v.gain)) trial.drill.hopper[m] = (trial.drill.hopper[m] || 0) + g;
          trial.drill.pass += 1;
          n += 1;
          addAmount(trial, 'oxygen', -DRILL_OXYGEN_DRAW);
          runModules(trial, 1);
        }
        const { hauled } = haul(trial);
        // Working a site closes it, so don't spend one on scraps.
        if (total(hauled) < FILL_MIN_HAUL) continue;
        Object.assign(sim, trial);
        for (const [m, g] of Object.entries(hauled)) gain[m] = (gain[m] || 0) + g;
        sites.push({ planet, passes: n });
        passes += n;
        found = true;
      }
    }
    return sites.length ? { sites, passes, gain } : null;
  }

  /** Works every site in planFill() in one go. Same rules and risks as doing it by hand. */
  fillHold() {
    const hauled = {};
    const lost = {};
    const worked = [];
    const add = (to, map) => { for (const [k, v] of Object.entries(map || {})) to[k] = (to[k] || 0) + v; };
    let collapses = 0;
    // A collapse leaves more room than planned, so look again after one.
    for (let plan = this.planFill(); plan && !this.save.gameOver;) {
      let fell = false;
      for (const { planet, passes } of plan.sites) {
        worked.push(planet.id);
        for (let i = 0; i < passes && !fell; i++) {
          const r = this.drillPass(planet);
          if (r.collapsed) { fell = true; collapses += 1; add(hauled, r.hauled); add(lost, r.lost); }
          if (!r.ok || this.save.gameOver) break;
        }
        if (this.save.gameOver) break;
        if (this.save.drill) add(hauled, this.haulDrill().hauled);
        if (fell) break;
      }
      plan = fell ? this.planFill() : null;
    }
    return {
      ok: worked.length > 0, hauled, lost, collapses, sites: worked.length, worked,
    };
  }

  // --- Special stars and hydrogen ---

  /** What this system's star is good for, or null. `ok` says whether it can be done now. */
  starAction() {
    const { save } = this;
    const sys = this.currentSystem();
    const def = STAR_ACTIONS[sys.star.class] || (sys.star.stable && !sys.planets.length ? LONG_LOOK : null);
    if (!def || save.rules < 4 || (!this.isScanned() && sys.planets.length) || save.starsUsed[sys.id]) return null;
    if (def.fix && save.pulsarFixes >= PULSAR_FIX_MAX) return null;
    const paid = Object.entries(def.cost || {}).every(([k, v]) => getAmount(save, k) >= v);
    const unseen = def.reveal ? getSystemsInRadius(this.baseSeedInt, sys.pos, def.reveal).some((s) => !save.discoveries[s.id]) : false;
    const room = def.fix || unseen || Object.keys(def.fx).some((k) => capFor(save, k) - getAmount(save, k) >= 1);
    return { ...def, ok: paid && room, why: paid ? (room ? '' : 'No room for it right now.') : 'You cannot spare that right now.' };
  }

  useStar() {
    const { save } = this;
    const def = this.starAction();
    if (!def?.ok) return { ok: false };
    const sys = this.currentSystem();
    const changes = {};
    const shift = (k, v) => {
      const before = getAmount(save, k);
      addAmount(save, k, v);
      const d = getAmount(save, k) - before;
      if (Math.abs(d) > 0.05) changes[k] = (changes[k] || 0) + d;
    };
    for (const [k, v] of Object.entries(def.cost || {})) shift(k, -v);
    for (const [k, v] of Object.entries(def.fx || {})) shift(k, v);
    let ids = [];
    if (def.reveal) {
      const stubs = getSystemsInRadius(this.baseSeedInt, sys.pos, def.reveal);
      ids = stubs.filter((s) => !save.discoveries[s.id]).map((s) => s.id);
      this.chart(stubs, sys.pos, def.reveal);
    }
    if (def.fix) save.pulsarFixes += 1;
    if (def.jam && !hasPerk(save, 'polymer')) save.moduleDisabled = { key: def.jam[0], cyclesLeft: def.jam[1] };
    save.starsUsed[sys.id] = true;
    this.log('star', `${def.label} at ${sys.name}`, def.iconName, { systemId: sys.id, note: listAmounts(Object.fromEntries(Object.entries(changes).filter(([, v]) => v > 0))) || (def.fix ? 'Bearings sharpened' : ''), ...(ids.length ? { note: `Charted ${ids.length} new star${ids.length === 1 ? '' : 's'}` } : {}) });
    this.unlockAchievement('star-work');
    this.settle({ lifeSupport: false });
    return {
      ok: true, changes, fix: !!def.fix, ids, range: def.reveal || 0,
    };
  }

  canBurn() {
    const { save } = this;
    return save.rules >= 4 && getAmount(save, 'hydrogen') >= BURN_HYDROGEN_COST && capFor(save, 'fuel') - getAmount(save, 'fuel') >= 1;
  }

  /** Burns hydrogen straight in the engines. Poor value, but it gets you moving. */
  burnHydrogen() {
    if (!this.canBurn()) return { ok: false };
    trySpend(this.save, 'hydrogen', BURN_HYDROGEN_COST);
    addAmount(this.save, 'fuel', BURN_HYDROGEN_FUEL);
    this.log('star', 'Burned hydrogen for fuel', 'fuel');
    this.settle({ lifeSupport: false });
    return { ok: true };
  }

  repairCost() { return hasTrait(this.save, 'spares') ? 0 : REPAIR_HYDROGEN_COST; }

  canRepair() { return this.save.rules >= 4 && !!this.save.moduleDisabled && getAmount(this.save, 'hydrogen') >= this.repairCost(); }

  repairModule() {
    if (!this.canRepair()) return { ok: false };
    trySpend(this.save, 'hydrogen', this.repairCost());
    this.log('upgrade', `Repaired the ${MODULES[this.save.moduleDisabled.key].label.toLowerCase()}`, 'settings');
    this.save.moduleDisabled = null;
    this.settle({ lifeSupport: false });
    return { ok: true };
  }

  logHaul(planet, hauled, collapsed, passes = 0) {
    const st = this.save.stats;
    const total = Object.values(hauled).reduce((a, b) => a + b, 0);
    st.deepestDrill = Math.max(st.deepestDrill || 0, passes);
    st.biggestHaul = Math.max(st.biggestHaul || 0, total);
    st.totalHauled = (st.totalHauled || 0) + total;
    const what = listAmounts(hauled) || 'nothing';
    const where = planetDesignation(this.currentSystem().name, planet.index);
    if (Object.keys(hauled).length) this.unlockAchievement('first-harvest');
    this.log('harvest', collapsed ? `Shaft collapsed on ${where}, saved ${what}` : `Hauled ${what} from ${where}`, 'harvest', {
      systemId: this.save.position.systemId, planetId: planet.id,
    });
  }

  /** Samples a biosignature: codex entry, a bearing toward the Origin, and first contact if it has a mind. */
  sample(planet) {
    const { save } = this;
    const { life } = planet;
    if (!this.lifeVisible(planet) || save.sampledPlanets[planet.id]) return { ok: false };
    const sys = this.currentSystem();
    save.sampledPlanets[planet.id] = true;
    save.stats.lifeFound += 1;
    const isNew = life.isOrigin ? true : this.recordCodex('biological', `${life.biochemistry}:${life.stage}`);
    const family = life.originFamily || familyOf(life.biochemistry);
    const before = originProgress(save, this.baseSeedInt, family);
    save.lifeDiscoveries[planet.id] = {
      genesisMarkerId: life.genesisMarkerId,
      speciesName: life.speciesName,
      biochemistry: life.biochemistry,
      biochemistryLabel: life.biochemistryLabel,
      stage: life.stage,
      stageLabel: life.stageLabel,
      systemId: sys.id,
    };
    const age = family === 'carbon' && !life.isOrigin && save.rules >= 4 ? genomeAge(distanceLy(sys.pos, getSystem(this.baseSeedInt, this.originId()).pos)) : null;
    this.log('sample', `Sampled ${life.speciesName} on ${planetDesignation(sys.name, planet.index)}`, 'dna', { systemId: sys.id, planetId: planet.id });
    this.unlockAchievement('first-life');
    if (life.biochemistry === 'silicon') this.unlockAchievement('first-silicon-life');

    let contact = null;
    if (life.stage === 'intelligent') {
      this.unlockAchievement('first-intelligent-life');
      if (life.encounter === 'hostile' && hasPerk(save, 'polymer')) {
        contact = { hostile: false, text: 'They want you gone. Whatever they did to the ship, it has already mended.' };
      } else if (life.encounter === 'hostile') {
        disableModule(save, life.hostileModuleKey);
        contact = { hostile: true, text: `They want you gone. Your ${MODULES[life.hostileModuleKey].label.toLowerCase()} is offline for ${save.moduleDisabled.cyclesLeft} cycles.` };
      } else {
        addAmount(save, 'hydrogen', 6);
        addAmount(save, 'food', 6);
        contact = { hostile: false, text: 'They are curious about you. They send up food and hydrogen.' };
      }
    }
    if (life.isOrigin) {
      if (family === 'carbon') {
        if (deduces(save) && !this.save.arrivedKnowing) this.unlockAchievement('deduced');
        save.originFound = true;
        save.stats.originJump = save.stats.jumpsMade;
        this.unlockAchievement('origin-found');
      } else {
        save.originsFound[family] = true;
        this.unlockAchievement('side-origin');
      }
      if (LIFE_FAMILIES.every((f) => isFound(save, f.key))) this.unlockAchievement('all-origins');
      this.log('sample', `Found the Origin of ${LIFE_FAMILIES.find((f) => f.key === family).label.toLowerCase()}`, 'lineage', {
        systemId: sys.id, planetId: planet.id, note: `${FRAGMENTS[originsFound(save).length - 1] || 'The four passages fit together.'}${save.rules >= 4 ? ` ${PERKS[family].label}: ${PERKS[family].effect}` : ''}`,
      });
    }
    const after = originProgress(save, this.baseSeedInt, family);
    this.settle({ lifeSupport: false });
    return {
      ok: true, life, family, needed: after.needed, isNew, contact, bearings: after.count, gainedBearing: after.bearings > before.bearings, age, left: after.left, wasLeft: before.left, deduce: after.deduce, pinpointed: after.pinpointed && !before.pinpointed, origin: !!life.isOrigin,
    };
  }

  previewJump(targetId, { viaWormhole = false } = {}) {
    const from = this.currentSystem();
    const target = getSystem(this.baseSeedInt, targetId);
    const distance = distanceLy(from.pos, target.pos);
    const cost = viaWormhole
      ? computeWormholeJumpCost(this.save, target.hazard)
      : computeJumpCost(this.save, distance, target.hazard, from.star, distanceLy(target.pos, this.homePos()));
    const after = Object.fromEntries(['fuel', 'oxygen', 'food'].map((k) => [k, Math.max(0, getAmount(this.save, k) - cost[k])]));
    return {
      distance, cost, canAfford: canAffordJump(this.save, cost), after, fuelAfter: getAmount(this.save, 'fuel') - cost.fuel,
    };
  }

  /** What the tanks hold on arrival, once the modules have had their cycle. */
  arrivalAfter(cost) {
    const sim = JSON.parse(JSON.stringify(this.runningParts()));
    for (const k of ['fuel', 'oxygen', 'food']) addAmount(sim, k, -cost[k]);
    runModules(sim, 1);
    return { fuel: sim.resources.fuel, oxygen: sim.resources.oxygen, food: sim.resources.food };
  }

  /** How much of a jump's oxygen is only for being far from home. */
  farCost(targetId) {
    const { pos, hazard } = getSystem(this.baseSeedInt, targetId);
    const ly = distanceLy(this.currentSystem().pos, pos);
    return this.previewJump(targetId).cost.oxygen - computeJumpCost(this.save, ly, hazard).oxygen;
  }

  /** The parts of a save that modules and drills work on, for trying things out on a copy. */
  runningParts() {
    const {
      upgrades, resources, buffers, mineralDepletion, sealedSites, scanQuality, rules, originFound, originsFound, moduleDisabled, shipClass, twist,
    } = this.save;
    return {
      upgrades, resources, buffers, mineralDepletion, sealedSites, scanQuality, rules, originFound, originsFound, moduleDisabled, shipClass, twist, drill: null,
    };
  }

  /** Where this run set out from. */
  homePos() { return getSystem(this.baseSeedInt, this.save.stats.systemsVisited[0]).pos; }

  /** The old roads open from here: [{ family, exitId, cost, canAfford, distance }]. */
  roads() { return roadsFrom(this.save, this.baseSeedInt, this.currentSystem()).map((r) => ({ ...r, ...this.previewJump(r.exitId, { viaWormhole: true }) })); }

  /** Takes the old road toward a family's Origin. */
  takeRoad(family) {
    const road = this.roads().find((r) => r.family === family);
    return road ? this.jump(road.exitId, { viaWormhole: true, road: true }) : { ok: false };
  }

  /** Every Origin still to find, with what is known about it. */
  stillOutThere() { return allProgress(this.save, this.baseSeedInt).filter((q) => !q.found); }

  jump(targetId, { viaWormhole = false, road = false } = {}) {
    const { save } = this;
    if (save.drill) this.haulDrill();
    const fromPos = this.currentSystem().pos;
    const target = getSystem(this.baseSeedInt, targetId);
    const { distance, cost, canAfford } = this.previewJump(targetId, { viaWormhole });
    if (!canAfford) return { ok: false };
    const firstVisit = !save.stats.systemsVisited.includes(targetId);
    const wasStranded = save.stranded;
    if (target.isOrigin) this.save.arrivedKnowing = originProgress(save, this.baseSeedInt).pinpointed;
    performJump(save, cost, distance, targetId, this.baseSeedInt);
    if (viaWormhole) save.stats.wormholeJumps += road ? 0 : 1;
    else { save.stats.fuelSpent += cost.fuel; save.stats.lyByFuel += distance; }
    this.justJumped = true;
    const leg = { ly: distance, to: targetId };
    if (road) { /* the old roads are nobody's record */ } else if (viaWormhole) { if (!save.stats.longestWormhole || distance > save.stats.longestWormhole.ly) save.stats.longestWormhole = leg; } else if (!save.stats.longestJump || distance > save.stats.longestJump.ly) save.stats.longestJump = leg;
    if (!save.discoveries[targetId]) save.discoveries[targetId] = { tier: 'long' };
    if (viaWormhole && !road) this.unlockAchievement('first-wormhole-travel');
    this.log('jump', `${road ? 'Took the old road' : viaWormhole ? 'Crossed a wormhole' : 'Jumped'} to ${target.name}`, viaWormhole ? 'wormhole' : 'rocket', { systemId: targetId });
    if (firstVisit && !target.isOrigin && !save.gameOver) save.pendingEvent = rollEvent(save, this.baseSeedInt, targetId, save.originFound ? Infinity : distanceLy(target.pos, getSystem(this.baseSeedInt, this.originId()).pos));
    if (save.pendingEvent?.thread) this.unlockAchievement('old-friends');
    this.view = 'system';
    this.selectedSystemId = null;
    this.selectedPlanetId = null;
    save.stranded = wasStranded;
    const finds = save.gameOver ? [] : this.logLoneStar();
    // performJump already ran the clock; only the endings are left to settle.
    this.settle({ lifeSupport: false });
    return {
      ok: true, fromPos, toPos: target.pos, target, finds, revisit: !firstVisit,
    };
  }

  /** Waits one cycle so modules can work. */
  drift() {
    this.advanceCycle({ oxygen: DRIFT_OXYGEN_DRAW, food: DRIFT_FOOD_DRAW });
    return { ok: true };
  }

  beacon() {
    const wasStranded = this.save.stranded;
    const result = sendDistressBeacon(this.save, this.baseSeedInt);
    if (!result.ok) return result;
    this.log('distress', 'Sent a distress beacon and got emergency fuel', 'beacon');
    if (wasStranded && !this.save.stranded) this.unlockAchievement('survive-stranding');
    this.settle({ lifeSupport: false });
    return result;
  }

  pendingEvent() { return this.save.pendingEvent ? eventById(this.save.pendingEvent.eventId) : null; }

  answerEvent(index) {
    const { save } = this;
    const event = this.pendingEvent();
    const result = resolveChoice(save, this.baseSeedInt, save.pendingEvent, index);
    save.pendingEvent = null;
    if (result.reveal) {
      const { pos } = this.currentSystem();
      const stubs = getSystemsInRadius(this.baseSeedInt, pos, result.reveal);
      result.charted = stubs.filter((s) => !save.discoveries[s.id]).length;
      this.chart(stubs, pos, result.reveal);
    }
    this.log('event', `${event.title}: ${event.choices[index].label.toLowerCase()}`, 'info', {
      systemId: save.position.systemId,
      title: event.title,
      note: result.text,
      changes: Object.fromEntries(Object.entries(result.changes).map(([k, v]) => [k, Math.round(v)]).filter(([, v]) => v)),
    });
    this.settle({ lifeSupport: false });
    return result;
  }

  installUpgrade(key) {
    const { save } = this;
    const upgrade = this.offer().find((u) => u.key === key);
    if (!upgrade || !trySpend(save, 'hydrogen', upgrade.cost)) return { ok: false };
    save.upgrades.push(key);
    save.offersTaken += 1;
    this.log('upgrade', `Installed ${upgrade.label.toLowerCase()}`, upgrade.iconName);
    this.unlockAchievement('first-upgrade');
    this.settle({ lifeSupport: false });
    return { ok: true, upgrade };
  }

  /** Passes on the current three. */
  skipOffer() {
    this.save.offersTaken += 1;
    this.persistSave();
  }

  /** Ends a won run on the player's terms. */
  finishRun() { this.endRun(allFound(this.save) ? 'convergence' : 'origin'); }

  originId(family = 'carbon') { return getOriginSystemId(this.baseSeedInt, family); }

  /** Opens the flight view on a system or planet, from anywhere. */
  flyTo(systemId, planetId = null) {
    this.show('FLIGHT');
    if (systemId === this.save.position.systemId) this.focus(planetId ? 'planet' : 'system', { planetId });
    else this.focus('galaxy', { systemId });
  }
}
