import { strict as assert } from 'node:assert';
import { statSync } from 'node:fs';
import { CharacterRig } from '../src/art/Characters';
import scan from '../src/art/sections.json';

for(const [slot,name] of (['lin','mara','chen','elias','guard'] as const).entries()){
  const rows=scan[name];
  assert.equal(rows.length,63);
  assert(rows.every(row=>row.length===7&&row.every(Number.isFinite)));
  assert(rows.filter(row=>row[0]>100).length>32);
  for(const side of ['front','back']){
    const size=statSync('public/assets/people/'+name+'-'+side+'.webp').size;
    assert(size>4096&&size<500_000);
  }
  const kind=slot===4?'custodian':'civilian';
  const rig=new CharacterRig(kind,slot,0,'story',false);
  const {geometry:g,skeleton}=rig.surface;
  const {paintInk,skinWeight,position,rounding,fabric}=g.attributes;
  let front=0,back=0,joined=0,hem=0;
  for(let i=0;i<position.count;i++){
    const t=paintInk.getZ(i);
    if(t===7||t===8){
      front+=Number(t===7);back+=Number(t===8);
      const u=paintInk.getX(i),v=paintInk.getY(i);
      assert(u>=0&&u<=1&&v>=0&&v<=1);
      if(rounding.getX(i)>1){
        joined++;
        assert(fabric.getX(i)>0&&fabric.getX(i)<1&&fabric.getZ(i)>0&&fabric.getZ(i)<1);
      }
      if(skinWeight.getY(i)>0&&skinWeight.getZ(i)>0)hem++;
    }
  }
  assert(front>1500&&back>1500&&joined>50&&hem>10);
  const near=g.index!.count-g.drawRange.start;
  for(const distance of [0,12,16,5]){
    rig.update(1/30,4.8,.4,'run','healthy',distance);
    rig.root.updateMatrixWorld(true);
    skeleton.update();
    assert(skeleton.boneMatrices.every(Number.isFinite));
    const {count,start}=g.drawRange;
    if(distance>10)assert(start===0&&count>5000&&count<near*.55);
    else assert(count===Infinity&&start>0);
  }
  rig.dispose();
  const voxel=new CharacterRig(kind,slot,0,'voxel');
  const channels=voxel.surface.geometry.getAttribute('paintInk');
  for(let i=0;i<channels.count;i++)assert(channels.getZ(i)<7,'no story cloth in voxel bake');
  voxel.dispose();
}
console.log('Atelier · five scan profiles, UVs, paired sleeves, flexible seams, LOD and bake isolation OK');
