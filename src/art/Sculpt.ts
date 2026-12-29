import * as T from 'three';
import type { Kit, Paint } from './CharacterSkin';

export type V=[number,number,number];
export type Section=[number,number,number,number?,number?]; // y, half width, half depth, z, x
type Knot=[number,number,number,number];
type Sample={point:V; tint?:V; uv?:[number,number]};
export const mix=(a:number,b:number,k:number)=>new T.Color(a).lerp(new T.Color(b),k).getHex();
export const tone=(color:number,rough=.78,metal=0,light=0):Paint=>({color,rough,metal,light});
export const {sin,cos,abs,pow,PI}=Math;
export const tau=PI*2;
export const gauss=(x:number,w:number)=>Math.exp(-x*x/(w*w));
export const power=(x:number,k:number)=>Math.sign(x)*pow(abs(x),k);
export const smooth=T.MathUtils.smoothstep;

// The first parameter goes round a section or across a panel. A closed seam
// shares its vertices, so the light also wraps around the back of the piece.
export function surface(columns:number,rows:number,sample:(u:number,v:number)=>Sample,
                        closed=false,reverse=false){
  const g=new T.BufferGeometry(),pos:number[]=[],tint:number[]=[],uv:number[]=[],idx:number[]=[];
  const n=closed?columns:columns+1;
  if(!closed)g.userData.panel={columns,rows,reverse};
  for(let j=0;j<=rows;j++)for(let i=0;i<n;i++){
    const p=sample(i/columns,j/rows);
    pos.push(...p.point);tint.push(...(p.tint??[1,1,1]));uv.push(...(p.uv??[0,0]));
    if(j===rows||i===columns)continue;
    const a=j*n+i,b=j*n+(i+1)%n;
    if(reverse)idx.push(a,a+n,b,b,a+n,b+n);
    else idx.push(a,b,a+n,b,b+n,a+n);
  }
  g.setAttribute('position',new T.Float32BufferAttribute(pos,3));
  g.setAttribute('color',new T.Float32BufferAttribute(tint,3));
  g.setAttribute('uv',new T.Float32BufferAttribute(uv,2));
  g.setIndex(idx);
  return g;
}

export function spline(points:number[][],v:number,k:number){
  const n=points.length-1,t=v*n,i=Math.min(n-1,Math.floor(t)),s=t-i;
  const a=points[Math.max(0,i-1)][k]??0,b=points[i][k]??0;
  const c=points[i+1][k]??0,d=points[Math.min(n,i+2)][k]??0;
  return b+.5*s*(c-a+s*(2*a-5*b+4*c-d+s*(3*(b-c)+d-a)));
}

// Cross sections may be offset from each other along both horizontal axes.
export function loft(kit:Kit,p:Paint,profile:Section[],exp=.94,steps=24,keep=true,
                     shape?:(pt:V,a:number,v:number)=>Sample) {
  const rows=profile as number[][];
  kit.shape(p,surface(steps,(profile.length-1)*2,(u,v)=>{
    const a=tau*u;
    const pt:V=[spline(rows,v,4)+Math.max(.00001,spline(rows,v,1))*power(sin(a),exp),spline(rows,v,0),
      spline(rows,v,3)+Math.max(.00001,spline(rows,v,2))*power(cos(a),exp)];
    return shape?shape(pt,a,v):{point:pt};
  },true),keep);
}

// Variable-width sweep with a rotation-minimising frame. A lock of hair
// has a broad painterly face, a crest, and a sharp tapered end. The same
// tool makes curved straps, piping, brows and folded lapels.
export function sweep(kit:Kit,p:Paint,knots:Knot[],ratio=.54,out:V=[0,0,1],
                      keep=false,sections=8,subdiv=3,brush=0){
  const path=new T.CatmullRomCurve3(knots.map(([x,y,z])=>new T.Vector3(x,y,z)),false,'catmullrom',.47);
  const rows=(knots.length-1)*subdiv;
  const center=new T.Vector3(),side=new T.Vector3(),normal=new T.Vector3(...out).normalize();
  const tangent=new T.Vector3(),q=new T.Vector3();
  let w=0,prev=-1;
  kit.shape(p,surface(sections,rows,(u,v)=>{
    if(prev!==v){
      prev=v;
      path.getPoint(v,center);path.getTangent(v,tangent);
      side.crossVectors(tangent,normal);
      if(side.lengthSq()<1e-7)side.crossVectors(tangent,abs(tangent.x)<.7?new T.Vector3(1,0,0):new T.Vector3(0,1,0));
      side.normalize();normal.crossVectors(side,tangent).normalize();
      w=Math.max(.000025,spline(knots,v,3));
    }
    const a=u*tau,f=cos(a);
    const band=1+brush*((.09*sin(5*a+v)+.06*sin(8*a-v))+.44*gauss(v-.33-.037*sin(a*4),.056))*Math.max(0,f);
    const k=(.73+.27*f)*band;
    q.copy(center).addScaledVector(side,w*sin(a)).addScaledVector(normal,w*ratio*f);
    return {point:[q.x,q.y,q.z],tint:[k,k,k],uv:[sin(a),v]};
  },true),keep);
}

export const gold=tone(0xf4bd67,.32,.56,.07);
export const antique=tone(0x965028,.45,.4);
export const dark=tone(0x221829,.73);
export const ivory=tone(0xffebc4,.65,0,.14);
