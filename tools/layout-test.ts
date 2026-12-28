import assert from 'node:assert/strict'
import {BLOCKS,ROADS,EXITS,LOCKERS,TASKS,LAMPS,RESTRAINTS,withinLayout,
  findPath,isWalkable,resolveCollision,FENCE_SEGMENTS,gateFrame,GATE_HALF} from '../src/world/MapData'
import {districts} from '../src/world/Districts'
import {inside,stairs,type Rect} from '../src/world/Levels'
import {trees} from '../src/arcade/render/grove'
import {sheets} from '../src/arcade/models/atlas.json'
import {stoneSites} from '../src/core/Stones'

const posts=[...TASKS,...LAMPS,...EXITS,...LOCKERS,...RESTRAINTS]
const props=[...posts,...trees.filter(p=>!p.far).map((p,i)=>({...p,id:'tree'+i})),
  ...stoneSites.map((p,i)=>({...p,id:'pebble'+i}))]
const overlap=(a:Rect,b:Rect)=>Math.min(a.x1,b.x1)-Math.max(a.x0,b.x0)>1e-6&&
  Math.min(a.z1,b.z1)-Math.max(a.z0,b.z0)>1e-6
for(const [i,b] of BLOCKS.entries()){
  const x=(b.x0+b.x1)/2,z=(b.z0+b.z1)/2,tag=b.kind+' at '+x+','+z
  assert(!BLOCKS.slice(i+1).some(o=>overlap(b,o)),'overlapping obstacle '+tag)
  assert(!ROADS.some(r=>overlap(b,r)),'obstacle on road '+tag)
  // Stair rails and the edges of the well are rendered separately.
  if(b.kind==='partition'&&stairs.some(a=>inside(a,x,z)))continue
  const id=b.kind==='wagon'?'wagon':b.kind==='partition'?'interior':b.kind+'-'+b.seed
  assert(sheets.some(t=>t.id===id&&inside(t,x,z)),'missing visible obstacle '+tag)
}
for(const [i,p] of props.entries()){
  const radius=p.id.startsWith('locker')?.65:p.id.startsWith('tree')?.35:.28
  assert(!BLOCKS.some(b=>inside(b,p.x,p.z,radius)),'prop inside obstacle '+p.id)
  if(!EXITS.includes(p))assert(!ROADS.some(r=>inside(r,p.x,p.z,radius-.01)),'prop on road '+p.id)
  for(const o of props.slice(i+1))
    assert(Math.hypot(p.x-o.x,p.z-o.z)>=1.12,p.id+' overlaps '+o.id)
}
const ends=FENCE_SEGMENTS.flatMap(([a,b,c,d])=>[[a,b],[c,d]])
for(const e of EXITS){
  const {x,z,turn}=gateFrame(e.id)
  assert(!FENCE_SEGMENTS.some(([a,b,c,d])=>x>=a&&x<=c&&z>=b&&z<=d),'fence through '+e.id)
  for(const side of [-GATE_HALF,GATE_HALF])
    assert(ends.some(([u,v])=>Math.hypot(u-x-side*Math.cos(turn),v-z-side*Math.sin(turn))<1e-6),
      'fence gap at '+e.id)
}
// Exercise the paths with the same collision radius as the live actor.
// Checking waypoints alone misses shortcuts through outside corners.
let routes=0
const base=BLOCKS
for(const d of districts)withinLayout(d.cover,()=>{
  for(const b of d.cover){
    assert(!ROADS.some(r=>overlap(b,r)))
    assert(!BLOCKS.some(o=>o!==b&&overlap(b,o)))
    assert(!props.concat(d.sites).some(p=>inside(b,p.x,p.z,.45)))
    assert(!isWalkable(b.x,b.z))
  }
  for(const [x,z] of [...d.crew,d.hunter])for(const p of [...d.sites,...LAMPS,...EXITS,...LOCKERS,...RESTRAINTS]){
    assert(isWalkable(x,z))
    const path=findPath(x,z,p.x,p.z),tag=x+','+z+' to '+p.id
    assert(isWalkable(p.x,p.z)&&path.length,'unreachable '+tag)
    const [endX,endZ]=path[path.length-1]
    assert(Math.hypot(endX-p.x,endZ-p.z)<1e-6,'incomplete '+tag)
    let a=x,b=z
    for(const [c,d] of path){
      const samples=Math.ceil(Math.hypot(a-c,b-d)*25)
      for(let i=1;i<=samples;i++){
        const u=a+(c-a)*i/samples,v=b+(d-b)*i/samples
        const [s,t]=resolveCollision(u,v)
        assert(Math.hypot(s-u,t-v)<1e-6,'clipped '+tag+' at '+u+','+v)
      }
      a=c;b=d
    }
    routes++
  }
})
assert.throws(()=>withinLayout(districts[1].cover,()=>{
  assert.notEqual(BLOCKS,base)
  withinLayout([],()=>assert.equal(BLOCKS,base))
  assert.notEqual(BLOCKS,base)
  throw Error('leave layout')
}),/leave layout/)
assert.equal(BLOCKS,base)
console.log('Clear station routes',routes,'obstacles',BLOCKS.length,'props',props.length)
