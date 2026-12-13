import * as THREE from 'three';
import type { Quality } from '../core/Settings';
import type { ParticleSystem } from './Particles';
import type { Cover } from '../world/WorldBuilder';
import { BLOCKS } from '../world/MapData';

const COUNT = { low: 3100, medium: 7300, high: 12600 };
const PERIOD = .89;
const N = COUNT.high;

/** Landing points and flight phases belong to the map. The camera never
 * participates in particle positions, re-seeding or the time of impact. */
export class Rain {
  private readonly points = new Float32Array(N*4);
  private readonly mat: THREE.ShaderMaterial;
  readonly mesh: THREE.LineSegments;
  private cursor = 0;
  private clock = 0;

  readonly shelter: THREE.DataTexture;
  constructor(ground:(x:number,z:number)=>number, lamps:THREE.Vector4[], covers:Cover[]) {
    // Common footprint for fog density, reflected sky and rain impacts. A
    // raised roof remains a shelter even when faded to show the player.
    const n=256, mask=new Uint8Array(n*n);
    for (let j=0;j<n;j++) for(let i=0;i<n;i++) {
      const x=(i+.5)/4-32,z=(j+.5)/4-32;
      for (const b of covers) {
        const inside=Math.min(x-b.x0,b.x1-x,z-b.z0,b.z1-z);
        mask[j*n+i]=Math.max(mask[j*n+i],255*THREE.MathUtils.smoothstep(inside,-.38,.72));
      }
    }
    this.shelter=new THREE.DataTexture(mask,n,n,THREE.RedFormat);
    this.shelter.minFilter=this.shelter.magFilter=THREE.LinearFilter;
    this.shelter.needsUpdate=true;
    let state=777;
    const random=()=> ((state=Math.imul(1664525,state)+1013904223|0)>>>0)/4294967296;
    const pos=new Float32Array(N*6), landing=new Float32Array(N*8);
    for(let i=0;i<N;i++) {
      const x=random()*74-37,z=random()*74-37;
      let y=ground(x,z);
      for(const b of BLOCKS) if(x>b.x0 && x<b.x1 && z>b.z0 && z<b.z1)y=Math.max(y,b.h);
      for(const b of covers) if(x>b.x0 && x<b.x1 && z>b.z0 && z<b.z1)y=Math.max(y,b.h);
      const t=(i+.5)/N;
      this.points.set([x,y,z,t],i*4);
      for(let j=0;j<2;j++){
        const k=i*2+j;
        pos.set([random(),j,0],k*3);
        landing.set([x,y,z,t],k*4);
      }
      pos[i*6+3]=pos[i*6];
    }
    const geo=new THREE.BufferGeometry();
    geo.setAttribute('position',new THREE.BufferAttribute(pos,3));
    geo.setAttribute('landing',new THREE.BufferAttribute(landing,4));
    this.mat=new THREE.ShaderMaterial({
      uniforms:{phase:{value:0},lamps:{value:lamps},density:{value:1}},
      vertexShader:`
        uniform float phase, density;
        uniform vec4 lamps[5];
        attribute vec4 landing;
        varying float a, light;
        void main(){
          float flight=ceil(phase-landing.w);
          float variation=fract(position.x+flight*.61803399);
          float h=fract(landing.w-phase)*(12.+5.*variation);
          float dy=h+position.y*(.25+.24*position.x);
          vec3 p=landing.xyz+vec3(-.088,1.,-.036)*dy;
          float lit=0.;
          for(int i=0;i<5;i++) {
            vec3 d=lamps[i].xyz-p;
            lit+=lamps[i].w/(1.+dot(d,d));
          }
          light=min(lit,1.);
          a=(.083+.22*light)*(.95-.78*position.y)*(1.-smoothstep(6.,12.,h))*step(variation,density);
          gl_Position=projectionMatrix*modelViewMatrix*vec4(p,1.);
        }`,
      fragmentShader:`
        varying float a,light;
        void main(){gl_FragColor=vec4(mix(vec3(.29,.47,.60),vec3(.99,.78,.51),light),a);}
      `, transparent:true,depthWrite:false,blending:THREE.AdditiveBlending,
    });
    this.mesh=new THREE.LineSegments(geo,this.mat);
    this.mesh.frustumCulled=false;
    this.mesh.renderOrder=5;
  }

  configure(q:Quality) { this.mat.uniforms.density.value=COUNT[q]/N; }

  update(dt:number, particles:ParticleSystem) {
    this.clock+=dt;
    const time=this.clock/PERIOD;
    this.mat.uniforms.phase.value=time;
    const stop=Math.floor(time*N+.5);
    const stride=Math.round(7/this.mat.uniforms.density.value);
    while(this.cursor<stop){
      const next=this.cursor++, id=next%N, flight=Math.floor(next/N);
      if((id+5*flight)%stride)continue;
      const variation=this.mesh.geometry.attributes.position.getX(id*2)+flight*.61803399;
      if(variation%1>this.mat.uniforms.density.value)continue;
      const i=id*4;
      if(this.points[i+1]>.8)continue;
      particles.emit('splash',this.points[i],this.points[i+1]+.035,this.points[i+2],1,0,dt-((time*N-next-.5)/N)*PERIOD);
    }
  }

  dispose(){this.mesh.geometry.dispose(); this.mat.dispose(); this.shelter.dispose();}
}

export class Lightning {
  private next=9+Math.random()*12;
  private age=20;
  private far=false;
  private readonly out={near:0,distant:0,strike:false,far:false};

  update(dt:number, flashes:boolean) {
    const o=this.out;
    o.strike=false;
    if((this.next-=dt)<=0){
      this.next=12+Math.random()*19;
      this.age=0; this.far=!this.far; o.far=this.far; o.strike=true;
    }
    this.age+=dt;
    const t=this.age;
    o.near=flashes && !this.far ? (1-Math.exp(-t*42))*Math.exp(-t*6) : 0;
    o.distant=flashes && this.far ? (1-Math.exp(-t*6))*Math.exp(-t*1.9) : 0;
    return o;
  }
}
