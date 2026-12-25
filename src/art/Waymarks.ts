import * as THREE from 'three';
import type { MatchState } from '../core/GameLogic';

// One dynamic mesh, depth-tested against the street, stair treads and walls.
// Each pair of wings follows its current path segment, including on a landing.
export class Waymarks extends THREE.Mesh<THREE.BufferGeometry,THREE.MeshBasicMaterial>{
  private readonly positions=new THREE.BufferAttribute(new Float32Array(12*3*9),3);
  private readonly shades=new THREE.BufferAttribute(new Float32Array(12*3*9),3);
  constructor(private height:(x:number,z:number)=>number){
    super(new THREE.BufferGeometry(),new THREE.MeshBasicMaterial({
      transparent:true,opacity:.84,depthWrite:false,vertexColors:true,side:THREE.DoubleSide
    }));
    this.geometry.setAttribute('position',this.positions.setUsage(THREE.DynamicDrawUsage));
    this.geometry.setAttribute('color',this.shades.setUsage(THREE.DynamicDrawUsage));
    this.material.userData.own=true;
    this.material.forceSinglePass=true;
    this.frustumCulled=false;
    this.visible=false;
  }
  sync(s:MatchState,time:number){
    const t=s.trail;
    this.visible=false;
    if(!t||t.arrived||!t.path.length)return;
    const u=s.units.find(o=>o.isLocal)!;
    let x=u.x,z=u.z,distance=0,d=1.03,count=0;
    const step=.76;
    for(const [tx,tz] of t.path){
      const len=Math.hypot(tx-x,tz-z);
      if(len<.001)continue;
      const dx=(tx-x)/len,dz=(tz-z)/len;
      while(d<=distance+len&&d<Math.min(t.metres-.24,6.6)){
        const a=x+dx*(d-distance),b=z+dz*(d-distance);
        const k=(1-d/7.2)*(.92+.23*Math.cos(time*4-d*2.5));
        const width=d<1.3?.215:.13;
        const point=(along:number,side:number)=>{
          const px=a+dx*along+dz*side,pz=b+dz*along-dx*side;
          this.positions.setXYZ(count,px,this.height(px,pz)+.115,pz);
          if(t.following)this.shades.setXYZ(count,.38*k,2*k,1.84*k);
          else this.shades.setXYZ(count,2.18*k,1.24*k,.37*k);
          count++;
        };
        for(const side of [width,-width]){
          point(.14,0);point(-.03,side);point(-.105,side);
          point(.14,0);point(-.105,side);point(.032,0);
        }
        d+=step;
      }
      if(d>=6.6)break;
      x=tx;z=tz;distance+=len;
    }
    this.geometry.setDrawRange(0,count);
    this.positions.needsUpdate=this.shades.needsUpdate=true;
    this.visible=count>0;
  }
}
