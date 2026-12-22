// How simulated players fare: node tests/balance.mjs [runs]
import { play, PLAYERS } from './headless.mjs';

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
