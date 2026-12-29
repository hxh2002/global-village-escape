import { strict as assert } from 'node:assert';
import { GameLogic, type Input, type TaskPoint, type Unit } from '../src/core/GameLogic';
import { type Inquiry, type Investigator, objectives } from '../src/core/Inquiry';
import { guideTarget } from '../src/core/Guide';
import {atStation,stationPath,workingSide} from '../src/world/Worktops';
import {TASKS,resolveCollision,isWalkable} from '../src/world/MapData';
import { range } from '../src/core/Pursuit';

const idle:Input={mx:0,mz:0,interact:false,sprint:false,skill1:false,skill2:false};
function fixture(actor:Investigator=0){
  const g=new GameLogic('civilian',87,false,actor);
  const {units,tasks,inquiry:c}=g as unknown as {units:Unit[];tasks:TaskPoint[];inquiry:Inquiry};
  const u=units[actor];
  const tick=(input:Partial<Input>={},n=1)=>{
    for(let j=0;j<n;j++)g.update(1/30,{...idle,...input});
    return g.getState();
  };
  function complete(index:number){
    const t=tasks[index];
    u.x=t.x;u.z=t.z+.8;t.progress=.999;
    tick({interact:true});
    assert.ok(t.done,t.id+' must be operable');
  }
  return {g,u,c,tasks,units,tick,complete};
}

assert.equal(new GameLogic('civilian').getState().inquiry,null);
for(const actor of [0,1,2,3] as const){
  const {u,c,tick,tasks}=fixture(actor);
  assert.ok(u.isLocal);
  if(actor===3)u.state='injured';
  tasks[4].lockedFor=12;
  tick({ability:true});
  assert.equal(c.skillCd,36);
  if(actor===0)assert.equal(c.checks,2);
  if(actor===1)assert.equal(c.effect,18);
  if(actor===2)assert.equal(tasks[4].lockedFor,0);
  if(actor===3)assert.equal(u.state,'healthy');
}
{
  const {g,u,c,tasks,units,tick,complete}=fixture();
  assert.equal(objectives(tasks)[0].id,'task_4');
  // 只隔离电报的中断与恢复，避免追逐干扰此用例。
  Object.assign(units[4],{x:-26,z:25});
  complete(4);complete(1);
  assert.equal(c.holder,u.id);
  const mate=units[1];mate.x=u.x;mate.z=u.z+.6;
  tick({exchange:true});assert.equal(c.holder,mate.id);
  mate.x=u.x+8;
  tick({exchange:true});assert.equal(c.call,mate.id);
  tick({exchange:true});assert.equal(c.call,null);
  assert.equal(c.holder,mate.id);assert.equal(c.handoffs,1);
  mate.x=u.x;mate.z=u.z+.6;
  tick({exchange:true});assert.equal(c.holder,u.id);assert.equal(c.handoffs,2);
  assert.deepEqual(g.drainEvents().filter(e=>e.type==='passPaper'),[
    {type:'passPaper',from:u.id,to:mate.id},{type:'passPaper',from:mate.id,to:u.id}
  ]);
  complete(0);
  tick({send:true});tick({},30);
  tick({mx:1});assert.equal(c.sent,false);assert.notEqual(u.action,'send');
  tick({send:true});
  c.outage=3;
  const before=u.actionProgress;
  tick({},20);assert.equal(u.actionProgress,before);
  c.outage=0;tick({},190);
  assert.ok(c.sent);
  assert.ok(g.drainEvents().some(e=>e.type==='noise'&&e.strength===42));
  u.state='removed';tick();assert.equal(c.paper,'lost');assert.equal(c.sent,true);
}
for(const relay of [2,3,5]){
  const {c,u,g,complete,tick}=fixture();
  complete(4);complete(1);complete(0);complete(relay);
  const s=g.getState();
  assert.ok(s.exits.every(e=>e.powered));
  assert.equal(c.relay,'task_'+relay);
  if(relay===2)assert.equal(s.exits[1].progress,.4);
  if(relay===3)assert.equal(c.relayTime,45);
  if(relay===5)assert.ok(g.drainEvents().some(e=>e.type==='clank'&&e.source==='decoy'));
  const far=s.exits.find(e=>guideTarget(u,s)?.site!==e)!;
  const chosen=tick({point:far.id});
  assert.equal(guideTarget(u,chosen)?.label,far.label);
  assert.equal(guideTarget(u,chosen)?.verb,'拉闸');
  chosen.exits.find(e=>e.id===far.id)!.open=true;
  assert.equal(guideTarget(u,chosen)?.verb,'撤离');
  u.state='escaped';tick();assert.equal(c.paper,'safe');
}
console.log('v2.4 · all roles, custody chain, interrupted telegram, blackout, relays OK');

// A hand can reach the worktop without the actor walking through it.
for(const t of TASKS){
  const p=workingSide(t);
  atStation(()=>{
    assert.ok(isWalkable(p.x,p.z),t.id+' has no working side');
    assert.ok(range(p,t)+.15<1.36);
    assert.deepEqual(resolveCollision(p.x,p.z),[p.x,p.z]);
    assert.notDeepEqual(resolveCollision(t.x,t.z),[t.x,t.z]);
  });
  assert.deepEqual(resolveCollision(t.x,t.z),[t.x,t.z],'station grid leaked into the arcade');
}

// 无状态注入，全程通过玩家输入行走、校验、发报和撤离。
export function playInquiry(seed:number,actor:Investigator){
  const g=new GameLogic('civilian',seed,false,actor);
  let bearing=0;
  for(let frame=0;frame<15000;frame++){
    const s=g.getState(), c=s.inquiry!,me=s.units[actor];
    if(s.phase==='ended')return s;
    const inp={...idle, skip:true, ability:c.skillCd<=0};
    const target=guideTarget(me,s)!;
    const near=range(me,target.site);
    if(s.skillCheck)inp.interact=s.skillCheck.t>=s.skillCheck.z0;
    else if(me.action==='send'){}
    else if(!c.sent && s.tasks[0].done && c.holder && (!c.dispatch||c.holder===me.id&&range(me,s.tasks[0])<1.7))inp.send=true;
    else if(me.hidden)inp.interact=true;
    else if(near<(target.verb==='撤离'?1.15:1.43)){
      inp.interact=me.action!=='work' && me.action!=='lever';
    }else{
      if(frame%5===0){
        const [nx,nz]=stationPath(me.x,me.z,target.site.x,target.site.z)[0]??[target.site.x,target.site.z];
        bearing=Math.atan2(nx-me.x,me.z-nz);
      }
      inp.mx=Math.sin(bearing);inp.mz=-Math.cos(bearing);
      inp.sprint=s.threat>.4;
    }
    g.update(1/30,inp);g.drainEvents();
  }
  throw Error('chapter never concluded');
}
// Keep the old routes through map revisions, verify all four roles can
// save the original, and exercise loss with and without a backup telegram.
for(const [seed,actor,paper,sent,escaped] of [
  [7,3,'safe',true,3],[18,0,'safe',true,4],[5,2,'safe',true,2],[93,1,'safe',true,3],
  [1,0,'safe',true,4],[88,0,'lost',false,2],[3,2,'safe',true,3],[6,1,'lost',true,2],
  [11,2,'safe',true,2],[24,3,'lost',false,3],[18,2,'lost',true,3],[5,1,'safe',true,1],
] as const){
  const full=playInquiry(seed,actor);
  assert.equal(full.tasksDone,4);
  assert.deepEqual([full.inquiry?.paper,full.inquiry?.sent,full.stats.escaped],[paper,sent,escaped],'route '+seed);
  assert.equal(full.stats.escaped+full.stats.removed,4);
  console.log('Night Shift · input-only route to extraction',seed,actor,full.inquiry?.paper,full.inquiry?.sent,full.stats);
}
