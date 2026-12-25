import { ok, equal, deepStrictEqual } from 'node:assert/strict';
import { GameLogic, type Input, type Unit } from '../src/core/GameLogic';
import { guideTarget } from '../src/core/Guide';
import { waypoint, range, landing, visibleThreat } from '../src/core/Pursuit';
import { LOCKERS, isWalkable } from '../src/world/MapData';

const idle:Input={mx:0,mz:0,interact:false,sprint:false,skill1:false,skill2:false};
function tick(g:GameLogic,input:Partial<Input>={},steps=1){
  for(let i=0;i<steps;i++)g.update(1/30,{...idle,...input});
  return g.getState();
}
// Only fixtures use mutable simulation objects. All actions enter through update().
const actors=(g:GameLogic)=>(g as unknown as {units:Unit[]}).units;
{
  const g=new GameLogic('civilian',1);
  let s=g.getState(), frame=0;
  for(;frame<60;frame++){
    const me=s.units[0], target=guideTarget(me,s)!;
    if(range(target.site,me)<=1.5)break;
    const {bearing}=waypoint(me,target.site);
    s=tick(g,{mx:Math.sin(bearing),mz:-Math.cos(bearing)},6);
  }
  ok(frame<60);ok(tick(g).prompt?.includes(guideTarget(s.units[0],s)!.label));
  const u=actors(g)[0];
  Object.assign(u,{x:5.5,z:10.5});
  const end=landing(u)!;ok(end.x>6.4);
  equal(tick(g,{vault:true}).units[0].action,'vault');
  tick(g,{},18);ok(isWalkable(u.x,u.z));equal(range(end,u),0);
  equal(g.getState().canVault,false);
  equal(g.drainEvents().filter(e=>e.type==='clank'&&e.source==='wall').length,1);
}
for(const leave of [false,true]){
  const g=new GameLogic('civilian',1);
  const [u,,,,k]=actors(g),l=LOCKERS[1];
  Object.assign(u,{x:l.x,z:l.z+.55});Object.assign(k,{x:l.x,z:l.z+1.9});
  ok(tick(g,{interact:true}).units[0].hidden);
  if(leave)tick(g,{interact:true});
  tick(g,{},40);
  ok(g.drainEvents().some(e=>e.type==='lockerOpen'));
  equal(u.state==='carried',!leave);
}
{
  const g=new GameLogic('civilian',2);
  const [u,a,,,k]=actors(g);
  Object.assign(u,{x:0,z:20,rot:Math.PI});Object.assign(k,{x:0,z:2,rot:Math.PI});
  tick(g,{skill1:true});tick(g,{},25);
  ok(g.drainEvents().some(e=>e.type==='clank'&&e.source==='decoy'));
  ok(g.getState().lureCd>16);
  ok(g.custodian.investigate);
  a.state='down';
  const s=tick(g,{skill2:true});
  equal(s.order?.target,a.id);ok(s.order?.helper!==u.id);
  equal(tick(g,{skill2:true}).order?.helper,u.id);
  equal(tick(g,{skill2:true}).order,null);
}
{
  const a=new GameLogic('civilian',14),b=new GameLogic('civilian',14);
  for(const g of [a,b])actors(g)[0].state='removed';
  const end=tick(a,{skip:true});
  while(b.getState().phase==='playing')tick(b);
  deepStrictEqual(end,b.getState());
  equal(tick(new GameLogic('civilian',1),{skip:true}).phase,'playing');
}
console.log('v2.3 · route, vault, occupied and empty locker, decoy, orders and skip OK');

{
  const [u,,,,k]=actors(new GameLogic('civilian',1));
  Object.assign(u,{x:0,z:20});Object.assign(k,{x:2,z:20,visible:true});
  equal(visibleThreat(u,k),k);
  equal(visibleThreat(u,{...k,visible:false}),null);
  equal(visibleThreat({...u,hidden:true},k),null);
  equal(visibleThreat(u,{...k,x:11}),null);
  // The kiosk blocks the direction cue even when the actor is revealed.
  equal(visibleThreat({...u,x:-5,z:5},{...k,x:-1,z:5}),null);
}
for(const mode of ['approach','turn','idle','tired','cooldown']){
  const g=new GameLogic('civilian',1);
  const u=actors(g)[0];
  Object.assign(u,{x:4.55,z:10.5,stamina:mode==='tired'?.1:1,vaultCd:mode==='cooldown'?1:0});
  equal(landing(u),null);
  tick(g,{mx:1,vault:true});
  if(mode==='turn'||mode==='idle')tick(g,{mx:mode==='turn'?-1:0});
  tick(g,{mx:1},5);
  equal(u.action==='vault',mode==='approach',mode);
}
{
  const g=new GameLogic('civilian',1),u=actors(g)[0];
  u.stamina=.019;
  for(let i=0;i<40;i++)equal(tick(g,{mx:1,sprint:true}).units[0].action,'walk');
  equal(tick(g,{mx:1,sprint:true},20).units[0].action,'run');
}
console.log('Chase cues, vault buffer and stamina recovery OK');
