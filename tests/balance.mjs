// How simulated players fare: node tests/balance.mjs [runs]
import { play, playOn, PLAYERS } from './headless.mjs';

const N = Number(process.argv[2]) || 200;
const pick = (list, q) => { const a = list.filter((v) => v !== null).sort((x, y) => x - y); return a.length ? a[Math.floor((a.length - 1) * q)] : '-'; };

for (const [name, player] of Object.entries(PLAYERS)) {
  for (const difficulty of ['expedition', 'relaxed']) {
    if (difficulty === 'relaxed' && name !== 'casual') continue;
    const runs = Array.from({ length: N }, (_, i) => play(`balance-${i}`, player, { difficulty }));
    const won = runs.filter((r) => r.save.originFound);
    const ends = {};
    for (const r of runs) if (!r.save.originFound) { const k = r.save.gameOverReason || 'gave up'; ends[k] = (ends[k] || 0) + 1; }
    const col = (f) => `${pick(won.map(f), 0.5)} (${pick(won.map(f), 0.1)}-${pick(won.map(f), 0.9)})`;
    console.log(`${name}, ${difficulty}: ${Math.round((won.length / N) * 100)}% reach the Origin`, ends);
    console.log(`  jumps ${col((r) => r.save.stats.jumpsMade)}, first bearing ${col((r) => r.log.firstBearing)}, third ${col((r) => r.log.threeBearings)}, certain ${col((r) => r.log.sure)}`);
    console.log(`  stars left at three bearings ${col((r) => r.log.leftAtThree)}, lowest oxygen ${col((r) => Math.floor(r.log.minOxygen))}, lowest food ${col((r) => Math.floor(r.log.minFood))}, upgrades ${col((r) => r.save.upgrades.length)}, beacons ${col((r) => r.save.distressBeaconsUsed)}`);
  }
}

// How the longer game goes for those who keep exploring after a careful win.
const on = Array.from({ length: N }, (_, i) => play(`balance-${i}`)).filter((r) => r.save.originFound).map((r) => playOn(r));
const all = on.filter((r) => r.origins === 4);
console.log(`careful, playing on: ${Math.round((all.length / on.length) * 100)}% find all four Origins`, on.reduce((o, r) => { o[r.origins] = (o[r.origins] || 0) + 1; return o; }, {}));
if (all.length) console.log(`  total jumps ${pick(all.map((r) => r.save.stats.jumpsMade), 0.5)} (${pick(all.map((r) => r.save.stats.jumpsMade), 0.1)}-${pick(all.map((r) => r.save.stats.jumpsMade), 0.9)})`);
