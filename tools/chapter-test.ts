import { strict as assert } from 'node:assert';
import { GameLogic, type Unit, type Input } from '../src/core/GameLogic';
import type { Inquiry } from '../src/core/Inquiry';
import { canPlayInfinite,closeChapter,ending, finales, finds, readJournal, saveJournal, type Ending } from '../src/core/NightShift';
import { isWalkable,hasLineOfSight } from '../src/world/MapData';

const idle:Input={mx:0,mz:0,interact:false,sprint:false,skill1:false,skill2:false};
const step=(g:GameLogic)=>{g.update(1/30,idle);return g.getState()};
const storage=Object.getOwnPropertyDescriptor(globalThis,'localStorage');
let payload='{bad JSON',writable=true;
Object.defineProperty(globalThis,'localStorage',{configurable:true,value:{
  getItem:()=>payload,setItem:(_:string,data:string)=>{
    if(!writable)throw Error('private mode');
    payload=data;
  }
}});
assert.equal(readJournal().runs,0);
{
  const s=new GameLogic('civilian',3,false,0).getState();
  s.tasks[1].done=true;
  payload=JSON.stringify({pages:0,runs:0,finds:0,endings:[]});
  assert.ok(saveJournal(s));
  assert.equal(readJournal().documents,2,'a freight slip cannot unlock the passenger list');
  assert.equal(readJournal().pages,0);
  payload=JSON.stringify({pages:1,runs:0,finds:0,endings:[]});
  assert.ok(saveJournal(s));
  assert.equal(readJournal().documents,3,'merge an older list with a new freight slip');
  assert.equal(readJournal().pages,2);
  payload='{bad JSON';
}
for(const [i,p] of finds.entries()){
  // A reachable reading position and a clear line to every prop.
  const g=new GameLogic('civilian',3,false,0);
  const me=(g as unknown as {units:Unit[]}).units[0];
  const near=[[.8,0],[-.8,0],[0,.8],[0,-.8]]
    .map(([dx,dz])=>({x:p.x+dx,z:p.z+dz}))
    .find(({x,z})=>isWalkable(x,z)&&hasLineOfSight(x,z,p.x,p.z));
  assert.ok(near,p.name);
  Object.assign(me,near);
  const s=step(g);
  assert.equal(s.inquiry?.finds,1<<i);
  assert.ok(s.inquiry?.caption.includes(p.name));
  assert.equal(g.drainEvents().filter(e=>e.type==='chime'&&e.cue==='note').length,1);
  for(let j=0;j<130;j++)step(g);
  assert.ok(!g.drainEvents().some(e=>e.type==='chime'&&e.cue==='note'));
  assert.ok(saveJournal(s));
}
assert.equal(readJournal().finds,63);
assert.equal(readJournal().runs,0);

const branches:[number,boolean,boolean,Ending][]=[
  [0,false,false,'dark'],[0,false,true,'echo'],[1,true,false,'paper'],
  [2,false,false,'witness'],[2,false,true,'wire'],[3,true,true,'home'],
  [2,true,true,'home'],[4,true,true,'home']
];
for(const [escaped,safe,sent,id] of branches){
  const g=new GameLogic('civilian',7,false,1);
  const {units,inquiry:c,stats,tasks}=g as unknown as {units:Unit[],inquiry:Inquiry,
    stats:{escaped:number;removed:number};tasks:{done:boolean}[]};
  Object.assign(c,{holder:safe?'civ_0':'civ_3',paper:'held',sent});
  for(const t of [4,1,0,2])tasks[t].done=true;
  units.slice(0,4).forEach((u,i)=>u.state=i<escaped?'escaped':'removed');
  stats.escaped=escaped;stats.removed=4-escaped;
  const s=step(g);
  assert.equal(s.phase,'ended');
  assert.equal(s.inquiry?.holder,null);
  assert.equal(s.inquiry?.paper,safe?'safe':'lost');
  assert.equal(ending(s.inquiry!,s.stats.escaped),id);
  assert.ok(saveJournal(s));
  if(safe||sent)assert.deepEqual(readJournal().crossing,{paper:safe,wire:sent,detained:escaped<2});
}
assert.equal(readJournal().runs,branches.length);
assert.equal(readJournal().pages,4);
const progress=readJournal();
assert.equal(progress.cleared,1);
assert.equal(canPlayInfinite(progress),false);
closeChapter(progress,3);assert.equal(progress.cleared,1);
closeChapter(progress,2);assert.equal(canPlayInfinite(progress),false);
closeChapter(progress,3);assert.equal(canPlayInfinite(progress),true);
assert.deepEqual(readJournal().endings.sort(),Object.keys(finales).sort());
const g=new GameLogic('civilian',12,false,2);
const s=step(g);
assert.equal(s.inquiry?.finds,1);
writable=false;
assert.equal(saveJournal(s),false);
assert.equal(readJournal().pages,4);
assert.equal(readJournal().finds,63);
assert.ok(saveJournal(new GameLogic('civilian',12).getState()));
if(storage)Object.defineProperty(globalThis,'localStorage',storage);
else Reflect.deleteProperty(globalThis,'localStorage');
console.log('v2.5 · 6 field discoveries, 6 endings, replay archive and storage fallback OK');
