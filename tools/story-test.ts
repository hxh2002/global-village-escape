import { strict as assert } from 'node:assert';
import { direct } from '../src/cinema/Direction';
import { GameLogic, type Input } from '../src/core/GameLogic';
import { currentTask, jobs } from '../src/core/Inquiry';
import { guideTarget } from '../src/core/Guide';
import { investigation, nightClock, outcomeNote, starts, stationHint, tonight } from '../src/core/CaseNotes';
import { documents, family, telegram } from '../src/core/NightShift';

const idle:Input={mx:0,mz:0,interact:false,sprint:false,skill1:false,skill2:false};
assert.equal(nightClock(0),'21:52:00');
assert.equal(nightClock(479.999),'21:59:59');
assert.equal(nightClock(480),'22:00:00');
const script=direct('opening',0);
assert.ok(script.some(t=>t.insert==='family'&&t.who===family.sister&&t.text.includes('药都没带')));
assert.ok(script.some(t=>t.who===family.brother&&t.identity?.includes('刘师傅')));
assert.ok(script.some(t=>t.who.includes('读书会')&&t.text.includes('车次')&&t.text.includes('十点')));
assert.ok(script.some(t=>t.text.includes('乙仓')&&t.text.includes('电报所')));
assert.ok(!JSON.stringify(script).includes('南岸'));
assert.ok(documents[2].body.includes(family.brother));
assert.ok(!documents[2].body.includes(telegram.address));

for(const actor of [0,1,2,3] as const)for(const start of starts){
  const g=new GameLogic('civilian',1,false,actor);
  g.chooseFirstJob(start.id);
  const s=g.getState();
  assert.equal(s.time,0);
  assert.equal(guideTarget(s.units[actor],s)?.site,s.tasks.find(t=>t.id===start.id));
  assert.equal(tonight(s).job,jobs[start.id]);
  assert.ok(!JSON.stringify(tonight(s)).includes('0719'));
  assert.ok(!s.tasks.some(t=>stationHint(s,t.id).includes('南岸')));
  g.update(1/30,idle);
  g.chooseFirstJob(start.id==='task_4'?'task_1':'task_4');
  const next=g.getState();
  assert.equal(currentTask(next.tasks,next.inquiry!).id,start.id,'the opening job is immutable after movement');
}
for(const order of [[4,1],[1,4]]){
  const s=new GameLogic('civilian',18,false,0).getState();
  const c=s.inquiry!;
  s.tasks[order[0]].done=true;
  assert.equal(tonight(s).entries.length,4);
  assert.ok(tonight(s).entries.at(-1)?.body.includes('刘建平'));
  assert.ok(!JSON.stringify(tonight(s)).includes('南岸'));
  s.tasks[order[1]].done=true;
  assert.equal(investigation(s),'谁接走了他？');
  assert.ok(!JSON.stringify(tonight(s)).includes(telegram.address));
  assert.ok(!stationHint(s,'task_0').includes('南岸'));
  c.paper='held';c.holder='civ_1';
  s.tasks[0].done=true;
  assert.ok(tonight(s).entries.at(-1)?.body.includes(telegram.address));
  assert.ok(stationHint(s,'exit_b').includes('接通'));
  c.dispatch=true;
  assert.match(tonight(s).next,/玛拉去发报/);
  c.sent=true;c.dispatch=false;c.paper='lost';c.holder=null;
  assert.ok(outcomeNote(s).includes('电报'));
  assert.equal(investigation(s),'让大家平安回去');
}


// An event changes only subsequent snapshots. Do not leak a future discovery
// into one of the records already on screen when the player opens the book.
{
  const g=new GameLogic('civilian',1,false,0);
  const before=g.getState(),raw=g as unknown as Pick<typeof before,'units'|'tasks'>;
  const t=raw.tasks[1];
  Object.assign(raw.units[0],{x:t.x,z:t.z+.8});
  t.progress=.999;
  g.update(1/30,{...idle,interact:true});
  assert.equal(before.inquiry!.log.length,0);
  const row=g.getState().inquiry!.log[0];
  assert.ok(row.title.includes('林秋')&&row.detail.includes(telegram.number));
  assert.ok(!row.detail.includes('南岸'));
}
console.log('Night Shift · 12 opening assignments, progressive clues, dispatch and diary clock OK');
