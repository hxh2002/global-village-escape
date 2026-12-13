import * as THREE from 'three';
import { oilTexture } from '../art/Brush';
import { SharedUniforms } from '../art/Mat';
import { BLOCKS } from './MapData';

// 背光的枫树和墙脚灌木。每团树冠由深色底、散叶与少量受光的叶尖组成。
// 高树只扎根在围栏以外，院内的灌木低于腰部，保留可读的墙沿。
export function canopy() {
  let seed=719;
  const rand=()=>((seed=Math.imul(seed,1664525)+1013904223>>>0)/4294967296);
  const verts:number[]=[], inks:number[]=[], indices:number[]=[];
  const clusters:{x:number;y:number;z:number;r:number;palette:number}[]=[];
  const palettes=[
    [0x051328,0x0c1d30,0x123340,0x225661,0x347474,0x80b09a],
    [0x141226,0x211728,0x45242e,0x783534,0xb45722,0xdd9f48],
    [0x091229,0x0b1a32,0x132444,0x2b4361,0x416777,0x6da6af],
  ];

  function leaf(x:number,y:number,z:number,angle:number,w:number,h:number,tint:number) {
    const i=verts.length/3;
    const a=Math.cos(angle),b=Math.sin(angle);
    const dx=a*w,dz=b*w,lx=-b*w*.58,lz=a*w*.58;
    verts.push(x-dx,y,z-dz, x+lx,y+h*.38,z+lz, x+dx,y+h,z+dz, x-lx,y+h*.55,z-lz);
    inks.push(tint,.39,tint,.76,tint,1.25,tint,1);
    indices.push(i,i+1,i+2,i,i+2,i+3);
  }

  function crown(x:number,y:number,z:number,r:number,palette:number) {
    clusters.push({x,y,z,r,palette});
  }

  // 一份树冠网格，由实例位置、色板与比例生成各处的植被。
  {
    for(let i=0;i<112;i++){
      const a=rand()*6.28,t=Math.sqrt(rand());
      const dx=Math.cos(a)*t, dz=Math.sin(a)*t;
      const layer=i<18?0:i<67?1:2;
      const bend=(1-t*t)*.44+layer*.07;
      const weight=layer===0?.65:layer===1?.3:.14;
      const light=1.2+layer*.72-dx*.95-dz*1.23+rand()*1.35;
      const index=layer?Math.max(0,Math.min(layer+3,Math.floor(light))):0;
      leaf(dx,bend,dz,a*.6+rand(),weight*(.48+rand()*.7),.12+rand()*.19,index);
    }
  }

  // 分枝在正交俯视下由树冠遮住，林缘向远处过渡成冷色。
  for(let i=0;i<29;i++) {
    const x=i*2.3-32, z=32.4+rand()*1.2;
    const palette=i%5===0||i%5===1?1:i%2===0?0:2;
    for(let j=0;j<8;j++){
      const a=j*2.4,t=j*.235;
      crown(x+Math.sin(a)*t,2.6-t*.63,z+Math.cos(a)*t,.76+rand()*.66,j<6?palette:0);
    }
    for(const side of [-1,1])for(let j=0;j<3;j++){
      crown(side*(31+rand()),1+rand(),x+rand()-.5,.85+rand()*.72,i%6===0?1:i%2*2);
    }
  }
  for(const b of BLOCKS){
    if(!['house','committee','warehouse','station'].includes(b.kind))continue;
    for(const x of [b.x0,b.x1])for(let i=0;i<5;i++){
      crown(x+.45*(rand()-.5),.035,b.z1+.3-rand()*1.25,.25+rand()*.48,i===1&&rand()<.52?1:0);
    }
  }
  for(let i=0;i<84;i++)crown(i*.74-31,.08,29.3+rand()*.66,.42+rand()*.7,i%8===0?1:0);
  for(let i=0;i<12;i++){
    const x=-27+((i+.5)/12)*54;
    for(let j=0;j<7;j++)crown(x+rand()-.5,.32+rand()*.4,27.7+rand()-.5,.29+rand()*.41,i%4===0?1:0);
  }
  const geo=new THREE.InstancedBufferGeometry();
  const locations=new THREE.InstancedBufferAttribute(new Float32Array(clusters.length*4),4).setUsage(THREE.DynamicDrawUsage);
  const tones=new THREE.InstancedBufferAttribute(new Float32Array(clusters.length),1).setUsage(THREE.DynamicDrawUsage);
  geo.setAttribute('cluster',locations);
  geo.setAttribute('tone',tones);
  geo.setAttribute('position',new THREE.Float32BufferAttribute(verts,3));
  geo.setAttribute('ink',new THREE.Float32BufferAttribute(inks,2));
  geo.setIndex(indices);
  const mat=new THREE.ShaderMaterial({
    uniforms:{clock:SharedUniforms.uTime,wind:SharedUniforms.uRain,
      oil:SharedUniforms.uOil,impasto:{value:oilTexture()},
      pigments:{value:palettes.flat().map(rgb=>new THREE.Color(rgb))}},
    side:THREE.DoubleSide,
    vertexShader:`
      varying vec3 tint, leaf;
      uniform float clock, wind;
      uniform vec3 pigments[18];
      attribute vec4 cluster;
      attribute vec2 ink;
      attribute float tone;
      void main(){
        vec3 pigment=pigments[int(tone*6.+ink.x)]*ink.y;
        vec3 p=position;
        float tilt=.56*sin(cluster.x*4.+cluster.z*6.);
        p.xz=mat2(cos(tilt),sin(tilt),-sin(tilt),cos(tilt))*p.xz;
        p=p*cluster.w+cluster.xyz;
        leaf=p;
        float wave=sin(p.z*2.1+p.x+clock*1.3)+.42*sin(clock*3.+p.z*4.3);
        p.x+=wind*wave*.018*min(p.y,3.);
        float bank=.58+.29*sin(p.x*.92+p.z*.71)+wave*.04*wind;
        float distanceFade=1.-.45*smoothstep(27.,33.,max(abs(p.x),abs(p.z)));
        tint=pigment*bank*distanceFade;
        gl_Position=projectionMatrix*modelViewMatrix*vec4(p,1.);
      }`,
    fragmentShader:`
      varying vec3 tint, leaf;
      uniform float oil;
      uniform sampler2D impasto;
      void main(){
        vec3 ink=tint;
        if(oil>1.5){
          // 叶片很小，风摆前固定一次投影。按叶片倾角和笔脊朝向取月光。
          vec4 dab=texture2D(impasto,(leaf.xz+vec2(.64,-.82)*leaf.y)*.14);
          vec3 N=normalize(cross(dFdx(leaf),dFdy(leaf)));
          N=normalize(N+.45*vec3(dab.r-.5,0.,dab.g-.5));
          float key=max(0.,dot(N,vec3(-.452,.847,-.282)));
          ink*=.44+key*.82+.54*dab.b;
          ink+=vec3(.014,.072,.085)*key*dab.a;
        }
        gl_FragColor=vec4(ink,1.);
      }`,
  });
  mat.userData.own=true;
  const mesh=new THREE.Mesh(geo,mat);
  mesh.name='maples';
  mesh.frustumCulled=false;
  let lastX=Infinity,lastZ=Infinity,lastRadius=0;
  function updateLOD(x:number,z:number,radius:number){
    if(Math.abs(lastRadius-radius)<.5&&Math.hypot(x-lastX,z-lastZ)<2)return;
    lastX=x;lastZ=z;lastRadius=radius;
    let count=0;
    for(const c of clusters){
      if((c.x-x)**2+(c.z-z)**2>(radius+3)**2)continue;
      locations.setXYZW(count,c.x,c.y,c.z,c.r);
      tones.setX(count++,c.palette);
    }
    geo.instanceCount=count;
    locations.needsUpdate=tones.needsUpdate=true;
  }
  updateLOD(0,0,24);
  return {mesh,updateLOD};
}
