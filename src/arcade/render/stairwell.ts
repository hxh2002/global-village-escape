import {worldAxes} from './projection'
import {substation,inside} from '../../world/Levels'
import {type Stack,pitch,wells,pumpFloor} from '../models'
import {project,type Picture} from '../../engine/render'
import {retained} from '../../engine/render'
import {cutOpacity} from './cutaway'
import {basis} from './projection'

let floor:Stack|undefined
let cached:{angle:number;exposed:boolean;pic:Picture;front:Float32Array}|undefined
export function basement(exposed:boolean){
  if(cached&&cached.angle===basis.angle&&cached.exposed===exposed)return cached
  if(!floor)floor=pumpFloor()
  const pic=project(floor,worldAxes(pitch),true)
  const {xx,xz,yx,yz}=basis,det=xx*yz-xz*yx,front=new Float32Array(pic.z.length)
  for(let j=0;j<pic.h;j++)for(let i=0;i<pic.w;i++){
    const n=j*pic.w+i,u=pic.left+i+.5,v=pic.top+j+.5
    // Intersect the viewing ray with Y=0. Outside the three actual
    // openings, intact street conceals every object below it.
    const x=(yz*u-xz*v)/det,z=(xx*v-yx*u)/det
    const hole=inside(substation,x,z)||inside(wells[0],x,z)||inside(wells[1],x,z)
    if(!hole){
      front[n]=v
      if(!exposed||!pic.pixels[n]||retained(pic.left+i,pic.top+j,cutOpacity)){
        pic.pixels[n]=0;pic.z[n]=v
      }
    }else{
      // A ray through a hatch can strike the inside wall above the
      // lower floor. Back the masonry with darkness, never street grass.
      if(!pic.pixels[n]){pic.pixels[n]=0xff34200c;pic.z[n]=v-76}
      front[n]=pic.z[n]
    }
  }
  return cached={angle:basis.angle,exposed,pic,front}
}
