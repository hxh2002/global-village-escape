import assert from 'node:assert/strict';
import {Vector3} from 'three';
import {GameLogic, surfaceAt} from '../src/core/GameLogic';
import {feetAt} from '../src/core/Gait';
import {CharacterRig} from '../src/art/Characters';

const idle={mx:0,mz:0,sprint:false,interact:false,skill1:false,skill2:false};
const ground=(x:number,z:number)=>x*.14-z*.04;
const dot=new Vector3();
for(const [guard,sprint] of [[false,false],[false,true],[true,false]]) {
  const role=guard?'custodian':'civilian';
  for(const hz of [30,60,120]) {
    const sim=new GameLogic(role,11,false);
    const me=sim['units'].find(u=>u.isLocal)!;
    Object.assign(me,{x:0,z:0,rot:Math.PI/2});
    const rig=new CharacterRig(role,0);
    const feet=['sole.L','sole.R'].map(name=>rig.root.getObjectByName(name)!);
    const scale=hz===60?1.045:1.23;
    rig.root.scale.setScalar(scale);
    let maxSlip=0,plantFrames=0,hits=0,peakRise=0,previous=0;
    for(let frame=0;frame<hz;frame++){
      sim.update(1/hz,{...idle,mx:1,sprint});
      const gait=me.gait!;
      assert(gait);
      rig.root.position.set(me.x,ground(me.x,me.z),me.z);
      rig.update(1/hz,me.speedNow,me.rot,me.action,me.state,0,false,false,0,gait,ground);
      const hip=rig['body'].position.y;
      if(frame)peakRise=Math.max(peakRise,Math.abs(hip-previous));
      previous=hip;
      for(const e of sim.drainEvents()){
        if(e.type!=='step'||e.id!==me.id)continue;
        assert.equal(e.surface,surfaceAt(e.x,e.z));
        assert.equal(e.x,gait.plant.x);assert.equal(e.z,gait.plant.z);
        hits++;
      }
      feetAt(gait).forEach((p,i)=>{
        const ankle=feet[i].getWorldPosition(dot);
        assert([ankle.x,ankle.y,ankle.z].every(Number.isFinite));
        if(!p.planted)return;
        plantFrames++;
        feet[i].localToWorld(dot.set(0,guard?-.13:-.117,0));
        const d=dot.distanceTo(new Vector3(p.x,ground(p.x,p.z),p.z));
        maxSlip=Math.max(maxSlip,d);
      });
    }
    assert(plantFrames>=hz*.4);
    assert.equal(hits,Math.floor((guard?4.2/1.26:sprint?4.8/1.22:3.6/.96)+.5));
    assert(peakRise<.07,'step must not pop through the floor');
    assert(maxSlip<.002,'planted shoe must remain on its print');
    rig.dispose();
    Object.assign(me,{x:9.7,z:-16});
    for(let i=0;i<hz;i++)sim.update(1/hz,{...idle,mx:1,sprint});
    sim.drainEvents();
    for(let i=0;i<hz;i++)sim.update(1/hz,{...idle,mx:1,sprint});
    assert.equal(me.speedNow,0);
    assert(!me.gait);
    assert(!sim.drainEvents().some(e=>e.type==='step'&&e.id===me.id));
  }
}

console.log('Footfalls · grounded contacts, ramps, shoes, surfaces and blocked travel at 30/60/120 Hz OK');
