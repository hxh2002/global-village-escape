import * as THREE from 'three';
import type { World } from '../world/WorldBuilder';
import { SharedUniforms } from './Mat';

// 玻璃灯罩朝下，正交镜头只能看到灯帽。用同一盏灯的坐标在帽沿绘制散射，
// 在窗口与街灯之间加入随风移动的尘光。全部光晕与光点共用一批几何体。
export class Afterglow extends THREE.Mesh<THREE.BufferGeometry,THREE.ShaderMaterial>{
  constructor(world:World){
    const positions:number[]=[],tex:number[]=[],params:number[]=[],indices:number[]=[];
    function add(x:number,y:number,z:number,r:number,kind:number){
      const i=positions.length/3;
      for(const [u,v] of [[-1,-1],[1,-1],[1,1],[-1,1]]){
        positions.push(x,y,z);
        tex.push(u,v);
        params.push(r,kind);
      }
      indices.push(i,i+1,i+2,i,i+2,i+3);
    }
    for(const e of world.emitters){
      if(e.id.startsWith('lamp_')||e.id.startsWith('platform_lamp'))add(e.x,e.y+.17,e.z,1.95,1);
    }
    const normal=new THREE.Vector3(0,0,1), point=new THREE.Vector3();
    for(const {mesh} of world.windows){
      mesh.getWorldDirection(normal);
      if(normal.z-normal.x*.4<.25)continue;
      mesh.getWorldPosition(point);
      add(point.x,point.y,point.z,1.22,2);
    }
    let seed=395;
    const rand=()=>((seed=Math.imul(seed,1664525)+1013904223>>>0)/4294967296);
    for(let i=0;i<565;i++)add(rand()*60-30,rand()*3+.14,rand()*60-30,.10+rand()*.19,i%3?3:4);
    const geo=new THREE.BufferGeometry();
    geo.setIndex(indices);
    geo.setAttribute('position',new THREE.Float32BufferAttribute(positions,3));
    geo.setAttribute('uv',new THREE.Float32BufferAttribute(tex,2));
    geo.setAttribute('params',new THREE.Float32BufferAttribute(params,2));
    super(geo,new THREE.ShaderMaterial({
      transparent:true,depthWrite:false,blending:THREE.AdditiveBlending,
      uniforms:{clock:SharedUniforms.uTime, particles:SharedUniforms.uRain, power:{value:1}, motion:{value:1}},
      vertexShader:`
        attribute vec2 params;
        varying vec2 local;
        varying float kind, amount;
        uniform float clock,power,motion,particles;
        void main(){
          local=uv; kind=params.y;
          vec3 p=position;
          if(kind>2.5){
            float t=clock*motion;
            float phase=p.x*7.38+p.z*3.75;
            float f=fract(t*.079+phase);
            p+=vec3(f*3.-1.5,.26*sin(phase+t*1.2),.42*cos(phase+t*.86));
            amount=particles*smoothstep(0.,.17,min(f,1.-f))*(.54+.42*sin(phase+t*1.35));
          }else amount=kind<1.5?power:.68;
          vec4 eye=modelViewMatrix*vec4(p,1.);
          eye.xy+=local*params.x;
          if(kind<2.5)eye.z+=.45;
          gl_Position=projectionMatrix*eye;
        }`,
      fragmentShader:`
        varying vec2 local;
        varying float kind, amount;
        void main(){
          float d=length(local);
          float soft=max(0.,1.-d);
          vec3 tint=kind>3.5?vec3(.14,.84,1.):vec3(1.,.33,.058);
          float glow;
          if(kind>2.5){
            float pixel=1.-smoothstep(.07,.16,max(abs(local.x),abs(local.y)));
            glow=soft*soft*soft*.24+pixel*1.6;
          }else{
            glow=soft*soft*soft*.33;
            if(kind<1.5){
              glow+=.34*soft*soft*soft+1.7*(1.-smoothstep(.035,.22,d));
              glow+=.25*(1.-smoothstep(.0,.035,abs(local.y)))*soft*soft;
            }
          }
          gl_FragColor=vec4(tint*glow,amount);
        }`,
    }));
    this.material.userData.own=true;
    this.frustumCulled=false;
    this.renderOrder=5;
  }

  update(lights:boolean,animate:boolean,outage:boolean){
    this.visible=lights;
    this.material.uniforms.power.value=outage?.07:1;
    this.material.uniforms.motion.value=animate?1:0;
  }
}
