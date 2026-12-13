import * as THREE from 'three';

/**
 * 一块可环绕的厚涂样本。按宽笔 → 断笔 → 小粒堆色，先留出高度，
 * 再把相邻高度差写入 RG，B 是颜料明度，A 是湿润的笔脊和颗粒。
 * 笔尖和求导都跨边界，缩小时由 mipmap 一起过滤。
 */
function brushTexture() {
  const size = 512, n = size * size;
  const height = new Float32Array(n), pixels = new Uint8Array(n * 4);
  const at = (x:number, y:number) => (x & (size-1)) + (y & (size-1)) * size;
  let seed = 711;
  const rand = () => ((seed = Math.imul(seed,1664525)+1013904223 >>> 0) / 4294967296);
  for (let i=0; i<n; i++) pixels[4*i+2] = 93;

  function dab(x:number, y:number, w:number, h:number, slope:number, bead:boolean) {
    const value=rand(), load=.55+rand()*.45;
    const tilt=rand()*.62-.31, bow=rand()-.5;
    for (let j=-h; j<=h; j++) {
      // 一绺刷毛共享长短与积色，圆粒则保留拱顶。
      const end=bead ? 1 : .75+rand()*.25;
      const ridge=bead ? 1 : .67+rand()*.33;
      for (let i=-w; i<=w; i++) {
        const u=i/w, v=j/h+bow*u*u;
        const d=bead ? u*u+v*v : u*u*u*u/(end*end)+v*v*(1.+tilt*u);
        if(d>=1) continue;
        const k=at(x+i,y+j+Math.round(i*slope));
        const lift=Math.sqrt(1-d)*load*ridge;
        height[k]=height[k]*.27+lift*(bead ? 1.36 : 1);
        pixels[4*k+2]=24+value*170+lift*59;
        pixels[4*k+3]=255*lift*(bead ? 1 : .75*Math.abs(v));
      }
    }
  }
  for (let i=0; i<3500; i++) {
    const x=rand()*size|0, y=rand()*size|0;
    const w=i<1100 ? 10+Math.floor(rand()*14) : 4+Math.floor(rand()*8);
    const h=i<1100 ? 4+Math.floor(rand()*5) : 2+Math.floor(rand()*3);
    const slope=.38*Math.sin(y*.049+x*.025)+rand()*.64-.32;
    dab(x,y,w,h,slope,false);
    if(i%3===0) dab(x+3,y+h,Math.ceil(w*.74),1,slope,false);
  }
  // 颜料结成小群，粒间留出暗隙。
  for (let i=0; i<1030; i++) {
    const x=rand()*size|0, y=rand()*size|0;
    for(let j=0;j<4;j++) {
      const r=1+Math.floor(rand()*2.33);
      dab(x+Math.round(rand()*17),y+Math.round(rand()*9),r+1,r,rand()-.5,true);
    }
  }
  const pack=(v:number)=>Math.round(128+Math.max(-1,Math.min(1,v))*127);
  for(let y=0;y<size;y++) for(let x=0;x<size;x++) {
    const i=at(x,y)*4;
    pixels[i]=pack(height[at(x-1,y)]-height[at(x+1,y)]);
    pixels[i+1]=pack(height[at(x,y-1)]-height[at(x,y+1)]);
  }
  const tex=new THREE.DataTexture(pixels,size,size);
  tex.name='impasto';
  tex.wrapS=tex.wrapT=THREE.RepeatWrapping;
  tex.generateMipmaps=true;
  tex.minFilter=THREE.LinearMipmapLinearFilter;
  tex.magFilter=THREE.LinearFilter;
  tex.needsUpdate=true;
  return tex;
}

let sample: THREE.DataTexture | undefined;
export function oilTexture() {
  return sample ??= brushTexture();
}

export function disposeBrush() {
  sample?.dispose();
  sample=undefined;
}

const surface = `
varying vec3 vOil;
uniform sampler2D uImpasto;
uniform float uOil;
void oilPaint(inout vec3 color, inout vec3 N, inout float rough, vec3 baseN, vec3 eyePosition, float scale, float strength) {
  if(uOil<.5)return;
  // 静态批次已烘到世界坐标。门轴、蒙皮和风摆在变形前取样，笔触跟着网格走。
  vec3 p=vOil*(.102*scale);
  vec2 slant=p.xz+vec2(.64,-.82)*p.y;
  if(uOil<1.5){
    color*=1.+.58*strength*(texture2D(uImpasto,slant).b-.5);
    return;
  }
  // 由绑定姿态的切平面给三向投影分权，不依赖 UV 岛、法线贴图或相机朝向。
  vec3 dx=dFdx(vOil), dy=dFdy(vOil);
  vec3 w=cross(dx,dy);
  w*=w;
  w/=max(dot(w,vec3(1.)),1e-18);
  vec4 a=texture2D(uImpasto,p.zy+vec2(.13,.69));
  vec4 b=texture2D(uImpasto,p.xz);
  vec4 c=texture2D(uImpasto,p.xy+vec2(.47,.23));
  vec2 ink=a.ba*w.x+b.ba*w.y+c.ba*w.z;
  a.rg=a.rg*2.-1.; b.rg=b.rg*2.-1.; c.rg=c.rg*2.-1.;
  vec3 slope=vec3(0.,a.g,a.r)*w.x+vec3(b.r,0.,b.g)*w.y+vec3(c.rg,0.)*w.z;
  if(uOil>2.5){
    // 交叉一层更宽的底色，打散重复的节奏。
    vec4 under=texture2D(uImpasto,mat2(.39,.28,-.28,.39)*slant);
    ink.x+=.45*(under.b-.5);
  } else strength*=.85;
  // 将堆色坡度沿当前三角形的两个切向量变换到视空间，再叠到材质原有法线上。
  vec3 tx=dFdx(eyePosition), ty=dFdy(eyePosition);
  vec3 rx=cross(ty,baseN), ry=cross(baseN,tx);
  float det=dot(tx,rx);
  vec3 relief=(rx*dot(dx,slope)+ry*dot(dy,slope))*sign(det)/max(abs(det),1e-10);
  float crest=smoothstep(.21,.73,ink.y);
  N=normalize(N+relief*(.59*strength));
  rough=mix(rough,max(.28,rough*.56),crest*strength);
  color*=1.+strength*((ink.x-.52)*vec3(1.03,.94,.82)+crest*.28);
  color+=vec3(.024,.068,.086)*crest*strength;
}
`;

/** 在原材质法线、水膜和涟漪之后，Three.js 计算灯光之前调用。 */
export function applyOil(shader: THREE.WebGLProgramParametersWithUniforms, level: THREE.IUniform<number>, scale=1) {
  shader.uniforms.uOil=level;
  shader.uniforms.uImpasto={value:oilTexture()};
  shader.vertexShader='varying vec3 vOil;\n'+shader.vertexShader.replace('#include <begin_vertex>', `#include <begin_vertex>
    vOil=position;
    #ifdef USE_INSTANCING
      vOil=(instanceMatrix*vec4(position,1.)).xyz;
    #endif`);
  shader.fragmentShader=surface+shader.fragmentShader.replace('#include <emissivemap_fragment>', `
    #ifdef STANDARD
      float paintGain=${shader.skinning ? '.52' : '1.'};
      #ifdef EEV_VGLOW
        paintGain*=1.-.77*clamp(vEevGlow,0.,1.);
      #endif
      #ifdef EEV_WATER
        paintGain*=.18;
      #endif
      oilPaint(diffuseColor.rgb,normal,roughnessFactor,nonPerturbedNormal,-vViewPosition,
               ${shader.skinning ? '1.45' : '1.'},paintGain);
    #else
      float matte=1.;
      oilPaint(diffuseColor.rgb,normal,matte,nonPerturbedNormal,-vViewPosition,${scale.toFixed(2)},.48);
    #endif
    #include <emissivemap_fragment>`);
}
