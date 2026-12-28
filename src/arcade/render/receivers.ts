import {clipReceiver,type Ctx} from '../../engine/render'
import {waterLevel,receivers,exposedAt,type Material} from '../surface'
import {plane,point} from './projection'

// Call after save(), before drawing a patch in map texels. Always restore,
// including when nothing in the footprint can receive this effect.
export function footprint(c:Ctx,x:number,z:number,r:number,m:Material|undefined=exposedAt(x,z)??undefined){
  if(!m)return false
  plane(c,...point(x,z,m==='water'?waterLevel:0))
  return clipReceiver(c,receivers(m),x,z,r/16)
}
