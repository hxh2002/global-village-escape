import * as T from 'three';
import { mergeGeometries } from 'three/examples/jsm/utils/BufferGeometryUtils.js';
import { brushTexture } from '../art/Brush';

type Parent=T.Object3D;
type Paint=number|T.Material;
export function group(parent:Parent,x=0,y=0,z=0){
  const g=new T.Group();parent.add(g);g.position.set(x,y,z);return g;
}
export function rng(seed:number){return ()=>((seed=Math.imul(seed,1664525)+1013904223>>>0)/4294967296)}
export const brass=0xc18b49, ink=0x162035, cherry=0x9c3521;
export function flat(color:number){return new T.MeshBasicMaterial({color})}
function piece(parent:Parent,geo:T.BufferGeometry,paint:Paint,x:number,y:number,z:number){
  const m=new T.Mesh(geo,typeof paint==='number'?new T.MeshLambertMaterial({color:paint}):paint);
  m.position.set(x,y,z);parent.add(m);
  m.castShadow=m.receiveShadow=m.material instanceof T.MeshLambertMaterial;
  return m;
}
export function box(p:Parent,c:Paint,w:number,h:number,d:number,x=0,y=0,z=0,rx=0,ry=0,rz=0){
  const b=piece(p,new T.BoxGeometry(w,h,d),c,x,y,z);b.rotation.set(rx,ry,rz);return b;
}
export function orb(p:Parent,c:Paint,rx:number,ry:number,rz:number,x:number,y:number,z:number){
  return piece(p,new T.SphereGeometry(1,16,12).scale(rx,ry,rz),c,x,y,z);
}
export function cyl(p:Parent,c:Paint,r:number,h:number,x:number,y:number,z:number,base=r){
  return piece(p,new T.CylinderGeometry(r,base,h,24),c,x,y,z);
}
export function hoop(p:Parent,c:Paint,r:number,tube:number,x:number,y:number,z:number){
  return piece(p,new T.TorusGeometry(r,tube,6,36),c,x,y,z);
}
export function stroke(p:Parent,c:Paint,r:number,points:[number,number,number][]){
  const curve=new T.CatmullRomCurve3(points.map(v=>new T.Vector3(...v)));
  return piece(p,new T.TubeGeometry(curve,points.length*3,r,6),c,0,0,0);
}
export function canvas(w:number,h:number,paint:(ctx:CanvasRenderingContext2D)=>void){
  const el=document.createElement('canvas');el.width=w;el.height=h;
  paint(el.getContext('2d')!);
  const map=new T.CanvasTexture(el);map.colorSpace=T.SRGBColorSpace;map.anisotropy=4;return map;
}
export function plane(p:Parent,c:Paint,w:number,h:number,x:number,y:number,z:number){
  const m=piece(p,new T.PlaneGeometry(w,h),c,x,y,z);m.rotation.x=-Math.PI/2;return m;
}
export function glow(root:Parent,x:number,y:number,z:number,r:number,color:number,opacity:number){
  const map=canvas(96,96,g=>{
    const grad=g.createRadialGradient(48,48,0,48,48,48);
    grad.addColorStop(0,'#fff');grad.addColorStop(.23,'#ffffff5a');grad.addColorStop(1,'#ffffff00');
    g.fillStyle=grad;g.fillRect(0,0,96,96);
  });
  const sprite=new T.Sprite(new T.SpriteMaterial({map,color,transparent:true,depthWrite:false,opacity,blending:T.AdditiveBlending}));
  sprite.scale.setScalar(r);root.add(sprite);sprite.position.set(x,y,z);return sprite;
}

// One indexed coloured mesh per rigid pivot. Text, glass and moving pieces
// keep separate materials. Brush samples remain attached to the local surface.
export function bind(root:Parent){
  const brush=brushTexture();
  const cloth=new T.MeshLambertMaterial({vertexColors:true});
  cloth.onBeforeCompile=s=>{
    s.uniforms.uStroke={value:brush};
    s.vertexShader='varying vec3 vBrush;\n'+s.vertexShader.replace('#include <begin_vertex>',
      '#include <begin_vertex>\nvBrush=position;');
    s.fragmentShader='uniform sampler2D uStroke; varying vec3 vBrush;\n'+s.fragmentShader.replace('#include <color_fragment>',
      `#include <color_fragment>
       vec2 uvCut=vec2(vBrush.x+vBrush.y*.36,vBrush.y*.89+vBrush.z)*vec2(2.5,5.6);
       vec3 strokes=texture2D(uStroke,uvCut).rgb;
       diffuseColor.rgb*=.935+.135*strokes.r+.04*strokes.b;`);
  };
  function join(o:Parent){
    const parts:T.BufferGeometry[]=[];
    for(const m of [...o.children]){
      if(m instanceof T.Group){join(m);continue}
      if(!(m instanceof T.Mesh)||!(m.material instanceof T.MeshLambertMaterial)||m.material.map||m.material.transparent||m.material.vertexColors)continue;
      m.updateMatrix();
      const geo=m.geometry as T.BufferGeometry;
      geo.applyMatrix4(m.matrix);
      const n=geo.attributes.position.count;
      const colors=new Float32Array(n*3);
      for(let i=0;i<n;i++)m.material.color.toArray(colors,i*3);
      geo.setAttribute('color',new T.BufferAttribute(colors,3));
      parts.push(geo);o.remove(m);m.material.dispose();
    }
    if(parts.length){
      const geo=mergeGeometries(parts);
      parts.forEach(g=>g.dispose());
      piece(o,geo,cloth,0,0,0);
    }
  }
  join(root);
  return ()=>{brush.dispose();cloth.dispose()};
}

export function disposeSet(root:Parent){
  const materials=new Set<T.Material>();
  root.traverse(o=>{
    if(o instanceof T.Mesh||o instanceof T.Points||o instanceof T.LineSegments)o.geometry.dispose();
    if('material' in o)materials.add(o.material as T.Material);
    if(o instanceof T.DirectionalLight)o.shadow.dispose();
  });
  for(const m of materials){
    if('map' in m && m.map instanceof T.Texture)m.map.dispose();
    m.dispose();
  }
}

export function grain(g:CanvasRenderingContext2D,w:number,h:number,seed=37){
  const next=rng(seed);
  for(let i=0;i<w*h/21;i++){
    g.fillStyle=next()<.5?'#64240c13':'#fff8d722';
    g.fillRect(next()*w,next()*h,1+next()*6,1+next()*2);
  }
}
export function card(p:Parent,title:string,date:string,lines:string[],tone='#833a27',paper='#fff0c6',finish?:(g:CanvasRenderingContext2D)=>void){
  const map=canvas(512,624,g=>{
    g.fillStyle=paper;g.fillRect(0,0,512,624);
    g.strokeStyle=tone;g.lineWidth=3;g.strokeRect(18,18,476,587);
    g.textAlign='center';g.fillStyle=tone;
    g.font='bold 26px Georgia';g.fillText('G V   ·   0 7      /      8 7',256,65);
    g.font='bold 62px "Songti SC",serif';g.fillText(title,256,153,440);
    g.fillStyle=tone+'21';g.fillRect(20,202,472,126);
    g.font='bold 79px "Songti SC",serif';g.fillStyle=tone;g.fillText(date,256,290,444);
    for(let i=0;i<=3;i++)g.fillRect(18,328+i*88,476,2);
    g.fillStyle='#3b302a';g.font='bold 40px "Songti SC",serif';
    lines.forEach((s,i)=>g.fillText(s,256,388+i*88,446));
    finish?.(g);
    grain(g,512,624);
  });
  const o=group(p);
  box(o,0xb78755,.181,.002,.221,0,.001,0);
  const m=plane(o,new T.MeshLambertMaterial({map}),.18,.22,0,.00212,0);
  m.castShadow=false;return o;
}
