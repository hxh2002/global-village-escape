import {inside,rooms,stairs} from '../world/Levels'
import {BLOCKS,PLATFORM,RAIL_Z,ROADS,WORLD,hasLineOfSight} from '../world/MapData'
import {SurfaceMap,type Rect} from '../engine/world'
import {sheets} from './models'
import type {Point} from '../core/Pursuit'

// One authoring table for the visible brush, specular response and footfall.
// A material may be reflective in the rain but dry under a canopy.
export const waterLevel=-1.4
export const surfaces={
  grass:   {brush:'leaf', glint:0,   step:'grass'},
  gravel:  {brush:'chip', glint:0,   step:'gravel'},
  wood:    {brush:'grain',glint:0,   step:'wood'},
  cobble:  {brush:'joint',glint:.76, step:'cobble'},
  concrete:{brush:'chip', glint:.28, step:'concrete'},
  metal:   {brush:'seam', glint:.52, step:'metal'},
  water:   {brush:'wave', glint:1,   step:'water'},
} as const
export type Material=keyof typeof surfaces
export const reflective=(m:Material)=>surfaces[m].glint>0
export const workshop={x0:-21,x1:-11,z0:3.6,z1:11}
export const track={x0:WORLD.min,x1:WORLD.max,z0:RAIL_Z-21/16,z1:RAIL_Z+21/16}
export const roofs=sheets.filter(b=>b.roof)
export function sheltered(p:Point){return roofs.some(b=>inside(b,p.x,p.z))}

const land={x0:WORLD.min,x1:WORLD.max,z0:WORLD.north,z1:WORLD.south}
const ground=new SurfaceMap<Material>(land,'grass')
const open=new SurfaceMap<Material|null>(land,'grass')
function paint(r:Rect,m:Material){ground.paint(r,m);open.paint(r,m)}
for(const road of ROADS)paint(road,road.kind)
paint(track,'metal')
paint(PLATFORM,'wood')
paint(workshop,'concrete')
paint({x0:-90,x1:90,z0:WORLD.south,z1:100},'water')
for(const r of rooms)ground.paint(r,r.level<0?'metal':'wood')
for(const a of stairs)ground.paint(a,a.room.level<0?'concrete':'wood')
// Roof cutaways never make a covered surface wet. Stairs are not flat
// receivers, even if one end of the flight shares the street's elevation.
for(const b of [...roofs,...rooms,...stairs,...BLOCKS])open.paint(b,null)
export const materialAt=(x:number,z:number):Material=>ground.at(x,z)??'grass'
export const exposedAt=(x:number,z:number)=>open.at(x,z)
const cache=new Map<Material,readonly Rect[]>()
export function receivers(m:Material){
  let regions=cache.get(m)
  if(!regions){regions=open.regions(m);cache.set(m,regions)}
  return regions
}
export function acceptsPatch(m:Material,x:number,z:number,r:number){
  return receivers(m).some(b=>inside(b,x,z,-r))
}
export function lampReaches(l:Point,x:number,z:number){
  return !!exposedAt(x,z)&&z<=WORLD.south&&!sheltered(l)&&hasLineOfSight(l.x,l.z,x,z)
}
