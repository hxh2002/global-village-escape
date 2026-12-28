import {dice,seedAt} from '../engine/random'
import {hasLineOfSight,isWalkable} from '../world/MapData'
import {elevation} from '../world/Levels'
import {range,type Point} from './Pursuit'
import type {Unit} from './GameLogic'

type Listener=Point&{rot:number;role:Unit['role']}
type Clue=Point&{time:number;weight:number;expires:number}
type Site=Point&{id:string;progress:number}
type SeenSite={at:number;progress:number}
export function inView(u:Listener,p:Point){
  const dx=p.x-u.x,dz=p.z-u.z,d=Math.hypot(dx,dz)
  if(d>(u.role==='custodian'?13:15)||Math.abs(elevation(u.x,u.z)-elevation(p.x,p.z))>2.2)return false
  if(d>3.5&&dx*Math.sin(u.rot)+dz*Math.cos(u.rot)<d*(u.role==='custodian'?.47:-.32))return false
  return hasLineOfSight(u.x,u.z,p.x,p.z)
}

// Observation snapshots, never a live reference to another unit. The
// listener's own random stream is independent of the simulation timer.
export class Awareness{
  private roll:(n:number)=>number
  private heard:Clue|null=null
  private danger:(Point&{time:number})|null=null
  private visits=new Map<string,number>()
  private seen=new Map<string,SeenSite>()
  private patrolId=''
  private until=0
  readonly caution:number
  constructor(seed:number,character:number){
    this.roll=dice(seedAt(character,7,seed))
    this.caution=.86+this.random()*.28
  }
  random(){return this.roll(65536)/65536}

  listen(u:Listener,source:Point,strength:number,time:number){
    const d=range(u,source)
    if(d>=strength)return
    const muffled=!hasLineOfSight(u.x,u.z,source.x,source.z)||
      Math.abs(elevation(u.x,u.z)-elevation(source.x,source.z))>1.6
    const radius=strength*(muffled?.57:1)
    if(d>=radius)return
    const weight=(1-d/radius)*.84+Math.min(1,strength/34)*.42
    const last=this.sound(time)
    if(last&&last.weight-(time-last.time)*.27>weight+.04)return
    const error=(muffled?2.4:.8)*d/radius
    const x=source.x+error*(this.random()*2-1),z=source.z+error*(this.random()*2-1)
    // A sound can be heard around a corner without identifying the maker.
    const pos=isWalkable(x,z)?{x,z}:{x:source.x,z:source.z}
    this.heard={...pos,time,weight,expires:time+Math.min(7,1.9+strength*.15)}
  }
  sound(time:number){
    if(this.heard&&time>this.heard.expires)this.heard=null
    return this.heard
  }
  quiet(){this.heard=null}
  observeDanger(p:Point,time:number){
    this.danger={x:p.x,z:p.z,time}
  }
  risk(time:number){
    const echo=this.sound(time)
    if(this.danger&&time-this.danger.time<3.6&&(!echo||echo.time<this.danger.time+.65))return this.danger
    return echo
  }

  observeSites(u:Listener,sites:readonly Site[],time:number){
    for(const p of sites)if(inView(u,p))this.seen.set(p.id,{at:time,progress:p.progress})
  }
  progress(id:string,time:number){
    const seen=this.seen.get(id)
    return seen?seen.progress*Math.max(0,1-(time-seen.at)/18):0
  }
  // Public objectives are known. Only visible work updates local memory.
  patrol<T extends Site>(u:Listener,sites:T[],time:number){
    const old=sites.find(p=>p.id===this.patrolId)
    if(old&&time<this.until)return old
    let best=sites[0],score=-Infinity
    for(const p of sites){
      const age=time-(this.visits.get(p.id)??-60)
      const value=19*this.progress(p.id,time)-range(u,p)*.22-Math.max(0,22-age)
        +(old===p?4:0)+this.random()*5
      if(value>score){score=value;best=p}
    }
    if(best){
      this.patrolId=best.id
      this.until=time+3+this.random()*2
    }
    return best
  }
  checked(id:string,time:number){
    this.visits.set(id,time)
    this.patrolId=''
  }
}
