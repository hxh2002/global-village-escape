import {workshop,track,porch} from '../world/Ground'
import {inside,rooms,stairs} from '../world/Levels'
import {BLOCKS,PLATFORM,ROADS,WORLD,hasLineOfSight} from '../world/MapData'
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
export {workshop,track}
export const roofs=sheets.filter(b=>b.roof)
const station=BLOCKS
export const marketRoof=(b:Rect)=>b.z0>0||b.z0> -19&&b.x0<10
const land={x0:WORLD.min,x1:WORLD.max,z0:WORLD.north,z1:WORLD.south}
function groundAtlas(market:boolean){
  const ground=new SurfaceMap<Material>(land,'grass')
  const open=new SurfaceMap<Material|null>(land,'grass')
  const cover=market?roofs.filter(marketRoof):roofs
  function paint(r:Rect,m:Material){ground.paint(r,m);open.paint(r,m)}
  for(const road of ROADS)paint(road,road.kind)
  paint(track,market?'cobble':'metal')
  paint(PLATFORM,'wood')
  paint(workshop,'concrete')
  paint(porch,'concrete')
  paint({x0:-90,x1:90,z0:WORLD.south,z1:100},'water')
  for(const r of rooms)ground.paint(r,r.level<0?'metal':'wood')
  for(const a of stairs)ground.paint(a,a.room.level<0?'concrete':'wood')
  // Dry floors and the stairs of both levels never receive outdoor reflections.
  for(const b of [...cover,...rooms,...stairs,...BLOCKS])open.paint(b,null)
  return {open,ground,cover,cache:new Map<Material,readonly Rect[]>()}
}
const baseAtlas=groundAtlas(false)
const layers=new WeakMap<object,typeof baseAtlas>()
function atlas(){
  if(BLOCKS===station)return baseAtlas
  let found=layers.get(BLOCKS)
  if(!found)layers.set(BLOCKS,found=groundAtlas(true))
  return found
}
export const sheltered=(p:Point)=>atlas().cover.some(b=>inside(b,p.x,p.z))
export const materialAt=(x:number,z:number):Material=>atlas().ground.at(x,z)??'grass'
export const exposedAt=(x:number,z:number)=>atlas().open.at(x,z)
export function receivers(m:Material){
  const {cache,open}=atlas()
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

// Share the exact row phase and joints between the ground painter and
// the reflection mask. Emit one complete face at a time, in map texels.
export function pavers(b:Rect,draw:(x:number,z:number)=>void){
  for(let j=0;j<(b.z1-b.z0)*16-5;j+=7)for(let i=0;i<(b.x1-b.x0)*16-9;i+=13)
    draw(Math.round(b.x0*16+i+(j%2?4:0)),Math.round(b.z0*16+j))
}
