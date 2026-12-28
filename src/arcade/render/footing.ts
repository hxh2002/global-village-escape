import {feetAt,type Gait,type Sole} from '../../core/Gait'
import {elevation} from '../../world/Levels'
import type {FootPair} from '../models/animation'
import {basis} from './projection'
import {actorTilt,actorZoom} from './portrait'
import {detail} from '../../engine/render/pixel'

// The world and the portrait use different pitches. Transform each sole
// into the skeleton's coordinates, then compensate only for the difference
// in ground slope. The reverse camera mirrors this correction too.
export function footing(g:Gait,theta:number,guard:boolean,below=false):FootPair{
  const scale=detail/actorZoom(guard)
  const vertical=Math.sqrt(1-actorTilt*actorTilt)
  const base=elevation(g.at.x,g.at.z),yaw=theta-Math.atan2(basis.xz,basis.xx)
  const a=Math.cos(yaw),b=Math.sin(yaw),size=Math.hypot(basis.xx,basis.xz)*scale
  const project=(p:Sole)=>{
    const dx=p.x-g.at.x,dz=p.z-g.at.z
    const x=size*(a*dx-b*dz),z=size*(b*dx+a*dz)
    const q=z*Math.cos(theta)-x*Math.sin(theta)
    const bias=q*actorTilt-basis.sy(dx,dz)*scale
    // A sole over the edge of a balcony must never fall a full storey.
    const rise=Math.max(-.36,Math.min(.36,elevation(p.x,p.z)-base))+p.lift
    return {x,y:(rise*12*scale+(below?-bias:bias))/vertical,z,yaw:p.heading-yaw}
  }
  const [left,right]=feetAt(g)
  return [project(left),project(right)]
}
