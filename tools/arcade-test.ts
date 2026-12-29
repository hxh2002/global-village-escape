import assert from 'node:assert/strict'
import './layout-test'
import './gait-test'
import {actionSlots,type Slot} from '../src/arcade/actions'
import {GameLogic} from '../src/core/GameLogic'
import {Run,bosses,runners,perks,hit,stops,award,validPass,canPlay} from '../src/arcade/game'
import {BoxGeometry,BufferAttribute,Mesh} from 'three'
import {portraitFrame,type Portrait} from '../src/arcade/render'
import {poseSlices} from '../src/arcade/models'
import {puppet} from '../src/arcade/render'
import {model,treeKinds,treeModel,distantSpruce,treeSeed,species} from '../src/arcade/models'
import {trees,coversActor} from '../src/arcade/render/grove'
import {objectAxes,project,worldAxes,inLampCone} from '../src/arcade/render'
import {building,Cutaway} from '../src/arcade/render/cutaway'
import {wellWall,wells,pitch} from '../src/arcade/models'
import {basement} from '../src/arcade/render/stairwell'
import {waterLevel,sheltered,materialAt,reflective,exposedAt,acceptsPatch,receivers,surfaces} from '../src/arcade/surface'
import {patches,locate,acoustics,stationEvent,type Sound} from '../src/arcade/audio'
import {Stones,stoneSites} from '../src/core/Stones'
import {openGrass} from '../src/world/Ground'
import {Stack,siteVariant,fixtures,fixture,mount,type Prop} from '../src/arcade/models'
import {SightField} from '../src/arcade/render/fog'
import {projectionLength} from '../src/world/WindowLight'
import {cordon,quickTiming} from '../src/core/Quick'
import {plane,basis} from '../src/arcade/render/projection'
import {Canal,bankDepth} from '../src/arcade/render/water'
import {glow} from '../src/engine'
import {at,sx,sy,worldInput,viewRay,orient} from '../src/arcade/render'
import {obstructs} from '../src/world/Occlusion'
import {key,voxelise} from './voxel-surface'
import {lamps,sheets} from '../src/arcade/models/atlas.json'
import {districts} from '../src/world/Districts'
import {CIV_SPAWNS,LAMPS,WORLD,withinLayout,RAIL_Z} from '../src/world/MapData'
// An address is independent of insertion order. Check actual geometry as
// well as seeds, so a template that ignores its seed cannot pass.
assert.equal(new Set(trees.map(p=>p.seed)).size,trees.length)
const shapes=new Set<number>()
for(const p of trees){
  assert.equal(p.seed,treeSeed(p.x,p.z))
  const stack=p.far?distantSpruce(p.seed):treeModel(p.kind,p.seed)
  let hash=0
  for(const cell of stack.cells){
    hash=Math.imul(hash^((cell.x<<16)+(cell.y<<8)+cell.z),16777619)
  }
  assert(!shapes.has(hash),'duplicate tree geometry at '+p.x+','+p.z)
  shapes.add(hash)
  if(!p.far){
    const tiers=species[p.kind].tiers,top=tiers[tiers.length-1][0]
    const [x0,y0,z0,x1,y1,z1]=stack.limits()
    assert(y0===0&&Math.abs(y1-top-5)<=4)
    assert(x0>=-17&&x1<=17&&z0>=-17&&z1<=17)
  }
}
for(const kind of treeKinds){
  assert(trees.some(p=>p.kind===kind&&!p.far))
  const stack=treeModel(kind,treeSeed(3.9,-1.1))
  const pic=project(stack,worldAxes(.15),true)
  assert(coversActor(pic,0,0,-25))
  assert(!coversActor(pic,0,0,100))
  assert(!coversActor(pic,80,0,-25))
}
console.log('Distinct trees',shapes.size,'near',trees.filter(p=>!p.far).length,'species',treeKinds.length)
const idle={mx:0,mz:0,sprint:false,interact:false,skill1:false,skill2:false}

// A closed cube has large triangular faces and no interior triangles.
const cube=new Mesh(new BoxGeometry(4,4,4))
cube.userData.tileNames=['']
const size=cube.geometry.attributes.position.count
for(const [id,n] of [['color',3],['aSurface',4],['aGlow',1]] as const)
  cube.geometry.setAttribute(id,new BufferAttribute(new Float32Array(size*n),n))
const hull=voxelise(cube,'test',.5)
assert.equal(hull.size,9**3-7**3)
assert(!hull.has(key(0,0,0)))
for(let j=0;j<3;j++)for(const side of [-4,4]){
  const p=[0,0,0]
  p[j]=side
  assert(hull.has(key(p[0],p[1],p[2])))
}
cube.geometry.dispose()
for(const material of [cube.material].flat())material.dispose()
assert.equal(lamps.length,LAMPS.length)
lamps.forEach((a,i)=>assert(Math.abs(Math.hypot(a.x-LAMPS[i].x,a.z-LAMPS[i].z)-.9)<1e-5))
for(let a=0;a<8;a++){
  orient(a*Math.PI/4)
  const transform:number[]=[]
  plane({transform:(...values:number[])=>transform.push(...values)} as unknown as CanvasRenderingContext2D)
  assert.deepEqual(transform.slice(0,4).map(k=>k*16),[sx(1,0),sy(1,0),sx(0,1),sy(0,1)])
  for(const [mx,mz] of [[0,0],[1,0],[0,-1],[-1,-1],[.26,-.43],[.31,.05]]){
    const input={...idle,mx,mz}
    worldInput(input)
    const x=sx(input.mx,input.mz),y=sy(input.mx,input.mz)
    assert(Math.abs(Math.hypot(mx,mz)-Math.hypot(input.mx,input.mz))<1e-8)
    assert(Math.abs(x*mz-y*mx)<1e-8&&x*mx+y*mz>=0)
  }
  assert(Math.abs(sx(viewRay.x,viewRay.z))<1e-9)
  assert(Math.abs(sy(viewRay.x,viewRay.z,viewRay.y))<1e-9)
}
orient(0)
for(const [x,z,level] of [[33,7,1.5],[28.5,18,3],[-30,6,-1.5],[-34,18,-3]]){
  assert.equal(at({x,z}).y,sy(x,z,level))
}
const depot=sheets.find(b=>b.roof&&b.x0< -9&&b.x1> -2)!
const roof={...depot,h:depot.height,canopy:true}
const subject={x:-5,y:0,z:-8,height:2,radius:.18}
assert(obstructs(roof,subject,viewRay))
assert(!obstructs(roof,{...subject,z:-4},viewRay))
assert(sheltered(subject)&&!sheltered({...subject,z:-4}))
assert.deepEqual([[5,34],[0,0],[-11,-12],[-32,13],[0,-21],[18,7]].map(([x,z])=>materialAt(x,z)),
  ['water','cobble','gravel','metal','wood','grass'])
assert(!reflective('grass')&&!reflective('gravel')&&reflective('water')&&reflective('cobble'))
assert.equal(materialAt(-16,7),'concrete')
assert.equal(materialAt(1,-25),'metal')
assert.equal(exposedAt(-16,7),null)
assert.equal(exposedAt(-30,6),null)
assert.equal(exposedAt(-4,-11),null)
assert.equal(exposedAt(1,-21),null)
assert.equal(exposedAt(1,30),'water')
assert(!acceptsPatch('water',2,29.1,.5))
assert(!acceptsPatch('cobble',2.5,7,.5))
for(const m of Object.keys(surfaces) as (keyof typeof surfaces)[]){
  assert(patches[surfaces[m].step].length)
  for(const {x0,x1,z0,z1} of receivers(m))assert.equal(exposedAt((x0+x1)/2,(z0+z1)/2),m)
}
for(const kind of Object.keys(fixtures) as Prop[]){
  const geo=fixture(kind)
  assert(geo.cells.length>0)
  assert(mount(kind)<=geo.limits()[4]*fixtures[kind][0])
}
for(const [x,z] of CIV_SPAWNS){
  const stones=new Stones()
  assert(stones.view({x,z,rot:0},true).nearby,'no reachable grass pickup at spawn')
}
// A ricochet can stop between any two original sites. Cross-check the
// simulation's placement predicate against the renderer, including roofs.
for(let x=WORLD.min;x<WORLD.max;x+=.25)for(let z=WORLD.north;z<WORLD.south;z+=.25){
  if(openGrass(x,z))assert.equal(exposedAt(x,z),'grass')
}
for(const p of stoneSites){
  assert.equal(exposedAt(p.x,p.z),'grass')
  // A single lawn can be split into multiple adjacent atlas rectangles.
  for(let i=-3;i<=3;i++)for(let j=-3;j<=3;j++)
    assert.equal(exposedAt(p.x+i*.07,p.z+j*.07),'grass','pebble crosses a material boundary')
}
for(const kind of ['bush','reeds','pier','skiff'] as const){
  const signatures=new Set<number>()
  for(let i=0;i<16;i++){
    const seed=siteVariant(i*1.7,29,kind),m=fixture(kind,seed)
    assert.equal(fixture(kind,siteVariant(i*1.7,29,kind)),m)
    let hash=0
    for(const p of m.cells)hash=Math.imul(hash^p.col^p.x*11^p.y*17^p.z*23,16777619)
    signatures.add(hash)
  }
  assert.equal(signatures.size,16,kind+' must have distinct site models')
}
console.log('Grass sites and stable scenery variants',stoneSites.length)
// Probe the actual water buffer without requiring a DOM or GPU. Check the
// high and low lips independently, including near edge-on transition frames.
{
  let pixels=new Uint32Array(),allocations=0
  const target={drawImage(){}} as unknown as CanvasRenderingContext2D
  const canal=new Canal((w,h)=>{
    allocations++
    return {
      createImageData:()=>({width:w,height:h,data:new Uint8ClampedArray(w*h*4)}),
      putImageData(img:ImageData,_x:number,_y:number,_l:number,top:number,_w:number,rows:number){
        const frame=new Uint32Array(img.data.buffer)
        pixels=new Uint32Array(w*h)
        pixels.set(frame.subarray(top*w,(top+rows)*w),top*w)
      }
    } as unknown as CanvasRenderingContext2D
  })
  const marker=new Stack().put(0,0,0,0xde2668).finish()
  const w=174,h=156
  let errorX=0,errorY=0
  orient(0)
  canal.begin(w,h,0,0,1)
  assert(!canal.active&&allocations===0,'inland camera does not allocate the canal')
  const tangent=Math.atan2(16,6)
  const headings=Array.from({length:32},(_,k)=>k*Math.PI/16)
  for(const angle of [...headings,tangent-1e-7,tangent,tangent+1e-7]){
    orient(angle)
    const dx=Math.round(w/2-sx(0,30)),dy=Math.round(h/2-sy(0,30))
    const paint=(t:number,boat=false)=>{
      canal.begin(w,h,dx,dy,t)
      assert(canal.active)
      if(boat)canal.stamp(fixture('skiff'),0,32,.127)
      canal.draw(target)
      return pixels
    }
    const water=paint(2)
    for(let j=0;j<h;j++)for(let i=0;i<w;i++){
      const u=i+.5-dx,v=j+.5-dy
      const land=basis.unproject(u,v).z,river=basis.unproject(u,v+12*waterLevel).z
      const near=Math.min(land,river)
      if(Math.abs(near-29)>1e-6)assert.equal(!!water[i+w*j],near>29,'both quay lips mask the water')
      const hit=basis.unproject(u,v,bankDepth(u,v))
      if(land<=29)assert(Math.abs(hit.y)<1e-6)
      else if(river>=29)assert(Math.abs(hit.y-waterLevel)<1e-6)
      else assert(Math.abs(hit.z-29)<1e-6&&hit.y>=waterLevel&&hit.y<=0)
    }
    if(angle===0){
      const calm=water.filter(r=>r!==0)
      const flat=calm.filter(r=>r===0xff3f2210)
      assert(flat.length>calm.length*.56,'clear water must dominate the open canal')
    }
    const hull=paint(2,true)
    assert(hull.some((v,n)=>v!==water[n]),'hull reflects at every heading')
    assert.deepEqual(paint(2,true),hull,'a paused frame is repeatable')
    assert(paint(2.22,true).some((v,n)=>v!==hull[n]),'waves evolve with simulation time')
    assert.deepEqual(paint(2),water,'no stale hull after a boat leaves')

    // A floating marker must land directly below its real position.
    // Compare the raster footprint against the independently projected
    // midpoint on the water, including camera rotations and wave offsets.
    for(const [x,z,height] of [[-.95,34.6,.45],[1.15,35.2,1.85],[.2,34.8,-.9]]){
      const ox=Math.round(w/2-sx(0,35)),oy=Math.round(h/2-sy(0,35,waterLevel))
      canal.begin(w,h,ox,oy,2)
      canal.draw(target)
      const blank=pixels
      canal.begin(w,h,ox,oy,2)
      canal.stamp(marker,x-.125,z-.125,.25,0,waterLevel+height-.125)
      canal.draw(target)
      let count=0,u=0,v=0
      for(let i=0;i<pixels.length;i++)if(pixels[i]!==blank[i]){
        count++;u+=i%w+.5;v+=Math.floor(i/w)+.5
      }
      if(height<0){assert.equal(count,0,'submerged volume cannot reflect');continue}
      assert(count>6,'marker must have a visible reflection')
      const mid=sy(x,z,waterLevel),source=sy(x,z,waterLevel+height)
      errorX=Math.max(errorX,Math.abs(u/count-ox-sx(x,z)))
      errorY=Math.max(errorY,Math.abs(v/count-oy-(2*mid-source)))
    }
  }
  console.log('Water marker maximum error in scene pixels',errorX.toFixed(2),errorY.toFixed(2))
  assert(errorX<1.5&&errorY<1.5,'mirror misses the projected waterline')
  assert.equal(allocations,1,'reuse one canvas through a full orbit')
  orient(0)
  const bulb=new Stack().put(0,0,0,glow+0xffcd69).finish()
  const render=(stamp:()=>void,dx=0,dy=0)=>{
    canal.begin(w,h,Math.round(w/2-sx(0,32))+dx,Math.round(h/2-sy(0,32,waterLevel))+dy,3)
    stamp()
    canal.draw(target)
    return pixels
  }
  const blank=render(()=>{})
  const hidden=render(()=>canal.stamp(bulb,0,27.9,.25,0,.25))
  assert.deepEqual(hidden,blank,'the quay must mask both the lamp and its glints')
  const lamp=()=>canal.stamp(bulb,-.125,34.875,.25,0,waterLevel+1.675)
  const cover=()=>canal.stamp(marker,-.82,35.35,1,0,waterLevel+.45)
  const lit=render(lamp),dark=render(cover)
  assert(lit.some((v,n)=>v!==blank[n]))
  assert(dark.some((v,n)=>v!==blank[n]))
  assert.deepEqual(render(()=>{lamp();cover()}),dark,'near hull masks an emitter submitted first')
  assert.deepEqual(render(()=>{cover();lamp()}),dark,'near hull masks an emitter submitted last')
  const pan=render(lamp,7,-4)
  for(let j=18;j<h-18;j++)for(let i=4;i<w-8;i++)
    assert.equal(lit[i+w*j],pan[i+7+w*(j-4)],'fixed time, integer pan keeps world samples identical')

  const pose=puppet(0,false,.3,2,'run',false,1,true)
  const actor=render(()=>canal.figure(pose,0,28.5,0))
  assert(actor.some((v,n)=>v!==blank[n]),'near actor should reflect')
  assert.deepEqual(render(()=>canal.figure(pose,0,25,0)),blank,'inland actor concealed by quay')
  const padded={...pose,w:pose.w+1,h:pose.h+1,top:pose.top-1,left:pose.left-1}
  const count=padded.w*padded.h
  padded.pixels=new Uint32Array(count)
  padded.z=new Float32Array(count)
  padded.faces=new Uint8Array(count)
  for(const key of ['pixels','z','faces'] as const)for(let j=0;j<pose.h;j++)
    padded[key].set(pose[key].subarray(j*pose.w,(j+1)*pose.w),(j+1)*padded.w+1)
  assert.deepEqual(render(()=>canal.figure(padded,0,28.5,0)),actor,'pose padding must not move a reflection')
  console.log('Passed shoreline, immersion, occluded lights, pan and portrait parity checks.')
}
const under=acoustics({x:-31,z:11}),outside=acoustics({x:1,z:0})
assert(under.room>outside.room&&under.rain<outside.rain*.1)
const atOrigin={x:0,z:0}
const east=locate(atOrigin,{x:4,z:0},14,sx)!
orient(Math.PI)
assert(east.pan!>0&&locate(atOrigin,{x:4,z:0},14,sx)!.pan!<0)
orient(0)
assert.equal(locate(atOrigin,{x:10,z:6},18,sx)?.cutoff,860)
assert.equal(locate(atOrigin,{x:19,z:6},18,sx),undefined)
const station=new GameLogic('civilian',93).getState(),listener=station.units.find(u=>u.isLocal)!
const emitted:Sound[]=[]
const step={type:'step',id:listener.id,x:0,z:0,surface:'gravel',heavy:false} as const
stationEvent(station,step,s=>emitted.push(s),sx)
const hidden=station.units.find(u=>!u.isLocal)!
hidden.visible=false
stationEvent(station,{...step,id:hidden.id,x:listener.x,z:listener.z},s=>emitted.push(s),sx)
assert.equal(emitted.length,0)
stationEvent(station,{...step,x:1,z:26},s=>emitted.push(s),sx)
assert.deepEqual(emitted,['cobble'])
assert(inLampCone(0,-42,42),'street directly below the bulb')
assert(!inLampCone(0,3,-3),'shade above the source')
assert(!inLampCone(23,-8,8),'outside the aperture')
assert(!inLampCone(0,-30,-42),'roof behind the lamp is above it even though projected lower')
assert(projectionLength(-26,13,-1,0,.88,3.4)<1)
assert.equal(projectionLength(-25,13,1,0,.88,2),2)
// The station awning, shed panels and all three platform spans have
// separate baked stamps. They must share coverage only with their owners.
const roofs=sheets.filter(b=>b.roof)
assert.equal(new Set(roofs.map(building)).size,6)
assert.equal(sheets.filter(b=>building(b)===building(depot)).length,8)
for(const id of ['station-1','shedWall-0']){
  const group=building(sheets.find(b=>b.id===id)!)
  assert.equal(roofs.filter(b=>building(b)===group).length,1)
}
assert.equal(new Set(sheets.filter(b=>b.id.startsWith('house-')).map(building)).size,
  sheets.filter(b=>b.id.startsWith('house-')).length)
const cut=new Cutaway([roof])
cut.update([subject],1,0)
assert.equal(cut.opacity,.125)
cut.update([],1.1,0)
assert.equal(cut.opacity,.125)
cut.update([],1.2,0)
assert.equal(cut.opacity,1)
assert.equal(wells.length,2)
for(const a of wells)for(const side of [-1,1]){
  const wall=wellWall(a,side)
  const [x0,y0,z0,x1,y1,z1]=wall.limits().map(v=>v*pitch)
  assert.deepEqual([z0,z1,y0],[a.z0,a.z1,-3])
  assert(y1>0&&x1-x0===.5&&(side<0?x0===a.x0:x1===a.x1))
  for(let i=0;i<8;i++){
    orient(i*Math.PI/4)
    const p=project(wall,worldAxes(pitch))
    assert(p.pixels.some(v=>v),'street cap survives at every angle')
  }
}
for(let i=0;i<8;i++){
  orient(i*Math.PI/4)
  const above=basement(false),below=basement(true)
  const p=above.pic
  let opened=0,covered=0
  for(let j=0;j<p.h;j++)for(let k=0;k<p.w;k++){
    const n=j*p.w+k,v=p.top+j+.5
    if(!p.pixels[n]){
      assert.equal(p.z[n],v,'intact street wins over B1 fixtures')
      assert.equal(below.front[n],v,'rim uses intact street even while descending')
      if(below.pic.pixels[n])opened++
      else covered++
    }else assert.equal(below.pic.z[n],p.z[n])
  }
  assert(opened>30&&covered>opened)
  const u=Math.floor(sx(-32,13.5)),v=Math.floor(sy(-32,13.5,-3))
  const d=below.pic.z[(v-p.top)*p.w+u-p.left]
  assert(Math.abs(d-(v+.5-72))<1,'pump floor is at B1, three metres below grade')
}
orient(0)
const heard:string[]=[]
const field=new SightField()
const eye={id:'first',x:-6.7,z:5.8,role:'civilian' as const}
field.update(0,eye)
assert.equal(field.at(eye.x,eye.z),2)
assert.equal(field.at(-5.65,5.8),2,'the first obstacle stays lit')
assert.equal(field.at(-2.6,5.8),0,'the kiosk blocks the street behind it')
field.update(.04,{...eye,x:0,z:0})
assert.equal(field.at(-2.6,5.8),2,'moving past the corner reveals the street')
field.update(.04,eye)
assert.equal(field.at(-2.6,5.8),1,'occluded streets retain memory')
assert.equal(new SightField().at(-2.6,5.8),0,'no memory survives a new match')
field.update(.04,{...eye,x:-12,z:0})
assert.equal(field.at(10,0),2,'civilian sees the open road out to 24')
field.update(.001,{...eye,x:-12,z:0,id:'guard',role:'custodian'})
assert.equal(field.at(10,0),1,'observer switch refreshes the 20-unit guard view immediately')
assert.equal(field.at(7,0),2)
const landing=new Run(0,0,cue=>heard.push(cue))
landing.jump()
for(let i=0;i<75;i++)landing.step(1/60)
assert.equal(heard.filter(c=>c==='land').length,1)
console.log('Passed surface sampling, lighting anchors, screen steering, stairs and roof cuts.')
const rules=(i:number)=>({runner:i,name:runners[i].name,boss:i,bossName:bosses[i].name})
// Render without a DOM. Characters must have real profiles and articulated
// limbs at the same world scale when the camera moves behind them.
assert.deepEqual(bosses.map(b=>b.name),['校长','巡夜人','测量员','播音员','园丁','转运员'])
for(const bad of [false,true])for(let i=0;i<6;i++){
  const body=model(i,bad),[x,y,z,w,h,d]=body.limits()
  assert(y===0&&h>40&&d-z>22&&w-x>23)
  const frames=new Set<string>()
  for(let j=0;j<8;j++){
    const p=project(body,objectAxes(j*Math.PI/4,1,.3),true)
    assert(p.pixels.filter(v=>v!==0).length>460)
    frames.add(Buffer.from(p.pixels.buffer).toString('base64'))
  }
  assert.equal(frames.size,8)
  const stride=(n:number)=>model(i,bad,'run',n).cells.filter(p=>p.y<7).map(p=>p.z)
  assert.notDeepEqual(stride(0),stride(2))
  if(!bad){
    const prone=model(i,false,'down').limits()
    assert(prone[1]===0&&prone[4]<h*.8&&prone[5]-prone[2]>35)
    assert.notDeepEqual(model(i,false,'work',0).cells,model(i,false,'work',2).cells)
  }
}
console.log('Passed 12 three-dimensional silhouettes, eight headings, animation and ground support.')
for(const bad of [false,true])for(let id=0;id<6;id++){
  const {pieces,head,foot}=poseSlices(id,bad,'idle',0)
  const skull=pieces.find(p=>p.joint===head)!
  assert.equal(skull.joint.headOrigin,head.origin)
  assert(pieces.some(p=>!p.joint.headOrigin))
  assert(Number.isFinite(foot))
  const front=puppet(id,bad,0,0)
  // A pixel can use one of four tones, with or without the cool rim.
  // Blending adjacent colours would expand this palette by orders of magnitude.
  const materials=new Set<number>()
  for(const {shell} of pieces)for(const {col} of shell.surfaces)materials.add(col)
  assert(new Set(front.pixels).size<=materials.size*8+2)
  assert(front.pixels.every(c=>c===0||c>>>24===255))
  assert.equal(front,puppet(id,bad,2*Math.PI,0))
  assert.notDeepEqual(front.pixels,puppet(id,bad,Math.PI/180,0).pixels)
  const poses=bad?['walk','swing','scan','carry','lock','pickup'] as const:
    ['run','injured','vault','work','heal','down','carried','restrained'] as const
  for(const pose of poses){
    const img=portraitFrame(id,bad,.51,1.5,pose,false)
    assert(Number.isInteger(img.headX)&&Number.isInteger(img.headY))
    assert(img.headX>img.left&&img.headX<img.left+img.w&&img.headY>img.top&&img.headY<img.top+img.h)
    assert(img.faces.filter(Boolean).length>1450)
    assert(img.w<215&&img.h<215&&img.top<0)
  }
  const frames=new Set<string>()
  for(let i=0;i<24;i++){
    const img=portraitFrame(id,bad,.6,i/3,'run',true)
    frames.add(Buffer.from(img.pixels.buffer).toString('base64'))
  }
  assert.equal(frames.size,24)
}
// Align the crop on the skull, not the animated bounding box. Keep the
// original sampling cadence so extra idle frames cannot mask a regression.
function headChange(a:Portrait,b:Portrait){
  const center=(p:Portrait)=>(p.headY-p.top)*p.w+p.headX-p.left
  const x=center(a),y=center(b)
  let changed=0
  for(let j=-14;j<=14;j++)for(let i=-14;i<=14;i++){
    if(i*i+j*j>196)continue
    const u=a.pixels[x+j*a.w+i],v=b.pixels[y+j*b.w+i]
    for(let k=0;k<=16;k+=8)if(Math.abs((u>>k&255)-(v>>k&255))>=50){changed++;break}
  }
  return changed
}
for(const pose of ['idle','walk','run'] as const){
  const phases=pose==='idle'?4:3,n=pose==='idle'?16:24
  let sum=0
  for(let deg=-45;deg<=45;deg+=15){
    const frames=Array.from({length:n},(_,i)=>portraitFrame(0,false,deg*Math.PI/180,i/phases,pose,false))
    for(let i=0;i<n;i++)sum+=headChange(frames[i],frames[(i+1)%n])
  }
  const avg=sum/(7*n)
  console.log(pose,avg.toFixed(2),'strong changes per 613 head pixels')
  assert(avg<(pose==='idle'?47:21))
}
const initial=poseSlices(0,false,'idle',0)
const move=poseSlices(0,false,'run',1.25)
const anchored=(p:typeof move)=>p.pieces.filter(part=>part.joint.headOrigin===p.head.origin)
assert(anchored(initial).length>=9) // skull, fringe, ponytail and both lenses
anchored(initial).forEach(({shell},i)=>assert.equal(shell,anchored(move)[i].shell))
const reference=portraitFrame(0,false,.2,0,'idle',false)
portraitFrame(3,true,2.2,1,'swing',true)
assert.deepEqual(portraitFrame(0,false,.2,0,'idle',false),reference)
console.log('Passed joint-local head sampling, turn continuity and depth buffer reuse.')
let pass:number[]=[]
assert(canPlay(0,0)&&!canPlay(0,1)&&!canPlay(0,0,true))
assert(!validPass([2,2])&&!validPass([1,perks.length])&&!validPass(6))
for(let i=0;i<stops.length;i++){
  let state=523+i
  const fight=new Run(0,i,undefined,()=>((state=Math.imul(state,1664525)+1013904223)>>>0)/4294967296,pass)
  assert.equal(fight.elite,i>=3)
  assert.equal(fight.enemy,i*2%6)
  if(i>=3)assert(fight.bossHP>new Run(0,i-3).bossHP)
  assert.deepEqual(fight.items,pass)
  assert(!canPlay(pass.length,i+1))
  for(let n=0;n<60*120&&fight.phase!=='won'&&fight.phase!=='lost';n++){
    if(fight.phase==='pick'){
      assert.equal(fight.cleared,1)
      assert.equal(award(pass,fight),pass)
      assert.equal(fight.choices.length,3)
      fight.choose(fight.choices[0])
      assert.equal(fight.enemy,i*2%6+1)
    }
    if(fight.cooldown<=0)fight.special()
    for(const h of fight.hazards)if(hit[h.kind][0]<25&&h.left>.1&&h.left<.5){
      if(!fight.jumps||h.kind==='fence'&&fight.jumps===1&&h.left<.33)fight.jump()
    }
    fight.step(1/60)
  }
  assert.equal(fight.phase,'won')
  assert.equal(fight.cleared,2)
  pass=award(pass,fight)
  assert.equal(pass.length,i+1)
  assert.equal(award(pass,fight),pass)
  assert(canPlay(pass.length,Math.min(5,i+1)))
  assert.equal(canPlay(pass.length,0,true),pass.length===6)
}
console.log('Passed dense joint surfaces, 24 stride phases, two circuits of paired bosses and cumulative rewards.')
const closed=[{x:1,z:0,lockedFor:3}]
assert(cordon(2,closed,{x:6,z:0})&&!cordon(4,closed,{x:6,z:0}))
assert(cordon(4,closed,{x:4,z:0})&&!cordon(1,closed,{x:4,z:0}))
closed[0].lockedFor=0
assert(!cordon(2,closed,{x:1,z:0}))
// Button availability comes from the same state as the simulation.
// Exercise cases that the two input-only browser routes may never visit.
{
  function pad(guard=false,pilot=0){
    const engine=new GameLogic(guard?'custodian':'civilian',19,false,undefined,rules(pilot))
    const state=engine.getState(),me=state.units.find(u=>u.isLocal)!
    const scene={guard,pilot,boss:pilot,state,engine,me,gone:false,target:undefined}
    const shown=()=>{
      const buttons:Partial<Record<Slot,string>>={}
      actionSlots(scene,(id,name,_icon,show)=>{if(show)buttons[id]=name})
      return buttons
    }
    return {scene,state,me,shown}
  }
  const {state,me,shown,scene}=pad()
  assert.deepEqual(shown(),{sprint:'疾跑',one:'捡石子'})
  state.stones.nearby=null
  state.canVault=true
  assert.deepEqual(shown(),{sprint:'疾跑',act:'翻墙'})
  state.canVault=false
  state.prompt='操作 · 电箱'
  assert.deepEqual(shown(),{sprint:'疾跑',act:'维修'})
  state.prompt=null;me.action='work'
  assert.deepEqual(shown(),{act:'维修中',talent:'校订'})
  me.action='idle'
  state.units[1].state='restrained'
  assert.equal(shown().two,'救援')
  state.order={helper:me.id,target:state.units[1].id}
  assert.equal(shown().two,'取消')
  scene.gone=true;me.state='escaped'
  assert.deepEqual(shown(),{act:'快进'})
  const medic=pad(false,3)
  assert.equal(medic.shown().talent,undefined)
  medic.me.state='down';medic.state.stones.nearby=null
  assert.deepEqual(medic.shown(),{two:'求援',talent:'急救'})
  const hunter=pad(true)
  hunter.state.tasks=[{...hunter.state.tasks[0],x:hunter.me.x+20,z:hunter.me.z}]
  assert.deepEqual(hunter.shown(),{act:'攻击',one:'点名'})
  hunter.scene.boss=5
  assert.equal(hunter.shown().two,'封锁')
  hunter.state.exits[0].powered=true
  assert.equal(hunter.shown().two,undefined)
  hunter.me.carrying='civ_1'
  assert.equal(hunter.shown().act,undefined)
  hunter.state.prompt='登记拘束'
  assert.equal(hunter.shown().act,'登记')
}
const original=new GameLogic('civilian',19)
assert.equal(original.getState().timeLeft,480)
assert.equal(original.getState().inquiry,null)
for(let i=0;i<6;i++){
  const civ=new GameLogic('civilian',19,false,undefined,rules(i))
  const me=()=>civ.getState().units.find(u=>u.isLocal)!
  assert.equal(me().name,runners[i].name)
  assert.equal(civ.getState().timeLeft,240)
  civ.update(.03,{...idle,ability:true})
  assert.equal(civ.talentLeft>0,i!==0&&i!==3)
  const guard=new GameLogic('custodian',19,false,undefined,rules(i))
  assert.equal(guard.getState().timeLeft,240)
  assert.equal(guard.custodian.name,bosses[i].name)
  for(let j=0;j<200;j++)guard.update(.04,idle)
  guard.update(.04,{...idle,skill1:true})
  const scan=guard.drainEvents().find(e=>e.type==='scan')
  assert.equal(scan?.r,i===0?17:10)
  assert.equal(guard.getState().cd.scan,i===3?12:26)
  // A person moving during the warning can stop before the reading.
  const c=guard['civs'][0],k=guard.custodian
  c.x=k.x;c.z=k.z;c.revealed=0;c.speedNow=3
  assert(guard['scanPulse']&&guard['scanPulse'].at>guard.getState().time+1)
  c.speedNow=0;guard['detectMotion'](k);assert.equal(c.revealed,0)
  c.speedNow=2;guard['detectMotion'](k);assert.equal(c.revealed,i===3?8:5)
  const site=guard['tasks'][0]
  k.x=site.x;k.z=site.z;guard['lockCd']=0;guard['doLock'](k)
  assert.equal(site.lockedFor,i===2?20:15)
  assert.equal(guard['roadClosed'](k),i===2)
  let seed=577+i
  const g=new Run(i,null,undefined,()=>((seed=Math.imul(seed,1664525)+1013904223)>>>0)/4294967296)
  assert.equal(new Set(g.sequence).size,6)
  g.jump();g.jump();g.jump()
  assert.equal(Number(g.jumps),2)
  g.special();assert(g.cooldown>0)
  g.special();assert.equal(g.cooldown,g.pilot.cd)
  let used=0
  for(let n=0;n<60*115;n++){
    if(g.phase==='pick'){
      assert(g.choices.length<=3&&g.choices.length>=1)
      g.choose(-1);assert.equal(g.phase,'pick')
      g.choose(g.choices[0]);used++
      if(used===3)break
    }
    if(g.phase==='won'||g.phase==='lost')break
    if(g.cooldown<=0)g.special()
    const h=g.hazards[0]
    if(h&&hit[h.kind][0]<25&&h.left<.5*g.speed&&h.left>.1*g.speed){
      if(!g.jumps||((h.kind==='fence'||g.speed<1)&&g.jumps===1&&h.left<.33*g.speed))g.jump()
    }
    g.step(1/60)
    assert(g.hp>=0&&g.hp<=g.hearts&&Number.isFinite(g.y)&&g.y>=0)
  }
  assert.equal(g.phase,'run',g.pilot.name)
  assert.equal(used,3)
  assert.equal(g.cleared,3)
  assert(g.score>0&&g.tickets>0)
  assert.equal(g.stage,3);assert.equal(g.phase,'run')
}
// An established pattern can respond to repeated jumps, never mutate
// a hazard already announced to the player.
{
  const r=new Run(0,1,undefined,()=>0)
  r['spawn']();r['spawn']()
  const first=r.hazards[0].kind
  r.jump();r.jump();r['spawn']()
  assert.equal(r.hazards[0].kind,first)
  assert(hit[r.hazards[2].kind][0]>26)
}
assert.deepEqual(quickTiming,{limit:240,repair:21,gate:9})
for(const district of [0,1])for(const side of ['civilian','custodian'] as const){
  const g=new GameLogic(side,19,false,undefined,{...rules(0),district})
  g['time']=99.99
  g.update(.03,idle)
  assert.equal(g.getState().phase,'playing')
  g['time']=239.98
  g.update(.01,idle)
  assert.equal(g.getState().phase,'playing')
  g.update(.04,idle)
  const end=g.getState()
  assert.equal(end.phase,'ended')
  assert.equal(end.time,240)
  assert.equal(end.timeLeft,0)
  assert.equal(end.stats.removed,4)
}
assert.deepEqual(districts.map(d=>d.name),['转运总站','东塔夜市'])
withinLayout(districts[1].cover,()=>{
  assert.equal(materialAt(0,RAIL_Z),'cobble')
  for(const b of districts[1].cover)assert.equal(exposedAt(b.x,b.z),null)
})
assert.equal(materialAt(0,RAIL_Z),'metal')
{
  const flash=new Run(0,0,undefined,()=>0,[9,12])
  flash.hazards.push({kind:'bell',left:.4,duration:1,scout:'clerk',passed:false})
  flash.useKit()
  assert.equal(flash.charge,6);assert.equal(flash.scouts,1);assert(!flash.hazards.length)
  flash.hp--;flash.tickets=6
  flash.loot=Array.from({length:6},()=>({height:14,left:.01}))
  flash.step(1/60)
  assert.equal(flash.hp,flash.hearts);assert.equal(flash.charge,0)
  const bandage=new Run(0,0,undefined,()=>0,[],1)
  bandage.useKit();assert.equal(bandage.charge,0)
  bandage.hp--;bandage.useKit()
  assert.equal(bandage.charge,12);assert.equal(bandage.hp,bandage.hearts)
  const watch=new Run(0,0,undefined,()=>0,[11],2)
  assert(!watch.canUse)
  watch.special();assert.equal(watch.invincible,2.5)
  watch.useKit();assert.equal(watch.cooldown,0)
  const jump=new Run(0,0)
  jump.y=24;jump.vy=-80
  jump.hazards.push({kind:'bell',left:.01,duration:1,scout:'clerk',passed:false})
  jump.step(1/60)
  assert.equal(jump.scouts,1);assert(jump.vy>0)
  assert.equal(jump.bossHP,jump.bossMax-8)
}
const noInput=new Run(0,0)
for(let i=0;i<1800;i++)noInput.step(1/60)
assert.equal(noInput.phase,'lost')
for(const [district,map] of districts.entries()){
  const tally={civilian_win:0,draw:0,custodian_win:0}
  let duration=0
  for(let seed=1;seed<=120;seed++){
    const g=new GameLogic('civilian',seed,true,undefined,{...rules(seed%6),district})
    let s=g.getState()
    while(s.phase==='playing'&&s.time<quickTiming.limit){
      g.update(1/30,idle);g.drainEvents();s=g.getState()
    }
    assert.equal(s.phase,'ended')
    assert(s.time<=quickTiming.limit)
    assert.equal(s.units.length,5)
    assert.equal(s.stats.removed+s.stats.escaped,4)
    assert.equal(s.outcome,s.stats.escaped>=3?'civilian_win':s.stats.escaped===2?'draw':'custodian_win')
    if(s.stats.escaped>0)assert(s.tasksDone>=4&&s.exits.some(e=>e.open))
    tally[s.outcome!]++;duration+=s.time
  }
  assert(Object.values(tally).every(n=>n>0))
  console.log(map.name,'Passed all six rosters, paired runs, defeat, endless and 120 short 4v1 matches.',tally,duration/120)
}
