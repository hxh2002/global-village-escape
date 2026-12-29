/** Cast signs share the building mesh. No fallback font, canvas or camera-facing text. */
import * as T from 'three';
import strokes from '../art/signs.json';
import { MP, glow } from '../art/Mat';
import { box } from './StationCraft';

const shapes=new Map<string,T.Shape[]>();

function glyph(letter:string) {
  const saved=shapes.get(letter);
  if(saved)return saved;
  const loops=strokes[letter as keyof typeof strokes];
  if(!loops)throw new Error('字模中缺少「'+letter+'」，请更新 tools/atelier/type-metal.py');
  const p=new T.ShapePath();
  for(const loop of loops){
    p.moveTo(loop[0]/100-.5,loop[1]/100-.35);
    for(let i=2;i<loop.length;i+=2)p.lineTo(loop[i]/100-.5,loop[i+1]/100-.35);
    p.currentPath!.closePath();
  }
  const outline=p.toShapes(false);
  shapes.set(letter,outline);
  return outline;
}

/** Local XY with +Z facing the customer. Font outlines can be laid on any plane. */
export function lettering(parent:T.Object3D,text:string,size:number,x:number,y:number,z:number,
                          material:T.Material=glow(0xffe69c,.85),vertical=false) {
  const group=new T.Group();
  group.position.set(x,y,z);
  parent.add(group);
  Array.from(text).forEach((c,i)=>{
    const mesh=new T.Mesh(new T.ShapeGeometry(glyph(c)),material);
    const u=(i+.5-text.length*.5)*size*1.08;
    mesh.position.set(vertical?0:u,vertical?-u:0,0);
    mesh.scale.setScalar(size);
    mesh.userData.keep=true;
    group.add(mesh);
  });
  return group;
}

export function plaque(parent:T.Object3D,text:string,size:number,x:number,y:number,z:number,
                       enamel=0x164655,vertical=false){
  const sign=new T.Group();parent.add(sign);
  sign.position.set(x,y,z);
  const long=(text.length*1.08+.5)*size, short=size*1.42;
  const w=vertical?short:long,h=vertical?long:short;
  const trim=MP.color(0xc39243,.42,.44);
  box(sign,w,h,.124,MP.woodDark(),0,0,0);
  box(sign,w-.052,h-.052,.038,trim,0,0,.066);
  box(sign,w-.097,h-.097,.019,MP.color(enamel,.42,.16),0,0,.088);
  lettering(sign,text,size,0,0,.106,glow(0xffe6a4,.92),vertical);
  for(const i of [-1,1])for(const j of [-1,1])
    box(sign,.048,.048,.04,trim,i*(w*.5-.091),j*(h*.5-.091),.105).rotation.z=Math.PI/4;
  return sign;
}
