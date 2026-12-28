import {contains,type Rect} from '../world'
import type {Ctx} from './pixel'

// Local units are texels on the map, with the anchor at (0,0).
// Canvas stores the clip in device space. Later transforms may mirror
// the sprite vertically without moving the boundary of the receiver.
export function clipReceiver(c:Ctx,regions:readonly Rect[],x:number,z:number,radius:number){
  let count=0
  c.beginPath()
  for(const r of regions){
    if(!contains(r,x,z,radius))continue
    if(contains(r,x,z,-radius))return true
    c.rect((r.x0-x)*16,(r.z0-z)*16,(r.x1-r.x0)*16,(r.z1-r.z0)*16)
    count++
  }
  if(count)c.clip()
  return !!count
}
