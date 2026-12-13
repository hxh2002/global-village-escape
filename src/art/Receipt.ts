import * as T from 'three';
import type { MatchState } from '../core/GameLogic';
import type { CharacterRig } from './Characters';

// A single representation of the accepted pass. The authoritative holder
// changes immediately. The flying page hides the bone-bound page in transit.
export class Receipt extends T.Group {
  private from='';
  private to='';
  private age=0;
  private a=new T.Vector3();
  private b=new T.Vector3();
  constructor(){
    super();this.visible=false;
    for(const [w,h,d,x,y,color] of [[.32,.035,.24,0,0,0xffe9b1],[.043,.038,.244,.069,0,0xb14128],[.108,.039,.04,-.065,0,0xfff6cc]]){
      const material=new T.MeshBasicMaterial({color});material.userData.own=true;
      const part=new T.Mesh(new T.BoxGeometry(w,h,d),material);
      part.position.set(x,y,0);this.add(part);
    }
  }
  begin(from:string,to:string){this.from=from;this.to=to;this.visible=true;this.age=0}
  update(dt:number,state:MatchState,views:ReadonlyMap<string,{rig:CharacterRig}>){
    if(!this.visible)return;
    this.age+=dt;
    const giver=views.get(this.from)?.rig,receiver=views.get(this.to)?.rig;
    if(!giver||!receiver||!giver.root.visible||!receiver.root.visible||this.age>=.32||
      state.inquiry?.holder!==this.to||state.units.some(u=>(u.id===this.from||u.id===this.to)&&
        (u.action==='run'||u.action==='vault'||u.state!=='healthy'&&u.state!=='injured'))){
      this.visible=false;return;
    }
    giver.paperPoint(this.a);receiver.paperPoint(this.b);
    const fraction=this.age/.32;
    this.position.lerpVectors(this.a,this.b,fraction);
    this.position.y+=.32*Math.sin(fraction*Math.PI);
    this.rotation.set(.24,fraction*1.5,-.42+.84*fraction);
    receiver.setDocument(false);
  }
}
