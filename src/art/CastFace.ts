import * as T from 'three';
import type { Outfit } from './Characters';
import type { Kit, Paint } from './CharacterSkin';
import { comb } from './Salon';
import { antique, gauss, gold, loft, mix, sweep, tone } from './Sculpt';
import cages from './face-cages.json';
import packed from './relief.json';

function unpack(data:string){
  const raw=atob(data);
  return Array.from({length:raw.length/2},(_,i)=>
    (raw.charCodeAt(i*2)|raw.charCodeAt(i*2+1)<<8)<<16>>16);
}

let relief:typeof cages|undefined;
function portraits(){
  return relief??={
    rim:packed.rim,faces:unpack(packed.faces),
    cast:packed.cast.map(({xyz,uv})=>({xyz:unpack(xyz),uv:unpack(uv)})),
  };
}

// The measured face ends at the jawline. Build a closed cranium from its
// actual boundary, so there is a continuous profile behind the ear. Every
// ring shares vertices with the previous one, including at the temples.
function sculpt(slot:number,close=false) {
  const model=close?portraits():cages;
  const {xyz,uv}=model.cast[slot];
  const positions=xyz.map(v=>v/10000), coords=uv.map(v=>v/10000);
  const loop=model.rim;
  const indices=model.faces.slice();
  const lids:number[]=[],pigment:number[]=[],gaze:number[]=[];
  const count=positions.length/3;
  const weight=(i:number)=>loop.includes(i)?.35:1;
  const w=slot===2?.15:.138;
  for(let i=0;i<count;i++) {
    const x=Math.abs(positions[i*3]),y=positions[i*3+1],z=positions[i*3+2];
    // Weight the eyelids and sockets into the blink bone. The cheek and
    // brow keep their own mass while the eyelid rings come together.
    const fold=gauss(x-.061,.048)*gauss(y-.218,close?.018:.025);
    lids.push(z>.072?Math.min(1,fold*1.7):0);
    gaze.push(z>.085?gauss(x-.06,.028)*gauss(y-.215,.016):0);
    pigment.push(weight(i));
  }
  let previous=loop;
  for(let j=1;j<=9;j++) {
    const t=j/10, current:number[]=[];
    const s=Math.sin(t*Math.PI), c=Math.cos(t*Math.PI*.5);
    for(const i of loop) {
      const x=positions[i*3],y=positions[i*3+1],z=positions[i*3+2];
      const chin=Math.max(0,(.20-y)/.16);
      current.push(positions.length/3);
      positions.push(
        x*c*(1+.041*s),
        .235+(y-.235)*c+.06*s+.034*chin*s,
        z*(1-t)**2-.177*Math.sin(t*Math.PI*.5)+.02*chin*s);
      coords.push(coords[2*i],coords[2*i+1]);
      lids.push(0);pigment.push(0);gaze.push(0);
    }
    for(let k=0;k<loop.length;k++){
      const n=(k+1)%loop.length;
      indices.push(previous[n],previous[k],current[k],current[k],current[n],previous[n]);
    }
    previous=current;
  }
  const apex=positions.length/3;
  positions.push(0,.235,-.177);coords.push(0,0);pigment.push(0);gaze.push(0);lids.push(0);
  for(let i=0;i<loop.length;i++)indices.push(previous[(i+1)%loop.length],previous[i],apex);
  const g=new T.BufferGeometry();
  g.setAttribute('position',new T.Float32BufferAttribute(positions,3));
  g.setAttribute('uv',new T.Float32BufferAttribute(coords,2));
  g.setAttribute('gaze',new T.Float32BufferAttribute(gaze,1));
  g.setAttribute('follow',new T.Float32BufferAttribute(lids,1));
  g.setAttribute('pigment',new T.Float32BufferAttribute(pigment,1));
  g.setIndex(indices);
  return {g,w};
}

export function castFace(k:Kit,blink:T.Bone,o:Outfit,slot:number,tailored=false) {
  const {g,w}=sculpt(slot);
  const skin:Paint={...tone(o.skin,.76),surface:'skin'};
  const lip:Paint={...skin,color:mix(o.skin,0x9c443a,.43)};
  const portrait={...skin,surface:'portrait' as const};
  if(tailored)k.shape(portrait,sculpt(slot,true).g,false,blink);
  k.shape(portrait,g,tailored?'proxy':true,blink);
  loft(k,skin,[[-.03,.074,.069,-.023],[.04,.062,.066,-.012],[.09,.063,.064,-.014],[.15,.078,.085,-.016]],.98,16);
  for(const side of [-1,1]){
    k.orb(skin,side*w,.187,.006,.026,.052,.035,.16*side,true);
    k.orb(lip,side*(w+.017),.191,.022,.009,.028,.017,.16*side);
    k.orb(skin,side*(w+.016),.18,.027,.01,.017,.014);
    if(tailored){
      const shade={...skin,color:mix(o.skin,0x722f27,.27)};
      sweep(k,shade,[[side*(w+.012),.158,.028,.002],[side*(w+.018),.177,.029,.006],
        [side*(w+.02),.201,.026,.006],[side*(w+.009),.219,.026,.005],
        [side*(w-.005),.204,.039,.002]],.67);
      if(slot<2)k.ring(gold,side*(w+.009),.138,.021,.008,.0015,1.19);
    }
    if(slot<2)k.orb(gold,side*(w+.004),.148,.021,.008,.011,.009);
  }
  comb(k,o,slot,tailored);
  if(slot===0){
    // Specular glints sit on the outer edge of the bridge.
    k.line(antique,.0035,[-.017,.218,.145],[0,.23,.154],[.017,.218,.145]);
    for(const s of [-1,1]){
      const y=.219,r=.047;
      const x=.063*s,z=tailored?.135:.143;
      k.ring(antique,x,y,z,r,.0037,.91,true)
        .ring(gold,x,y,z+.003,r,.0016,.91)
        .line(antique,.0037,[x+s*r,y+.008,z],[s*.139,.227,.076],[s*.142,.22,.005]);
      sweep(k,gold,[[x-.039,y+.018,z+.004,.0003],[x-.028,y+.033,z+.005,.0027],[x-.011,y+.04,z+.004,.0001]],.74);
      if(tailored){
        k.orb(gold,x+s*r,.221,z,.006,.005,.005);
        k.line(antique,.0023,[x-s*r,.219,z],[s*.015,.227,.148],[0,.228,.153]);
      }
    }
  }
}
