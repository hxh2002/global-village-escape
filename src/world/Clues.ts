import * as THREE from 'three';
import { matInstance } from '../art/Mat';
import { finds } from '../core/NightShift';

// 站区遗物只在本章出现。道具合批，金色票签在记入册子后熄灭。
export class Clues extends THREE.Group {
  private markers:THREE.Mesh[]=[];
  constructor(floor:(x:number,z:number)=>number){
    super();
    this.visible=false;
    const paint=matInstance({rough:.82,ao:0,rim:0});
    const gold=new THREE.MeshBasicMaterial({color:0xffcf68});
    paint.userData.own=gold.userData.own=true;
    gold.color.multiplyScalar(2.1);
    const boxes=new THREE.InstancedMesh(new THREE.BoxGeometry(),paint,90);
    const tag=new THREE.OctahedronGeometry(.16);
    this.add(boxes);
    const pose=new THREE.Object3D();
    let n=0;
    for(const p of finds){
      const h=floor(p.x,p.z);
      const box=(w:number,y:number,d:number,x:number,lift:number,z:number,color:number)=>{
        pose.position.set(p.x+x,h+lift,p.z+z);
        pose.scale.set(w,y,d);pose.updateMatrix();
        boxes.setMatrixAt(n,pose.matrix);boxes.setColorAt(n++,new THREE.Color(color));
      };
      const cream=0xffe7b6, wood=0x995d32, metal=0x486678;
      if(p.kind==='board'){
        for(const x of [-.5,.5])box(.06,1.25,.08,x,.625,0,wood);
        box(1.26,.87,.08,0,.94,0,wood);
        box(1.15,.76,.09,0,.94,0,0x203d3f);
        if(p.z>0){
          for(let i=0;i<4;i++){
            box(.53-.06*i,.038,.02,-.16,1.2-.16*i,.05,cream);
            box(.19,.038,.02,.31,1.2-.16*i,.05,i===3?0xc46b40:cream);
          }
        }else{
          box(.55,.55,.024,0,.94,.052,cream);
          box(.41,.14,.03,0,.94,.06,metal);box(.14,.41,.035,0,.94,.06,metal);
        }
      }else if(p.kind==='satchel'){
        for(const x of [-.54,.54])box(.1,.44,.44,x,.22,0,metal);
        box(1.55,.09,.48,0,.46,0,wood);
        box(.52,.21,.36,0,.61,.01,cream);
        box(.04,.226,.37,0,.61,.01,0xae322c);box(.53,.23,.038,0,.61,.01,0xae322c);
      }else if(p.kind==='spool'){
        box(.78,.48,.48,0,.24,0,wood);
        for(const x of [-.17,.17]){
          box(.25,.15,.24,x,.55,0,cream);box(.11,.17,.11,x,.55,0,metal);
        }
        box(.12,.45,.02,.15,.34,.248,cream);
        for(let i=0;i<5;i++)box(.03,.03,.03,.15,.21+i*.06,.25,metal);
      }else{
        box(.66,.29,.4,0,.15,0,p.z<0?metal:0xb49b75);
        box(.68,.05,.42,0,.32,0,cream);
        box(.3,.082,.06,0,.38,0,metal);
        box(.1,.1,.036,0,.25,.21,wood);
        for(const x of [-.25,.25])box(.05,.34,.41,x,.17,0,metal);
      }
      const m=new THREE.Mesh(tag,gold);
      m.userData.at=h+(p.kind==='board'?1.93:1.24);
      m.position.set(p.x,m.userData.at,p.z);
      m.scale.y=1.5;this.add(m);this.markers.push(m);
    }
    boxes.count=n;
    boxes.receiveShadow=true;
  }

  sync(mask:number|undefined,t:number){
    this.visible=mask!==undefined;
    if(mask===undefined)return;
    this.markers.forEach((m,i)=>{
      m.visible=!(mask & 1<<i);
      m.position.y=m.userData.at+.09*Math.sin(2.8*t+i);
      m.rotation.y=t;
    });
  }
}
