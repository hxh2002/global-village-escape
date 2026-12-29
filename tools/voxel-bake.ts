/** Convert original world surfaces into bottom-up strips of palette runs.
 * No perspective is baked in. All four sides are available at runtime. */
import {Mesh} from 'three'
import {voxelise,pitchFor,type Block} from './voxel-surface'
import {writeFileSync} from 'node:fs'
import assert from 'node:assert/strict'
import {buildWorld} from '../src/world/WorldBuilder'

const stats={meshes:0,triangles:0,cubes:0,rows:0}
const round=(v:number)=>Math.round(v*100)/100
function pack(cells:Map<number,Block>,pitch:number){
  const ordered=Array.from(cells.values()).sort((a,b)=>a.y-b.y||a.z-b.z||a.x-b.x)
  let x0=Infinity,z0=Infinity
  const y0=ordered[0].y
  for(const v of ordered){x0=Math.min(x0,v.x);z0=Math.min(z0,v.z)}
  const palette:number[]=[],runs:number[]=[]
  for(const {x,y,z,rgb,lit} of ordered){
    const col=rgb+(lit?0x1000000:0)
    let i=palette.indexOf(col)
    if(i<0)i=palette.push(col)-1
    const n=runs.length-5
    if(n>=0&&runs[n]===y-y0&&runs[n+1]===z-z0&&runs[n+2]+runs[n+3]===x-x0&&runs[n+4]===i)
      runs[n+3]++
    else runs.push(y-y0,z-z0,x-x0,1,i)
  }
  assert(runs.every(v=>v>=0&&v<256))
  stats.rows+=runs.length/5
  return {pitch,origin:[x0,y0,z0],palette,rows:Buffer.from(runs).toString('base64')}
}

const world=buildWorld(0,'voxel')
const sheets=[]
const objects=world.root.children.filter((m):m is Mesh=>m instanceof Mesh)
for(const o of world.occluders){
  const mesh=objects.find(m=>m.material===o.material)
  assert(mesh,'Missing source mesh')
  // Thin cable supports are drawn separately. Roofs remain independent cuts.
  if(!mesh.name&&!o.canopy&&o.h-o.bottom>5)continue
  const id=mesh.name||(o.canopy?'canopy':o.z0< -23?'wagon':'interior')
  const step=pitchFor(id)
  stats.triangles+=mesh.geometry.index!.count/3
  const voxels=voxelise(mesh,id,step)
  assert(voxels.size>0,id)
  stats.cubes+=voxels.size;stats.meshes++
  sheets.push({id,x0:round(o.x0),x1:round(o.x1),z0:round(o.z0),z1:round(o.z1),
    height:round(o.h),bottom:round(o.bottom),roof:!!o.canopy,...pack(voxels,step)})
}
const lights=world.windows.map(({mesh:m})=>({
  x:round(m.position.x),z:round(m.position.z),y:round(m.position.y),
  dx:Math.round(Math.sin(m.rotation.y)),dz:Math.round(Math.cos(m.rotation.y))
}))
const lamps=world.emitters.filter(l=>l.id.startsWith('lamp_')).map(l=>({x:round(l.x),z:round(l.z),y:round(l.y)}))
assert(sheets.some(s=>s.id==='station-1')&&sheets.some(s=>s.id==='wagon'))
const manifest=JSON.stringify({sheets,lights,lamps})
writeFileSync('src/arcade/models/atlas.json',manifest+'\n')
console.log('Layered station',stats,{bytes:manifest.length,lamps:lamps.length,windows:lights.length})
world.dispose()

import {bakeRigs} from './rig-bake'
bakeRigs()
