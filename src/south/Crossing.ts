import {advanceGait,type Gait} from '../core/Gait'
import type {Crossing} from '../core/NightShift'

// All distances in metres. Dock edges, patrol cones and the cable ferry are
// sampled by both the fixed-step simulation and the orthographic stage.
export const docks=[
  [-4,9,0],[10.7,18,.42],[18,31,.42],[32.7,39,0],
  [39,49,0],[58,70,.3],[71.9,80,.72],[80,91,.72],[92.7,106,.12],
] as const
export const lamps=[24,64,85.5]
export const stops=[
  {x:15,name:'七号门',task:'查进门的底联',action:'看底联'},
  {x:44,name:'缆车房',task:'接通渡台的绞盘',action:'接线'},
  {x:76,name:'交班亭',task:'核对签收人的班次',action:'翻班簿'},
  {x:99,name:'医务室',task:'拨通夜班护士的分机',action:'拨号'},
] as const
export const beam=(x:number,t:number)=>x+4.18*Math.sin(t*1.35+x)
export const radius=1.32
export const ferryWidth=3.6
export const startX=[1,15,44,76]
export function floorAt(x:number){
  return docks.find(d=>x>=d[0]&&x<=d[1])?.[2]
}
export type Cue='wood'|'metal'|'land'|'jump'|'splash'|'warning'|'alarm'|'ready'
// Pause for 1.2 s at each end so a thumb can board on a narrow screen.
export function ferryX(t:number){
  const leg=Math.floor(t/4.2)
  const move=Math.max(0,t-leg*4.2-1.2)
  return 53.5-(leg%2?-1:1)*2.75*Math.cos(move*Math.PI/3)
}
const tick=1/120
export class CrossingRun {
  x=1; y=0; vx=0; vy=0; facing=1
  gait?:Gait
  stage:number
  time=0
  failures=0
  exposure=0
  lit=false
  after=0
  failure:''|'water'|'lamp'=''
  grounded=true
  aboard=false
  private grace=.1
  private buffer=0
  private carry=0
  private checkpoint=1
  private start=0
  private bypass=0
  constructor(readonly proof:Crossing,stage=0,private sound:(cue:Cue)=>void=()=>{}){
    this.stage=stage
    this.resetPoint(startX[stage])
    this.restore()
    this.grantPass()
  }
  get ferry(){return ferryX(this.stage>=2?this.time-this.start:0)}
  get target(){return stops[this.stage]}
  get near(){return this.grounded&&Math.abs(this.x-this.target.x)<1.48&&!this.after}
  get dim(){return this.time<this.bypass}
  get hint(){
    if(this.after)return this.failure==='water'?'脚下落空了。到金漆边缘再起跳。':'灯追的是动静。被照到就松开方向键。'
    if(this.lit&&!this.dim)return '松开方向键，等光扫过去'
    if(this.near)return this.target.action
    if(this.stage===2&&this.x>46&&this.x<58){
      if(this.aboard)return this.ferry>56.18?'靠岸了，向右走':'扶好栏杆，等对岸亮灯'
      return this.ferry<50.82?'沿金边走上渡台，不用跳':'等渡台靠拢再走上去'
    }
    if(this.grounded&&[9,31,70,91].some(b=>this.x<=b&&this.x>b-4.6))
      return '沿金边起跳，向右越过断口'
    if(lamps.some(l=>this.x>=l-8&&this.x<l+5.6))return this.dim?'夜班通行灯已亮':'巡灯只追移动的人，照到就停'
    return this.x<6?'向右走到七号门':''
  }
  private resetPoint(x:number){this.checkpoint=x}
  private restore(){
    this.x=this.checkpoint;this.y=floorAt(this.x)??0
    this.vx=this.vy=this.buffer=this.exposure=0
    this.gait=undefined;this.grace=.1;this.grounded=true;this.lit=this.aboard=false;this.facing=1
  }
  private fail(reason:'lamp'|'water'){
    this.failure=reason;this.failures++
    this.restore()
    this.after=1.12
    this.sound(reason==='lamp'?'alarm':'splash')
  }
  // Only advance on an accepted document / correct switch. Report writing
  // lives outside this class, so restoring a checkpoint cannot grant a chapter.
  confirm(){
    if(!this.near||this.stage===3)return false
    this.stage++
    this.resetPoint(startX[this.stage])
    this.start=this.time
    this.grantPass()
    this.sound('ready')
    return true
  }
  private grantPass(){
    if(this.stage===1&&this.proof.paper)this.bypass=this.time+5.5
    if(this.stage===3&&this.proof.wire)this.bypass=this.time+5.5
  }
  advance(seconds:number,dir:number,jump=false){
    if(jump&&!this.after)this.buffer=.12
    this.carry+=Math.max(0,Math.min(.1,seconds))
    while(this.carry+1e-10>=tick){
      this.carry-=tick
      this.step(Math.sign(dir))
    }
  }
  private step(dir:number){
    if(this.after>0){this.after=Math.max(0,this.after-tick);return}
    const old=this.x,oldFerry=this.ferry,was=this.grounded
    this.time+=tick
    if(dir)this.facing=dir
    const accel=(this.grounded?dir?40:62:22)*tick
    this.vx+=Math.max(-accel,Math.min(accel,dir*5.1-this.vx))
    const drift=this.aboard?this.ferry-oldFerry:0
    this.x+=drift
    // Move the planted feet with the planks. Only walking relative to the
    // ferry should advance the stride or produce an impact sound.
    if(this.gait&&drift){
      this.gait.at.x+=drift
      this.gait.plant.x+=drift
      this.gait.trailing.x+=drift
    }
    if(this.buffer>0&&this.grace>0){
      this.vy=7.65; this.buffer=this.grace=0;this.grounded=this.aboard=false
      this.sound('jump')
    }
    this.buffer=Math.max(0,this.buffer-tick)
    this.grace=Math.max(0,this.grace-tick)
    let min=this.stage===0?0:startX[this.stage]-1.5
    let max=this.target.x+1.05
    if(this.stage===2&&this.grounded){
      if(this.aboard){
        if(this.ferry>50.82)min=this.ferry-ferryWidth/2+.1
        if(this.ferry<56.18)max=this.ferry+ferryWidth/2-.1
      }else if(this.x<=49&&this.ferry>50.82)max=48.93
      else if(this.x>=58&&this.ferry<56.18)min=58.07
    }
    this.x=Math.max(min,Math.min(max,this.x+this.vx*tick))
    if(this.x===max||this.x===min)this.vx=0
    // Step onto the raft across the small gap at the landing. The
    // contact margin is smaller than half a shoe and never spans the river.
    const deck=floorAt(this.x)
    const ferry=this.stage>=2&&deck===undefined&&Math.abs(this.ferry-this.x)<ferryWidth/2+.09
    const floor=deck??(ferry?.15:undefined)
    const y0=this.y
    this.y+=this.vy*tick-11*tick*tick
    this.vy-=22*tick
    this.grounded=floor!==undefined&&this.vy<=0&&this.y<=floor&&y0>=floor-(was?.21:.035)
    this.aboard=this.grounded&&ferry
    if(this.grounded){
      this.y=floor!;this.vy=0;this.grace=.102
      if(!was){this.gait=undefined;this.sound('land')}
      if(this.aboard&&oldFerry<56.18&&this.ferry>=56.18)this.sound('ready')
      if(was&&Math.abs(this.vx)>.25){
        const prev=this.gait
        this.gait=advanceGait(prev,{x:old+drift,z:0},{x:this.x,z:0},false,true,false,false)
        if(this.gait&&Math.floor(this.gait.beat)>Math.floor(prev?.beat??0))
          this.sound(this.aboard||this.x>80?'metal':'wood')
      }else this.gait=undefined
      for(const point of [7.3,17,30,47.5,58.35,69.2,79,90,94]){
        if(this.x>=point&&point>this.checkpoint)this.resetPoint(point)
      }
    }else this.gait=undefined
    if(this.y< -1.28){this.fail('water');return}
    const lit=!this.dim&&lamps.some(l=>Math.abs(this.x-beam(l,this.time))<radius)
    if(lit&&!this.lit)this.sound('warning')
    this.lit=lit
    const seen=lit&&(!this.grounded||Math.abs(this.vx)>.28)
    this.exposure=Math.max(0,this.exposure+(seen?tick/.46:-tick*2.85))
    if(this.exposure>=1)this.fail('lamp')
  }
}
