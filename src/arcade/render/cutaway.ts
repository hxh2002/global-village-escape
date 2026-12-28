import {BLOCKS,PLATFORM} from '../../world/MapData'
import {inside,rooms,type Rect} from '../../world/Levels'
import {obstructs,type Subject,type Volume} from '../../world/Occlusion'
import {viewRay} from './projection'

type Part=Rect&{id:string;roof:boolean}
const annexes=BLOCKS.filter(b=>b.kind==='station'||b.kind==='shedWall')
// A house is one stamp, but roofs, interior partitions and platform spans
// are baked separately. Never group by id alone (many share "canopy").
export function building(b:Part):object{
  const x=(b.x0+b.x1)/2,z=(b.z0+b.z1)/2
  if(b.roof||b.id==='interior'){
    const room=rooms.find(r=>inside(r,x,z))
    if(room)return room
  }
  if(b.roof&&inside(PLATFORM,x,z))return PLATFORM
  const owner=annexes.find(p=>b.id.startsWith(p.kind+'-')||
    b.roof&&p.x0<=b.x1&&p.x1>=b.x0&&p.z0<=b.z1&&p.z1>=b.z0)
  if(owner)return annexes.find(p=>p.kind===owner.kind)!
  return b
}

export const cutOpacity=2/16
export class Cutaway{
  private hold=-1
  opacity=1
  constructor(readonly parts:Volume[]){}
  update(subjects:Subject[],t:number,dt:number){
    const hit=this.parts.some(p=>subjects.some(s=>obstructs(p,s,viewRay,this.hold>t)))
    if(hit)this.hold=t+.18
    const target=this.hold>t?cutOpacity:1
    this.opacity=dt?this.opacity+(target-this.opacity)*(1-Math.exp(-dt*22)):target
  }
}
