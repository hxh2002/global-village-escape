import { strict as assert } from 'node:assert';
import { type SkinnedMesh } from 'three';
import { CharacterRig, OUTFITS } from '../src/art/Characters';
import { costumes, dress, dye, equipped } from '../src/art/Costumes';
import { GameLogic, type Input, type Unit } from '../src/core/GameLogic';
import { objectives, type Inquiry } from '../src/core/Inquiry';
import { evidence } from '../src/core/NightShift';
import { elevation, place, stairs } from '../src/world/Levels';
import { CIV_SPAWNS, TASKS, findPath, hasLineOfSight, isWalkable } from '../src/world/MapData';

for(const s of stairs){
  const x=(s.x0+s.x1)/2;
  for(let i=0;i<=60;i++){
    const z=s.lip+s.sign*i/10;
    assert.ok(isWalkable(x,z),s.room.name+' stair exit');
    assert.ok(Math.abs(elevation(x,z)-s.room.level*(1-i/60))<1e-5);
  }
}
assert.equal(place(31,16),'2F 阳台');
assert.equal(place(-32,11),'B1 泵房');
assert.equal(hasLineOfSight(31,9,31,11.5),false);
assert.equal(hasLineOfSight(33,9,33,11.5),true);
assert.equal(hasLineOfSight(-34,8.5,-34.5,11),false);
// A valid path may climb a ramp, never step through a wall onto another floor.
for(const [x,z] of [...CIV_SPAWNS,...TASKS.map(t=>[t.x,t.z])]){
  for(const t of [TASKS[1],TASKS[3],TASKS[4]]){
    let a=x,b=z,h=elevation(a,b);
    for(const [u,v] of findPath(x,z,t.x,t.z)){
      const n=Math.ceil(Math.hypot(a-u,b-v)*20);
      for(let i=1;i<=n;i++){
        const y=elevation(a+(u-a)*i/n,b+(v-b)*i/n);
        assert.ok(Math.abs(y-h)<=.026,'vertical discontinuity on '+t.id);
        h=y;
      }
      a=u;b=v;
    }
    assert.equal(h,elevation(t.x,t.z));
  }
}
const idle={mx:0,mz:0,interact:false,sprint:false,skill1:false,skill2:false};
{
  const game=new GameLogic('civilian',18,false,0);
  let parallel=false, takeover=false, earlySlip=false;
  // Isolate the job scheduler. Park the pursuer on the far side of the yard.
  const {units}=game as unknown as {units:(Unit&{think:number})[]};
  for(let frame=0;frame<30*165;frame++){
    Object.assign(units[4],{x:-39,z:-26,think:5});
    game.update(1/30,idle);
    const s=game.getState(),tasks=s.tasks;
    if(tasks.filter(t=>t.active).length>=2)parallel=true;
    if(frame<37*30)assert.equal(tasks[4].progress,0);
    if(tasks[4].active)takeover=true;
    if(tasks[1].done&&!tasks[4].done){
      earlySlip=true;
      assert.equal(evidence(s),2);
      assert.ok(!objectives(tasks).includes(tasks[0]));
    }
    assert.ok([2,3,5].filter(i=>tasks[i].done||tasks[i].active).length<=1);
    game.drainEvents();
  }
  assert.ok(parallel&&takeover&&earlySlip,JSON.stringify({parallel,takeover,earlySlip}));
  assert.equal(evidence(game.getState()),7);
  assert.equal(game.getState().tasksDone,4);
}
{
  // Verify reassignment on the real input path, including cancelling a job.
  const game=new GameLogic('civilian',77,false,0);
  const {units,tasks,inquiry}=game as unknown as {
    units:(Unit&{think:number})[];tasks:{done:boolean}[];inquiry:Inquiry
  };
  const tick=(input:Partial<Input>={})=>{
    Object.assign(units[4],{x:-39,z:-26,think:5});
    game.update(1/30,{...idle,...input});
    game.drainEvents();
    return game.getState();
  };
  let s=tick({point:'task_3'});
  assert.equal(s.inquiry?.destination,'task_3');
  assert.ok(s.units.some(u=>u.assignment==='task:task_4'));
  assert.ok(s.units.some(u=>u.assignment==='task:task_1'));
  assert.ok(!s.units.some(u=>['task:task_3','task:task_2','task:task_5'].includes(u.assignment??'')));
  const courier=units[1];
  Object.assign(courier,{x:-4,z:-12});
  Object.assign(inquiry,{holder:courier.id,paper:'held'});
  for(const id of [1,4,0])tasks[id].done=true;
  tick({send:true});
  for(let f=0;f<30*20&&courier.action!=='send';f++)tick();
  assert.equal(courier.action,'send');
  assert.ok(Math.hypot(courier.x-TASKS[0].x,courier.z-TASKS[0].z)<=1.8);
  tick({send:true});
  for(let f=0;f<150;f++)tick();
  assert.ok(!inquiry.sent&&!inquiry.dispatch);
  tick({send:true});
  for(let f=0;f<30*30&&!inquiry.sent;f++)tick();
  assert.equal(inquiry.sent,true);
  assert.equal(inquiry.holder,courier.id);
  assert.equal(inquiry.dispatch,false);
}
for(let actor=0;actor<4;actor++){
  const triangles=new Set<number>();
  for(let style=0;style<costumes.length;style++){
    const rig=new CharacterRig('civilian',actor,style);
    rig.update(1/30,4.9,.23,'run','healthy');
    rig.root.traverse(obj=>{
      const mesh=obj as SkinnedMesh;
      if(!mesh.isSkinnedMesh)return;
      const g=mesh.geometry;
      for(const attr of Object.values(g.attributes))assert.ok(attr.array.every(Number.isFinite));
      assert.equal(g.attributes.position.count,g.attributes.skinIndex.count);
      const {position,skinIndex:joints,skinWeight:weights}=g.attributes;
      assert.ok(g.index!.array.every(i=>i<position.count));
      assert.ok(joints.array.every(i=>i<mesh.skeleton.bones.length));
      let mixed=false;
      for(let i=0;i<weights.count;i++){
        const a=weights.getX(i),b=weights.getY(i),c=weights.getZ(i),d=weights.getW(i);
        assert.ok(a>=0&&b>=0&&c>=0&&d>=0&&Math.abs(a+b+c+d-1)<1e-5);
        mixed ||= a>0&&b>0&&c>0&&d>0;
      }
      assert.ok(mixed,'the hem spans a complete cloth cell');
      const start=g.drawRange.start,near=g.index!.count-start;
      triangles.add(near/3);
      rig.update(1/30,4.9,.23,'run','healthy',15);
      assert.ok(g.drawRange.start===0&&g.drawRange.count<near*.55);
      rig.update(1/30,0,.23,'idle','healthy',0);
      assert.equal(g.drawRange.start,start);
      assert.equal(g.drawRange.count,Infinity);
      rig.root.updateMatrixWorld(true);
      mesh.skeleton.update();
      assert.ok(mesh.skeleton.boneMatrices.every(Number.isFinite));
    });
    rig.dispose();
  }
  assert.equal(triangles.size,4,'each outfit needs a distinct silhouette mesh');
}
dress(2,3);dress(1,2);assert.equal(equipped(2),3);
dress(2,99);assert.equal(equipped(2),0);assert.equal(equipped(1),2);
dress(1,0);assert.equal(dye(OUTFITS[0],-1),OUTFITS[0]);
console.log('Station · stair routes, concurrent shifts, handover, evidence order and 16 wardrobe meshes OK');
