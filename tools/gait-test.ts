import assert from 'node:assert/strict'
import {GameLogic} from '../src/core/GameLogic'
import {advanceGait,feetAt,gaitFrame} from '../src/core/Gait'
import {stationEvent,type Sound} from '../src/arcade/audio'
import {poseSlices} from '../src/arcade/models'
import {footing} from '../src/arcade/render/footing'
import {actorZoom,actorTilt} from '../src/arcade/render/portrait'
import {orient,basis,sx,sy} from '../src/arcade/render/projection'
import {detail} from '../src/engine/render/pixel'

const close=(a:number,b:number)=>assert(Math.abs(a-b)<1e-6,a+' != '+b)
const idle={mx:0,mz:0,sprint:false,interact:false,skill1:false,skill2:false}
const mode={runner:0,name:'林秋',boss:0,bossName:'监护者'}
const walk=4.248,run=5.664,pursuit=5.4096
assert(walk<pursuit&&run>pursuit&&run/pursuit<1.06)
for(const [guard,sprint,talent,speed,hits] of [
  [false,false,false,walk,4],[false,true,false,run,5],
  [false,false,true,6.372,5],[true,false,false,pursuit,4],
] as const){
  for(const hz of [30,60,120]){
    const g=new GameLogic(guard?'custodian':'civilian',1,false,undefined,talent?{...mode,runner:4}:mode)
    const u=g['units'].find(u=>u.isLocal)!
    Object.assign(u,{x:0,z:0,rot:Math.PI/2})
    let count=0
    for(let i=0;i<hz;i++){
      const last=u.gait
      g.update(1/hz,{...idle,mx:1,sprint,ability:talent&&i===0})
      const stride=u.gait!
      const steps=g.drainEvents().filter(e=>e.type==='step'&&e.id===u.id)
      if(Math.floor(stride.beat)===Math.floor(last?.beat??0)){
        assert.equal(steps.length,0)
        if(last)assert.equal(stride.plant,last.plant)
        continue
      }
      assert.equal(steps.length,1)
      // First contact after half a stride, then one sound per stride.
      const hitTime=(count+.5)*stride.length/speed
      assert(i/hz<hitTime+1e-8&&(i+1)/hz>=hitTime-1e-8)
      const e=steps[0]
      assert(e.type==='step')
      const foot=feetAt(stride)[++count%2]
      assert(foot.planted&&foot.lift===0)
      close(e.x,foot.x);close(e.z,foot.z)
      close(e.x,(count-.5+stride.stance*.5)*stride.length)
      const cues:Sound[]=[]
      stationEvent(g.getState(),e,(cue,opts)=>{
        cues.push(cue)
        if(cue!=='heavy')assert.equal(opts?.rate,guard?.78:(sprint||talent)?1.08:1)
      },sx)
      assert.equal(cues.length,guard?2:1)
      assert.equal(cues.includes('heavy'),guard)
    }
    close(u.x,speed);close(u.z,0)
    assert.equal(count,hits)
    g.update(1/hz,idle)
    assert.equal(u.gait,undefined)
    assert(!g.drainEvents().some(e=>e.type==='step'&&e.id===u.id))
    // Holding the stick against the west face of the station yields one
    // approach contact. From then on the collision solver removes all travel.
    Object.assign(u,{x:9.7,z:-16})
    for(let i=0;i<hz;i++)g.update(1/hz,{...idle,mx:1,sprint})
    close(u.x,10.62);close(u.speedNow,0)
    assert.equal(u.gait,undefined)
    assert.equal(g.drainEvents().filter(e=>e.type==='step'&&e.id===u.id).length,1)
  }
}

// Rotate the camera and upper body independently. Project the solved sole
// back onto the ground, including the virtual camera used by the mirror.
for(const guard of [false,true]){
  let g=advanceGait(undefined,{x:0,z:0},{x:.51,z:.46},guard,false,guard,false)!
  const mark=g.plant
  // Check the actual bottom voxel in the twelve rigs, not just the ankle.
  const targets=footing(g,.8,guard)
  for(let id=0;id<6;id++){
    const p=poseSlices(id,guard,'walk',gaitFrame(g),undefined,targets)
    for(const target of targets){
      const shoe=p.pieces.find(({joint:{origin:o}})=>Math.abs(o[0]-target.x)<1e-6&&Math.abs(o[2]-target.z)<1e-6)!
      let min=Infinity
      for(const {data} of shoe.shell.surfaces)for(let i=1;i<data.length;i+=3)min=Math.min(min,data[i]/p.rate)
      close(shoe.joint.origin[1]+min,target.y)
    }
  }
  assert.equal(gaitFrame(g,true),gaitFrame(g)*.5)
  for(let n=0;n<6;n++){
    g=advanceGait(g,g.at,{x:g.at.x+.031,z:g.at.z+.011},guard,true,guard,!guard)!
    const sole=feetAt(g)[1]
    assert(sole.planted);close(sole.x,mark.x);close(sole.z,mark.z)
    for(let a=0;a<8;a++)for(const below of [false,true]){
      orient(a*Math.PI/4)
      const theta=Math.atan2(basis.xz,basis.xx)+.16*n
      const f=footing(g,theta,guard,below)[1]
      const k=actorZoom(guard)/detail,pitch=below?-actorTilt:actorTilt
      const x=f.x*Math.cos(theta)+f.z*Math.sin(theta)
      const y=(f.z*Math.cos(theta)-f.x*Math.sin(theta))*pitch-f.y*Math.sqrt(1-pitch*pitch)
      close(x*k,sx(sole.x-g.at.x,sole.z-g.at.z))
      close(y*k*(below?-1:1),sy(sole.x-g.at.x,sole.z-g.at.z))
    }
  }
  assert.equal(advanceGait(g,g.at,g.at,guard,false,false,false),undefined)
  // Even at an abrupt reversal a planted shoe cannot drag behind the hip.
  for(let i=0;i<50;i++){
    const x=g.at.x+(i%10<5?.09:-.09)
    g=advanceGait(g,g.at,{x,z:g.at.z},guard,false,false,false)!
    for(const p of feetAt(g))assert(Math.hypot(p.x-g.at.x,p.z-g.at.z)<.85)
  }
}
orient(0)
console.log('Gait, sole projection and step cues passed at 30, 60 and 120 Hz.')
