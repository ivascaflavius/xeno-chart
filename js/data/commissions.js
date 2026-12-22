// Optional goals for one run, three on offer until the first jump. Plain data:
// `progress` returns [have, want] and `broken` says when it can no longer be met.
// `atOrigin` ones are settled only when the carbon Origin is sampled.
export const COMMISSION_SCORE = 150;

const kinds = (o) => Object.keys(o).length;

export const COMMISSIONS = [
  { key: 'no-beacons', label: 'No calls home', text: 'Find the Origin without sending a distress beacon.', atOrigin: true, broken: (s) => s.distressBeaconsUsed > 0 },
  { key: 'light-touch', label: 'Straight there', text: 'Find the Origin in 20 jumps or fewer.', atOrigin: true, progress: (s) => [s.stats.jumpsMade, 20], limit: true, broken: (s) => s.stats.jumpsMade > 20 },
  { key: 'factory-fresh', label: 'Factory fresh', text: 'Find the Origin with no more than one upgrade.', atOrigin: true, progress: (s) => [s.upgrades.length, 1], limit: true, broken: (s) => s.upgrades.length > 1 },
  { key: 'steady-hands', label: 'Steady hands', text: 'Find the Origin without a single collapse.', atOrigin: true, broken: (s) => s.stats.collapses > 0 },
  { key: 'strangers', label: 'Strange company', text: 'Sample life that is not built on carbon.', progress: (s) => [Object.values(s.lifeDiscoveries).filter((d) => !d.biochemistry.startsWith('carbon')).length, 1] },
  { key: 'naturalist', label: 'Naturalist', text: 'Sample 8 species.', progress: (s) => [s.stats.lifeFound, 8] },
  { key: 'perfect-ear', label: 'Perfect ear', text: 'Tune 6 clean signals in a row.', progress: (s) => [s.stats.bestStreak, 6] },
  { key: 'heavy-lift', label: 'Heavy lift', text: 'Bring up 45 units in one haul.', progress: (s) => [Math.floor(s.stats.biggestHaul), 45] },
  { key: 'short-cuts', label: 'Short cuts', text: 'Cross 2 wormholes.', progress: (s) => [s.stats.wormholeJumps, 2] },
  { key: 'stargazer', label: 'Stargazer', text: 'Scan 8 kinds of star.', progress: (s) => [kinds(s.codex.stellar), 8] },
  { key: 'geographer', label: 'Geographer', text: 'Put 60 stars on your chart.', progress: (s) => [kinds(s.discoveries), 60] },
  { key: 'first-words', label: 'First words', text: 'Meet a species that can answer.', progress: (s) => [Object.values(s.lifeDiscoveries).filter((d) => d.stage === 'intelligent').length, 1] },
];
