import {inside,rooms,stairs} from '../world/Levels'
import {PLATFORM,ROADS,WORLD} from '../world/MapData'
import {sheets} from './atlas.json'
import {basis} from './projection'
import type {Point} from '../core/Pursuit'
import type {Ctx} from './pixel'

const roofs=sheets.filter(b=>b.roof)
export function sheltered(p:Point){return roofs.some(b=>inside(b,p.x,p.z))}

export type Material='water'|'wood'|'metal'|'cobble'|'gravel'|'grass'|'concrete'
export function materialAt(x:number,z:number):Material{
  if(z>WORLD.south)return 'water'
  if(z< -24)return 'metal'
  if(inside(PLATFORM,x,z))return 'wood'
  for(const r of rooms)if(inside(r,x,z))return r.level<0?'metal':'wood'
  for(const a of stairs)if(inside(a,x,z))return a.room.level<0?'concrete':'wood'
  for(const road of ROADS)if(inside(road,x,z))return road.kind
  return 'grass'
}

// Local brush coordinates are sixteenths of a metre on the XZ plane.
// u,v are already projected, including the receiver's elevation.
export function plane(c:Ctx,u=0,v=0){
  c.transform(basis.xx/16,basis.yx/16,basis.xz/16,basis.yz/16,u,v)
}
export const reflective=(m:Material)=>m==='water'||m==='cobble'||m==='metal'||m==='concrete'
