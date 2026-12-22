// How simulated players fare: npm run balance, or node tests/balance.mjs [runs]
// Fails when the game has become much easier, harder or less tense than meant.
// The seeds are fixed, so the same code always gives the same answer.
import { play, playOn, PLAYERS } from './headless.mjs';

const N = Number(process.argv[2]) || 200;
const pick = (list, q) => { const a = list.filter((v) => v !== null).sort((x, y) => x - y); return a.length ? a[Math.floor((a.length - 1) * q)] : '-'; };
const wrong = [];
const within = (what, value, [lo, hi]) => { if (!(value >= lo && value <= hi)) wrong.push(`${what} is ${value}, and should be ${lo} to ${hi}`); };

// `wins` in percent; `air` is the lowest oxygen a typical winner sees, of 30.
const ROWS = [
  { name: 'careful', wins: [82, 97], air: [6, 18] },
  { name: 'casual', wins: [75, 95], air: [4, 17] },
  { name: 'careless', wins: [60, 92], air: [0, 10] },
  { name: 'casual', difficulty: 'relaxed', wins: [80, 100], air: [0, 18] },
  { name: 'careful', shipClass: 'scanner', wins: [75, 96], air: [2, 18] },
  { name: 'careful', shipClass: 'efficient', wins: [75, 96], air: [2, 18] },
];
const LABEL = { scanner: 'Scanner', efficient: 'Long-hauler' };

for (const { name, difficulty = 'expedition', shipClass = 'standard', wins, air } of ROWS) {
  const runs = Array.from({ length: N }, (_, i) => play(`balance-${i}`, PLAYERS[name], { difficulty, shipClass }));
  const won = runs.filter((r) => r.save.originFound);
  const ends = {};
  for (const r of runs) if (!r.save.originFound) { const k = r.save.gameOverReason || 'gave up'; ends[k] = (ends[k] || 0) + 1; }
  const col = (f) => `${pick(won.map(f), 0.5)} (${pick(won.map(f), 0.1)}-${pick(won.map(f), 0.9)})`;
  const oxygen = (r) => Math.floor(r.save.stats.minOxygen);
  const title = [name, difficulty, LABEL[shipClass]].filter(Boolean).join(', ');
  const share = Math.round((won.length / N) * 100);
  console.log(`${title}: ${share}% reach the Origin`, ends);
  console.log(`  jumps ${col((r) => r.save.stats.jumpsMade)}, first bearing ${col((r) => r.log.firstBearing)}, third ${col((r) => r.log.threeBearings)}, certain ${col((r) => r.log.sure)}`);
  console.log(`  stars left at three bearings ${col((r) => r.log.leftAtThree)}, lowest oxygen ${col(oxygen)}, lowest food ${col((r) => Math.min(...r.save.track.map((t) => t.d)))}, upgrades ${col((r) => r.save.upgrades.length)}, beacons ${col((r) => r.save.distressBeaconsUsed)}`);
  within(`${title}: share of wins`, share, wins);
  within(`${title}: lowest oxygen`, pick(won.map(oxygen), 0.5), air);
}

// How the longer game goes for those who keep exploring after a careful win.
const on = Array.from({ length: N }, (_, i) => play(`balance-${i}`)).filter((r) => r.save.originFound).map((r) => playOn(r));
const all = on.filter((r) => r.origins === 4);
const share = Math.round((all.length / on.length) * 100);
console.log(`careful, playing on: ${share}% find all four Origins`, on.reduce((o, r) => { o[r.origins] = (o[r.origins] || 0) + 1; return o; }, {}));
if (all.length) console.log(`  total jumps ${pick(all.map((r) => r.save.stats.jumpsMade), 0.5)} (${pick(all.map((r) => r.save.stats.jumpsMade), 0.1)}-${pick(all.map((r) => r.save.stats.jumpsMade), 0.9)})`);
within('all four Origins', share, [60, 98]);

console.log(wrong.length ? `\nOut of bounds:\n${wrong.map((w) => `  ${w}`).join('\n')}` : '\nWithin bounds.');
process.exit(wrong.length ? 1 : 0);
