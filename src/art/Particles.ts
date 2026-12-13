import * as THREE from 'three';
import type { Quality } from '../core/Settings';
import type { World } from '../world/WorldBuilder';

export const budgets = { low: 500, medium: 2000, high: 6000 };
type Kind = 'splash'|'drip'|'steam'|'spark'|'scan'|'paper'|'arc';
const kinds: Record<Kind, number> = { splash:0,drip:1,steam:2,spark:3,scan:4,paper:5,arc:6 };

const vertexShader = `
attribute vec4 origin, motion, style;
uniform float clock;
varying vec2 v;
varying float kind, age, seed, height;
varying vec3 ink;
void main(){
  float t=clock-origin.w;
  float life=motion.w;
  if(life<=0. || t<0. || t>=life){ gl_Position=vec4(2.,2.,2.,1.);return; }
  age=t/life; kind=style.x; seed=style.y;
  vec3 p=origin.xyz+t*motion.xyz;
  float size=style.z;
  v=uv*2.-1.;
  vec2 q=position.xy;
  ink=vec3(.38,.6,.68);
  if(kind==0. || kind==4.){
    if(kind==4.)ink=vec3(.28,.83,.77);
    p.xz+=q*size*(.08+.92*age);
  }else{
    if(kind==1.){
      p.y-=4.905*t*t;
      q*=vec2(.14,1.);
    }
    if(kind==2.){
      p.x+=sin(seed+t*2.)*.18;
      size*=.33+age;
      ink=vec3(.28,.37,.45);
    }
    if(kind==3.){
      p.y-=4.905*t*t;
      // 火星的长轴指向当前屏幕速度。
      vec2 speed=(viewMatrix*vec4(motion.xyz-vec3(0.,9.81*t,0.),0.)).xy;
      vec2 dir=normalize(speed+vec2(.00001));
      q=mat2(dir.y,-dir.x,dir.x,dir.y)*(q*vec2(.37,1.+length(speed)*.57));
      ink=vec3(1.6,.75,.18);
    }
    if(kind==5.){
      p.y-=1.55*t*t;
      p.x+=.15*sin(7.*t+seed);
      float a=seed+5.*t;
      q=mat2(cos(a),sin(a),-sin(a),cos(a))*q*vec2(1.,.72*cos(a*1.4));
      ink=vec3(.77,.65,.39);
    }
    if(kind==6.)ink=vec3(.49,1.16,1.4);
    p+=vec3(vec4(q*size,0.,0.)*viewMatrix);
  }
  // 贴地时四角仍按原位投影，避免只移走底部顶点把三角形拉到屏幕外。
  height=p.y;
  gl_Position=projectionMatrix*viewMatrix*vec4(p,1.);
}`;
const fragmentShader = `
varying vec2 v;
varying float kind, age, seed, height;
varying vec3 ink;
void main(){
  vec3 color=ink;
  float a=1.-smoothstep(.55,1.,age);
  float r=length(v);
  if(kind==0. || kind==4.){
    float edge=max(fwidth(r),kind==0.?.09:.002);
    a*=1.-smoothstep(.0,edge*1.35,abs(r-.91));
    if(kind==4.) {
      // Printed dial graduations on the moving wave. The leading edge is
      // continuous so its radius stays readable between the ticks.
      float turn=atan(v.y,v.x)/6.2831853+.5;
      float ticks=1.-smoothstep(.025,.064,abs(fract(turn*36.+.5)-.5));
      float band=smoothstep(.78,.81,r)*(1.-smoothstep(.88,.9,r));
      float sweep=pow(fract(turn-age*1.65),5.);
      a=(1.-smoothstep(.76,1.,age))*(a*(.33+.48*sweep)+band*ticks*.72+
         .15*sweep*smoothstep(.18,.84,r)*(1.-smoothstep(.86,.9,r)));
    }else {
      float crown=abs(r-(.68+.14*sin(atan(v.y,v.x)*7.+seed)));
      a=a*.41*(1.-age)+.48*(1.-smoothstep(.0,.32,age))*(1.-smoothstep(.02,.17,crown));
    }
    // Capillary waves arrive behind the leading, broken crest.
    if(kind==0.)a+=.07*(1.-age)*(1.-smoothstep(0.,edge,abs(r-.57)));
    if(kind==0.)a*=.65+.35*sin(atan(v.y,v.x)*4.+seed);
    // 只收掉波峰外的余光，保持扫描圈半径。
    a*=1.-smoothstep(.91,1.,r);
  }else if(kind==2.){
    float curl=.07*sin(v.y*8.+seed)+.09*cos(v.x*5.+age*4.);
    curl*=1.-smoothstep(.7,1.,r);
    a*=.18*smoothstep(0.,.26,age)*(1.-smoothstep(.08,1.,r+curl));
  }else if(kind==5.){
    // 回执上的铅字和折线，随纸片一起翻转。
    float inkLine=step(.67,fract(v.y*2.7));
    color*=1.-.61*inkLine*step(abs(v.x),.74)*step(abs(v.y),.7);
    color*=v.x<-.6 ? .74 : 1.;
  }else if(kind==6.){
    float x=v.x*6.+seed;
    float d=abs(v.y-.26*sin(x)-.11*sin(x*3.8));
    a*=(1.-smoothstep(.02,.11,d))+.28*(1.-smoothstep(.0,.46,d));
    a*=1.-smoothstep(.68,1.,abs(v.x));
  }else a*=(1.-smoothstep(.1,1.,r))*(kind==1.?.42:1.);
  if(kind!=4.)a*=smoothstep(0.,.032,height);
  gl_FragColor=vec4(color,a);
}`;

/** Bounded slots. Ambient emitters cannot overwrite event slots. GPU elapsed
 * time drives flight, expansion and fade, even for delayed impacts. */
export class ParticleSystem {
  private readonly geo = new THREE.InstancedBufferGeometry();
  private readonly data = new THREE.InstancedInterleavedBuffer(new Float32Array(budgets.high*12),12);
  private readonly mat = new THREE.ShaderMaterial({
    uniforms:{clock:{value:0}},vertexShader,fragmentShader,transparent:true,depthWrite:false,
    side:THREE.DoubleSide,forceSinglePass:true,
  });
  readonly mesh = new THREE.Mesh(this.geo,this.mat);
  private readonly head = [0,0,0];
  private readonly end = [0,0,0];
  private clock=0;
  private mist=0;
  private drip=0;
  private arc=2;
  private flashes=true;
  private dirty=false;
  private readonly ground: (x:number,z:number)=>number;

  constructor(private sources:World['vfx'], ground:(x:number,z:number)=>number) {
    this.ground=ground;
    const quad=new THREE.PlaneGeometry(1,1);
    this.geo.setIndex(quad.index);
    this.geo.setAttribute('position',quad.attributes.position);
    this.geo.setAttribute('uv',quad.attributes.uv);
    this.data.setUsage(THREE.DynamicDrawUsage);
    for (const [i,name] of ['origin','motion','style'].entries())
      this.geo.setAttribute(name,new THREE.InterleavedBufferAttribute(this.data,4,i*4));
    this.mesh.frustumCulled=false;
    this.mesh.renderOrder=4;
  }

  configure(q:Quality, enabled:boolean, flashes:boolean) {
    const n=budgets[q];
    if (n!==this.end[2] || this.flashes!==flashes || this.mesh.visible!==enabled) {
      this.end[0]=Math.floor(n*.7); this.end[1]=Math.floor(n*.88); this.end[2]=n;
      this.head[0]=this.head[1]=this.head[2]=0;
      this.clear();
    }
    this.mesh.visible=enabled;
    this.flashes=flashes;
  }

  clear() {
    this.data.array.fill(0);
    this.geo.instanceCount=0;
    this.dirty=true;
  }

  emit(kind:Kind,x:number,y:number,z:number,count=1,size=0,delay=0) {
    if(!this.mesh.visible || (!this.flashes && (kind==='arc'||kind==='spark')))return;
    const tier=kind==='scan'||kind==='arc'?2:kind==='spark'||kind==='paper'?1:0;
    const start=tier?this.end[tier-1]:0;
    const a=this.data.array;
    for(let j=0;j<count;j++){
      const id=start+this.head[tier], i=id*12;
      this.head[tier]=(this.head[tier]+1)%(this.end[tier]-start);
      if(a[i+7]>0 && a[i+3]+a[i+7]>this.clock)continue;
      const seed=Math.random()*6.283, kick=Math.random();
      let vx=0,vy=0,vz=0,life=.44,span=size;
      switch(kind) {
        case 'splash':span=size || .24+.23*kick; break;
        case 'drip':span=.21; life=Math.sqrt(Math.max(0,y-this.ground(x,z))/4.905); break;
        case 'steam':span=1.2; life=2.6; vx=.32; vy=.65+kick*.34; vz=kick*.24;break;
        case 'spark':span=.1; life=.35+kick*.31; vx=2*Math.sin(seed);vy=1+kick*2;vz=2*Math.cos(seed); break;
        case 'scan':life=1.38; span=2*size/.91;break;
        case 'paper':span=.23+.12*kick; life=1.47; vx=Math.sin(seed);vy=1.1+kick;vz=Math.cos(seed);break;
        case 'arc':life=.23;span=size || .65;break;
      }
      a[i]=x; a[i+1]=y; a[i+2]=z; a[i+3]=this.clock+delay;
      a[i+4]=vx; a[i+5]=vy; a[i+6]=vz; a[i+7]=life;
      a[i+8]=kinds[kind]; a[i+9]=seed; a[i+10]=span;
      this.geo.instanceCount=Math.max(this.geo.instanceCount,id+1);
      this.dirty=true;
      if(kind==='drip')this.emit('splash',x,this.ground(x,z)+.035,z,1,.32,life);
    }
  }

  // 在既有事件槽内编排多拍发射，延迟交给 GPU 时钟，换局时 clear 一并撤销。
  burst(event:'receipt'|'gate', x:number, y:number, z:number) {
    const low=this.end[2]===budgets.low;
    if(event==='receipt'){
      this.emit('steam',x,y+1.4,z,low?1:3);
      this.emit('spark',x,y+1.6,z,low?5:14);
      for(let i=0;i<(low?2:4);i++)
        this.emit('paper',x,y+1.37,z,3,0,.078*i);
    }else{
      for(let i=0;i<(low?1:3);i++){
        this.emit('arc',x,y+1.28,z,1,1.36-.24*i,i*.104);
        this.emit('spark',x,y+1.3,z,8,0,i*.094);
      }
    }
  }

  update(dt:number) {
    if(!this.mesh.visible)return;
    this.mat.uniforms.clock.value=this.clock+=dt;
    const src=this.sources;
    if(src && dt>0){
      if((this.mist-=dt)<=0) {
        this.mist=.32;
        for(const p of src.steam)this.emit('steam',p.x,p.y,p.z);
      }
      if((this.drip-=dt)<=0 && src.drips.length) {
        this.drip=.065;
        const p=src.drips[Math.floor(Math.random()*src.drips.length)];
        this.emit('drip',p.x,p.y,p.z);
      }
      if((this.arc-=dt)<=0 && src.arcs.length) {
        this.arc=2+Math.random()*4;
        const p=src.arcs[Math.floor(Math.random()*src.arcs.length)];
        this.emit('arc',p.x,p.y,p.z);
      }
    }
    if(this.dirty){ this.data.clearUpdateRanges();
      this.data.addUpdateRange(0,Math.max(12,this.geo.instanceCount*12));
      this.data.needsUpdate=true; this.dirty=false; }
  }

  dispose(){this.geo.dispose(); this.mat.dispose();}
}
