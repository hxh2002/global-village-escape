import {atStation,stationPath} from '../world/Worktops';
import { GameLogic, type GameEvent, type Input } from './GameLogic';
import { Approach, stride } from './Handling';
import { createSkillCheck, inBand } from './SkillCheck';
import { hasLineOfSight, resolveCollision } from '../world/MapData';

export const routes = [
  { name:'西线 · 货运交班', tasks:[3,1,2], start:[-16,12], gate:0, staff:0 },
  { name:'东线 · 清点回执', tasks:[5,4,0], start:[19.2,21.35], gate:1, staff:1 },
] as const;

/** A separate, untimed training exercise. It borrows a fresh public snapshot
 * for the art and controls. No match simulation or AI runs in this mode. */
export class FieldRun {
  readonly state = new GameLogic('civilian', 87).getState();
  readonly route;
  readonly events: GameEvent[] = [];
  misses = 0;
  note = '';
  bearing = 0;
  distance = 0;
  private approach = new Approach();
  private refresh = 0;
  private step = 0;
  private messageUntil = 0;
  private openedAt = Infinity;

  constructor(readonly line: 0 | 1) {
    this.route = routes[line];
    const s = this.state, u = s.units[this.route.staff];
    [u.x,u.z] = this.route.start;
    u.visible = u.isLocal = true;
    s.units = [u];
    s.tasksNeeded = this.route.tasks.length;
    s.threat = 0;
    this.guide();
  }

  releaseControls(){this.approach.clear()}

  get target() {
    const s = this.state;
    return s.tasksDone < s.tasksNeeded ? s.tasks[this.route.tasks[s.tasksDone]] : s.exits[this.route.gate];
  }

  private guide() {
    const u = this.state.units[0], t = this.target;
    const path = stationPath(u.x, u.z, t.x, t.z);
    let x=u.x,z=u.z;
    this.distance=0;
    for (const p of path) {
      this.distance+=Math.hypot(p[0]-x,p[1]-z);
      x=p[0]; z=p[1];
    }
    const next=path[0];
    this.bearing=Math.atan2((next?.[0] ?? t.x)-u.x,u.z-(next?.[1] ?? t.z));
    if (!next) this.distance=Math.hypot(t.x-u.x,t.z-u.z);
    this.refresh=.18;
  }

  private tell(text:string) {
    this.note=text;
    this.messageUntil=this.state.time+1.6;
  }

  update(dt: number, input: Input) {
    this.events.length=0;
    const s=this.state, u=s.units[0], t=this.target;
    if(dt<=0 || s.phase==='ended')return;
    s.time+=dt;
    if(s.time>this.messageUntil)this.note='';
    if(s.time>=this.openedAt) {
      if(s.time-this.openedAt>1.4)s.phase='ended';
      return;
    }
    const near=()=>hasLineOfSight(u.x,u.z,t.x,t.z)&&Math.hypot(t.x-u.x,t.z-u.z)<('workers' in t?1.5:2);
    const busy=u.action==='work'||u.action==='lever';
    const moving=this.approach.step(input,dt,busy);
    const start=!busy&&near()&&this.approach.accept(input);
    const walk=moving&&!start;
    const run=walk && input.sprint && stride(input)>.64 && u.stamina>.04;
    u.stamina=Math.max(0,Math.min(1,u.stamina+dt*(run?-.22:walk?.12:.15)));
    u.speedNow=0;
    if(walk) {
      if(u.action==='work'||u.action==='lever')this.tell('移动中断操作 · 停下后重试');
      s.skillCheck=null;
      t.progress=u.actionProgress=0;
      if('workers' in t)t.workers=0;
      const d=dt*(run?4.8:3.6)*stride(input)/Math.hypot(input.mx,input.mz);
      const [x,z]=atStation(()=>resolveCollision(u.x+d*input.mx,u.z+d*input.mz));
      u.speedNow=Math.hypot(x-u.x,z-u.z)/dt;
      u.x=x; u.z=z;
      u.rot=Math.atan2(input.mx,input.mz);
      u.action=run?'run':'walk';
      this.step+=u.speedNow*dt;
      if(this.step>.89) {
        this.step-=.89;
        this.events.push({type:'step',id:u.id,x,z,heavy:false,surface:z< -19?'metal':'gravel'});
      }
    } else if(u.action==='walk'||u.action==='run')u.action='idle';

    s.prompt=null;
    if(!busy && near()) {
      s.prompt='workers' in t?'开始校验':'拉闸 · 实习 3 秒';
      if(start) {
        u.rot=Math.atan2(t.x-u.x,t.z-u.z);
        s.prompt=null;
        if('workers' in t) {
          u.action='work'; t.workers=1;
          s.skillCheck=createSkillCheck(Math.random());
          this.events.push({type:'taskTick',id:t.id});
        } else u.action='lever';
      }
    } else if(s.skillCheck && 'workers' in t) {
      const sc=s.skillCheck;
      if(!input.interact)sc.t+=dt/sc.dur;
      t.progress=Math.min(.96,sc.t);
      if(input.interact || sc.t>1) {
        const ok=inBand(sc);
        this.events.push({type:'skillResult',ok});
        s.skillCheck=null; u.action='idle'; t.workers=0;
        if(ok) {
          t.done=true; t.progress=1;
          this.events.push({type:'taskDone',taskId:t.id,x:t.x,z:t.z});
          this.tell('回执盖章 · '+t.label);
          s.tasksDone++;
          this.refresh=0;
          if(s.tasksDone===s.tasksNeeded) {
            s.exits[this.route.gate].powered=true;
            this.events.push({type:'exitsPowered'});
          }
        } else {
          this.misses++; t.progress=0;
          this.tell(sc.t<sc.z0?'按早了 · 等指针进入黄区':'错过黄区 · 再试一次');
        }
      }
    } else if(u.action==='lever' && 'open' in t) {
      t.progress=u.actionProgress=Math.min(1,t.progress+dt/3);
      if(t.progress===1) {
        this.events.push({type:'gateOpen',exitId:t.id});
        t.open=true;
        u.action='idle'; u.actionProgress=0;
        this.openedAt=s.time;
        this.tell('交班完成 · 闸门开启');
      }
    }
    if((this.refresh-=dt)<=0)this.guide();
  }

  getState() { return this.state; }
  drainEvents() { return this.events; }
}
