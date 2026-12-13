import { GameLogic } from '../src/core/GameLogic';
const results: Record<string, number> = {};
let totalTime = 0, hides=0, searches=0, jumps=0;
const N = Number(process.argv[2] ?? 40);
const t0 = Date.now();
for (let seed = 1; seed <= N; seed++) {
  const g = new GameLogic('civilian', seed, true);
  const inp = { mx: 0, mz: 0, sprint: false, interact: false, skill1: false, skill2: false };
  const counts: Record<string, number> = {};
  let steps = 0;
  while (g.getState().phase === 'playing' && steps < 60 * 600) {
    g.update(1 / 30, inp);
    for (const e of g.drainEvents()) {
      counts[e.type] = (counts[e.type] ?? 0) + 1;
      if(e.type==='hideIn')hides++;
      if(e.type==='lockerOpen')searches++;
      if(e.type==='clank'&&e.source==='wall')jumps++;
    }
    steps++;
  }
  const s = g.getState();
  results[s.outcome ?? 'none'] = (results[s.outcome ?? 'none'] ?? 0) + 1;
  totalTime += s.time;
  if (seed <= 4) console.log(seed, s.outcome, s.time.toFixed(0) + 's', 'tasks', s.tasksDone, JSON.stringify(s.stats), JSON.stringify({ hit: counts.hit, down: counts.down, pickup: counts.pickup, restrained: counts.restrained, rescued: counts.rescued, freed: counts.freed, gate: counts.gateOpen, scan: counts.scan, lock: counts.lock, hide: counts.hideIn }));
}
console.log({hides,searches,jumps});
console.log('outcomes', results, 'avg match', (totalTime / N).toFixed(0) + 's', 'wall', Date.now() - t0, 'ms');
