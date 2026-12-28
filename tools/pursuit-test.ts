import { Awareness, inView } from '../src/core/Awareness';
import { ok, equal, deepStrictEqual } from 'node:assert/strict';
import { GameLogic, type Input, type Unit } from '../src/core/GameLogic';
import { guideTarget } from '../src/core/Guide';
import { waypoint, range, landing, visibleThreat } from '../src/core/Pursuit';
import { Stones, stonePosition, stoneRange } from '../src/core/Stones';
import { LOCKERS, isWalkable } from '../src/world/MapData';

const idle:Input={mx:0,mz:0,interact:false,sprint:false,skill1:false,skill2:false};
function tick(g:GameLogic,input:Partial<Input>={},steps=1){
  for(let i=0;i<steps;i++)g.update(1/30,{...idle,...input});
  return g.getState();
}
{
  const stones=new Stones(),u={x:-4,z:26,rot:Math.PI};
  equal(stones.use(u,u.rot,0),'picked');
  equal(stones.use({x:-4,z:28.5},0,.5),'blocked');
  ok(stones.view(u,true).held);
  equal(stones.use(u,u.rot,1),'thrown');
  const f=stones.view(u,true).flight!;
  deepStrictEqual(f.path.map(k=>k.hit),['launch','wall','bounce','rest']);
  ok(f.path[1].z<f.to.z);
  const contacts:string[]=[];
  deepStrictEqual(stones.advance(2,k=>contacts.push(k.hit)),f.to);
  deepStrictEqual(contacts,['wall','bounce','rest']);
  equal(stones.advance(3),null);
  equal(stones.use(f.to,0,3),'picked');
  const free=new Stones();
  equal(free.use({x:0,z:40},0,0),'empty');
}
{
  const guard={x:-4,z:20,rot:Math.PI,role:'custodian' as const};
  const behind={x:-4,z:13},side={x:-4,z:25};
  ok(!inView(guard,behind),'the house obstructs the front cone');
  ok(!inView(guard,side),'no long-range rear sight');
  ok(inView({...guard,rot:0},side));
  const mind=new Awareness(45,4);
  mind.listen(guard,behind,10,1);
  equal(mind.sound(1),null,'the house muffles distant steps');
  mind.listen(guard,behind,34,2);
  const echo=mind.sound(2)!;
  ok(echo&&range(echo,behind)>0);
  mind.listen(guard,{x:-4,z:24},5,2.01);
  deepStrictEqual(mind.sound(2.01),echo,'weak new sound does not replace a stronger clue');
  equal(mind.sound(10),null);
  const task={id:'t',progress:.75,...side};
  mind.observeSites(guard,[task],10);
  equal(mind.progress('t',10),0);
  mind.observeSites({...guard,rot:0},[task],11);
  task.progress=1;
  equal(mind.progress('t',11),.75);
  equal(mind.progress('t',30),0);
  const sight={x:1,z:3};
  mind.observeDanger(sight,31);sight.x=20;
  equal(mind.risk(32)?.x,1);
  equal(mind.risk(35),null);
  equal(new Awareness(45,4).caution,mind.caution);
  ok(new Awareness(46,4).caution!==mind.caution);
}
// Only fixtures use mutable simulation objects. All actions enter through update().
const actors=(g:GameLogic)=>(g as unknown as {units:Unit[]}).units;
{
  const g=new GameLogic('civilian',1);
  const [me,a,b,c,k]=actors(g);
  Object.assign(k,{x:-4,z:20,rot:Math.PI,think:0});
  Object.assign(me,{x:-4,z:13,state:'down'});
  for(const other of [a,b,c])other.state='removed';
  tick(g);
  equal(g.custodian.lastSeen,null);
  ok(g.custodian.pathTarget&&range(me,{x:g.custodian.pathTarget[0],z:g.custodian.pathTarget[1]})>1,
    'a downed target behind a house should not drive pursuit');
  Object.assign(k,{x:-4,z:22,rot:0,think:0});
  Object.assign(me,{x:-4,z:25,state:'healthy'});
  tick(g);equal(g.custodian.lastSeen?.id,me.id);
  Object.assign(me,{x:-4,z:13});
  tick(g);equal(g.custodian.lastSeen?.z,25,'lost sight must freeze the last sighting');
}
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
  Object.assign(k,{x:0,z:2,rot:Math.PI});
  const initial=g.getState().stones;
  ok(initial.nearby);
  const picked=tick(g,{skill1:true}).stones;
  ok(picked.held);equal(picked.ground.length,initial.ground.length-1);
  ok(!g.drainEvents().some(e=>e.type==='clank'));
  Object.assign(u,{x:0,z:20,rot:Math.PI});
  const flight=tick(g,{skill1:true}).stones.flight!;
  ok(flight);ok(Math.abs(range(flight.from,flight.to)-stoneRange)<.01);
  ok(stonePosition(flight,flight.start+.3).y>1.7);
  ok(!tick(g,{skill1:true},6).stones.held);
  ok(!g.drainEvents().some(e=>e.type==='clank'));
  tick(g,{},23);
  const impacts=g.drainEvents().filter(e=>e.type==='clank'&&e.source==='stone');
  equal(impacts.length,2);
  const last=impacts[1];
  ok(last.type==='clank'&&range(last,flight.to)<.001);
  equal(g.getState().stones.ground.length,initial.ground.length-1,'no pickup on pavement');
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
console.log('v2.3 · route, vault, occupied and empty locker, stone impacts, AI memory, orders and skip OK');

{
  const [u,,,,k]=actors(new GameLogic('civilian',1));
  Object.assign(u,{x:0,z:20});Object.assign(k,{x:2,z:20,visible:true});
  equal(visibleThreat(u,k),k);
  equal(visibleThreat(u,{...k,visible:false}),null);
  equal(visibleThreat({...u,hidden:true},k),null);
  equal(visibleThreat(u,{...k,x:11}),null);
  // The kiosk blocks the direction cue even when the actor is revealed.
  equal(visibleThreat({...u,x:-6.7,z:5.8},{...k,x:-2.6,z:5.8}),null);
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
