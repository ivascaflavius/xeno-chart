// Single source of truth for the save shape. Bump SAVE_VERSION and
// extend validateSave whenever the shape changes.

export const SAVE_VERSION = 5;
const READABLE_VERSIONS = [1, 2, 3, 4, 5]; // older saves are upgraded on load, see normalizeSave()
export const GLOBAL_VERSION = 1;

export function createEmptySave() {
  return {
    version: SAVE_VERSION,
    // Which rules this run was started under. Runs from before version 4 finish
    // under the old ones: bearings reveal the Origin, no veins, old jump costs.
    // Rules 5: air costs more far from home, ships have traits, conditions.
    rules: 5,
    seed: '',
    galaxyName: '',
    difficulty: 'expedition', // 'relaxed' | 'expedition'
    shipName: 'Unnamed Vessel',
    hullColor: 'default',
    shipClass: 'standard',
    createdAt: 0,
    lastPlayedAt: 0,
    cycle: 0,
    position: { systemId: null },
    resources: {
      fuel: 0, charge: 0, oxygen: 0, food: 0,
    },
    buffers: {
      ore: 0, ice: 0, water: 0, hydrogen: 0,
    },
    sensorRange: 0,
    stranded: false,
    distressBeaconsUsed: 0,
    lifeSupportCountdown: null,
    degradedLevel: 0,
    gameOver: false,
    // null | 'life-support' | 'deadlock' | 'origin' | 'convergence' (all four Origins) — which ending applies once gameOver is true.
    gameOverReason: null,
    // Set once the Origin is sampled; the run can still continue afterwards.
    originFound: false,
    // Side Origins found: { silicon: true, ... }
    originsFound: {},
    // 'spiral' for new charts; saves from before version 3 load as 'flat'
    galaxyModel: 'spiral',
    // systemId -> 'good' | 'clean' for scans tuned by hand
    handTuned: {},
    cleanStreak: 0,
    // [{ c: cycle, f: fuel, o: oxygen, d: food, j: 1 if a jump }] for the charts
    track: [],
    // 'YYYY-MM-DD' when this is a daily chart, else null.
    dailyDate: null,
    // 'YYYY-Www' when this is a weekly galaxy, else null.
    weekId: null,
    // The condition it flies under: a key in data/twists.js, or null.
    twist: null,
    // The player's own notes on the map: systemId -> 'pin' | 'out'
    marks: {},
    // systemId -> 'rough' | 'good' | 'clean' — how well its close scan was tuned
    scanQuality: {},
    // The drill in progress: { planetId, pass, hopper: { mineral: amount } } | null
    drill: null,
    // planetId -> 'worked' | 'collapsed' once its one drill session is over
    sealedSites: {},
    // Installed upgrade keys, offers taken so far, and the three on offer now
    upgrades: [],
    offersTaken: 0,
    // { eventId, systemId } while an encounter waits for an answer
    pendingEvent: null,
    seenEvents: [],
    // Story threads left open by encounters: flag -> jumps made when it was set
    story: {},
    // Special stars already used: systemId -> true
    starsUsed: {},
    // Pulsar fixes taken; each one sharpens every bearing
    pulsarFixes: 0,
    // The commission taken for this run: { key, state: 'active' | 'done' | 'failed' } | null
    commission: null,
    // Set when this run is the guided first flight: the last step dismissed by hand
    tutorial: null,
    // { key, cyclesLeft } | null — set by a hostile intelligent-life encounter
    moduleDisabled: null,
    stats: {
      systemsVisited: [],
      lifeFound: 0,
      distanceTraveled: 0,
      jumpsMade: 0,
      longestJump: null,
      longestWormhole: null,
      deepestDrill: 0,
      biggestHaul: 0,
      totalHauled: 0,
      minOxygen: 30,
      bestStreak: 0,
      fuelSpent: 0,
      lyByFuel: 0,
      wormholeJumps: 0,
      drillPasses: 0,
      collapses: 0,
      expectedCollapses: 0,
      // Jumps made when the carbon Origin was sampled. The speed bonus is fixed there.
      originJump: null,
    },
    // systemId -> { tier: 'detected' | 'long' | 'close' }
    discoveries: {},
    // planetId -> { ore, ice, water } cumulative amounts harvested away
    mineralDepletion: {},
    // { x, y, range }[] — where past long-range scans were made, for the starmap's fog trail
    scanHistory: [],
    // planetId -> { genesisMarkerId, speciesName, biochemistry, stage, techTier, systemId } —
    // every life discovery made this expedition, for the Phase 3 lineage-web codex view.
    // genesisMarkerId is only meaningful within this save's own galaxy (it's derived from
    // baseSeedInt), so lineage is tracked per-expedition rather than globally.
    lifeDiscoveries: {},
    // planetId -> true — a biosignature is revealed by the close-range scan itself, but
    // codex/achievement crediting (and any first-contact encounter) waits for a deliberate
    // "take a sample" action, tracked here so it only fires once per planet.
    sampledPlanets: {},
    // { cycle, type, text, iconName, systemId?, planetId? }[], newest last, capped at
    // JOURNAL_MAX_ENTRIES (see gameState.js) — a human-readable log of what happened this
    // expedition, shown in the Journal screen. systemId/planetId (when present) let the
    // Journal screen look up and show the real star/planet portrait next to the entry.
    journal: [],
    // track -> { key: true } — discovered/locked state for the Codex, scoped to this
    // save slot rather than global: each expedition charts its own galaxy, so what you've
    // found in one shouldn't already show as discovered in another.
    codex: {
      stellar: {},
      planetary: {},
      biological: {},
    },
  };
}

/** A fresh install (or a full reset) gets a placeholder identity rather than an empty field to fill in. */
function generateDefaultCommanderName() {
  return `Commander-${Math.floor(1000 + Math.random() * 9000)}`;
}

export function createEmptyGlobal() {
  return {
    version: GLOBAL_VERSION,
    achievements: {},
    commanderName: generateDefaultCommanderName(),
    audio: { enabled: true, volume: 0.5, music: true },
    haptics: { enabled: true },
    // mode: 'auto' | 'low' | 'medium' | 'high'. level, area and at are what Auto found, see render/quality.js
    graphics: { mode: 'auto', cap: false, fps: false, level: null, area: 0, at: 0 },
    installDismissed: false,
    // 'YYYY-MM-DD' -> { score, origin, jumps } — best result per daily chart
    daily: {},
    // 'YYYY-MM-DD' -> true when that day's map was finished on the day, for the streak
    playedOn: {},
    // 'YYYY-Www' -> the same for weekly galaxies
    weekly: {},
    // key -> best value across every run, see systems/records.js
    records: {},
    // One line per finished run, oldest first, for comparisons
    runs: [],
    // True once the guided first flight was finished or skipped
    tutorialDone: false,
    runsStarted: 0,
  };
}

function isPlainObject(v) {
  return typeof v === 'object' && v !== null && !Array.isArray(v);
}

/** Fills in anything an older save lacks, so every reader can rely on the full shape. */
export function normalizeSave(save) {
  const empty = createEmptySave();
  if (save.rules === undefined) save.rules = 3;
  if (save.galaxyModel === undefined) save.galaxyModel = 'flat';
  if (save.distressBeaconsUsed === undefined) save.distressBeaconsUsed = save.distressBeaconUsed ? 1 : 0;
  if (save.gameOverReason === undefined) save.gameOverReason = save.gameOver ? 'life-support' : null;
  for (const [k, v] of Object.entries(empty)) {
    if (save[k] === undefined || (save[k] === null && v !== null)) save[k] = v;
  }
  save.stats = { ...empty.stats, ...save.stats };
  if (save.originFound && save.stats.originJump === null) save.stats.originJump = save.stats.jumpsMade;
  save.buffers = { ...empty.buffers, ...save.buffers };
  save.codex = { ...empty.codex, ...save.codex };
  // Systems scanned before tuning existed count as good scans.
  for (const [id, d] of Object.entries(save.discoveries)) {
    if (d.tier === 'close' && !save.scanQuality[id]) save.scanQuality[id] = 'good';
  }
  save.version = SAVE_VERSION;
  return save;
}

/** Structural check — enough to reject corrupted/foreign JSON before it touches game state. */
export function validateSave(obj) {
  if (!isPlainObject(obj)) return false;
  if (typeof obj.version !== 'number') return false;
  if (!READABLE_VERSIONS.includes(obj.version)) return false;
  if (typeof obj.seed !== 'string') return false;
  if (obj.difficulty !== 'relaxed' && obj.difficulty !== 'expedition') return false;
  if (!isPlainObject(obj.position)) return false;
  if (!isPlainObject(obj.resources)) return false;
  if (!isPlainObject(obj.buffers)) return false;
  if (!isPlainObject(obj.discoveries)) return false;
  if (!isPlainObject(obj.mineralDepletion)) return false;
  if (!isPlainObject(obj.stats) || !Array.isArray(obj.stats.systemsVisited)) return false;
  const numericResourceKeys = ['fuel', 'charge', 'oxygen', 'food'];
  for (const k of numericResourceKeys) {
    if (typeof obj.resources[k] !== 'number') return false;
  }
  return true;
}

export function validateGlobal(obj) {
  if (!isPlainObject(obj)) return false;
  if (typeof obj.version !== 'number') return false;
  if (obj.version !== GLOBAL_VERSION) return false;
  return true;
}
