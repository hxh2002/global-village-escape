import { deepStrictEqual, ok } from 'node:assert/strict';
import { cornerAim, CIV_SPAWNS, CUSTODIAN_SPAWN, TASKS, EXITS, findPath } from '../src/world/MapData';
import { CharacterRig } from '../src/art/Characters';
import { ParticleSystem } from '../src/art/Particles';

// 广场能平滑转向，货箱边缘必须先走到拐角。
deepStrictEqual(cornerAim(0,0,[.7,0],[.7,2]),[.7,.28]);
deepStrictEqual(cornerAim(3.7,-5.6,[3.7,-6.2],[5.7,-6.2]),[3.7,-6.2]);
for (const [x,z] of [...CIV_SPAWNS,CUSTODIAN_SPAWN]) {
  for (const goal of [...TASKS,...EXITS]) {
    const path=findPath(x,z,goal.x,goal.z);
    deepStrictEqual(path.at(-1),[goal.x,goal.z],goal.id);
  }
}

// 低档保留回执，关闪烁时不产生电弧和火星，换局不残留延迟事件。
const fx=new ParticleSystem({steam:[],arcs:[],drips:[]},()=>0);
fx.configure('low',true,false);
fx.burst('gate',0,0,0);
deepStrictEqual(fx.mesh.geometry.instanceCount,0);
fx.burst('receipt',0,0,0);
const style=fx.mesh.geometry.getAttribute('style');
const origin=fx.mesh.geometry.getAttribute('origin');
let paper=0, delayed=0;
for(let i=0;i<fx.mesh.geometry.instanceCount;i++){
  if(style.getX(i)===5) {
    paper++;
    if(origin.getW(i)>0) delayed++;
  }
}
deepStrictEqual([paper,delayed],[6,3]);
fx.clear();
deepStrictEqual(fx.mesh.geometry.instanceCount,0);
fx.dispose();

for (let i=0;i<=4;i++) {
  const rig=new CharacterRig(i===4?'custodian':'civilian',i);
  rig.setFaceAlert(1);
  for(const speed of [0,3,5,3,0]) {
    for(let k=0;k<20;k++) {
      rig.update(1/60,speed,.2,speed===0?'idle':speed===3?'walk':'run','healthy');
      rig.root.updateMatrixWorld(true);
      rig.root.traverse(o=>ok(o.matrixWorld.elements.every(Number.isFinite)));
    }
  }
  rig.dispose();
}
console.log('Art upgrade: 40 navigation targets, corner clearance, burst budget and 5 rigs OK');
