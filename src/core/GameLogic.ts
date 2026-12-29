import {atStation,furniture,workingSide} from '../world/Worktops';
import {advanceGait,type Gait} from './Gait';
import { Awareness, inView } from './Awareness';
import { Stones, type StoneView } from './Stones';
import type { FirstJob } from './CaseNotes';
import {districts} from '../world/Districts';
import { cordon, lockRadius, quickPace, quickTiming, type Quick } from './Quick';
import {canSee,observer} from './Sight';
import { elevation } from '../world/Levels';
import { finds, telegram } from './NightShift';
import { type Inquiry, type Investigator, type Relay, newInquiry, crew, jobs, currentTask, advanceGrid, objectives, relays, bypass, exchangePartner, withinReach, sendPossible } from './Inquiry';
import { departed, mobile, needsHelp, range, landing, approachingWall, type Order, type Jump, type Point } from './Pursuit';
import { Approach, stride } from './Handling';
import { createSkillCheck, inBand } from './SkillCheck';
/**
 * GameLogic.ts v2 — 4v1 对局模拟（与渲染完全解耦）
 *
 * 规则对应设定集 §8：
 *  平民：正常 → 受伤 → 失能(倒地) → 被搬运 → 拘束 → 获救 / 转运(出局)
 *  6 处设施完成任意 4 处 → 两处出口通电 → 拉闸 12s → 闸门开启 → 撤离
 *  逃出 3–4 人平民胜，2 人平局，0–1 人监护者胜
 *  监护者技能：「点名」区域扫描 / 「封锁」关闭一处设施
 *
 * 所有坐标读取 world/MapData.ts（碰撞、视线、寻路共用一份数据）。
 */
import {
  withinLayout, LOCKERS, RESTRAINTS, LAMPS,
  resolveCollision, findPath, cornerAim, hasLineOfSight, PLATFORM,
} from '../world/MapData';

export type Role = 'civilian' | 'custodian';
export type CivState = 'healthy' | 'injured' | 'down' | 'carried' | 'restrained' | 'removed' | 'escaped';
export type Action =
  | 'idle' | 'walk' | 'run' | 'crawl' | 'work' | 'rescue' | 'heal' | 'lever' | 'hide'
  | 'send' | 'vault' | 'carry' | 'swing' | 'wipe' | 'pickup' | 'place' | 'search' | 'struggle';
export type Surface = 'gravel' | 'wood' | 'metal';

export interface Unit {
  id: string;
  role: Role;
  name: string;
  charIndex: number;      // 0–3 平民外观，4 = 校长
  x: number; z: number; rot: number;
  state: CivState;
  vault: number;
  action: Action;
  gait?:Gait;
  speedNow: number;       // 当前实际速度（动画用）
  cornerLook?: number;     // 弯前视线偏角，仅用于骨架
  hidden: boolean;        // 藏在储物柜
  lockerId: string | null;
  carriedBy: string | null;
  carrying: string | null;
  postId: string | null;
  restraintLeft: number;  // 秒
  restraintMax: number;
  restraintCount: number;
  actionProgress: number; // 0–1（救援/治疗/拉闸等）
  stamina: number;        // 0–1
  revealed: number;       // 被「点名」标记剩余秒
  visible: boolean;       // 对本地玩家是否可见（服务器可见性规则的单机版）
  assignment?:string;
  isLocal: boolean;
}

export interface TaskPoint {
  id: string; label: string; x: number; z: number; rot: number;
  active?:number; progress: number; done: boolean; workers: number; lockedFor: number;
}
export interface ExitPoint {
  id: string; label: string; x: number; z: number;
  powered: boolean; progress: number; open: boolean;
}
export interface Post { id: string; x: number; z: number; occupant: string | null }

export type MatchPhase = 'playing' | 'ended';
export type Outcome = 'civilian_win' | 'draw' | 'custodian_win';

export interface SkillCheck { t: number; dur: number; z0: number; z1: number }

export type GameEvent =
  | { type:'actionStart' }
  | { type:'passPaper'; from:string; to:string }
  | { type:'chime'; cue:'note'|'school'|'power'|'radio' }
  | { type: 'stone'; action:'picked'|'thrown' }
  | { type: 'clank'; x:number; z:number; source:'wall'|'decoy'|'locker'|'stone';height?:number;strength?:number }
  | { type: 'step'; id: string; x: number; z: number; heavy: boolean; surface: Surface }
  | { type: 'taskTick'; id: string }
  | { type: 'taskDone'; taskId: string; x: number; z: number }
  | { type: 'exitsPowered' }
  | { type: 'gateOpen'; exitId: string }
  | { type: 'swing'; id: string }
  | { type: 'hit'; id: string; x: number; z: number }
  | { type: 'down'; id: string }
  | { type: 'pickup'; id: string }
  | { type: 'restrained'; id: string; postId: string }
  | { type: 'removed'; id: string }
  | { type: 'rescued'; id: string }
  | { type: 'healed'; id: string }
  | { type: 'escaped'; id: string }
  | { type: 'freed'; id: string }
  | { type: 'noise'; x: number; z: number; strength: number }
  | { type: 'scan'; x: number; z: number; r: number }
  | { type: 'lock'; taskId: string }
  | { type: 'skillCheck' }
  | { type: 'skillResult'; ok: boolean }
  | { type: 'hideIn'; id: string; lockerId: string }
  | { type: 'lockerOpen'; lockerId: string };

export interface Input {
  follow?:boolean; point?:string; route?:boolean; ability?:boolean; exchange?:boolean; send?:boolean;
  vault?:boolean; skip?:boolean;
  mx: number; mz: number;      // 归一化移动向量（屏幕上方 = -z）
  sprint: boolean;
  interact: boolean;           // 本帧按下
  skill1: boolean;             // 逃生者捡石或投石，监护者点名
  skill2: boolean;             // 监护者：封锁
}

export interface MatchState {
  pendingPage?:number;
  scanWarning?:number;
  checkSoon?:boolean;
  trail?: import('./Navigation').Trail;
  inquiry:Inquiry|null;
  order: Order|null;
  heard: Point|null;
  message:string;
  stones:StoneView;
  canVault:boolean;
  phase: MatchPhase;
  outcome: Outcome | null;
  time: number; timeLeft: number;
  tasksDone: number; tasksNeeded: number;
  tasks: TaskPoint[]; exits: ExitPoint[]; posts: Post[];
  units: Unit[];
  threat: number;              // 本地平民感受的静电预警 0–1
  skillCheck: SkillCheck | null;
  prompt: string | null;       // 情境交互提示
  cd: { scan: number; lock: number; scanMax: number; lockMax: number };
  stats: { escaped: number; removed: number; hits: number; rescues: number };
}

// ── 常量（设定集 §8.5 测试基准）──────────────────────────────────────
const MATCH_TIME = 480;
const TASKS_NEEDED = 4;
const TASK_SOLO_TIME = 32;
const GATE_TIME = 12;
export const CIV_SPEED = 3.6, CIV_SPRINT = 4.8, CUST_SPEED = 4.2;
const INJ_BURST = 5.4, CRAWL = 0.55, CUST_CARRY = 3.7, CUST_WIPE = 1.4;
const INTERACT_R = 1.5;
const SWING_RANGE = 1.75, SWING_WIND = 0.32;
const RESTRAIN_FIRST = 35, RESTRAIN_SECOND = 18;
const RESCUE_TIME = 3.2, HEAL_TIME = 4.5, PICKUP_TIME = 0.9, PLACE_TIME = 1.2;
const CARRY_STRUGGLE = 15;
const SCAN_CD = 26, SCAN_R = 10, SCAN_REVEAL = 5;
const LOCK_CD = 32, LOCK_TIME = 15;
const THREAT_R = 15;


const NAMES = ['林秋', '玛拉', '陈守时', '伊莱亚斯'];

interface Internal extends Unit {
  jump: Jump|null;
  vaultCd:number;
  path: [number, number][];
  pathTarget: [number, number] | null;
  repath: number;
  previousX:number;previousZ:number;
  timer: number;          // 通用动作计时
  swingCd: number;
  burst: number;          // 受击后加速剩余
  protect: number;        // 获救后保护
  carryTime: number;
  // AI
  mind:Awareness;
  think: number;
  goal: string;
  lastSeen: { id: string; x: number; z: number; t: number } | null;
  investigate: [number, number] | null;
  linger: number;
  aiFailAcc: number;
  hideFor: number;
}

const dist = (ax: number, az: number, bx: number, bz: number) => Math.hypot(ax - bx, az - bz);
const clear=(a:Point,b:Point)=>hasLineOfSight(a.x,a.z,b.x,b.z);
const angTo = (ax: number, az: number, bx: number, bz: number) => Math.atan2(bx - ax, bz - az);
const wrap = (a: number) => Math.atan2(Math.sin(a), Math.cos(a));

export function surfaceAt(x: number, z: number): Surface {
  const floor=elevation(x,z);
  if(floor)return floor<0?'metal':'wood';
  if (x > PLATFORM.x0 && x < PLATFORM.x1 && z > PLATFORM.z0 && z < PLATFORM.z1) return 'wood';
  if (z < -24) return 'metal';
  return 'gravel';
}

export class GameLogic {
  readonly localId: string;
  readonly localRole: Role;
  private units: Internal[] = [];
  private tasks: TaskPoint[];
  private exits: ExitPoint[];
  private posts: Post[];
  private lockers = LOCKERS.map(l => ({ ...l, occupant: null as string | null }));
  private time = 0;
  private inquiry:Inquiry|null;
  private order: Order|null=null;
  private stones:Stones;
  readonly district:typeof districts[number];
  private approach = new Approach();
  private vaultUntil=0;
  private winded=false;
  private heard:(Point & {until:number})|null=null;
  private searchSite:string|null=null;
  private searchUntil=0;
  private notice='';
  private noticeUntil=0;
  private phase: MatchPhase = 'playing';
  private outcome: Outcome | null = null;
  private events: GameEvent[] = [];
  private powered = false;
  private reservedUntil=38;
  private reservedId='task_4';
  private skillCheck: SkillCheck | null = null;
  private nextCheck = 5;
  private scanCd = 6;
  private scanPulse:(Point & {at:number})|null=null;
  private lockCd = 10;
  private prompt: string | null = null;
  private stats = { escaped: 0, removed: 0, hits: 0, rescues: 0 };
  private rng: () => number;
  private readonly decisionSeed:number;

  /** autopilot=true 时本地单位也交给 AI（主菜单背景演示 / 自动测试） */
  autopilot = false;

  private talentCd=0;
  get talentLeft(){return this.talentCd}
  private get timeLimit(){return this.quick?quickTiming.limit:MATCH_TIME}
  private get gateTime(){return this.quick?quickTiming.gate:GATE_TIME}
  private get scanRange(){return this.quick?.boss===0?17:SCAN_R}
  private get scanDelay(){return this.quick?.boss===3?12:SCAN_CD}
  constructor(localRole: Role, seed = Date.now() % 100000, autopilot = false, actor?:Investigator, readonly quick?:Quick) {
    this.inquiry=localRole==='civilian'&&actor!==undefined?newInquiry(actor):null;
    this.autopilot = autopilot;
    this.localRole = localRole;
    this.localId = localRole === 'civilian' ? 'civ_'+(quick?quick.runner%4:this.inquiry?.actor??0) : 'custodian';
    this.decisionSeed=seed;
    let s = seed | 0;
    this.rng = () => { s = (s + 0x6D2B79F5) | 0; let t = Math.imul(s ^ (s >>> 15), 1 | s); t = (t + Math.imul(t ^ (t >>> 7), 61 | t)) ^ t; return ((t ^ (t >>> 14)) >>> 0) / 4294967296; };

    const district=districts[quick?.district??0]??districts[0];
    this.district=district;
    this.stones=new Stones(quick?district.cover:furniture);
    this.tasks = district.sites.map(t => ({ id: t.id, label: t.label ?? '', x: t.x, z: t.z, rot: t.rot ?? 0, progress: 0, done: false, workers: 0, lockedFor: 0 }));
    this.exits = district.exits.map(e => ({ id: e.id, label: e.label ?? '', x: e.x, z: e.z, powered: false, progress: 0, open: false }));
    this.posts = RESTRAINTS.map(p => ({ id: p.id, x: p.x, z: p.z, occupant: null }));

    district.crew.forEach(([x, z], i) => this.units.push(this.mkUnit(`civ_${i}`, 'civilian', NAMES[i], i, x, z)));
    this.units.push(this.mkUnit('custodian', 'custodian', '校长', 4, ...district.hunter));
    for (const u of this.units) u.isLocal = u.id === this.localId;
    if(quick){
      this.custodian.name=quick.bossName;
      this.units[quick.runner%4].name=quick.name;
    }
    this.inDistrict(()=>this.updateVisibility());
  }
  inDistrict<T>(visit:()=>T){return this.quick?withinLayout(this.district.cover,visit):atStation(visit)}

  private mkUnit(id: string, role: Role, name: string, charIndex: number, x: number, z: number): Internal {
    return {
      mind:new Awareness(this.decisionSeed,charIndex),
      id, role, name, charIndex, x, z, rot: Math.PI, state: 'healthy', action: 'idle', speedNow: 0,
      hidden: false, lockerId: null, carriedBy: null, carrying: null, postId: null,
      restraintLeft: 0, restraintMax: 1, restraintCount: 0, actionProgress: 0, stamina: 1,
      revealed: 0, visible: true, isLocal: false,
      jump:null,vault:0,vaultCd:0,
      path: [], pathTarget: null, repath: 0, previousX:x, previousZ:z, timer: 0, swingCd: 0, burst: 0, protect: 0,
      carryTime: 0, think: this.rng() * 0.3, goal: '', lastSeen: null, investigate: null,
      linger: 0, aiFailAcc: 0, hideFor: 0,
    };
  }

  // ── 公共接口 ──────────────────────────────────────────────────────
  releaseControls(){this.approach.clear();this.vaultUntil=0}

  chooseFirstJob(job:FirstJob){
    if(!this.inquiry||this.time>0)return;
    this.reservedId=job;
    this.inquiry.destination=job;
  }

  drainEvents(): GameEvent[] { const e = this.events; this.events = []; return e; }

  get custodian(): Internal { return this.units[this.units.length - 1]; }
  private get civs(): Internal[] { return this.units.slice(0, 4); }
  private unit(id: string | null) { return id ? this.units.find(u => u.id === id) ?? null : null; }
  private emit(e: GameEvent) { this.events.push(e); }

  update(dt:number,input:Input){this.inDistrict(()=>this.advance(dt,input))}
  private advance(dt: number, input: Input) {
    // 渲染预热、重复的帧时间戳不能推进 AI，也不能用零时长计算移动速度。
    if (this.phase !== 'playing' || !(dt > 0)) return;
    dt = Math.min(dt, 0.05);
    if(input.skip && departed(this.unit(this.localId)!)){
      this.fastForward();
      return;
    }
    // Consume only the remaining time, including a rounding tail at 30/60 Hz.
    if(this.quick&&this.time+dt>=this.timeLimit-1e-9)dt=this.timeLimit-this.time;
    this.time += dt;
    this.talentCd=Math.max(0,this.talentCd-dt);
    if(this.inquiry)this.advanceInquiry(this.inquiry,dt);
    this.stones.advance(this.time,k=>{
      const strength=k.hit==='wall'?25:k.hit==='bounce'?34:16;
      this.emit({type:'clank',source:'stone',x:k.x,z:k.z,height:k.y,strength});
      this.noise(k.x,k.z,strength);
    });
    if(this.order){
      const target=this.unit(this.order.target), helper=this.unit(this.order.helper);
      if(!target||!needsHelp(target)||!helper||!mobile(helper))this.order=null;
    }
    this.prompt = null;

    const cust = this.custodian;
    // 计时器
    for (const t of this.tasks) if (t.lockedFor > 0) t.lockedFor = Math.max(0, t.lockedFor - dt);
    this.scanCd = Math.max(0, this.scanCd - dt);
    this.lockCd = Math.max(0, this.lockCd - dt);
    for (const u of this.units) {
      u.previousX=u.x;u.previousZ=u.z;
      u.cornerLook = 0;
      u.revealed = Math.max(0, u.revealed - dt);
      u.swingCd = Math.max(0, u.swingCd - dt);
      u.burst = Math.max(0, u.burst - dt);
      u.vaultCd=Math.max(0,u.vaultCd-dt);
      u.protect = Math.max(0, u.protect - dt);
    }

    // 本地 / AI 控制
    for (const u of this.units) {
      if (u.jump) { this.advanceVault(u,dt); continue; }
      if (u.isLocal && !this.autopilot) this.controlLocal(u, input, dt);
      else if (u.role === 'civilian') this.aiCivilian(u, dt);
      else this.aiCustodian(u, dt);
    }

    if(this.scanPulse&&this.time>=this.scanPulse.at){
      if(this.inquiry?.relay!=='task_3'||!this.inquiry.relayTime)this.detectMotion(this.scanPulse);
      this.scanPulse=null;
    }
    this.updateCustodianSwing(cust, dt);
    this.updateCarry(cust, dt);
    this.updateTasks(dt);
    this.updateRestraints(dt);
    this.updateFootsteps(dt);
    this.updateVisibility();
    this.checkEnd();
    if(this.inquiry?.holder){
      const holder=this.unit(this.inquiry.holder)!;
      if(departed(holder)){
        this.inquiry.paper=holder.state==='escaped'?'safe':'lost';
        const result=holder.state==='escaped'?holder.name+'带出了交接单':holder.name+'被带走，交接单被扣';
        this.note(result,this.inquiry.sent?'学校还留着电报。':holder.state==='escaped'?'原件能交给刘老师了。':'学校没收到电报。');
        this.tell(result);
        this.inquiry.holder=null;this.inquiry.call=null;this.inquiry.dispatch=false;
      }
    }
  }

  private note(title:string,detail:string){
    const c=this.inquiry;
    if(c)c.log=[...c.log.slice(-23),{at:this.time,title,detail}];
  }

  private tell(text:string,duration=2.8){
    this.notice=text; this.noticeUntil=this.time+duration;
  }

  /** 按原规则跑完余局，离场角色不会被重新交给 AI。 */
  private fastForward(){
    const idle={mx:0,mz:0,interact:false,sprint:false,skill1:false,skill2:false};
    while(this.phase==='playing'){
      this.update(1/30,idle);
      this.events.length=0;
    }
  }

  private advanceInquiry(c:Inquiry,dt:number){
    const last=c.relayTime,off=c.outage;
    advanceGrid(c,dt);
    c.captionLeft=Math.max(0,c.captionLeft-dt);
    if(!c.captionLeft)c.caption='';
    const me=this.unit(this.localId)!;
    if(c.call&&!mobile(this.unit(c.call)!)){c.call=null;c.callLeft=0}
    if(!departed(me)){
      const say=(text:string,cue:'note'|'school'|'power'|'radio')=>{
        c.caption=text;c.captionLeft=3.8;this.emit({type:'chime',cue});
      };
      if(off<=0&&c.outage>0)say('站务广播　“切换线路，八秒后恢复供电。”','power');
      else if(off>0&&!c.outage)say('站务广播　“供电恢复。”','radio');
      else if(this.time>=1.6&&this.time-dt<1.6)say('站务广播　“十点封站。请把旧单据装车，随夜班车送走。”','radio');
      else if(this.time>=420&&this.time-dt<420)say('站务广播　“还有一分钟封站，请尽快离开。”','radio');
      else if(mobile(me)&&!c.caption){
        const i=finds.findIndex((p,j)=>!(c.finds & (1<<j)) && range(p,me)<3.4 &&
          hasLineOfSight(me.x,me.z,p.x,p.z));
        if(i>=0){c.finds|=1<<i;say(finds[i].name+'　'+finds[i].text,'note');c.captionLeft=7}
      }
    }
    if(c.relay==='task_5'&&Math.floor(last/5)>Math.floor(c.relayTime/5)){
      this.clank(this.tasks[5],'decoy',65);
    }
  }

  private trace(t:TaskPoint,strength:number){
    const c=this.inquiry;
    if(c?.actor===1&&c.effect>0)this.clank(this.tasks[5],'decoy',55);
    else this.noise(t.x,t.z,strength);
  }

  private ability(u:Internal,c:Inquiry){
    if(c.skillCd>0){this.tell(crew[c.actor].skill+'还要等 '+Math.ceil(c.skillCd)+' 秒',1.3);return}
    if(c.actor===0){
      c.checks=2;
      if(this.skillCheck&&u.action==='work'){
        this.skillCheck=null;this.nextCheck=0;
      }
    }
    if(c.actor===1||c.actor===2)c.effect=18;
    if(c.actor===2)for(const t of this.tasks)t.lockedFor=0;
    if(c.actor===3){
      const other=this.civs.filter(o=>o!==u&&!o.hidden&&withinReach(o,u)&&(o.state==='injured'||o.state==='down'))
        .sort((a,b)=>Number(b.state==='down')-Number(a.state==='down'))[0]??u;
      if(other.state==='healthy'){this.tell('两米内无人需要急救');return}
      if(other.state==='down'){other.state='injured';other.action='idle';other.protect=2}
      else other.state='healthy';
      this.emit({type:'healed',id:other.id});
    }
    c.skillCd=36;
    this.tell(crew[c.actor].skill+' · '+['下两次自动校验','信号转至广播塔','已跨接备用电源','已处理伤势'][c.actor]);
  }

  private exchange(u:Internal,c:Inquiry){
    if(c.paper!=='held')return;
    const friend=exchangePartner(c,u,this.civs);
    if(!friend){this.tell('暂时没有可交接的同伴');return}
    c.dispatch=false;
    if(!withinReach(friend,u)){
      if(c.call===friend.id){c.call=null;c.callLeft=0;this.tell('取消召集');return}
      c.call=friend.id;c.callLeft=16;
      this.unit(friend.id)!.think=0;
      this.tell(friend.name+' · 正在赶来，靠近后再交接');return;
    }
    const from=c.holder!;
    c.holder=c.holder===u.id?friend.id:u.id;
    this.emit({type:'passPaper',from,to:c.holder});
    c.handoffs++;c.call=null;c.callLeft=0;
    this.tell('交接单已交给'+this.unit(c.holder)!.name);
    this.note('转交原件',this.unit(from)!.name+'把交接单交给了'+this.unit(c.holder)!.name+'。');
    this.emit({type:'skillResult',ok:true});
  }

  private collect(t:TaskPoint,c:Inquiry){
    const workers=this.civs.filter(u=>u.action==='work' && this.actionTarget.get(u.id)===t.id && mobile(u)&&range(u,t)<2);
    const witness=workers.find(u=>u.isLocal)??workers[0];
    const who=witness?.name??'同伴';
    const detail:Record<string,string>={
      task_4:'查完周三的客车名单，没找到刘建平。',
      task_1:'找到了刘建平签过名的交接单，车号是 '+telegram.number+'。',
      task_0:'两封电报对上了。南岸签收过，本站又要求撤下回执。出口已放行。'
    };
    this.note(who+' · '+t.label,detail[t.id]??relays[t.id as Relay]);
    if(t.id==='task_4')this.tell(who+'　“二十八个名字，我数了两遍。没有刘建平。”',5);
    if(t.id==='task_1'){
      c.paper='held';
      c.holder=witness?.id??null;
      if(!c.holder)c.paper='lost';
      this.tell(`${who}　“${telegram.number} 次货车。建平在随车栏签了字！”`,5);
    }
    if(t.id==='task_0')this.tell('电报所已放行。南岸的签收记录被撤了。',5);
    if(t.id in relays){
      c.relay=t.id as Relay;
      c.relayTime=c.relay==='task_3'?45:c.relay==='task_5'?20:0;
      if(c.relay==='task_2')for(const e of this.exits)e.progress=.4;
      if(c.relay==='task_5')this.clank(t,'decoy',65);
      this.tell(relays[c.relay],4);
    }
    if(t.id===c.destination || (c.destination && c.destination in relays && c.relay))c.destination=null;
    if(this.tasks[1].done&&this.tasks[4].done&&!this.tasks[0].done&&(t.id==='task_1'||t.id==='task_4'))
      {this.reservedUntil=this.time+24;this.reservedId='task_0'}
    for(const u of this.civs)u.think=0;
  }

  private giveOrder(me:Internal){
    if(departed(me))return;
    const priority=(u:Unit)=>u===me?-1:u.state==='down'?99:u.restraintLeft;
    const target=this.civs.filter(needsHelp).sort((a,b)=>priority(a)-priority(b))[0];
    if(!target){ this.tell('目前无人倒地或被拘束'); return; }
    if(this.order && (this.order.helper===me.id || !mobile(me))){
      this.order=null; this.tell('恢复自主救援'); return;
    }
    const helper=this.order?me:this.closestHelper(target)??(mobile(me)?me:null);
    if(!helper){this.tell('没有可行动的同伴');return}
    this.order={target:target.id,helper:helper.id};
    helper.think=0;
    this.note('救援分工',helper.name+'去接'+target.name+'。');
    this.tell(helper===me?'我去救'+target.name:helper.name+' · 我去接'+(me===target?'你':target.name));
  }

  private roadClosed(u:Point){return this.quick?.boss===2&&cordon(2,this.tasks,u)}
  private startVault(u:Internal,to:Point){
    u.action='vault';u.jump={from:{x:u.x,z:u.z},to,progress:0};
    u.rot=angTo(u.x,u.z,to.x,to.z);
    u.speedNow=0;u.stamina-=.25;u.vaultCd=2.4;u.path=[];u.think=0;
    this.clank(to,'wall',17);
  }

  private advanceVault(u:Internal,dt:number){
    const j=u.jump!;
    const p=j.progress=Math.min(1,j.progress+dt/.57);
    u.vault=p;
    u.x=j.from.x+(j.to.x-j.from.x)*p;
    u.z=j.from.z+(j.to.z-j.from.z)*p;
    if(p>=1){u.action='idle';u.vault=0;u.jump=null}
  }

  private clank(point:Point,source:'wall'|'decoy'|'locker'|'stone',strength:number){
    const {x,z}=point;
    this.emit({type:'clank',x,z,source});
    this.noise(x,z,strength);
  }

  // ── 本地玩家 ──────────────────────────────────────────────────────
  private quickTalent(u:Internal,runner:number){
    if(this.talentCd||(!mobile(u)&&!(runner===3&&u.state==='down')))return;
    if(runner===0){
      if(this.skillCheck)this.resolveCheck(u,true);
      const t=this.tasks.find(t=>t.id===this.actionTarget.get(u.id));
      if(!t||u.action!=='work'){this.tell('维修时使用校订');return}
      t.progress=Math.min(.999,t.progress+.35);
    }else if(runner===1){
      for(const mate of this.civs)mate.revealed=0;
      this.scanPulse=null;this.scanCd=Math.max(10,this.scanCd);
    }else if(runner===2){
      for(const t of this.tasks)t.lockedFor=0;
      u.protect=3;
    }else if(runner===3){
      if(u.state==='healthy'){this.tell('受伤或倒地后可急救');return}
      if(u.state==='down'){u.state='injured';u.action='idle';u.actionProgress=0}
      else u.state='healthy';
      u.protect=2;
    }else if(runner===4){
      u.burst=5;u.stamina=1;
    }else {u.protect=4;u.burst=2}
    this.talentCd=runner===3?32:21;
    this.emit({type:'chime',cue:'power'});
  }

  private controlLocal(u: Internal, inp: Input, dt: number) {
    const amount=stride(inp);
    let moving=amount>0;
    if (u.role === 'civilian') {
      if(this.quick&&inp.ability)this.quickTalent(u,this.quick.runner);
      if(mobile(u))moving=this.approach.step(inp,dt,this.isBusy(u));
      else if(u.hidden)moving=this.approach.step(inp,dt,true);
      else this.approach.clear();
      if(!moving||!mobile(u)||this.isBusy(u)||inp.interact||inp.skill1)this.vaultUntil=0;
      if(!inp.sprint||u.stamina>=.23)this.winded=false;
      if(inp.skill2)this.giveOrder(u);
      if (u.state === 'removed' || u.state === 'escaped' || u.state === 'restrained' || u.state === 'carried') { u.speedNow = 0; return; }
      if (u.hidden) {
        this.prompt = '离开储物柜';
        if (moving || inp.interact) this.leaveLocker(u);
        return;
      }
      if(this.inquiry && mobile(u)){
        if(this.powered&&inp.point){
          const gate=this.exits.find(e=>e.id===inp.point);
          if(gate){this.inquiry.destination=gate.id;this.tell('我走'+gate.label)}
        }
        if((inp.route||inp.point)&&!this.powered){
          const c=this.inquiry,options=objectives(this.tasks);
          const next=inp.point?options.find(t=>t.id===inp.point):
            options[(options.indexOf(currentTask(this.tasks,c))+1)%options.length];
          if(next){
            c.destination=next.id;
            this.reservedUntil=this.time+26;this.reservedId=next.id;
            this.tell('我去'+next.label);
            for(const f of this.civs)f.think=0;
          }
        }
        if(inp.ability)this.ability(u,this.inquiry);
        if(inp.exchange&&!this.isBusy(u))this.exchange(u,this.inquiry);
        const c=this.inquiry;
        if(inp.send&&!this.isBusy(u)&&c.holder&&this.tasks[0].done&&!c.sent){
          if(!c.dispatch&&!mobile(this.unit(c.holder)!)){
            this.tell('先等拿着交接单的同伴脱险');
          }else if(!sendPossible(c,u,this.tasks[0])){
            c.dispatch=!c.dispatch;c.call=null;
            const courier=this.unit(c.holder)!;
            courier.think=0;
            this.tell(!c.dispatch?'取消发报，带原件离开':courier===u?'到电报机旁停下，按发报键':courier.name+'去电报所发副本');
          }else{
            c.dispatch=false;
            this.approach.accept(inp,true);moving=false;
            this.beginAction(u,'send','task_0');
            this.tell('发送副本 · 移动将中断');
          }
        }
      }
      if(mobile(u) && !this.isBusy(u)){
        if(inp.vault||this.time<this.vaultUntil){
          const to=landing(u);
          const ready=u.vaultCd<=0&&u.stamina>=.25&&!this.roadClosed(u);
          const forward=to&&(to.x-u.x)*inp.mx+(to.z-u.z)*inp.mz>0;
          if(to&&ready&&(inp.vault||forward)){
            this.vaultUntil=0;this.startVault(u,to);return;
          }
          if(!to&&ready&&approachingWall(u,inp.mx,inp.mz)){
            if(inp.vault)this.vaultUntil=this.time+.18;
          }else{
            this.vaultUntil=0;
            if(inp.vault)this.tell(this.roadClosed(u)?'测量员封路中，离开警戒线再翻越':!to?'贴近矮墙中段再翻越':u.vaultCd>0?'翻越冷却 · '+Math.ceil(u.vaultCd)+' 秒':'翻越需要四分之一体力');
          }
        }
        if(inp.skill1){
          const action=this.stones.use(u,moving?Math.atan2(inp.mx,inp.mz):u.rot,this.time);
          if(action==='picked'||action==='thrown'){
            this.emit({type:'stone',action});
            this.tell(action==='picked'?'捡到石子 · 对准落点再按一次':'石子已扔出 · 离开声源',1.6);
          }else if(action!=='flying'){
            this.tell(action==='empty'?'靠近草地上的石子再捡':'前方受阻 · 转向空地',1.3);
          }
        }
      }
      // 技能校验
      if(this.inquiry?.outage && !bypass(this.inquiry))this.skillCheck=null;
      if (this.skillCheck) {
        if (inp.interact) { this.resolveCheck(u, inBand(this.skillCheck)); return; }
        this.skillCheck.t += dt / this.skillCheck.dur;
        if (this.skillCheck.t > 1) { this.resolveCheck(u, false); }
      }
      if(mobile(u)&&!this.isBusy(u)&&!inp.vault){
        const ctx=this.civContext(u);
        if(ctx&&this.approach.accept(inp)){
          ctx.start();
          if(u.hidden||this.isBusy(u)){
            u.speedNow=0;
            if(!u.hidden)this.continueCivAction(u,dt);
            return;
          }
          this.approach.clear();
        }else if(!ctx&&inp.interact&&!moving){
          this.tell('再靠近一点，出现操作提示时按下',1.25);
        }
      }
      if (moving) {
        if (this.isBusy(u)) {
          if(u.action==='send')this.tell('发报中断 · 副本未送达');
          else if(u.action==='work'||u.action==='lever')this.tell('已停手 · 进度保留 '+Math.floor(100*u.actionProgress)+'%',1.6);
          else this.tell(u.action==='heal'?'包扎中断':'救援中断',1.6);
          u.action='idle';u.actionProgress=0;this.skillCheck=null;
        }
        if(inp.sprint&&u.stamina<=.02)this.winded=true;
        const sprint=inp.sprint&&!this.winded&&u.state!=='down'&&amount>.64;
        this.moveDir(u,inp.mx,inp.mz,this.civSpeed(u,sprint)*amount,dt);
        if (sprint && u.speedNow>0.2) u.stamina=Math.max(0,u.stamina-dt*.22);
        else u.stamina=Math.min(1,u.stamina+dt*.12);
      } else {
        u.stamina = Math.min(1,u.stamina+dt*.15);
        u.speedNow = 0;
        if (u.state === 'down') { u.action='crawl';return; }
        this.continueCivAction(u,dt);
        if (!this.isBusy(u)) u.action = 'idle';
      }
      if(mobile(u)&&!this.isBusy(u))this.prompt=this.civContext(u)?.label??null;
    } else {
      // 本地监护者
      if (inp.skill1) this.doScan(u);
      if (inp.skill2) this.doLock(u);
      if (u.action === 'swing' || u.action === 'wipe' || u.action === 'pickup' || u.action === 'place' || u.action === 'search') {
        if (u.action === 'wipe') this.moveDir(u, inp.mx, inp.mz, CUST_WIPE, dt);
        this.continueCustAction(u, dt);
        return;
      }
      const ctx = this.custContext(u);
      if (ctx) this.prompt = ctx.label;
      if (inp.interact) {
        if (ctx) ctx.start();
        else {
          // In quick play, aim the tap at a visible civilian in striking range.
          if(this.quick){
            const near=this.civs.filter(c=>mobile(c)&&clear(u,c)&&range(u,c)<2.4)
              .sort((a,b)=>range(u,a)-range(u,b))[0];
            if(near)u.rot=angTo(u.x,u.z,near.x,near.z);
          }
          this.startSwing(u);
        }
        if ((u.action as Action) !== 'idle' && (u.action as Action) !== 'walk' && (u.action as Action) !== 'carry') { u.speedNow = 0; return; }
      }
      if (moving) this.moveDir(u, inp.mx, inp.mz, amount*(u.carrying ? CUST_CARRY : CUST_SPEED), dt);
      else u.speedNow = 0;
      u.action = u.carrying ? 'carry' : moving ? 'walk' : 'idle';
    }
  }

  private civSpeed(u: Internal, sprint: boolean) {
    if (u.state === 'down') return CRAWL;
    if (u.burst > 0) return INJ_BURST;
    return sprint ? CIV_SPRINT : CIV_SPEED;
  }

  private isBusy(u: Internal) { return u.action === 'send' || u.action === 'work' || u.action === 'rescue' || u.action === 'heal' || u.action === 'lever'; }

  // ── 平民情境交互 ──────────────────────────────────────────────────
  private civContext(u: Internal): { label: string; start: () => void } | null {
    // 救援拘束中的队友
    for (const o of this.civs) {
      if (o === u || o.state !== 'restrained') continue;
      if (clear(u,o) && dist(u.x, u.z, o.x, o.z) < INTERACT_R + 0.4) return { label: `解救 ${o.name}`, start: () => this.beginAction(u, 'rescue', o.id) };
    }
    for (const o of this.civs) {
      if (o === u || o.state !== 'down') continue;
      if (clear(u,o) && dist(u.x, u.z, o.x, o.z) < INTERACT_R) return { label: `扶起 ${o.name}`, start: () => this.beginAction(u, 'heal', o.id) };
    }
    if (this.powered) for (const e of this.exits) {
      if (!e.open && dist(u.x, u.z, e.x, e.z) < INTERACT_R + 0.5) return { label: `拉闸 · ${e.label}`, start: () => this.beginAction(u, 'lever', e.id) };
    }
    for (const t of this.tasks) {
      if (t.done || dist(u.x, u.z, t.x, t.z) > INTERACT_R || !clear(u,t)) continue;
      if(this.inquiry&&!objectives(this.tasks).includes(t))continue;
      if(this.inquiry?.outage&&!bypass(this.inquiry))return {label:'停电 · 等待复电',start:()=>{}};
      if (t.lockedFor > 0) return { label: `${t.label}（已被封锁）`, start: () => {} };
      return { label: this.inquiry?jobs[t.id]:`操作 · ${t.label}`, start: () => this.beginAction(u, 'work', t.id) };
    }
    for (const o of this.civs) {
      if(o!==u&&o.state==='injured'&&!o.hidden&&clear(u,o)&&range(u,o)<INTERACT_R)
        return {label:'包扎 '+o.name,start:()=>this.beginAction(u,'heal',o.id)};
    }
    for (const l of this.lockers) {
      if (!l.occupant && clear(u,l) && dist(u.x, u.z, l.x, l.z) < 1.2) return { label: '躲进储物柜', start: () => this.enterLocker(u, l.id) };
    }
    return null;
  }

  private actionTarget = new Map<string, string>();
  private beginAction(u: Internal, a: Action, target: string) {
    u.action = a; u.actionProgress = 0; this.actionTarget.set(u.id, target);
    const site=this.unit(target)??this.tasks.find(t=>t.id===target)??this.exits.find(e=>e.id===target);
    if(site)u.rot=angTo(u.x,u.z,site.x,site.z);
    if(u.isLocal&&!this.autopilot)this.emit({type:'actionStart'});
  }

  private continueCivAction(u: Internal, dt: number) {
    const target = this.actionTarget.get(u.id);
    if (!this.isBusy(u) || !target) return;
    if(this.inquiry && (u.action==='work'||u.action==='send')&&this.inquiry.outage>0&&!bypass(this.inquiry)){
      if(u.isLocal){this.skillCheck=null;this.tell('停电 · 已保留 '+Math.floor(u.actionProgress*100)+'% · 原地等候复电',1)}
      u.speedNow=0;return;
    }
    if(u.action==='send'&&this.inquiry){
      const c=this.inquiry,t=this.tasks[0];
      if(!sendPossible(c,u,t)){u.action='idle';return}
      const step=Math.floor(u.actionProgress*5);
      u.actionProgress+=dt/(u.charIndex===1?4:6);
      if(Math.floor(u.actionProgress*5)>step){
        this.emit({type:'taskTick',id:t.id});
        this.trace(t,42);
      }
      if(u.actionProgress>=1){
        c.sent=true;c.dispatch=false;u.action='idle';u.actionProgress=0;
        this.emit({type:'taskDone',taskId:t.id,x:t.x,z:t.z});
        this.note(u.name+' · 发报成功','学校已抄收车次和南岸的地址。即使交接单被扣，刘老师也有线索了。');
        this.tell('学校值班室　“抄好了，刘老师就在旁边。你们快回来。”',5);
      }
      return;
    }
    if (u.action === 'work') {
      const t = this.tasks.find(t => t.id === target);
      if (!t || (this.inquiry&&!objectives(this.tasks).includes(t)) || t.done || t.lockedFor > 0 || dist(u.x, u.z, t.x, t.z) > INTERACT_R + 0.3) { u.action = 'idle'; if(u.isLocal)this.skillCheck = null; return; }
      t.workers++;
      u.actionProgress = t.progress;
      // 节奏校验（仅本地玩家）
      if (u.isLocal && !this.autopilot) {
        this.nextCheck -= dt;
        if (this.nextCheck <= 0 && !this.skillCheck) {
          if(this.inquiry && this.inquiry.checks>0){
            this.inquiry.checks--;t.progress=Math.min(.999,t.progress+.18);
            this.nextCheck=6;this.emit({type:'skillResult',ok:true});this.tell('校订无误 · 抄录加速');return;
          }
          this.skillCheck = createSkillCheck(this.rng());
          if(this.quick){this.skillCheck.dur=1.9;this.skillCheck.z0-=.15}
          this.nextCheck = 5 + this.rng() * 5;
          this.emit({ type: 'skillCheck' });
        }
      } else {
        u.aiFailAcc += dt;
        if (u.aiFailAcc > 7) { u.aiFailAcc = 0; if (this.rng() < 0.12) this.noise(t.x, t.z, 18); }
      }
      return;
    }
    const o = this.unit(target);
    if (u.action === 'rescue') {
      if (!o || !clear(u,o) || o.state !== 'restrained' || dist(u.x, u.z, o.x, o.z) > INTERACT_R + 0.7) { u.action = 'idle'; return; }
      u.actionProgress += dt / RESCUE_TIME;
      if (u.actionProgress >= 1) { this.freeFromPost(o); o.state = 'injured'; o.protect = 4; o.burst = 2; this.stats.rescues++; this.note('脱险',u.name+'从登记处救下了'+o.name+'。'); this.emit({ type: 'rescued', id: o.id }); u.action = 'idle'; }
    } else if (u.action === 'heal') {
      if (!o || !clear(u,o) || (o.state !== 'down' && o.state !== 'injured') || dist(u.x, u.z, o.x, o.z) > INTERACT_R + 0.4) { u.action = 'idle'; return; }
      u.actionProgress += dt / (o.state === 'down' ? HEAL_TIME : HEAL_TIME * 1.4);
      if(o.state==='down')o.actionProgress = u.actionProgress;
      if (u.actionProgress >= 1) {
        const down=o.state==='down';
        if(o.state==='down'){o.state='injured';o.action='idle';o.actionProgress=0}
        else o.state='healthy';
        if(u.isLocal||o.isLocal)this.tell(down?u.name+'扶起了'+o.name:u.name+'给'+o.name+'包扎了伤口',1.8);
        this.emit({ type: 'healed', id: o.id }); u.action = 'idle';
      }
    } else if (u.action === 'lever') {
      const e = this.exits.find(e => e.id === target);
      if (!e || e.open || dist(u.x, u.z, e.x, e.z) > INTERACT_R + 0.8) { u.action = 'idle'; return; }
      e.progress = Math.min(1, e.progress + dt * (u.isLocal&&this.inquiry&&bypass(this.inquiry)?2:1) / this.gateTime);
      u.actionProgress = e.progress;
      if (e.progress >= 1) {
        this.note(u.name+'拉开了'+e.label,'走到开着的闸口就能离开。');
        if(this.inquiry)this.tell(e.label+'开了，快走！');
        e.open = true; this.emit({ type: 'gateOpen', exitId: e.id }); this.noise(e.x, e.z, 30); u.action = 'idle'; }
    }
  }

  private resolveCheck(u: Internal, ok: boolean) {
    this.skillCheck = null;
    this.emit({ type: 'skillResult', ok });
    const target = this.actionTarget.get(u.id);
    const t = this.tasks.find(t => t.id === target);
    if (!t) return;
    if (ok) {
      t.progress=Math.min(.999,t.progress+.03);
      this.tell('校验通过 · 进度 +3%',1.35);
    }
    else {
      t.progress = Math.max(0, t.progress - 0.06); this.trace(t,24);
      this.tell((this.inquiry?.actor===1&&this.inquiry.effect?'失误 · 响声已转到广播塔':'失误 · 响声可能引来校长')+' · −6%');
    }
    u.actionProgress=t.progress;
  }

  private noise(x: number, z: number, strength: number) {
    this.emit({ type: 'noise', x, z, strength });
    if(!this.custodian.isLocal||this.autopilot)this.custodian.mind.listen(this.custodian,{x,z},strength,this.time);
    else if(range(this.custodian,{x,z})<strength)this.heard={x,z,until:this.time+3};
  }

  private enterLocker(u: Internal, lockerId: string) {
    const l = this.lockers.find(l => l.id === lockerId)!;
    const k=this.custodian;
    if(range(k,u)<12 && hasLineOfSight(k.x,k.z,u.x,u.z) &&
       (k.lastSeen?.id===u.id&&this.time-k.lastSeen.t<1 || range(k,u)<3.5)){
      this.searchSite=l.id;this.searchUntil=this.time+5;
    }
    this.clank(l,'locker',5);
    l.occupant = u.id; u.hidden = true; u.lockerId = l.id; u.action = 'hide';
    u.x = l.x; u.z = l.z; u.speedNow = 0;
    this.emit({ type: 'hideIn', id: u.id, lockerId });
  }
  private leaveLocker(u: Internal) {
    const l = this.lockers.find(l => l.id === u.lockerId);
    if (l) { l.occupant = null; const r = l.rot ?? 0; [u.x, u.z] = resolveCollision(l.x + Math.sin(r) * 0.9, l.z + Math.cos(r) * 0.9); }
    u.hidden = false; u.lockerId = null; u.action = 'idle';
  }

  // ── 监护者动作 ────────────────────────────────────────────────────
  private custContext(u: Internal): { label: string; start: () => void } | null {
    if (u.carrying) {
      for (const p of this.posts) if (!p.occupant && dist(u.x, u.z, p.x, p.z) < 2.0)
        return { label: '登记拘束', start: () => { u.action = 'place'; u.timer = PLACE_TIME; this.actionTarget.set(u.id, p.id); } };
      return null;
    }
    for (const c of this.civs) if (c.state === 'down' && clear(u,c) && dist(u.x, u.z, c.x, c.z) < 1.5)
      return { label: `带走 ${c.name}`, start: () => { u.action = 'pickup'; u.timer = PICKUP_TIME; this.actionTarget.set(u.id, c.id); } };
    for (const l of this.lockers) if (clear(u,l) && dist(u.x, u.z, l.x, l.z) < 1.4)
      return { label: '检查储物柜', start: () => { u.action = 'search'; u.timer = 0.9; this.actionTarget.set(u.id, l.id); u.rot = angTo(u.x, u.z, l.x, l.z); } };
    return null;
  }

  private startSwing(u: Internal) {
    if (u.swingCd > 0 || u.carrying) return;
    u.action = 'swing'; u.timer = SWING_WIND; u.speedNow = 0;
    this.emit({ type: 'swing', id: u.id });
  }

  private updateCustodianSwing(u: Internal, dt: number) {
    if (u.action !== 'swing') return;
    // 前冲
    const fx = Math.sin(u.rot), fz = Math.cos(u.rot);
    [u.x, u.z] = resolveCollision(u.x + fx * 2.2 * dt, u.z + fz * 2.2 * dt);
    u.timer -= dt;
    if (u.timer > 0) return;
    let hit: Internal | null = null;
    for (const c of this.civs) {
      if ((c.state !== 'healthy' && c.state !== 'injured') || c.hidden || c.protect > 0) continue;
      const d = dist(u.x, u.z, c.x, c.z);
      if (d > SWING_RANGE || !clear(u,c)) continue;
      const da = Math.abs(wrap(angTo(u.x, u.z, c.x, c.z) - u.rot));
      if (da < 1.0 || d < 0.7) { hit = c; break; }
    }
    if (hit) {
      if(hit.jump){
        const spot=hit.jump.progress<.5?hit.jump.from:hit.jump.to;
        hit.x=spot.x;hit.z=spot.z;hit.vault=0;hit.jump=null;
      }
      this.stats.hits++;
      this.emit({ type: 'hit', id: hit.id, x: hit.x, z: hit.z });
      const interrupted=hit.action;
      if (hit.state === 'healthy') { hit.state = 'injured'; hit.burst = 1.8; }
      else { hit.state = 'down'; hit.action = 'crawl'; this.emit({ type: 'down', id: hit.id }); }
      if(hit.state==='down')this.note(hit.name+'倒地','校长追上了'+hit.name+'。');
      if (hit.isLocal) {
        this.skillCheck=null;this.approach.clear();this.prompt=null;
        if(interrupted==='send')this.tell('挨了一击，电报未发出');
      }
      hit.action = hit.state === 'down' ? 'crawl' : 'idle';
      u.action = 'wipe'; u.timer = 2.7; u.swingCd = 2.9;
    } else {
      u.action = 'wipe'; u.timer = 0.75; u.swingCd = 0.9;
    }
  }

  private continueCustAction(u: Internal, dt: number) {
    if (u.action === 'swing') return;
    u.timer -= dt;
    if (u.timer > 0) return;
    const target = this.actionTarget.get(u.id) ?? null;
    if (u.action === 'pickup') {
      const c = this.unit(target);
      if (c && c.state === 'down' && clear(u,c) && dist(u.x, u.z, c.x, c.z) < 2) {
        c.state = 'carried'; c.carriedBy = u.id; u.carrying = c.id; c.action = 'struggle'; c.actionProgress = 0; u.carryTime = 0;
        this.emit({ type: 'pickup', id: c.id });
      }
    } else if (u.action === 'place') {
      const p = this.posts.find(p => p.id === target);
      const c = this.unit(u.carrying);
      if (p && c && !p.occupant) {
        p.occupant = c.id; c.postId = p.id; c.state = 'restrained'; c.carriedBy = null; u.carrying = null;
        c.restraintCount++;
        c.restraintMax = c.restraintLeft = c.restraintCount >= 2 ? RESTRAIN_SECOND : RESTRAIN_FIRST;
        c.x = p.x; c.z = p.z + 0.35; c.rot = 0; c.action = 'idle';
        this.emit({ type: 'restrained', id: c.id, postId: p.id });
        if (c.restraintCount >= 3) this.removeCiv(c);
        else if(this.inquiry){
          this.note('校长扣住了'+c.name,'被送走前，还有机会从登记处把人救下来。');
          this.tell(c.isLocal?'被扣在登记处，快呼救！':c.name+'被扣在登记处。可以派人救援。',4);
        }
      }
    } else if (u.action === 'search') {
      const l = this.lockers.find(l => l.id === target);
      if (l) {
        this.emit({ type: 'lockerOpen', lockerId: l.id });
        if(this.searchSite===l.id)this.searchSite=null;
        const c = this.unit(l.occupant);
        if (c) {
          this.leaveLocker(c);
          c.state = 'carried'; c.carriedBy = u.id; u.carrying = c.id; c.action = 'struggle'; u.carryTime = 0;
          this.emit({ type: 'pickup', id: c.id });
        }
      }
    }
    u.action = u.carrying ? 'carry' : 'idle';
  }

  private updateCarry(u: Internal, dt: number) {
    const c = this.unit(u.carrying);
    if (!c) return;
    c.x = u.x; c.z = u.z; c.rot = u.rot;
    u.carryTime += dt;
    c.actionProgress = u.carryTime / CARRY_STRUGGLE;
    if (u.carryTime >= CARRY_STRUGGLE) {
      // 挣脱
      u.carrying = null; c.carriedBy = null; c.state = 'injured'; c.burst = 2.5; c.protect = 2; c.action = 'idle';
      [c.x, c.z] = resolveCollision(u.x + Math.sin(u.rot + 1.6) * 0.9, u.z + Math.cos(u.rot + 1.6) * 0.9);
      u.action = 'wipe'; u.timer = 2.5;
      this.emit({ type: 'freed', id: c.id });
    }
  }

  private doScan(u: Internal) {
    if (this.scanCd > 0 || (this.inquiry?.relay==='task_3'&&this.inquiry.relayTime>0)) return;
    this.scanCd=this.scanDelay;
    this.emit({type:'scan',x:u.x,z:u.z,r:this.scanRange});
    if(!this.inquiry&&!this.quick){this.detectMotion(u);return}
    // Fix the area at transmission time. The observer can still stop, hide
    // or leave the area before the sensor takes its reading.
    this.scanPulse={x:u.x,z:u.z,at:this.time+1.25};
    if(range(u,this.unit(this.localId)!)<=this.scanRange+3)this.emit({type:'chime',cue:'school'});
  }

  private detectMotion(origin:Point){
    const u=this.custodian;
    for (const c of this.civs) {
      if (c.hidden || (c.state !== 'healthy' && c.state !== 'injured')) continue;
      if(range(origin,c)<this.scanRange&&c.speedNow>.5){
        c.revealed = this.quick?.boss===3?8:SCAN_REVEAL;
        if (!u.isLocal || this.autopilot) u.lastSeen = { id: c.id, x: c.x, z: c.z, t: this.time };
      }
    }
  }

  private doLock(u: Internal,chosen?:string) {
    if (this.lockCd > 0 || (this.inquiry&&bypass(this.inquiry))) return;
    let best: TaskPoint | null = null, bd = lockRadius(this.quick?.boss);
    for (const t of this.tasks) {
      if (chosen&&chosen!==t.id||t.done||(this.inquiry&&!objectives(this.tasks).includes(t))) continue;
      const d = dist(u.x, u.z, t.x, t.z);
      if (d < bd) { bd = d; best = t; }
    }
    if (!best) return;
    best.lockedFor = this.quick?.boss===2?20:LOCK_TIME;
    best.progress = Math.max(0, best.progress - .08);
    this.lockCd = LOCK_CD;
    this.emit({ type: 'lock', taskId: best.id });
  }

  // ── 共用移动 ──────────────────────────────────────────────────────
  private moveDir(u: Internal, mx: number, mz: number, speed: number, dt: number) {
    const len = Math.hypot(mx, mz);
    if (len < 0.05) { u.speedNow = 0; return; }
    const nx = mx / len, nz = mz / len;
    if(this.quick?.boss===5&&u.role==='custodian'&&u.carrying)speed*=1.25;
    if(this.quick?.boss===4&&u.role==='civilian'&&cordon(4,this.tasks,u))speed*=.65;
    const ox = u.x, oz = u.z;
    const travel=speed*dt*(this.quick&&u.state!=='down'?quickPace[u.role]:1);
    [u.x, u.z] = resolveCollision(u.x + nx * travel, u.z + nz * travel);
    const targetRot = Math.atan2(nx, nz);
    u.rot += wrap(targetRot - u.rot) * Math.min(1, dt * 14);
    u.speedNow = Math.hypot(u.x - ox, u.z - oz) / dt;
    if (u.role === 'civilian' && u.state !== 'down') u.action = speed > CIV_SPEED + 0.1 ? 'run' : 'walk';
    else if (u.state === 'down') u.action = 'crawl';
  }

  /** 沿寻路前进，返回是否已到达 */
  private moveTo(u: Internal, tx: number, tz: number, speed: number, dt: number, arrive = 0.4): boolean {
    if (dist(u.x, u.z, tx, tz) < arrive && clear(u,{x:tx,z:tz})) { u.speedNow = 0; return true; }
    u.repath -= dt;
    if (!u.pathTarget || dist(u.pathTarget[0], u.pathTarget[1], tx, tz) > 1.0 || u.repath <= 0 || !u.path.length) {
      u.path = findPath(u.x, u.z, tx, tz);
      u.pathTarget = [tx, tz];
      u.repath = 0.6 + this.rng() * 0.3;
      if (!u.path.length) u.path = [[tx, tz]];
    }
    let [px, pz] = u.path[0];
    while (u.path.length > 1 && dist(u.x, u.z, px, pz) < 0.35) { u.path.shift(); [px, pz] = u.path[0]; }
    // 提前看向走廊的下一段。保留实际速度、判定朝向和路径点的消费时机。
    if (u.path.length > 1) {
      const aim = cornerAim(u.x,u.z,u.path[0],u.path[1]);
      if (aim !== u.path[0]) {
        const turn = wrap(angTo(u.x,u.z,...aim)-angTo(u.x,u.z,px,pz));
        u.cornerLook = Math.max(-.55,Math.min(.55,turn));
      }
    }
    this.moveDir(u, px - u.x, pz - u.z, speed, dt);
    return false;
  }

  // ── 平民 AI ───────────────────────────────────────────────────────
  private aiCivilian(u: Internal, dt: number) {
    if (u.state === 'removed' || u.state === 'escaped' || u.state === 'restrained' || u.state === 'carried') { u.speedNow = 0; return; }
    const cust = this.custodian;
    const sees=!u.hidden&&inView(u,cust);
    if(sees)u.mind.observeDanger(cust,this.time);
    const risk=u.mind.risk(this.time);
    const cd=risk?range(u,risk):Infinity;

    if (u.hidden) {
      u.hideFor -= dt;
      if (u.hideFor <= 0 && cd>5) this.leaveLocker(u);
      return;
    }
    if (u.state === 'down') {
      // 朝最近的队友爬
      let best: Internal | null = null, bd = 99;
      for (const o of this.civs) if (o !== u && (o.state === 'healthy' || o.state === 'injured')) { const d = dist(u.x, u.z, o.x, o.z); if (d < bd) { bd = d; best = o; } }
      if (best && bd > 1.2) this.moveTo(u, best.x, best.z, CRAWL, dt, 1.0);
      else { u.speedNow = 0; u.action = 'crawl'; }
      return;
    }

    // The same warning reaches teammates. In cover they freeze for the
    // reading; in a chase getting out of reach takes precedence.
    if(this.scanPulse && range(u,this.scanPulse)<this.scanRange+.5&&(!sees||cd>9)&&!this.isBusy(u)){
      u.speedNow=0;u.action='idle';return;
    }
    u.think -= dt;
    // Close, heavy footsteps can interrupt work. Distant or muffled ones
    // bias route choice, without revealing the guard's current location.
    const escaping=this.powered&&this.exits.some(e=>e.open&&range(u,e)<(this.timeLimit-this.time<12?15:6));
    const urgent=u.action==='lever'&&u.actionProgress>.8||u.action==='rescue'&&u.actionProgress>.68;
    const threatened=!escaping&&!!risk&&(sees?cd<(urgent?5.2:cust.action==='swing'||cust.action==='walk'?11:8.5)*u.mind.caution:
      this.time-risk.time<1.35&&cd<(urgent?3.4:5.7)*u.mind.caution);
    if (threatened && u.goal !== 'flee'&&!u.goal.startsWith('hide:')) { u.goal = 'flee'; u.think = 0; if (this.isBusy(u)) { u.action = 'idle'; } }

    if (u.think <= 0) {
      u.think = 0.32 + u.mind.random() * 0.26;
      const ordered=this.order?.helper===u.id?this.unit(this.order.target):null;
      if (ordered && cd>4.5){
        u.goal=(ordered.state==='down'?'heal:':'rescue:')+ordered.id;
      } else if (threatened&&risk) {
        // Avoid entering a locker under direct observation.
        if (u.state === 'injured' && cd > 4.5 && !sees && u.mind.random() < 0.28) {
          const l = this.lockers.filter(l => !l.occupant&&inView(u,l)).sort((a, b) => dist(u.x, u.z, a.x, a.z) - dist(u.x, u.z, b.x, b.z))[0];
          if (l && dist(u.x, u.z, l.x, l.z) < 4) { u.goal = 'hide:' + l.id; }
        }
        if (!u.goal.startsWith('hide')) {
          u.goal = 'flee';
          // 选逃跑点：远离监护者又不太远
          const cands: [number, number][] = [...LAMPS.map(l => [l.x, l.z] as [number, number]), ...this.tasks.map(t => [t.x, t.z] as [number, number])];
          let best = cands[0], bs = -1e9;
          for (const c of cands) {
            const dx=c[0]-u.x,dz=c[1]-u.z,len=Math.hypot(dx,dz);
            if(len<3)continue;
            const away=(dx*(u.x-risk.x)+dz*(u.z-risk.z))/(len*Math.max(.1,cd));
            const cover=!hasLineOfSight(risk.x,risk.z,c[0],c[1]);
            const s=away*11+(cover?3:0)-Math.abs(len-13)*.22+u.mind.random()*2.4;
            if (s > bs) { bs = s; best = c; }
          }
          u.investigate = best;
        }
      } else {
        u.goal = this.chooseCivGoal(u);
      }
    }

    const g = u.goal;
    if (g === 'flee' && u.investigate) {
      const to=!this.roadClosed(u)&&u.vaultCd<=0 && u.stamina>=.25?landing(u):null;
      if(to && risk&&range(to,risk)>cd+.5){this.startVault(u,to);return}
      const sprint = u.stamina > 0.05;
      const arrived=this.moveTo(u, u.investigate[0], u.investigate[1], this.civSpeed(u, sprint), dt, 1.2);
      if (sprint) u.stamina = Math.max(0, u.stamina - dt * 0.22);
      if (arrived||!threatened && cd > 12) { u.goal = ''; u.think = 0; }
      return;
    }
    const dash=!!this.quick&&g.startsWith('escape:')&&(this.timeLimit-this.time<15||cd<9)&&
      u.stamina>(u.action==='run'?.05:.33);
    u.stamina = dash?Math.max(0,u.stamina-dt*.22):Math.min(1,u.stamina+dt*.12);
    if (g.startsWith('hide:')) {
      const l = this.lockers.find(l => 'hide:' + l.id === g);
      if (!l || l.occupant) { u.goal = ''; return; }
      if (this.moveTo(u, l.x, l.z, this.civSpeed(u, true), dt, 1.0)) { this.enterLocker(u, l.id); u.hideFor = 5 + u.mind.random() * 6; u.goal = ''; }
      return;
    }
    const [kind, id] = g.split(':');
    if(kind==='send'){
      const t=this.tasks[0];
      if(!this.inquiry?.dispatch||this.inquiry.holder!==u.id){u.goal='';u.think=0;u.action='idle';return}
      if(!sendPossible(this.inquiry,u,t)){
        this.moveTo(u,t.x,t.z+.8,CIV_SPEED,dt,.45);return;
      }
      u.speedNow=0;
      if(u.action!=='send'){this.beginAction(u,'send',t.id);u.rot=angTo(u.x,u.z,t.x,t.z)}
      this.continueCivAction(u,dt);
    }else if(kind==='meet'||kind==='patrol'){
      const dest=kind==='meet'?this.unit(this.localId)!:this.tasks.find(t=>t.id===id)!;
      if(this.isBusy(u))u.action='idle';
      if(this.moveTo(u,dest.x,dest.z,CIV_SPEED,dt,kind==='meet'?1.25:2)){
        u.action='idle';
      }
    } else if (kind === 'task') {
      const t = this.tasks.find(t => t.id === id);
      if (!t || t.done || t.lockedFor > 0) { u.goal = ''; u.think = 0; return; }
      const {x:ax,z:az}=this.quick?{x:t.x+Math.sin(t.rot)*.85,z:t.z+Math.cos(t.rot)*.85}:workingSide(t);
      if (range(u,t)>1.36 || !clear(u,t)) {
        if (this.isBusy(u)) u.action = 'idle';
        // Keep the arrival circle inside the 1.36 m interaction radius.
        this.moveTo(u,ax,az,CIV_SPEED,dt,this.quick ? .38 : .15);
        return;
      }
      u.speedNow = 0;
      if (u.action !== 'work'||this.actionTarget.get(u.id)!==t.id) this.beginAction(u, 'work', t.id);
      this.continueCivAction(u, dt);
    } else if (kind === 'rescue' || kind === 'heal') {
      const o = this.unit(id);
      if (!o) { u.goal = ''; return; }
      if (!clear(u,o) || dist(u.x, u.z, o.x, o.z) > 1.2) { if (this.isBusy(u)) u.action = 'idle'; this.moveTo(u, o.x, o.z, CIV_SPEED + 0.4, dt, 1.0); return; }
      u.speedNow = 0;
      if (u.action !== kind||this.actionTarget.get(u.id)!==o.id) this.beginAction(u, kind as Action, o.id);
      this.continueCivAction(u, dt);
      if (u.action === 'idle') { u.goal = ''; u.think = 0; }
    } else if (kind === 'lever') {
      const e = this.exits.find(e => e.id === id)!;
      if (e.open) { u.goal = 'escape:' + e.id; return; }
      if (dist(u.x, u.z, e.x, e.z) > 1.4) { if (this.isBusy(u)) u.action = 'idle'; this.moveTo(u, e.x, e.z, CIV_SPEED, dt, 1.2); return; }
      u.speedNow = 0;
      if (u.action !== 'lever') this.beginAction(u, 'lever', e.id);
      this.continueCivAction(u, dt);
    } else if (kind === 'escape') {
      const e = this.exits.find(e => e.id === id)!;
      this.moveTo(u, e.x, e.z, dash?this.civSpeed(u,true):CIV_SPEED, dt, 0.5);
    } else {
      u.speedNow = 0; u.action = 'idle';
    }
  }

  private chooseCivGoal(u: Internal): string {
    const danger=u.mind.risk(this.time);
    const safeDistance=(p:Point)=>danger?range(danger,p):Infinity;
    const escapeCost=(p:Point)=>range(u,p)+Math.max(0,10-safeDistance(p))*2.5;
    const assignment=this.order;
    if(assignment?.helper===u.id){
      const target=this.unit(assignment.target);
      if(target && needsHelp(target))return (target.state==='down'?'heal:':'rescue:')+target.id;
    }
    const me=this.unit(this.localId)!;
    if(this.inquiry?.call===u.id && mobile(me))return 'meet:'+me.id;
    if(this.inquiry?.dispatch&&this.inquiry.holder===u.id)return 'send:task_0';
    const open = this.exits.filter(e => e.open);
    if (open.length) {
      const e = open.sort((a, b) => escapeCost(a)-escapeCost(b))[0];
      // 有队友被拘束且监护者离得远 → 先救人
      const r = this.civs.find(o => o.state === 'restrained' && safeDistance(o) > 8);
      const left=this.timeLimit-this.time;
      if (r && this.closestHelper(r) === u && (!this.quick||left>range(u,r)/(CIV_SPEED*quickPace.civilian)+4)) return 'rescue:' + r.id;
      // Finish a nearby lever if the work left costs less than the detour.
      // Allow a small margin to avoid swapping targets at the break-even point.
      if(this.quick){
        const local=this.exits.find(p=>!p.open&&range(u,p)<8);
        if(local){
          const seconds=(1-local.progress)*this.gateTime+escapeCost(local)/(CIV_SPEED*quickPace.civilian);
          if(seconds<left&&seconds+.6<escapeCost(e)/(CIV_SPEED*quickPace.civilian))return 'lever:'+local.id;
        }
      }
      return 'escape:' + e.id;
    }
    const restrained = this.civs.filter(o => o.state === 'restrained');
    for (const r of restrained) {
      if (safeDistance(r) > 9 && this.closestHelper(r) === u) return 'rescue:' + r.id;
    }
    const downs = this.civs.filter(o => o !== u && o.state === 'down');
    for (const d of downs) if (this.order?.target!==d.id && this.closestHelper(d)===u && safeDistance(d) > 9 && dist(u.x, u.z, d.x, d.z) < 16) return 'heal:' + d.id;
    if (u.state === 'healthy') {
      const hurt = this.civs.find(o => o !== u && o.state === 'injured' && !o.hidden && dist(u.x, u.z, o.x, o.z) < 7 && safeDistance(o) > 13);
      if (hurt && u.mind.random() < 0.5) return 'heal:' + hurt.id;
    }
    if (this.powered) {
      const e = this.exits.filter(e => !e.open).sort((a, b) => escapeCost(a)-escapeCost(b))[0];
      if (e) return 'lever:' + e.id;
    }
    if(this.inquiry){
      const c=this.inquiry;
      const targets=objectives(this.tasks);
      // Keep one job for the player while they are approaching. Reassign
      // immediately on incapacity, or after a grace period if they wander.
      const local=mobile(me)&&!this.autopilot?
        (me.action==='work'?this.actionTarget.get(me.id):this.time<this.reservedUntil?this.reservedId:undefined):undefined;
      const peers=this.civs.filter(o=>o!==u&&mobile(o)&&(!o.isLocal||this.autopilot));
      const claimed=peers.map(o=>o.goal.split(':')).filter(([kind])=>kind==='task').map(([,id])=>id);
      const sameJob=(a:string,b:string)=>a===b||a in relays&&b in relays;
      let target:TaskPoint|undefined, best=-Infinity;
      for(const t of targets){
        if(t.lockedFor>0||(local&&sameJob(local,t.id))||claimed.some(id=>sameJob(id,t.id)))continue;
        const specialty=['task_4','task_0','task_3','task_1'][u.charIndex]===t.id;
        const score=(specialty?32:0)+(t.id in relays?0:20)+t.progress*24-range(u,t)*.56+
          (u.goal==='task:'+t.id?24:0)-(safeDistance(t)<7?14:0);
        if(score>best){best=score;target=t}
      }
      if(target)return 'task:'+target.id;
      // The courier moves ahead with the original. Others cover the
      // approach to the wire or the gates and remain available for rescues.
      if(c.holder===u.id&&!this.tasks[0].done)return 'patrol:task_0';
      return 'patrol:task_'+[2,0,3,5][u.charIndex];
    }
    // 任务：优先进度高、离自己近、别人没在做的
    const peers=this.civs.filter(o=>o!==u&&mobile(o));
    let best: TaskPoint | null = null, bs = -1e9;
    for (const t of this.tasks) {
      if (t.done || t.lockedFor > 0) continue;
      let s = safeDistance(t) < 6 ? -20 : 0;
      s += -dist(u.x, u.z, t.x, t.z) + t.progress * 25;
      const helpers=peers.filter(o=>o.goal==='task:'+t.id||o.action==='work'&&this.actionTarget.get(o.id)===t.id).length;
      s-=helpers*(this.timeLimit-this.time<24||t.progress>.78?5:16);
      s+=(u.goal==='task:'+t.id?3:0)+u.mind.random()*1.8;
      if (s > bs) { bs = s; best = t; }
    }
    return best ? 'task:' + best.id : '';
  }

  private closestHelper(target: Internal): Internal | null {
    if(this.order?.target===target.id)return this.unit(this.order.helper);
    let best: Internal | null = null, bd = 1e9;
    for (const o of this.civs) {
      if (this.order?.helper===o.id || o === target || (o.isLocal && !this.autopilot) || (o.state !== 'healthy' && o.state !== 'injured') || o.hidden) continue;
      const d = dist(o.x, o.z, target.x, target.z);
      if (d < bd) { bd = d; best = o; }
    }
    return best;
  }

  // ── 监护者 AI ─────────────────────────────────────────────────────
  private aiCustodian(u: Internal, dt: number) {
    // 技能/动作进行中
    if (u.action === 'swing') return;
    if (u.action === 'wipe' || u.action === 'pickup' || u.action === 'place' || u.action === 'search') { u.speedNow = 0; this.continueCustAction(u, dt); return; }

    const mind=u.mind;
    const visible=(c:Internal)=>!c.hidden&&(mobile(c)||c.state==='down')&&(c.revealed>0||inView(u,c));
    u.think-=dt;
    if(u.think<=0){
      u.think=.12+mind.random()*.095;
      let best:Internal|null=null,score=Infinity;
      for(const c of this.civs){
        if(!visible(c))continue;
        // A nearby rescue or an almost-open gate matters more than a
        // marginally shorter chase. Bias toward the current target.
        const urgent=c.action==='lever'||c.action==='rescue';
        const value=range(u,c)+(c.state==='down'?2.4:c.state==='injured'?-1.8:0)
          -(urgent?3.4:c.action==='work'?1.2:0)-(u.lastSeen?.id===c.id?1.5:0)+mind.random()*.85;
        if(value<score){score=value;best=c}
      }
      if(best){
        u.lastSeen={id:best.id,x:best.x,z:best.z,t:this.time};
        u.investigate=null;mind.quiet();u.linger=0;
      }
      mind.observeSites(u,this.powered?this.exits:this.tasks,this.time);
      const sound=mind.sound(this.time);
      if(sound&&(!u.lastSeen||this.time-u.lastSeen.t>1.6)){
        u.investigate=[sound.x,sound.z];
        u.linger=0;
      }
    }
    if(!mind.sound(this.time))u.investigate=null;

    // 搬运中 → 去最近的空拘束站
    if (u.carrying) {
      const p = this.posts.filter(p => !p.occupant).sort((a, b) => dist(u.x, u.z, a.x, a.z) - dist(u.x, u.z, b.x, b.z))[0];
      if (!p) return;
      if (this.moveTo(u, p.x, p.z, CUST_CARRY, dt, 1.4)) { u.action = 'place'; u.timer = PLACE_TIME; this.actionTarget.set(u.id, p.id); }
      else u.action = 'carry';
      return;
    }

    // 搜查依据是目击的柜门。即便人已钻出，也会搜空柜。
    if(this.searchSite && this.time<this.searchUntil){
      const site=this.lockers.find(l=>l.id===this.searchSite);
      if(site){
        if(this.moveTo(u,site.x,site.z,CUST_SPEED,dt,1.2)){
          u.action='search';u.timer=.9;u.speedNow=0;u.rot=angTo(u.x,u.z,site.x,site.z);
          this.actionTarget.set(u.id,site.id);
          u.lastSeen=null;u.investigate=null;
        }else u.action='walk';
        return;
      }
    }
    this.searchSite=null;
    // Last sighting is a snapshot. Losing sight also loses access to
    // hidden state changes (including someone going down behind a wall).
    const memory=u.lastSeen;
    if(memory){
      const age=this.time-memory.t,c=this.unit(memory.id);
      const current=c&&age<.28&&visible(c)?c:null;
      if(current&&current.state==='down'){
        if(this.moveTo(u,current.x,current.z,CUST_SPEED,dt,1.1)){
          u.action='pickup';u.timer=PICKUP_TIME;this.actionTarget.set(u.id,current.id);
          u.lastSeen=null;
        }else u.action='walk';
        return;
      }
      if(current&&u.swingCd<=0&&inView(u,current)&&current.protect<=0){
        // During the wind-up the guard advances only 2.2 m/s. Wait until
        // the predicted intercept is within reach; never track after release.
        const lead=SWING_WIND*current.speedNow*mind.caution;
        const x=current.x+lead*Math.sin(current.rot),z=current.z+lead*Math.cos(current.rot);
        const d=dist(u.x,u.z,x,z);
        if(range(u,current)<SWING_RANGE+.64&&d<SWING_RANGE+2.2*SWING_WIND-.08&&hasLineOfSight(u.x,u.z,x,z)){
          u.rot=angTo(u.x,u.z,x,z)+(mind.random()-.5)*.2;
          this.startSwing(u);return;
        }
      }
      if(age<3.8&&(!u.investigate||age<1.6)){
        const p=current??memory;
        if(this.moveTo(u,p.x,p.z,CUST_SPEED,dt,.6)&&!current){
          const l=this.lockers.find(l=>range(l,u)<3.5&&inView(u,l)&&mind.random()<.55);
          if(l){this.searchSite=l.id;this.searchUntil=this.time+3}
          else if(this.scanCd<=0)this.doScan(u);
          u.lastSeen=null;
        }
        u.action='walk';return;
      }
      u.lastSeen=null;
    }

    // 调查噪声
    if (u.investigate) {
      if (this.moveTo(u, u.investigate[0], u.investigate[1], CUST_SPEED, dt, 1.2)) {
        u.investigate=null;mind.quiet();u.linger=.65+mind.random()*1.2;
        if (this.scanCd <= 0 && mind.random() < 0.6) this.doScan(u);
      }
      u.action = 'walk';
      return;
    }

    // Public completion signals determine the phase. Only progress seen
    // in person is used for locking and deciding which side to patrol.
    if(!this.powered&&this.lockCd<=0){
      let score=.35,choice:string|undefined;
      for(const t of this.tasks)if(!t.done&&range(u,t)<lockRadius(this.quick?.boss)){
        const known=mind.progress(t.id,this.time);
        if(known>score){score=known;choice=t.id}
      }
      if(choice)this.doLock(u,choice);
    }
    if(u.linger>0){u.linger-=dt;u.speedNow=0;u.action='idle';u.rot+=dt*1.75;return}
    const open=this.exits.filter(e=>e.open);
    const site=this.powered?mind.patrol(u,open.length?open:this.exits,this.time):
      mind.patrol(u,this.tasks.filter(t=>!t.done),this.time);
    if(!site)return;
    const x=site.x+('rot' in site?Math.sin(site.rot)*.85:0);
    const z=site.z+('rot' in site?Math.cos(site.rot)*.85:0);
    if(this.moveTo(u,x,z,CUST_SPEED*.87,dt,1.5)){
      mind.checked(site.id,this.time);
      u.linger=.86+mind.random()*1.42;
    }
    u.action='walk';
  }

  // ── 任务 / 出口 ───────────────────────────────────────────────────
  private updateTasks(dt: number) {
    for (const t of this.tasks) {
      t.active=t.workers;
      if(this.inquiry&&t.workers&&!objectives(this.tasks).includes(t)){
        t.workers=t.active=0;
        for(const u of this.civs)if(u.action==='work'&&this.actionTarget.get(u.id)===t.id)u.action='idle';
      }
      if (t.done || t.workers === 0) { t.workers = 0; continue; }
      const bonus = 1 + Math.min(t.workers - 1, 2) * 0.35;
      const before = t.progress;
      t.progress = Math.min(1, t.progress + dt / (this.inquiry?
        (this.unit(this.localId)?.action==='work'&&this.actionTarget.get(this.localId)===t.id?14:22):this.quick?quickTiming.repair:TASK_SOLO_TIME) * bonus);
      if (Math.floor(before * 40) !== Math.floor(t.progress * 40)){
        this.emit({ type: 'taskTick', id: t.id });
        if(!this.custodian.isLocal||this.autopilot)this.custodian.mind.listen(this.custodian,t,6,this.time);
      }
      if (t.progress >= 1) {
        t.done = true;t.active=0;
        if(this.inquiry)this.collect(t,this.inquiry);
        this.emit({ type: 'taskDone', taskId: t.id, x: t.x, z: t.z });
        this.trace(t,12);
        for (const c of this.civs) if (this.actionTarget.get(c.id) === t.id && c.action === 'work') { c.action = 'idle'; c.goal = ''; }
        if (this.skillCheck && this.actionTarget.get(this.localId) === t.id) this.skillCheck = null;
      }
      t.workers = 0;
    }
    if (!this.powered && this.tasks.filter(t => t.done).length >= TASKS_NEEDED) {
      this.powered = true;
      for (const e of this.exits) e.powered = true;
      this.emit({ type: 'exitsPowered' });
      for (const c of this.civs) c.goal = '';
    }
    // 撤离
    for (const c of this.civs) {
      if (c.state !== 'healthy' && c.state !== 'injured') continue;
      for (const e of this.exits) {
        if (e.open && dist(c.x, c.z, e.x, e.z) < 1.3) {
          c.state = 'escaped'; c.action = 'idle'; c.speedNow = 0; this.stats.escaped++;
          this.note(c.name+'离站','通过'+e.label+'离开了货场。');
          this.emit({ type: 'escaped', id: c.id });
        }
      }
    }
  }

  private updateRestraints(dt: number) {
    for (const c of this.civs) {
      if (c.state !== 'restrained') continue;
      // 监护者守在旁边时计时减慢（防守站惩罚，设定集 §8.5 守拘束站测试项）
      const camp = dist(this.custodian.x, this.custodian.z, c.x, c.z) < 5 ? 0.5 : 1;
      c.restraintLeft -= dt * camp;
      if (c.restraintLeft <= 0) this.removeCiv(c);
    }
  }

  private freeFromPost(c: Internal) {
    const p = this.posts.find(p => p.occupant === c.id);
    if (p) { p.occupant = null; [c.x, c.z] = resolveCollision(p.x, p.z + 1.0); }
    c.postId = null;
  }

  private removeCiv(c: Internal) {
    this.freeFromPost(c);
    c.state = 'removed'; c.action = 'idle';
    this.stats.removed++;
    this.note(c.name+'被转运','校长把人送走了。天亮后要一起打听。');
    this.emit({ type: 'removed', id: c.id });
  }

  private updateFootsteps(dt: number) {
    for (const u of this.units) {
      const distance=Math.hypot(u.x-u.previousX,u.z-u.previousZ);
      // Resolve both modes after collision. Carried actors, vaults and warps do not
      // leave footprints or tell the other side a particular floor was hit.
      const grounded=mobile(u)&&!u.hidden&&!u.jump&&!u.vault&&u.speedNow>0&&distance<=dt*9;
      const last=u.gait;
      u.gait=grounded?advanceGait(last,{x:u.previousX,z:u.previousZ},u,u.role==='custodian',
        u.action==='run',!!u.carrying,u.state==='injured'):undefined;
      if(!u.gait||u.gait.beat<1||u.gait.plant===last?.plant)continue;
      const {x,z}=u.gait.plant;
      this.emit({type:'step',id:u.id,x,z,heavy:u.role==='custodian',surface:surfaceAt(x,z)})
      if(u.role==='custodian'){
        for(const c of this.civs)if(!c.isLocal||this.autopilot)c.mind.listen(c,u.gait.plant,u.carrying?8:10,this.time);
      }
      if (u.role === 'civilian' && u.action === 'run') {
        if(this.quick?.boss===1)this.noise(x,z,16);
        else if(!this.custodian.isLocal || this.autopilot)this.custodian.mind.listen(this.custodian,u.gait.plant,9,this.time);
      }
    }
  }

  private updateVisibility() {
    const watching=observer(this.units)!;
    for(const u of this.units)u.visible=canSee(watching,u);
  }

  private checkEnd() {
    const civs = this.civs;
    const done = civs.every(c => c.state === 'escaped' || c.state === 'removed');
    // 最后一人无法独自完成：若剩余可行动者被拘束/搬运且无人可救，按出局计
    const free = civs.filter(c => c.state === 'healthy' || c.state === 'injured' || c.state === 'down');
    if (!done && free.length === 0 && civs.some(c => c.state === 'restrained' || c.state === 'carried')) {
      for (const c of civs) if (c.state === 'restrained' || c.state === 'carried') {
        if (c.state === 'carried') { const k = this.unit(c.carriedBy); if (k) k.carrying = null; c.carriedBy = null; }
        this.removeCiv(c);
      }
    }
    const timeUp = this.time >= this.timeLimit;
    if (!(civs.every(c => c.state === 'escaped' || c.state === 'removed') || timeUp)) return;
    if (timeUp) for (const c of civs) if (c.state !== 'escaped' && c.state !== 'removed') { c.state = 'removed'; this.stats.removed++; }
    const esc = civs.filter(c => c.state === 'escaped').length;
    this.outcome = esc >= 3 ? 'civilian_win' : esc === 2 ? 'draw' : 'custodian_win';
    this.phase = 'ended';
  }

  // ── 快照 ──────────────────────────────────────────────────────────
  getState():MatchState{return this.inDistrict(()=>this.snapshot())}
  private snapshot(): MatchState {
    const me = this.unit(this.localId)!;
    const cust = this.custodian;
    let threat = 0;
    if (me.role === 'civilian' && me.state !== 'escaped' && me.state !== 'removed') {
      const d = dist(me.x, me.z, cust.x, cust.z);
      threat = Math.max(0, Math.min(1, 1 - (d - 2) / (THREAT_R - 2)));
    }
    const strip = (u: Internal): Unit => ({
      id: u.id, role: u.role, name: u.name, charIndex: u.charIndex, x: u.x, z: u.z, rot: u.rot,
      assignment:!this.inquiry||!mobile(u)?undefined:u.action==='work'?'task:'+this.actionTarget.get(u.id):u.isLocal?undefined:u.goal,
      gait:u.gait,cornerLook: u.cornerLook, vault:u.vault,state: u.state, action: u.action, speedNow: u.speedNow, hidden: u.hidden, lockerId: u.lockerId,
      carriedBy: u.carriedBy, carrying: u.carrying, postId: u.postId, restraintLeft: u.restraintLeft,
      restraintMax: u.restraintMax, restraintCount: u.restraintCount, actionProgress: u.actionProgress,
      stamina: u.stamina, revealed: u.revealed, visible: u.visible, isLocal: u.isLocal,
    });
    return {
      inquiry:this.inquiry?{...this.inquiry}:null,
      scanWarning:me.role==='civilian'&&this.scanPulse&&mobile(me)&&range(this.scanPulse,me)<=this.scanRange+3?this.scanPulse.at-this.time:undefined,
      checkSoon:me.action==='work'&&!this.skillCheck&&!this.inquiry?.checks&&this.nextCheck<1.4,
      message:this.noticeUntil>this.time?this.notice:'',
      canVault:me.role==='civilian'&&mobile(me)&&!this.roadClosed(me)&&me.vaultCd<=0&&me.stamina>=.25&&!me.jump&&!this.isBusy(me)&&
        (!!landing(me)||(me.speedNow>.25&&approachingWall(me,Math.sin(me.rot),Math.cos(me.rot)))),
      stones:this.stones.view(me,me.role==='civilian'&&mobile(me)&&!this.isBusy(me)&&!me.jump),
      order:this.order?{...this.order}:null,
      heard:this.heard&&this.heard.until>this.time?{...this.heard}:null,
      phase: this.phase, outcome: this.outcome,
      time: this.time, timeLeft: Math.max(0, this.timeLimit - this.time),
      tasksDone: this.tasks.filter(t => t.done).length, tasksNeeded: TASKS_NEEDED,
      tasks: this.tasks.map(t => ({ ...t,workers:t.active??0 })),
      exits: this.exits.map(e => ({ ...e })),
      posts: this.posts.map(p => ({ ...p })),
      units: this.units.map(strip),
      threat,
      skillCheck: this.skillCheck ? { ...this.skillCheck } : null,
      prompt: this.prompt,
      cd: { scan: this.scanCd, lock: this.lockCd, scanMax: this.scanDelay, lockMax: LOCK_CD },
      stats: { ...this.stats },
    };
  }
}
