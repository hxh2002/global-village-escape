import { ok, equal, deepStrictEqual } from 'node:assert/strict';
import { GameLogic, type Input, type Unit } from '../src/core/GameLogic';
import { guideTarget } from '../src/core/Guide';
import { waypoint, range, landing } from '../src/core/Pursuit';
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
  ok(frame<60);ok(tick(g).prompt?.includes('设备登记处'));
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
