import {strict as assert} from 'node:assert';
import {GameLogic, type Input, type Unit} from '../src/core/GameLogic';
import {FieldRun} from '../src/core/FieldRun';
import {Navigation} from '../src/core/Navigation';
import {starts} from '../src/core/CaseNotes';
import {TASKS,LOCKERS} from '../src/world/MapData';
import {range} from '../src/core/Pursuit';

const idle:Input={mx:0,mz:0,sprint:false,interact:false,skill1:false,skill2:false};
function scenario(){
  const game=new GameLogic('civilian',2,false,0);
  const raw=game as unknown as {units:Unit[],skillCheck:unknown};
  const me=raw.units[0];
  const tick=(i:Partial<Input>={})=>{
    game.update(.05,{...idle,...i});
    return game.getState();
  };
  return {game,me,raw,tick};
}

{
  const {me,tick}=scenario();
  tick({mx:.34});const slow=me.speedNow;
  tick({mx:1});assert.ok(slow>.6&&slow<me.speedNow*.55);
  tick({mx:1,mz:1});assert.ok(Math.abs(me.speedNow-3.6)<.001);
  tick();assert.equal(me.speedNow,0);
  const t=TASKS[4];
  Object.assign(me,{x:t.x,z:t.z+1.82});
  tick({mz:-1,interact:true});
  assert.ok(tick({mz:-1}).prompt?.includes('客车'));
  tick({mz:-1});assert.equal(me.action,'work');
  tick({mz:-1});assert.equal(me.action,'work');
  const saved=tick().tasks[4].progress;
  assert.equal(tick({mz:-1}).tasks[4].progress,saved);
  assert.equal(me.action,'walk');
  tick({interact:true,mz:1});
  tick({mz:-1});assert.equal(me.action,'walk');
}
{
  const {game,me,raw,tick}=scenario();
  const t=TASKS[3];
  Object.assign(me,{x:t.x,z:t.z+.9});
  tick({interact:true});
  raw.skillCheck={t:.779,z0:.64,z1:.78,dur:1.15};
  tick({interact:true});
  assert.ok(game.drainEvents().some(e=>e.type==='skillResult'&&e.ok));
  tick({mz:1});
  Object.assign(me,{x:LOCKERS[1].x,z:LOCKERS[1].z+.5});
  tick({mz:-1,interact:true});tick({mz:-1});
  assert.ok(me.hidden);
  tick({mx:1});assert.ok(!me.hidden);
}
{
  const {game,me,raw,tick}=scenario();
  const t=TASKS[4];
  Object.assign(me,{x:t.x,z:t.z+1.82});
  tick({interact:true,mz:-1});
  game.releaseControls();
  for(let n=0;n<3;n++)tick({mz:-1});
  assert.equal(me.action,'walk','a buffered press must not outlive a pause');
  tick({interact:true});
  raw.skillCheck={t:.12,z0:.60,z1:.74,dur:1.15};
  const after=tick({ability:true});
  assert.equal(after.skillCheck,null);
  assert.equal(after.inquiry?.checks,1,'proofread applies to the visible needle');
  assert.ok(after.tasks[4].progress>.18);
}
for(const hz of [20,60])for(const start of starts){
  const {game,me,raw}=scenario();
  game.chooseFirstJob(start.id);
  const nav=new Navigation();
  let trail=nav.update(game.getState());
  for(let f=0;f<25*hz&&!trail?.arrived;f++){
    Object.assign(raw.units[4],{x:-39,z:-26,think:5});
    const i={...idle,follow:f===0};
    nav.steer(i,trail);
    game.update(1/hz,i);
    trail=nav.update(game.getState());
  }
  assert.ok(trail?.arrived&&!trail.following,'arrive at '+start.id+' '+hz+'Hz '+[me.x,me.z]);
  assert.ok(range(me,TASKS.find(t=>t.id===start.id)!)<=1.4);
  assert.ok(game.getState().prompt);
  assert.equal(me.action,'walk','never begin work on arrival');
}
{
  const {game,me,raw}=scenario();
  const nav=new Navigation();
  const begin=()=>nav.steer({...idle,follow:true},nav.update(game.getState()));
  begin();assert.ok(nav.update(game.getState())?.following);
  const turn={...idle,mx:1};
  nav.steer(turn,nav.update(game.getState()));
  assert.deepEqual(turn,{...idle,mx:1});assert.ok(!nav.update(game.getState())?.following);
  begin();Object.assign(raw.units[4],{x:me.x,z:me.z-2,visible:true});
  const warning=nav.update(game.getState());
  assert.ok(warning?.unsafe&&!warning.following);
}
for(const line of [0,1] as const){
  const g=new FieldRun(line);
  const t=g.target,u=g.state.units[0];
  Object.assign(u,{x:t.x,z:t.z+.75});
  g.update(.03,{...idle,mz:-1,interact:true});
  assert.ok(g.state.skillCheck);
  g.state.skillCheck.t=g.state.skillCheck.z1;
  g.update(.05,{...idle,interact:true});
  assert.equal(g.state.tasksDone,1);
}
for(const line of [0,1] as const){
  const g=new FieldRun(line),nav=new Navigation();
  for(let stop=0;stop<4;stop++){
    const t=g.target;
    let trail=nav.update(g.state,t);
    for(let i=0;i<900&&!trail?.arrived;i++){
      const step={...idle,follow:i===0};
      nav.steer(step,trail);
      g.update(1/30,step);
      trail=nav.update(g.state,t);
    }
    assert.ok(trail?.arrived&&g.state.prompt,'assist reaches '+t.label);
    g.update(1/30,{...idle,interact:true});
    for(let i=0;i<110&&!('done' in t?t.done:t.open);i++){
      const sc=g.state.skillCheck;
      g.update(1/30,{...idle,interact:!!sc&&sc.t>=sc.z0});
    }
    assert.ok('done' in t?t.done:t.open);
  }
}
console.log('Handling · analog, buffered press, dodge, locker, last-frame checks, both practices and 6 walks OK');

for(const keepWalking of [false,true]){
  const {tick,raw,me,game}=scenario();
  const ai=raw.units[4];
  Object.assign(ai,{x:me.x,z:me.z-7,think:3,action:'wipe',timer:3});
  const pulse=game as unknown as {scanCd:number;doScan:(u:Unit)=>void};
  pulse.scanCd=0;pulse.doScan(ai);
  assert.equal(game.getState().scanWarning,1.25);
  for(let n=0;n<24;n++)tick({mx:n%2?1:-1});
  assert.equal(me.revealed,0);
  for(let n=0;n<2;n++)tick(keepWalking?{mx:1}:idle);
  assert.equal(me.revealed>0,keepWalking);
  assert.equal(game.getState().scanWarning,undefined);
}
console.log('Roll call · warning, stop to evade, walking reveal OK');
