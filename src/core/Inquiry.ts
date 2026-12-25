import type { TaskPoint, Unit } from './GameLogic';
import { mobile, range } from './Pursuit';
import { hasLineOfSight } from '../world/MapData';

export const crew = [
  {name:'林秋',job:'图书管理员',skill:'校订',detail:'自动通过接下来两次设施校验，并额外抄录进度。'},
  {name:'玛拉',job:'电报员',skill:'改线',detail:'18 秒内把校验失误和发报的声源转移到广播塔。'},
  {name:'陈守时',job:'修表匠',skill:'短接',detail:'解除当前封锁，18 秒内停电时也能工作，拉闸速度加倍。'},
  {name:'伊莱亚斯',job:'医务员',skill:'急救',detail:'扶起或包扎两米内的队友。附近无人受伤时可自救包扎。'}
] as const;
export type Investigator=0|1|2|3;
export type Paper='missing'|'held'|'lost'|'safe';
export type Relay='task_2'|'task_3'|'task_5';
export const relays:Record<Relay,string>={
  task_2:'信号箱预置两闸 40% 的进度',
  task_3:'泵房切断点名电源，持续 45 秒',
  task_5:'广播塔连续播放交班铃，吸引校长'
};
export type Inquiry={
  finds:number;
  // Updated only on events. Every snapshot keeps its own immutable log.
  log:readonly {at:number;title:string;detail:string}[];
  caption:string;
  captionLeft:number;
  actor:Investigator;
  holder:string|null;
  paper:Paper;
  sent:boolean;
  handoffs:number;
  skillCd:number;
  effect:number;
  checks:number;
  outage:number;
  nextOutage:number;
  relay:Relay|null;
  destination:string|null;
  dispatch:boolean;
  relayTime:number;
  call:string|null;
  callLeft:number;
};
export function newInquiry(actor:Investigator):Inquiry{
  return {finds:0,log:[],caption:'',captionLeft:0,actor,holder:null,paper:'missing',sent:false,handoffs:0,skillCd:0,effect:0,checks:0,
    outage:0,nextOutage:48,relay:null,dispatch:false,destination:null,relayTime:0,call:null,callLeft:0};
}
// The manifest, freight slip and gate circuit have independent owners.
// The two registers identify which passenger and which wire to compare.
export const jobs:Record<string,string>={
  task_4:'查周三的客车名单',task_1:'找周五的交接单',task_0:'查回电，给出口放行',
  task_2:'接电，预开两道闸',task_3:'给闸门接电',task_5:'接电，响铃引开校长'
};
export function objectives(tasks:TaskPoint[]){
  const papers=[tasks[4],tasks[1]].filter(t=>!t.done);
  if(!papers.length&&!tasks[0].done)papers.push(tasks[0]);
  if(!tasks.some(t=>t.done&&t.id in relays))papers.push(tasks[3],tasks[2],tasks[5]);
  return papers;
}
export function currentTask(tasks:TaskPoint[],c:Inquiry){
  const options=objectives(tasks);
  return options.find(t=>t.id===c.destination)??options.find(t=>!t.lockedFor)??options[0];
}
export function progressTitle(tasks:TaskPoint[],c:Inquiry){
  const task=currentTask(tasks,c);
  if(c.dispatch && c.holder==='civ_'+c.actor)return '带交接单去发报';
  if(!task)return '开闸离站';
  return jobs[task.id];
}
export function paperLabel(c:Inquiry,units:Unit[]){
  return c.paper==='held'?'交接单 · '+units.find(u=>u.id===c.holder)?.name:
    c.paper==='lost'?'交接单被扣':c.paper==='safe'?'交接单已带出':'未找到交接单';
}
export function exchangePartner(c:Inquiry,me:Unit,units:Unit[]){
  const called=units.find(u=>u.id===c.call);
  if(called&&mobile(called)&&called.action!=='vault')return called;
  return units.filter(u=>u.id!==me.id&&u.role==='civilian'&&mobile(u)&&u.action!=='vault'&&
    (c.holder===me.id||c.holder===u.id)).sort((a,b)=>range(a,me)-range(b,me))[0];
}
export function withinReach(a:Unit,b:Unit){
  return range(a,b)<=2 && hasLineOfSight(a.x,a.z,b.x,b.z);
}
export function sendPossible(c:Inquiry,me:Unit,t:TaskPoint){
  return t.id==='task_0'&&t.done&&!c.sent&&c.holder===me.id&&range(me,t)<=1.8&&hasLineOfSight(me.x,me.z,t.x,t.z);
}
export function bypass(c:Inquiry){return c.actor===2 && c.effect>0}
export function advanceGrid(c:Inquiry,dt:number){
  c.skillCd=Math.max(0,c.skillCd-dt);
  c.effect=Math.max(0,c.effect-dt);
  c.callLeft=Math.max(0,c.callLeft-dt);
  if(!c.callLeft)c.call=null;
  c.relayTime=Math.max(0,c.relayTime-dt);
  c.nextOutage-=dt;
  if(c.nextOutage<=0){c.nextOutage+=54;c.outage=8}
  else c.outage=Math.max(0,c.outage-dt);
}
