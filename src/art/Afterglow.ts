import * as THREE from 'three';
import type { World } from '../world/WorldBuilder';
import { SharedUniforms } from './Mat';

// 街灯的薄雾沿世界竖轴向下展开，从灯罩下缘开始，接受正常深度测试。
// 在窗口与街灯之间加入随风移动的尘光。全部光晕与光点共用一批几何体。
export class Afterglow extends THREE.Mesh<THREE.BufferGeometry,THREE.ShaderMaterial>{
  private readonly baseCount:number;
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
      if(e.id.startsWith('lamp_')||e.id.startsWith('platform_lamp'))add(e.x,e.y,e.z,Math.min(2.95,e.y-.1),1);
    }
    // Windows are lit by their baked panes and clipped street projections.
    // A second billboard would remain suspended after the wall was cut.
    let seed=395;
    const rand=()=>((seed=Math.imul(seed,1664525)+1013904223>>>0)/4294967296);
    for(let i=0;i<565;i++)add(rand()*60-30,rand()*3+.14,rand()*60-30,.10+rand()*.19,i%3?3:4);
    const baseCount=indices.length;
    // 灯下较密的琥珀尘和边缘的冷光，和原来的光晕合批。低档缩短索引范围。
    for(const e of world.emitters){
      if(!e.id.startsWith('lamp_')&&!e.id.startsWith('platform_lamp'))continue;
      for(let i=0;i<22;i++){
        const a=i*2.4, r=.38+rand()**2*2.3;
        add(e.x+Math.cos(a)*r,.44+rand()*Math.max(0,e.y-.94-.58*r),e.z+Math.sin(a)*r,.09+rand()*.17,r>1.85?6:5);
      }
    }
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
            if(kind>4.5){
              float angle=phase+t*.81;
              p+=vec3(.28*cos(angle),.36*sin(1.6*angle),.22*sin(angle));
              amount=particles*power*(.51+.42*sin(phase+t*1.45));
            }else{
              float f=fract(t*.079+phase);
              p+=vec3(f*3.-1.5,.26*sin(phase+t*1.2),.42*cos(phase+t*.86));
              amount=particles*smoothstep(0.,.17,min(f,1.-f))*(.54+.42*sin(phase+t*1.35));
            }
          }else amount=power;
          vec4 eye=modelViewMatrix*vec4(p,1.);
          if(kind<1.5){
            // Horizontal camera right, vertical world down. No depth bias.
            eye.x+=local.x*params.x*.71;
            eye.xyz-=mat3(viewMatrix)*vec3(0.,(.5-.5*local.y)*params.x,0.);
          }else eye.xy+=local*params.x;
          gl_Position=projectionMatrix*eye;
        }`,
      fragmentShader:`
        varying vec2 local;
        varying float kind, amount;
        void main(){
          float d=length(local);
          float soft=max(0.,1.-d);
          vec3 tint=kind==4.||kind==6.?vec3(.11,.84,1.):vec3(1.,.33,.058);
          float glow;
          if(kind>2.5){
            float pixel=1.-smoothstep(.055,.165,abs(local.x)+.8*abs(local.y));
            glow=soft*soft*soft*.38+pixel*2.35;
          }else{

            float y=.5-.5*local.y;
            float r=abs(local.x)/(.105+.88*y);
            glow=(1.-smoothstep(.06,1.,r))*(1.-smoothstep(.0,1.,y));
            glow*=smoothstep(.0,.038,y)*(.087+.54*exp(-10.*y));
          }
          gl_FragColor=vec4(tint*glow,amount);
        }`,
    }));
    this.baseCount=baseCount;
    this.material.userData.own=true;
    this.frustumCulled=false;
    this.renderOrder=5;
  }

  setDetail(low:boolean){
    this.geometry.setDrawRange(0,low?this.baseCount:Infinity);
  }

  update(lights:boolean,animate:boolean,outage:boolean){
    this.visible=lights;
    this.material.uniforms.power.value=outage?.07:1;
    this.material.uniforms.motion.value=animate?1:0;
  }
}
