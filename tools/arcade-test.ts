import assert from 'node:assert/strict'
import {GameLogic} from '../src/core/GameLogic'
import {Run,bosses,runners,hit} from '../src/arcade/game'
import {BoxGeometry,BufferAttribute,Mesh} from 'three'
import {model} from '../src/arcade/actors'
import {objectAxes,project} from '../src/arcade/stack'
import {cordon} from '../src/core/Quick'
import {at,sx,sy,worldInput,viewRay,orient} from '../src/arcade/projection'
import {obstructs} from '../src/world/Occlusion'
import {key,voxelise} from './voxel-surface'
import {lamps,sheets} from '../src/arcade/atlas.json'
import {LAMPS} from '../src/world/MapData'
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
const closed=[{x:1,z:0,lockedFor:3}]
assert(cordon(2,closed,{x:6,z:0})&&!cordon(4,closed,{x:6,z:0}))
assert(cordon(4,closed,{x:4,z:0})&&!cordon(1,closed,{x:4,z:0}))
closed[0].lockedFor=0
assert(!cordon(2,closed,{x:1,z:0}))
const original=new GameLogic('civilian',19)
assert.equal(original.getState().timeLeft,480)
assert.equal(original.getState().inquiry,null)
for(let i=0;i<6;i++){
  const civ=new GameLogic('civilian',19,false,undefined,rules(i))
  const me=()=>civ.getState().units.find(u=>u.isLocal)!
  assert.equal(me().name,runners[i].name)
  assert.equal(civ.getState().timeLeft,100)
  civ.update(.03,{...idle,ability:true})
  assert.equal(civ.talentLeft>0,i!==0&&i!==3)
  const guard=new GameLogic('custodian',19,false,undefined,rules(i))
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
  const g=new Run(i,i,undefined,()=>((seed=Math.imul(seed,1664525)+1013904223)>>>0)/4294967296)
  assert.equal(new Set(g.sequence).size,6)
  g.jump();g.jump();g.jump()
  assert.equal(Number(g.jumps),2)
  g.special();assert(g.cooldown>0)
  g.special();assert.equal(g.cooldown,g.pilot.cd)
  let used=0
  for(let n=0;n<60*115;n++){
    if(g.phase==='pick'){
      assert.equal(g.choices.length,3)
      g.choose(-1);assert.equal(g.phase,'pick')
      g.choose(g.choices[0]);used++
    }
    if(g.phase==='won'||g.phase==='lost')break
    if(g.cooldown<=0)g.special()
    const h=g.hazards[0]
    if(h&&hit[h.kind][0]===0&&h.left<.39*g.speed&&h.left>.1*g.speed){
      if(!g.jumps||((h.kind==='fence'||g.speed<1)&&g.jumps===1&&h.left<.22*g.speed))g.jump()
    }
    g.step(1/60)
    assert(g.hp>=0&&g.hp<=g.hearts&&Number.isFinite(g.y)&&g.y>=0)
  }
  assert.equal(g.phase,'won',g.pilot.name)
  assert.equal(used,2)
  assert.equal(g.cleared,3)
  assert(g.score>0&&g.tickets>0)
  g.continueRun()
  assert.equal(g.stage,3);assert.equal(g.phase,'run')
}
const noInput=new Run(0,0)
for(let i=0;i<1800;i++)noInput.step(1/60)
assert.equal(noInput.phase,'lost')
const tally={civilian_win:0,draw:0,custodian_win:0}
let duration=0
for(let seed=1;seed<=120;seed++){
  const g=new GameLogic('civilian',seed,true,undefined,rules(seed%6))
  let s=g.getState()
  while(s.phase==='playing'&&s.time<101){
    g.update(1/30,idle);g.drainEvents();s=g.getState()
  }
  assert.equal(s.units.length,5)
  assert.equal(s.stats.removed+s.stats.escaped,4)
  assert.equal(s.outcome,s.stats.escaped>=3?'civilian_win':s.stats.escaped===2?'draw':'custodian_win')
  if(s.stats.escaped>0)assert(s.tasksDone>=4&&s.exits.some(e=>e.open))
  tally[s.outcome!]++;duration+=s.time
}
assert(Object.values(tally).every(n=>n>0))
console.log('Passed all six rosters, three-stage runs, defeat, endless and 120 short 4v1 matches.',tally,duration/120)
