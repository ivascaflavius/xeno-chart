// Tuning values. Kept in one place so balance passes don't require hunting
// through gameplay logic.

export const GRID_SPACING_LY = 6;
export const SYSTEM_DENSITY = 0.5;

export const BASE_SENSOR_RANGE_LY = 14;

export const BASE_JUMP_FUEL_COST = 3;
export const FUEL_COST_PER_LY = 0.8;
// Past this distance every light-year costs twice as much, so crossing the
// chart in one leap is possible but rarely wise.
export const LONG_JUMP_LY = 14;
// A living star with no planets has clear sky all round it: see data/starActions.js.
export const LONG_LOOK_LY = 26;
export const LONG_LOOK_CHARGE = 10;
export const JUMP_OXYGEN_DRAW = 2;
export const JUMP_FOOD_DRAW = 3;
// Drifting (waiting one cycle so modules can work) and each drill pass both
// cost breathing time, so neither is ever free.
export const DRIFT_OXYGEN_DRAW = 1;
export const DRIFT_FOOD_DRAW = 1;
export const DRILL_OXYGEN_DRAW = 1;
export const WORMHOLE_FLAT_FUEL_COST = 4;

export const LONG_RANGE_SCAN_CHARGE_COST = 3;
export const CLOSE_RANGE_SCAN_CHARGE_COST = 10;

// A stranded ship can call for emergency fuel up to this many times per
// expedition — beyond that, being stranded with no scan/harvest options
// left either is a genuine dead end (see gameState.js's isDeadlocked()).
export const DISTRESS_BEACON_MAX_USES = 3;
export const DISTRESS_BEACON_FUEL_AMOUNT = 10;

export const RESOURCE_CAPS = {
  fuel: 40,
  charge: 40,
  oxygen: 30,
  food: 30,
};

export const BUFFER_CAPS = {
  ore: 30,
  ice: 30,
  water: 20,
  hydrogen: 20,
};

export const STARTING_RESOURCES = {
  fuel: 26,
  charge: 36,
  oxygen: 30,
  food: 30,
};

export const STARTING_BUFFERS = {
  ore: 0,
  ice: 0,
  water: 0,
  hydrogen: 0,
};

// Each module: consumes `input` at `ratePerCycle`, whenever available,
// producing `output` at the given yield. Runs once per elapsed cycle.
export const MODULES = {
  refinery: {
    label: 'Refinery',
    input: 'ore',
    ratePerCycle: 3,
    outputs: { fuel: 3 },
  },
  electrolysis: {
    label: 'Electrolysis Unit',
    input: 'ice',
    ratePerCycle: 3,
    outputs: { oxygen: 2, hydrogen: 1 },
  },
  hydroponics: {
    label: 'Hydroponics Bay',
    input: 'water',
    ratePerCycle: 2,
    outputs: { food: 2, oxygen: 1 }, // plants breathe out
  },
  reactor: {
    label: 'Reactor',
    input: 'fuel',
    ratePerCycle: 1,
    outputs: { charge: 4 },
  },
};

export const LIFE_SUPPORT_COUNTDOWN_CYCLES = 5;

// Longer jumps take longer, so they use more air and food on top of the base draw.
export const JUMP_OXYGEN_PER_LY = 1 / 7;
export const JUMP_FOOD_PER_LY = 1 / 12;
// The recyclers were built for home. Every light-year between the ship and the
// star it set out from makes them work a little less well (rules 5 on), so air
// is easy at first and has to be planned for near the Origin.
export const NEAR_HOME_LY = 20; // no difference this close
export const DEEP_OXYGEN_PER_LY = 1 / 7;
export const DEEP_FOOD_PER_LY = 1 / 13;
// Below these the jump button says so before you press it.
export const THIN_RESERVE = 6;
// Hydrogen as a last resort: burn it for fuel, or to restart a broken module.
export const BURN_HYDROGEN_COST = 5;
export const BURN_HYDROGEN_FUEL = 5;
export const REPAIR_HYDROGEN_COST = 4;

export const RELAXED_PENALTY = {
  sensorRangeMultiplier: 0.7,
  jumpCostMultiplier: 1.3,
};

// `short` is a 1-2 word caption for the Codex grid tile (the full `label`,
// with its parenthetical, is reserved for the hover tooltip). `youngEligible`
// gates the "young/star-forming" visual modifier — only plain
// main-sequence classes make sense as young; an evolved giant or a compact
// remnant does not, regardless of its `stable` flag (which instead governs
// whether a class is eligible for the guaranteed-safe starting system and,
// separately, whether planets can be expected to have survived around it).
export const STAR_CLASSES = [
  {
    key: 'O', label: 'O-type (blue giant)', short: 'O-type', weight: 1, color: '#9db4ff', stable: true, youngEligible: true,
  },
  {
    key: 'B', label: 'B-type (blue-white)', short: 'B-type', weight: 2, color: '#aebfff', stable: true, youngEligible: true,
  },
  {
    key: 'A', label: 'A-type (white)', short: 'A-type', weight: 4, color: '#e3e8ff', stable: true, youngEligible: true,
  },
  {
    key: 'F', label: 'F-type (yellow-white)', short: 'F-type', weight: 6, color: '#fff3d6', stable: true, youngEligible: true,
  },
  {
    key: 'G', label: 'G-type (yellow)', short: 'G-type', weight: 8, color: '#ffe17a', stable: true, youngEligible: true,
  },
  {
    key: 'K', label: 'K-type (orange)', short: 'K-type', weight: 8, color: '#ffb066', stable: true, youngEligible: true,
  },
  {
    key: 'M', label: 'M-type (red dwarf)', short: 'Red Dwarf', weight: 10, color: '#ff8266', stable: true, youngEligible: true,
  },
  {
    key: 'RG', label: 'Red giant', short: 'Red Giant', weight: 1.2, color: '#ff7a5a', stable: true, youngEligible: false,
  },
  {
    key: 'BG', label: 'Blue giant', short: 'Blue Giant', weight: 0.8, color: '#7fa3ff', stable: true, youngEligible: false,
  },
  {
    key: 'BIN', label: 'Binary system', short: 'Binary', weight: 1.5, color: '#ffce7a', stable: true, youngEligible: false,
  },
  {
    key: 'WD', label: 'White dwarf', short: 'White Dwarf', weight: 2, color: '#dce6ff', stable: false, youngEligible: false,
  },
  {
    key: 'NS', label: 'Neutron star (pulsar)', short: 'Pulsar', weight: 1, color: '#c9d8ff', stable: false, youngEligible: false,
  },
  {
    key: 'BH', label: 'Black hole', short: 'Black Hole', weight: 0.5, color: '#0a0a12', stable: false, youngEligible: false,
  },
  {
    key: 'MAG', label: 'Magnetar', short: 'Magnetar', weight: 0.5, color: '#ff7ad9', stable: false, youngEligible: false,
  },
  {
    key: 'SNR', label: 'Supernova remnant', short: 'Remnant', weight: 0.4, color: '#c9a6ff', stable: false, youngEligible: false,
  },
  {
    key: 'ROGUE', label: 'Rogue planet', short: 'Rogue', weight: 1, color: '#4a4a52', stable: false, youngEligible: false,
  },
];

// Chance a stable-class star rolls as "young/star-forming" — a visual
// modifier layered on top of its class, not a separate class, so it composes
// with the existing star-class art rather than doubling the class list.
export const YOUNG_STAR_CHANCE = 0.12;

// Chance any given planet turns out to be a binary pair — two bodies orbiting
// a shared barycenter at that same orbital slot instead of a single world
//. Purely cosmetic/flavor like moons: the companion has no
// separate minerals or harvesting of its own.
export const BINARY_PLANET_CHANCE = 0.07;

// `hasSurfaceWater` gates complex/intelligent life — a
// planet without it can still host microbial/simple life (extremophiles,
// subsurface chemistry), but never anything more advanced, which needs
// liquid (or at least frozen) water to reflect on. Only affects that one
// clamp; it isn't a mineral or a scan-visible stat.
//
// `zones` restricts which orbital zone (see
// procgen/habitability.js's zoneForIndex) a class can generate in: molten
// worlds and hot Jupiters belong close to the star, water-bearing worlds in
// the temperate habitable band, ice/ice-giants out in the cold — a planet is
// only ever rolled from the classes eligible for the zone it actually landed in.
export const PLANET_CLASSES = [
  {
    key: 'rocky', label: 'Rocky', weight: 6, minerals: ['ore'], color: '#a68a6d', hasSurfaceWater: false, zones: ['inner', 'habitable'],
  },
  {
    key: 'molten', label: 'Molten', weight: 3, minerals: ['ore'], color: '#e2603a', hasSurfaceWater: false, zones: ['inner'],
  },
  {
    key: 'ice', label: 'Ice world', weight: 5, minerals: ['ice'], color: '#bfe4f2', hasSurfaceWater: true, zones: ['outer'],
  },
  {
    key: 'ocean', label: 'Ocean world', weight: 4, minerals: ['ice', 'water'], color: '#3f7fb0', hasSurfaceWater: true, zones: ['habitable'],
  },
  {
    key: 'gas-giant', label: 'Gas giant', weight: 5, minerals: ['hydrogen'], color: '#d8b06b', hasSurfaceWater: false, zones: ['inner', 'habitable', 'outer'],
  },
  {
    key: 'barren', label: 'Barren', weight: 4, minerals: ['ore'], color: '#8b8b8b', hasSurfaceWater: false, zones: ['inner', 'outer'],
  },
  {
    key: 'earth-like', label: 'Earth-analogue', weight: 3, minerals: ['ore', 'water'], color: '#3a6ea5', hasSurfaceWater: true, zones: ['habitable'],
  },
  {
    key: 'ice-giant', label: 'Ice giant', weight: 3, minerals: ['ice', 'hydrogen'], color: '#5a9bc2', hasSurfaceWater: false, zones: ['outer'],
  },
  {
    key: 'super-earth', label: 'Super-Earth', weight: 3, minerals: ['ore', 'water'], color: '#5a8a5f', hasSurfaceWater: true, zones: ['inner', 'habitable'],
  },
  {
    key: 'iron', label: 'Iron planet', weight: 2, minerals: ['ore'], color: '#6b6b73', hasSurfaceWater: false, zones: ['inner'],
  },
  {
    key: 'dwarf', label: 'Dwarf planet', weight: 4, minerals: ['ice'], color: '#9a8f8a', hasSurfaceWater: false, zones: ['outer'],
  },
];

// Moon count roll range per planet class — cosmetic only (orbit diagram in
// Scan Detail), no mechanical effect.
export const MOON_COUNT_RANGES = {
  rocky: [0, 2],
  molten: [0, 1],
  ice: [0, 2],
  ocean: [0, 1],
  'gas-giant': [0, 4],
  barren: [0, 2],
  'earth-like': [0, 2],
  'ice-giant': [0, 3],
  'super-earth': [0, 3],
  iron: [0, 1],
  dwarf: [0, 2],
};

// Habitable-zone life bias — planets outside the
// system's habitable orbital-index band still occasionally have life, but
// nowhere near as often as those inside it.
export const HABITABLE_ZONE_LIFE_MULTIPLIER = 1.6;
export const OUTSIDE_HABITABLE_ZONE_LIFE_MULTIPLIER = 0.08;

// `short` is a 1-word Codex grid caption (paired with a LIFE_STAGES `short`
// below to make a 2-word tile caption); `label` stays full-length for tooltips.
export const BIOCHEMISTRY_TYPES = [
  {
    key: 'carbon-dna', label: 'Carbon (DNA)', short: 'Carbon-DNA', weight: 20,
  },
  {
    key: 'carbon-rna', label: 'Carbon (RNA)', short: 'Carbon-RNA', weight: 4,
  },
  {
    key: 'silicon', label: 'Silicon-based', short: 'Silicon', weight: 1,
  },
  {
    key: 'mirror-chirality', label: 'Mirror-chirality', short: 'Mirror', weight: 0.6,
  },
  {
    key: 'invented-polymer', label: 'Invented polymer', short: 'Polymer', weight: 0.3,
  },
];

export const LIFE_STAGES = [
  {
    key: 'microbial', label: 'Microbial', short: 'Microbial', weight: 12,
  },
  {
    key: 'simple', label: 'Simple multicellular', short: 'Simple', weight: 5,
  },
  {
    key: 'complex', label: 'Complex organisms', short: 'Complex', weight: 2,
  },
  {
    key: 'intelligent', label: 'Intelligent', short: 'Intelligent', weight: 0.4,
  },
];

export const BIOSIGNATURE_BASE_CHANCE = 0.12;
// Rolled separately from the stage weights, only on life with surface water,
// so roughly 1 system in 25 is inhabited (it used to be 1 in 330).
export const INTELLIGENT_LIFE_CHANCE = 0.24;

// --- Intelligent life & encounters ---
export const TECH_TIERS = [
  { key: 'pre-industrial', label: 'Pre-industrial', weight: 5 },
  { key: 'industrial', label: 'Industrial', weight: 3 },
  { key: 'post-industrial', label: 'Post-industrial', weight: 2 },
  { key: 'silent', label: 'Silent (signals only)', weight: 1 },
];

// A simple 50/50 outcome, no combat mechanics: hostile disables one random
// module (reusing the existing module-failure/status-dot system) for a set
// number of cycles; peaceful is flavor-only.
export const ENCOUNTER_TYPES = [
  { key: 'peaceful', label: 'Peaceful', weight: 1 },
  { key: 'hostile', label: 'Hostile', weight: 1 },
];
export const HOSTILE_MODULE_DISABLE_CYCLES = 4;

export const SAVE_SLOT_COUNT = 3;
export const SAVE_STORAGE_KEY_PREFIX = 'xeno-voyage:save:slot';
export const GLOBAL_STORAGE_KEY = 'xeno-voyage:global';
// What these keys began with until December 2026, when the game was called
// Xeno-Chart. saveManager.js moves anything it finds there. Keep it: someone
// may come back to an old expedition years later.
export const STORAGE_NAME = 'xeno-voyage:';
export const OLD_STORAGE_NAME = 'xeno-chart:';

// --- Wormholes ---
// Paired via a coarse bucket grid (see procgen/galaxy.js) rather than a
// direct per-system roll, so both endpoints agree on each other without any
// global/non-lazy bookkeeping: a bucket either has a pair or it doesn't, and
// querying either endpoint's system yields the same answer.
// 8x8 cells hold about 32 systems, so one pair each puts a wormhole in
// roughly 1 system in 16 (it used to be 1 in 770).
export const WORMHOLE_BUCKET_CELLS = 8;
export const WORMHOLE_BUCKET_CHANCE = 1;
export const WORMHOLE_SNAP_SEARCH_RADIUS = 3;

// --- Hazards ---
export const HAZARD_TYPES = [
  { key: 'solar-flare', label: 'Solar Flare' },
  { key: 'radiation-zone', label: 'Radiation Zone' },
  { key: 'asteroid-field', label: 'Asteroid Field' },
];
// --- The Origin quest ---
// Each family of life has its own Origin. Carbon is the main quest; the rest
// are rarer and need fewer bearings.
export const LIFE_FAMILIES = [
  {
    key: 'carbon', label: 'Carbon life', short: 'Carbon', chems: ['carbon-dna', 'carbon-rna'], color: '#6ff0c0', needed: 3, first: 'Vita prima', world: 'earth-like', chem: 'carbon-rna',
  },
  {
    key: 'silicon', label: 'Silicon life', short: 'Silicon', chems: ['silicon'], color: '#8fc4ff', needed: 2, first: 'Silex primus', world: 'molten', chem: 'silicon',
  },
  {
    key: 'mirror', label: 'Mirror life', short: 'Mirror', chems: ['mirror-chirality'], color: '#ff8ce4', needed: 2, first: 'Speculum primum', world: 'ocean', chem: 'mirror-chirality',
  },
  {
    key: 'polymer', label: 'Polymer life', short: 'Polymer', chems: ['invented-polymer'], color: '#e8c35a', needed: 2, first: 'Textor primus', world: 'ice', chem: 'invented-polymer',
  },
];
export const SIDE_ORIGIN_SCORE = 250;
export const ALL_ORIGINS_SCORE = 400;
// Each Origin found points toward the ones still missing, to within this many degrees.
export const CRADLE_BEARING_DEG = 13;
// What every carbon genome agrees on. These are true of every chart, and the
// player uses them to cross stars off: see systems/origin.js.
export const ORIGIN_PLANETS = 3;
export const ORIGIN_MAX_FROM_START_LY = 126;
// How old a sampled genome is tells roughly how far its kind has drifted.
export const GENOME_AGES = [
  { key: 'ancient', label: 'Ancient', near: 0, far: 45 },
  { key: 'young', label: 'Young', near: 45, far: 260 },
];
// Within this distance of the Origin the sky and the music begin to change.
export const HOME_GLOW_LY = 35;
// Each pulsar you set your clocks by narrows every bearing.
export const PULSAR_FIX_SPREAD = 0.7;
export const PULSAR_FIX_MAX = 3;
// Hand-tuned scans sharpen the bearings taken in that system.
export const TUNED_SPREAD = { good: 0.8, clean: 0.55 };
export const AUTO_TUNE_EXTRA_CHARGE = 4;
export const CLEAN_SCAN_HYDROGEN = 3;
export const ORIGIN_DISTANCE_CELLS = [15, 19];
export const BEARINGS_TO_PINPOINT = 3;
// Half-width of a sample's bearing cone in degrees, by life stage.
export const BEARING_SPREAD_DEG = {
  microbial: 24, simple: 15, complex: 8, intelligent: 4,
};

// --- Signal tuning (close-range scan) ---
export const SCAN_GOOD_MATCH = 0.72;
export const SCAN_CLEAN_MATCH = 0.93;
export const CLEAN_SCAN_CHARGE_REFUND = 4;
export const CLEAN_SCAN_YIELD_BONUS = 1.25;

// --- Drilling: pass n (0-based) pulls YIELD[n] units and risks RISK[n] ---
export const DRILL_YIELD = [9, 11, 13, 16, 20, 24];
export const DRILL_RISK = [0, 0.07, 0.16, 0.28, 0.42, 0.55];
export const DRILL_COLLAPSE_KEEP = 0.35;
// Some sites hide a rich vein a few passes down: a far bigger pass, and a riskier one.
export const VEIN_CHANCE = 0.22;
export const VEIN_YIELD = 2.2;
export const VEIN_EXTRA_RISK = 0.12;
// "Fill the hold" only takes passes at or under this risk, and stops while there is air left.
export const FILL_MAX_RISK = 0.08;
export const FILL_OXYGEN_FLOOR = 9;
// Each site can be worked once, so it won't use one up for less than this.
export const FILL_MIN_HAUL = 5;

// --- Upgrades: a new offer of three opens at each of these system counts ---
export const UPGRADE_MILESTONES = [3, 6, 10, 15, 21, 28, 36, 45, 55, 66];

export const EVENT_CHANCE = 0.42;

export const HAZARD_CHANCE_EACH = 0.08;
export const SOLAR_FLARE_SCAN_MULTIPLIER = 0.6;
export const RADIATION_ZONE_SCAN_CHARGE_MULTIPLIER = 1.75;
export const ASTEROID_FIELD_FUEL_MULTIPLIER = 1.4;

// --- Achievements — flat list, no tiers. `tier` drives the
// celebration rarity when the achievement unlocks.
export const ACHIEVEMENTS = [
  {
    key: 'origin-found', label: 'Where It Began', description: 'Find the Origin of carbon life.', tier: 'landmark', iconName: 'lineage',
  },
  {
    key: 'commission', label: 'As Agreed', description: 'Complete a commission.', tier: 'notable', iconName: 'check',
  },
  {
    key: 'deduced', label: 'Elementary', description: 'Reach the Origin before the map marks it for you.', tier: 'rare', iconName: 'map',
  },
  {
    key: 'star-work', label: 'Star Turn', description: 'Put a special star to use.', tier: 'minor', iconName: 'star',
  },
  {
    key: 'rich-vein', label: 'Motherlode', description: 'Bring up a rich vein.', tier: 'notable', iconName: 'ore',
  },
  {
    key: 'old-friends', label: 'Old Friends', description: 'Meet someone from an earlier encounter again.', tier: 'notable', iconName: 'info',
  },
  {
    key: 'side-origin', label: 'Not Alone', description: 'Find the Origin of silicon, mirror or polymer life.', tier: 'rare', iconName: 'atom',
  },
  {
    key: 'all-origins', label: 'Complete Map', description: 'Find all four Origins in one galaxy.', tier: 'landmark', iconName: 'galaxy',
  },
  {
    key: 'clean-streak', label: 'In Tune', description: 'Tune five clean signals in a row.', tier: 'notable', iconName: 'scan',
  },
  {
    key: 'clean-scan', label: 'Perfect Pitch', description: 'Tune a clean signal by hand.', tier: 'minor', iconName: 'scan',
  },
  {
    key: 'deep-drill', label: 'One More Pass', description: 'Bring up a haul after five or more drill passes.', tier: 'notable', iconName: 'harvest',
  },
  {
    key: 'first-upgrade', label: 'Refit', description: 'Install a ship upgrade.', tier: 'minor', iconName: 'settings',
  },
  {
    key: 'daily-run', label: 'Same Sky', description: 'Finish a daily map.', tier: 'notable', iconName: 'map',
  },
  {
    key: 'streak', label: 'Regular', description: 'Finish the daily map three days in a row.', tier: 'notable', iconName: 'daily',
  },
  {
    key: 'weekly-run', label: 'Under Conditions', description: 'Finish a weekly galaxy.', tier: 'notable', iconName: 'galaxy',
  },
  {
    key: 'first-pulsar', label: 'First Pulsar', description: 'Discover a neutron star.', tier: 'notable', iconName: 'pulsar',
  },
  {
    key: 'first-life', label: 'First Contact', description: 'Discover a biosignature.', tier: 'rare', iconName: 'dna',
  },
  {
    key: 'first-wormhole', label: 'Through the Looking Glass', description: 'Discover a wormhole.', tier: 'rare', iconName: 'wormhole',
  },
  {
    key: 'first-silicon-life', label: 'Not As We Know It', description: 'Discover silicon-based life.', tier: 'rare', iconName: 'atom',
  },
  {
    key: 'first-harvest', label: 'First Haul', description: 'Harvest minerals for the first time.', tier: 'minor', iconName: 'harvest',
  },
  {
    key: 'ten-systems-mapped', label: 'Cartographer', description: 'Map 10 systems.', tier: 'notable', iconName: 'map',
  },
  {
    key: 'survive-stranding', label: 'Limping Home', description: 'Recover from being stranded.', tier: 'notable', iconName: 'lifebuoy',
  },
  {
    key: 'first-intelligent-life', label: 'First Contact (Intelligent)', description: 'Discover intelligent life.', tier: 'landmark', iconName: 'brain',
  },
  {
    key: 'first-black-hole', label: 'Event Horizon', description: 'Discover a black hole.', tier: 'notable', iconName: 'blackhole',
  },
  {
    key: 'first-magnetar', label: 'Field Lines', description: 'Discover a magnetar.', tier: 'notable', iconName: 'magnetar',
  },
  {
    key: 'first-binary-star', label: 'Double Star', description: 'Discover a binary star system.', tier: 'notable', iconName: 'binaryBadge',
  },
  {
    key: 'first-binary-planet', label: 'Two of a Kind', description: 'Discover a binary planet pair.', tier: 'notable', iconName: 'binaryBadge',
  },
  {
    key: 'first-giant-star', label: 'Giant Among Stars', description: 'Discover a red giant or blue giant.', tier: 'notable', iconName: 'star',
  },
  {
    key: 'first-supernova-remnant', label: 'Stellar Graveyard', description: 'Discover a supernova remnant.', tier: 'notable', iconName: 'remnant',
  },
  {
    key: 'first-rogue-planet', label: 'Wanderer in the Dark', description: 'Discover a rogue planet.', tier: 'notable', iconName: 'planet',
  },
  {
    key: 'first-hot-jupiter', label: 'Scorched Giant', description: 'Discover a hot Jupiter.', tier: 'minor', iconName: 'planet',
  },
  {
    key: 'first-habitable-planet', label: 'New Eden', description: 'Discover a planet in the habitable zone.', tier: 'notable', iconName: 'planet',
  },
  {
    key: 'first-many-moons', label: 'Many Moons', description: 'Discover a planet with 3 or more moons.', tier: 'minor', iconName: 'moons',
  },
  {
    key: 'first-wormhole-travel', label: 'Through the Wormhole', description: 'Travel through a wormhole.', tier: 'notable', iconName: 'wormhole',
  },
];

// --- Ship cosmetics — purely visual, no mechanical effect.
// All available from the start.
export const HULL_COLORS = [
  { key: 'default', label: 'Standard Gray', color: '#c7cbd6' },
  { key: 'teal', label: 'Deep Teal', color: '#5fc9d8' },
  { key: 'gold', label: 'Cartographer Gold', color: '#e8a34c' },
  { key: 'verdant', label: 'Verdant Green', color: '#5fd88a' },
  { key: 'violet', label: 'Wormhole Violet', color: '#b98ce0' },
];

// --- Ship classes. Each has a `trait` of its own, read through systems/setup.js,
// and `caps` that shift what it can carry. Both count from rules 5 on; older runs
// keep only the multipliers, which `before` describes.
export const SHIP_CLASSES = [
  {
    key: 'standard', label: 'Standard', trait: 'spares', caps: {}, note: 'Starts with a stocked hold. Repairs are free.', description: 'Sets out with ore, ice and water aboard, and mends its own modules for nothing.', before: 'Balanced, with no strengths and no gaps.', sensorRangeMultiplier: 1, fuelCostMultiplier: 1,
  },
  {
    key: 'scanner', label: 'Scanner', trait: 'far-sight', caps: { ore: -8, ice: -8, water: -6, hydrogen: -4 }, note: 'Counts planets from afar. Small hold.', description: 'Surveys reach 25% further, and count the planets of every star out to twice that. The hold is small.', before: 'Surveys reach 25% further.', sensorRangeMultiplier: 1.25, fuelCostMultiplier: 1,
  },
  {
    key: 'efficient', label: 'Long-hauler', trait: 'long-legs', caps: { oxygen: -2, food: -2 }, note: 'Long jumps cost no extra. Thin on air.', description: 'Jumps use 20% less fuel, and long ones no longer cost double. Oxygen and food tanks hold 2 less.', before: 'Jumps use 20% less fuel.', sensorRangeMultiplier: 1, fuelCostMultiplier: 0.8,
  },
];
export const STANDARD_SPARES = { ore: 9, ice: 9, water: 6 };
export const FAR_SIGHT = 2; // how many times survey range the scanner ship can count planets
