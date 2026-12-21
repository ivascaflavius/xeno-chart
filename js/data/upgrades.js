// Ship upgrades. Effects are read through systems/upgrades.js, so this file
// stays plain data. `cost` is in hydrogen.
export const UPGRADES = [
  { key: 'long-eyes', label: 'Long eyes', cost: 6, iconName: 'scan', effect: 'Surveys reach 30% further.' },
  { key: 'deep-tank', label: 'Deep tank', cost: 5, iconName: 'fuel', effect: 'Holds 12 more fuel.' },
  { key: 'cell-bank', label: 'Cell bank', cost: 4, iconName: 'charge', effect: 'Holds 14 more charge.' },
  { key: 'second-lung', label: 'Second lung', cost: 5, iconName: 'oxygen', effect: 'Holds 12 more oxygen.' },
  { key: 'seed-vault', label: 'Seed vault', cost: 4, iconName: 'food', effect: 'Holds 12 more food.' },
  { key: 'slow-breath', label: 'Slow breath', cost: 7, iconName: 'lifebuoy', effect: 'Jumps use 1 less oxygen and 1 less food.' },
  { key: 'diamond-bit', label: 'Diamond bit', cost: 6, iconName: 'harvest', effect: 'Drill collapse risk drops by 40%.' },
  { key: 'shock-hopper', label: 'Shock hopper', cost: 5, iconName: 'cargo', effect: 'A collapse costs you a quarter of the haul, not two thirds.' },
  { key: 'wide-hold', label: 'Wide hold', cost: 5, iconName: 'cargo', effect: 'Each cargo bay holds 12 more.' },
  { key: 'ram-scoop', label: 'Ram scoop', cost: 8, iconName: 'star', effect: 'Skims 2 fuel from any living star you arrive at.' },
  { key: 'catalyst', label: 'Catalyst bed', cost: 6, iconName: 'ore', effect: 'The refinery makes a third more fuel per ore.' },
  { key: 'hot-core', label: 'Hot core', cost: 5, iconName: 'charge', effect: 'The reactor makes 6 charge per fuel, not 4.' },
  { key: 'true-pitch', label: 'True pitch', cost: 7, iconName: 'scan', effect: 'Auto-tune always lands a clean signal.' },
  { key: 'plating', label: 'Storm plating', cost: 6, iconName: 'shipClass', effect: 'Flares, radiation and asteroids no longer slow you.' },
  { key: 'gene-compass', label: 'Gene compass', cost: 7, iconName: 'dna', effect: 'Bearings to the Origin are twice as sharp.' },
  { key: 'throat-anchor', label: 'Throat anchor', cost: 6, iconName: 'wormhole', effect: 'Wormhole jumps cost no fuel, and surveys reveal wormholes.' },
];
