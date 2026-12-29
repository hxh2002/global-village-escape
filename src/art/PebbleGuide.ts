import * as T from 'three';
import { stonePosition, type StoneView } from '../core/Stones';
import { elevation } from '../world/Levels';

// The shadow, collision corners and target are all in world space. No screen
// overlay can reveal a hidden landing point through a roof. One draw call.
export class PebbleGuide extends T.InstancedMesh<T.BoxGeometry,T.MeshBasicMaterial> {
  private matrixSlot=new T.Matrix4();
  private tone=new T.Color();
  constructor(){
    super(new T.BoxGeometry(),new T.MeshBasicMaterial({toneMapped:false}),92);
    this.material.userData.own=true;
    this.instanceMatrix.setUsage(T.DynamicDrawUsage);
    this.setColorAt(0,this.tone);
    this.frustumCulled=false;
    this.visible=false;
  }
  private cue(x:number,y:number,z:number,w:number,h:number,d:number,colour:number) {
    if(this.count>=this.instanceMatrix.count)return;
    this.setMatrixAt(this.count,this.matrixSlot.makeScale(w,h,d).setPosition(x,y,z));
    this.setColorAt(this.count++,this.tone.setHex(colour));
  }
  private target(x:number,z:number,r:number,colour:number) {
    const y=elevation(x,z)+.08;
    for (const sign of [-1,1]) {
      this.cue(x+sign*r,y,z,.045,.028,r*.92,colour);
      this.cue(x,y,z+sign*r,r*.92,.028,.045,colour);
    }
  }
  sync(state:StoneView,time:number,hints:boolean){
    this.count=0;
    const {flight,nearby,preview}=state;
    if(flight){
      for(let i=1;i<=4;i++){
        const at=time-i*.024;
        if(at<flight.start)break;
        const p=stonePosition(flight,at), size=.119-i*.018;
        this.cue(p.x,p.y+.1,p.z,size,size,size,i<3?0xffe5a3:0xcd875b);
      }
    } else if(hints&&preview){
      const count=Math.min(40,Math.ceil(preview.duration*16));
      for(let i=1;i<count;i++){
        const p=stonePosition(preview,preview.duration*i/count);
        this.cue(p.x,p.y+.1,p.z,.066,.052,.066,0xffeaaf);
      }
      for(const p of preview.path)if(p.hit==='wall'||p.hit==='bounce'){
        const c=p.hit==='wall'?0xff8254:0xffb550;
        this.cue(p.x,p.y+.1,p.z,.13,.13,.13,c);
        this.target(p.x,p.z,.23,c);
      }
      this.target(preview.to.x,preview.to.z,.37,0xffd565);
    } else if(hints&&nearby)this.target(nearby.x,nearby.z,.31,0x81ffcf);
    this.visible=this.count>0;
    if(this.visible){this.instanceMatrix.needsUpdate=true;this.instanceColor!.needsUpdate=true}
  }
}
