import {CIV_SPAWNS,CUSTODIAN_SPAWN,LOCKERS,TASKS,RESTRAINTS,LAMPS,EXITS,BLOCKS,PLATFORM,RAIL_Z,ROADS,WORLD,isWalkable} from './MapData'
import {districts} from './Districts'
import {inside,rooms,stairs} from './Levels'

// The simulation and the material atlas use identical ground footprints.
// Keep gameplay independent from the baked building meshes.
export const workshop={x0:-21,x1:-11,z0:3.6,z1:11}
export const track={x0:WORLD.min,x1:WORLD.max,z0:RAIL_Z-21/16,z1:RAIL_Z+21/16}
const station=BLOCKS.find(b=>b.kind==='station')!
export const porch={x0:station.x0-.04,x1:station.x1+.04,z0:station.z1,z1:station.z1+2.1}
const nonGrass=[...ROADS,PLATFORM,track,workshop,porch,...rooms,...stairs,...BLOCKS]
export function openGrass(x:number,z:number,r=.32){
  return isWalkable(x,z)&&x>WORLD.min+r&&x<WORLD.max-r&&z<WORLD.south-r&&z>WORLD.north+r&&
    !nonGrass.some(b=>inside(b,x,z,r))
}

// Set hard reservations before procedural dressing. A gate needs room
// for two columns, and every locker needs a clear door swing.
const keepClear=[...LOCKERS,...TASKS,...districts[1].sites,...RESTRAINTS,...LAMPS,...EXITS,
  ...[...CIV_SPAWNS,CUSTODIAN_SPAWN].map(([x,z])=>({x,z}))]
export function roomForProp(x:number,z:number,r:number){
  return !keepClear.some(p=>(x-p.x)**2+(z-p.z)**2<r*r)
}
export const gardenTrees:{x:number;z:number;seed:number}[]=[]
for(const b of BLOCKS)if(b.kind==='house'&&b.seed){
  // Try the two front corners, back corners, then the gable ends.
  const mid=(b.z0+b.z1)/2
  for(const z of [b.z1+.68,b.z0-.68,mid]){
    for(const x of [b.x0-.68,b.x1+.68]){
      if(!openGrass(x,z,.52)||!roomForProp(x,z,1.45))continue
      if(gardenTrees.some(p=>(x-p.x)**2+(z-p.z)**2<8))continue
      gardenTrees.push({x,z,seed:b.seed})
      break
    }
    if(gardenTrees[gardenTrees.length-1]?.seed===b.seed)break
  }
}
export function clearGarden(x:number,z:number,r:number){
  return roomForProp(x,z,r)&&!gardenTrees.some(p=>(x-p.x)**2+(z-p.z)**2<r*r)
}
