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
  task_3:'线路台切断点名电源，持续 45 秒',
  task_5:'广播塔连续播放交班铃，吸引校长'
};
export type Inquiry={
  finds:number;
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
  destination:Relay|null;
  relayTime:number;
  call:string|null;
  callLeft:number;
};
export function newInquiry(actor:Investigator):Inquiry{
  return {finds:0,caption:'',captionLeft:0,actor,holder:null,paper:'missing',sent:false,handoffs:0,skillCd:0,effect:0,checks:0,
    outage:0,nextOutage:48,relay:null,destination:null,relayTime:0,call:null,callLeft:0};
}
export function objectives(tasks:TaskPoint[]){
  for(const id of ['task_4','task_1','task_0']){
    const t=tasks.find(t=>t.id===id)!;
    if(!t.done)return [t];
  }
  return tasks.some(t=>t.done && t.id in relays)?[]:tasks.filter(t=>t.id in relays);
}
export function progressTitle(tasks:TaskPoint[],c:Inquiry){
  const options=objectives(tasks);
  if(!options.length)return '离站 · 两处闸口已通电';
  if(options.length>1)return c.destination?relays[c.destination]:'任选中继 · 点此切换路线';
  return options[0].id==='task_4'?'核对客运名册':options[0].id==='task_1'?'寻找临时调度单':'核实撤销回执';
}
export function paperLabel(c:Inquiry,units:Unit[]){
  return c.paper==='held'?'原件 · '+units.find(u=>u.id===c.holder)?.name:
    c.paper==='lost'?'原件被扣留':c.paper==='safe'?'原件已带回':'尚无线索原件';
}
export function exchangePartner(c:Inquiry,me:Unit,units:Unit[]){
  return units.filter(u=>u.id!==me.id&&u.role==='civilian'&&mobile(u)&&u.action!=='vault'&&
    (c.holder===me.id||c.holder===u.id)).sort((a,b)=>range(a,me)-range(b,me))[0];
}
export function withinReach(a:Unit,b:Unit){
  return range(a,b)<=2 && hasLineOfSight(a.x,a.z,b.x,b.z);
}
export function sendPossible(c:Inquiry,me:Unit,t:TaskPoint){
  return t.id==='task_0'&&t.done&&!c.sent&&c.holder===me.id&&range(me,t)<=1.8;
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
