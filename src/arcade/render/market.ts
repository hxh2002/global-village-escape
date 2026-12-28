import type {Stack} from '../../engine/model'
import {type Stage,type Picture,project} from '../../engine/render'
import type {Subject} from '../../engine/spatial'
import {BLOCKS,type Block} from '../../world/MapData'
import {districts} from '../../world/Districts'
import type {Rect} from '../../world/Levels'
import {hall,marketPitch as pitch,stall,tiledCanopy,marketGate,lanternPost,lanternRow} from '../models/market'
import {Cutaway} from './cutaway'
import {basis,worldAxes,sy,point,plane,viewRay} from './projection'
import {type Ctx,rect} from './pixel'
import {reflection} from './reflections'
import type {Canal} from './water'

// The lobby and the match share the very same tower, including all three
// galleries. Cache a single projection per building and discard intermediate
// camera angles on the next frame.
class Model {
  private stack?:Stack
  private pic?:Picture
  private last=NaN
  constructor(readonly build:()=>Stack,readonly step=pitch){}
  get shape(){return this.stack??(this.stack=this.build())}
  picture(turn=0){
    if(!this.pic||this.last!==basis.angle+turn){
      this.pic=project(this.shape,worldAxes(this.step,turn))
      this.last=basis.angle+turn
    }
    return this.pic
  }
}
export const pagoda=new Model(()=>hall(18,15,1,3,true))
const street=[false,true].map(lit=>new Model(()=>lanternPost(lit),.146))
const gate=new Model(marketGate)
const span=(v:number)=>Math.max(3,Math.round(v/(2*pitch)-.5))
const shopfronts=BLOCKS.filter(b=>!['partition','shedWall','lowWall'].includes(b.kind))
function lot(b:Block,i:number){
  const x=(b.x0+b.x1)/2,z=(b.z0+b.z1)/2
  const narrow=b.z1-b.z0>b.x1-b.x0
  const u=span(b.x1-b.x0),v=span(b.z1-b.z0),w=Math.max(u,v),d=Math.min(u,v)
  const booth=b.kind==='kiosk'||b.kind==='crates'||!b.blocksSight
  const open=booth&&(b.h<2||!b.blocksSight)
  const east=b.kind==='house'&&b.seed===12
  const floors=east?3:b.kind==='waterTower'||b.kind==='station'||b.kind==='warehouse'||b.seed===13?2:1
  const model=east?pagoda:new Model(()=>booth?stall(w,d,i,!open):hall(w,d,i,floors,b.kind==='waterTower'||b.kind==='tower'))
  const turn=narrow?Math.PI/2:0
  const bottom=booth?2.1:2.72,h=east?14:booth?open?1.8:3.1:floors*3.7+1.8
  const rim=booth?.24:.76
  const volumes=[{...b,h:Math.min(bottom,h),bottom:0}]
  // A camera ray can pass above the low edge of a pitched roof or
  // beside a narrowing gallery. Test the tiers independently.
  if(!open)for(let i=0;i<floors;i++){
    const edge=bottom+3.04*i,lip=rim-i*.37
    volumes.push({...b,x0:b.x0-lip,z0:b.z0-lip,x1:b.x1+lip,z1:b.z1+lip,
      bottom:edge,h:edge+(booth?.92:.82)})
    if(!booth){
      const inset=i*.32
      volumes.push({...b,x0:b.x0+inset,z0:b.z0+inset,x1:b.x1-inset,z1:b.z1-inset,
        bottom:edge+.82,h:i+1===floors?edge+2.2:edge+3.04})
    }
  }
  if(east)volumes.push({...b,x0:x-.55,x1:x+.55,z0:z-.55,z1:z+.55,bottom:10.7,h})
  return {b,x,z,turn,model,open,volumes,h,roof:open?Infinity:bottom*24,booth}
}
const lots=[...shopfronts,...districts[1].cover].map(lot)
const arcade=new Model(()=>hall(20,10,1))
for(let i=-6;i<=6;i++){
  const x=i*8
  if(Math.abs(x+26)<5)continue
  const b=lot({kind:'house',x0:x-3.2,x1:x+3.2,z0:-34,z1:-30.6,h:4,blocksSight:true},i)
  lots.push({...b,model:arcade,open:true})
}

// Span between two post caps or a cap and a shop bracket.
const rows=[
  [24,3.4,4.2,23.8,-3.7,3.24],
  [11.8,-3.5,4.2,12,4.6,3.24],
  [3.4,-3.4,4.2,-3.4,3.4,4.2],
  [-19,-4.6,4.2,-19,3.4,3.36],
  [-26.7,-3.5,4.2,-35,3.4,4.2],
  [3.4,24,4.2,12,24,3.18],
  [29,-11,4.2,31,-14,3.16],
].map(([x,z,y,x1,z1,y1])=>{
  const {lamps,shape}=lanternRow(x1-x,z1-z,y1-y)
  const lights=lamps.map(l=>({x:x+l.x,y:y+l.y,z:z+l.z}))
  const volumes=lights.map(p=>({x0:p.x-.36,x1:p.x+.36,z0:p.z-.36,z1:p.z+.36,bottom:p.y-.58,h:p.y+.62}))
  return {x,z,y,lights,volumes,model:new Model(()=>shape)}
})
export function* prepareMarket(){
  for(const l of lots){
    if(Math.abs(l.x-18)>12||Math.abs(l.z)>13)continue
    l.model.picture(l.turn)
    yield
  }
}
export class Market {
  private strings=rows.map(row=>new Cutaway(row.volumes))
  private fades=lots.map(l=>new Cutaway(l.volumes))
  private roofs=new Map<Rect,Model>()
  gate(angle:number){return gate.picture(angle)}
  post(powered:boolean,angle:number){return street[+powered].picture(angle)}
  postShape(powered:boolean){return street[+powered].shape}
  canopy(stage:Stage,b:Rect&{bottom:number},alpha:number){
    let tile=this.roofs.get(b)
    if(!tile){
      tile=new Model(()=>tiledCanopy(span(b.x1-b.x0),span(b.z1-b.z0)))
      this.roofs.set(b,tile)
    }
    const x=(b.x0+b.x1)/2,z=(b.z0+b.z1)/2
    stage.put(tile.picture(),...point(x,z,b.bottom),basis.depth(x,z,b.bottom),alpha,0,-Infinity)
  }
  draw(c:Ctx,stage:Stage,canal:Canal,subjects:Subject[],t:number,dt:number,visible:(x:number,y:number,r:number)=>boolean){
    for(let i=0;i<rows.length;i++){
      const {x,z,y,lights,model}=rows[i],fade=this.strings[i]
      if(!visible(...point(x,z,y),188))continue
      fade.update(subjects,t,dt)
      stage.put(model.picture(),...point(x,z,y),basis.depth(x,z,y),fade.opacity)
      if(fade.opacity<.8)continue
      for(const p of lights){
        const [a,b]=point(p.x,p.z,p.y),depth=basis.depth(p.x,p.z,p.y)+4
        if(!visible(a,b,48))continue
        stage.glint(a,b,depth,10+1.5*Math.sin(2*t+p.x+p.z),0xff5724)
        reflection(c,p.x,p.z,p.y,t,'#ff742d',p.x+p.z,7)
      }
    }
    for(let i=0;i<lots.length;i++){
      const {b,x,z,turn,model,roof,h,booth,open}=lots[i]
      const [u,v]=point(x,z),r=9*Math.hypot(b.x1-b.x0,b.z1-b.z0)+24+6*h
      if(!visible(u,v-h*6,r))continue
      const fade=this.fades[i]
      fade.update(subjects,t,dt)
      const w=(b.x1-b.x0)/2,d=(b.z1-b.z0)/2
      c.save();plane(c,u,v)
      rect(c,-w*16+2,-d*16+4,w*32,d*32,'#060f28ac')
      c.restore()
      stage.put(model.picture(turn),u,v,sy(x,z),fade.opacity,0,roof)
      if(z>20&&basis.xx>0)canal.stamp(model.shape,x,z,pitch,turn,0)
      if(open||fade.opacity<.8)continue
      for(const sign of [-1,1]){
        const dx=turn?sign:0,dz=turn?0:sign
        if(viewRay.x*dx+viewRay.z*dz<.08)continue
        const y=booth?1.98:2
        for(const side of booth?[-sign]:[-1,1]){
          const a=x+(dx?dx*(w+.56):side*(w-.4)),b=z+(dz?dz*(d+.56):-side*(d-.4))
          const [j,k]=point(a,b,y),depth=basis.depth(a,b,y)+5
          if(!visible(j,k,35))continue
          stage.glint(j,k,depth,13+Math.sin(t*2+a),0xff6723)
          stage.illuminate(j,k,depth,33,0xa8370e,'lamp')
          reflection(c,a,b,y,t,'#ff773e',a+b,7)
        }
      }
    }
  }
}
