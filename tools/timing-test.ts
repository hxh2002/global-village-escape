import './handling-test';
import './field-actions-test';
import './footfall-test';
import './story-test';
import './cutaway-test';
import './station-test';
import './atelier-test';
import './six-test';
import './art-upgrade-test';
import './cinema-test';
import './playtest-test';
import './pursuit-test';
import './inquiry-test';
import './south-test';
import './chapter-test';
import { deepStrictEqual, ok } from 'node:assert/strict';
import { GameLogic, type Role } from '../src/core/GameLogic';

const input = { mx: 0, mz: 0, sprint: false, interact: false, skill1: false, skill2: false };
for (const [role, seconds] of [['custodian', 45], ['civilian', 180], ['civilian', 30]] as [Role, number][]) {
  const game = new GameLogic(role, 1, true);
  for (let i = 0; i < seconds * 30; i++) game.update(1/30, input);
  game.drainEvents();
  const before = game.getState();
  game.update(0, input);
  deepStrictEqual(game.getState(), before, 'a redraw must not advance AI');
  deepStrictEqual(game.drainEvents(), []);
  game.update(1/30, input);
  for (const unit of game.getState().units) {
    ok([unit.x, unit.z, unit.speedNow, unit.rot].every(Number.isFinite), unit.id);
  }
  console.log(role, seconds, 'zero-step redraw OK');
}

import { FieldRun } from '../src/core/FieldRun';
import { isWalkable } from '../src/world/MapData';

for (const line of [0,1] as const) {
  const run=new FieldRun(line);
  const s=run.state, u=s.units[0];
  ok(isWalkable(u.x,u.z),'start in the open');
  const types=new Set<string>();
  let cancel=false, fail=false;
  const dt=1/30;
  for (let i=0;i<60*30 && s.phase!=='ended';i++) {
    const t=run.target;
    const walk=Math.hypot(t.x-u.x,t.z-u.z)>1.34;
    const controls={...input};
    if (walk) {
      controls.mx=Math.sin(run.bearing); controls.mz=-Math.cos(run.bearing);
    } else if(s.skillCheck) {
      if(!cancel) { controls.mx=1; cancel=true; }
      else if(!fail) { controls.interact=true; fail=true; }
      else controls.interact=s.skillCheck.t>=s.skillCheck.z0;
    } else if(u.action==='idle') controls.interact=true;
    run.update(dt, controls);
    run.drainEvents().forEach(e=>types.add(e.type));
  }
  console.log(run.route.name, s.tasksDone, run.misses, s.phase, s.time.toFixed(1), [...types]);
  ok(s.phase==='ended' && s.tasksDone===3 && run.misses===1 && cancel && types.has('gateOpen'), 'route should be navigable');
}
