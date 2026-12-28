import {openGrass,clearGarden} from '../world/Ground'
import {CIV_SPAWNS,WORLD,NORTH_FENCE,isWalkable,hasLineOfSight,BLOCKS} from '../world/MapData'
import {elevation,inside,type Rect} from '../world/Levels'
import {dice} from '../engine/random'
import {type Point} from './Pursuit'

export const stoneRange=9
const reach=2

// Spawn-side pebbles make the first throw discoverable. Scatter the rest
// with an isolated random stream so the opposition's decisions don't change.
function scatter(){
  const roll=dice(725),sites:Point[]=[]
  function place(x:number,z:number){
    if(!openGrass(x,z)||!clearGarden(x,z,1.12)||sites.some(p=>(p.x-x)**2+(p.z-z)**2<5))return false
    sites.push({x,z})
    return true
  }
  // The two centre spawns straddle the paved road. Search both verges,
  // accepting only a reachable grass patch within pickup radius.
  for(const [x,z] of CIV_SPAWNS){
    const side=Math.sign(x)||1
    for(const d of [1.4,1.95,-1.4,-1.95]){
      if(place(x+side*d,z+.23))break
    }
  }
  for(let x=WORLD.min+2;x<WORLD.max-1;x+=6)for(let z=WORLD.north+3;z<WORLD.south-1;z+=6){
    for(let j=0;j<4;j++)if(place(x+roll(30)/10,z+roll(30)/10))break
  }
  return sites
}
export const stoneSites:readonly Point[]=scatter()

function nearest(sites:readonly Point[],u:Point){
  let best=reach*reach,found:Point|null=null
  for(const p of sites){
    const d=(p.x-u.x)**2+(p.z-u.z)**2
    if(d>best||Math.abs(elevation(p.x,p.z)-elevation(u.x,u.z))>.45||!hasLineOfSight(u.x,u.z,p.x,p.z))continue
    // The sight grid intentionally ignores some short walls.
    if(BLOCKS.some(b=>inside(b,(p.x+u.x)*.5,(p.z+u.z)*.5)||
        inside(b,p.x*.25+u.x*.75,p.z*.25+u.z*.75)||inside(b,p.x*.75+u.x*.25,p.z*.75+u.z*.25)))continue
    best=d;found=p
  }
  return found
}

type Hit='launch'|'wall'|'bounce'|'rest'
type Knot=Point&{y:number;at:number;hit:Hit}
type Flight={from:Point;to:Point;start:number;duration:number;path:Knot[]}
const gravity=25

// Plan in world space. Preview, flight, audio and perception consume these
// same contacts. Even a long frame must deliver each contact exactly once.
function plan(u:Point,rot:number):Flight|null{
  const from={x:u.x,z:u.z},base=elevation(u.x,u.z)
  let x=u.x,z=u.z,y=base+1.32,vx=Math.sin(rot)*12,vz=Math.cos(rot)*12,vy=5.4
  let travel=0,at=0,walls=0,bounced=false
  const path:Knot[]=[{x,y,z,at,hit:'launch'}]
  // 12.5 cm is narrower than the thinnest station obstacle. Resolve the
  // incoming wall normal before damping the tangent, including corners.
  for(let i=0;i<144;i++){
    const speed=Math.hypot(vx,vz)
    const dt=Math.min(1/96,(stoneRange-travel)/Math.max(.01,speed))
    if(dt<1e-7)break
    const a=x+vx*dt,b=z+vz*dt,h=y+vy*dt-gravity*dt*dt/2
    const block=BLOCKS.find(r=>inside(r,a,b,.08)&&(r.blocksSight||h<base+r.h+.12))
    let hitX=a<WORLD.min+.45||a>WORLD.max-.45
    let hitZ=b<NORTH_FENCE+.45||b>WORLD.south-.45
    if(block){
      hitX=x<block.x0-.08||x>block.x1+.08
      hitZ=z<block.z0-.08||z>block.z1+.08
    }
    if(hitX||hitZ||block){
      if(travel<.45)return null
      if(++walls>2||(!hitX&&!hitZ))break
      path.push({x,z,y,at,hit:'wall'})
      vx*=hitX?-.63:.78
      vz*=hitZ?-.63:.78
      continue
    }
    const floor=elevation(a,b)
    if(Math.abs(floor-base)>.65)break
    x=a;z=b;y=h;vy-=gravity*dt;travel+=dt*speed;at+=dt
    if(y<=floor){
      y=floor
      if(bounced||travel>stoneRange-.48)break
      bounced=true
      path.push({x,z,y,at,hit:'bounce'})
      vy=-vy*.41;vx*=.63;vz*=.63
    }
  }
  // Leave the pebble on reachable ground, off the wall's collision margin.
  const last=path[path.length-1]
  for(let i=0;i<12&&!isWalkable(x,z);i++){
    x-=vx*.012;z-=vz*.012
  }
  if(!isWalkable(x,z)||travel<1||at<=last.at)return null
  const to={x,z}
  path.push({x,z,y:elevation(x,z),at,hit:'rest'})
  return {from,to,start:0,duration:at,path}
}

export function stonePosition(f:Flight,time:number){
  const t=Math.max(0,Math.min(f.duration,time-f.start))
  const end=f.path.findIndex((k,i)=>i>0&&k.at>=t)
  const a=f.path[end-1],b=f.path[end],dt=b.at-a.at,q=(t-a.at)/dt
  const x=a.x+(b.x-a.x)*q,z=a.z+(b.z-a.z)*q
  const y=a.y+(b.y-a.y)*q+gravity*.5*dt*dt*q*(1-q)
  return {x,z,y}
}

export class Stones{
  // Snapshots can safely share the site array until a stone changes hands.
  private ground:readonly Point[]
  constructor(private cover:readonly Rect[]=[]){
    this.ground=cover.length?stoneSites.filter(p=>this.clear(p)):stoneSites
  }
  private clear(p:Point){return !this.cover.some(b=>inside(b,p.x,p.z,.42))}
  private held=false
  private flight:Flight|null=null
  private next=1
  private preview?:{x:number;z:number;rot:number;path:Flight|null}
  private aim(u:Point,rot:number){
    const a=this.preview
    if(a&&a.x===u.x&&a.z===u.z&&a.rot===rot)return a.path
    const path=plan(u,rot)
    this.preview={x:u.x,z:u.z,rot,path}
    return path
  }
  use(u:Point,rot:number,time:number){
    if(this.flight)return 'flying'
    if(!this.held){
      const p=nearest(this.ground,u)
      if(!p)return 'empty'
      this.ground=this.ground.filter(a=>a!==p)
      this.held=true
      return 'picked'
    }
    const to=this.aim(u,rot)
    if(!to)return 'blocked'
    this.held=false
    this.flight={...to,start:time}
    this.next=1
    return 'thrown'
  }
  advance(time:number,contact?:(k:Knot)=>void){
    const f=this.flight
    if(!f)return null
    while(this.next<f.path.length&&time>=f.start+f.path[this.next].at){
      contact?.(f.path[this.next])
      this.next++
    }
    if(this.next<f.path.length)return null
    this.flight=null
    if(this.clear(f.to)&&openGrass(f.to.x,f.to.z))this.ground=[...this.ground,f.to]
    return f.to
  }
  view(u:Point&{rot:number},active:boolean){
    const {ground,held,flight}=this
    const preview=active&&held?this.aim(u,u.rot):null
    return {ground,held,flight,nearby:active&&!held&&!flight?nearest(ground,u):null,
      aim:preview?.to??null,preview}
  }
}
export type StoneView=ReturnType<Stones['view']>
export function stoneLabel(s:StoneView){
  return s.flight?'飞行中':s.held?'扔石子':'捡石子'
}
