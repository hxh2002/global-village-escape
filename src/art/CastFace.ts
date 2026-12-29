import * as T from 'three';
import type { Outfit } from './Characters';
import type { Kit, Paint } from './CharacterSkin';
import { coiffure } from './Coiffure';
import { antique, gauss, gold, loft, mix, sweep, tone } from './Sculpt';
import cages from './face-cages.json';

// The measured face ends at the jawline. Build a closed cranium from its
// actual boundary, so there is a continuous profile behind the ear. Every
// ring shares vertices with the previous one, including at the temples.
function sculpt(slot:number) {
  const {xyz,uv}=cages.cast[slot];
  const positions=xyz.map(v=>v/10000), coords=uv.map(v=>v/10000);
  const loop=cages.rim;
  const indices=cages.faces.slice();
  const lids:number[]=[],pigment:number[]=[],gaze:number[]=[];
  const count=positions.length/3;
  const weight=(i:number)=>loop.includes(i)?.35:1;
  const w=slot===2?.15:.138;
  for(let i=0;i<count;i++) {
    const x=Math.abs(positions[i*3]),y=positions[i*3+1],z=positions[i*3+2];
    // Weight the eyelids and sockets into the blink bone. The cheek and
    // brow keep their own mass while the eyelid rings come together.
    const fold=gauss(x-.061,.048)*gauss(y-.218,.025);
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
  g.setAttribute('lid',new T.Float32BufferAttribute(lids,1));
  g.setAttribute('pigment',new T.Float32BufferAttribute(pigment,1));
  g.setIndex(indices);
  return {g,w};
}

export function castFace(k:Kit,blink:T.Bone,o:Outfit,slot:number) {
  const {g,w}=sculpt(slot);
  const skin:Paint={...tone(o.skin,.76),surface:'skin'};
  const lip:Paint={...skin,color:mix(o.skin,0x9c443a,.43)};
  k.shape({...skin,surface:'portrait'},g,true,blink);
  loft(k,skin,[[-.03,.074,.069,-.023],[.04,.062,.066,-.012],[.09,.063,.064,-.014],[.15,.078,.085,-.016]],.98,16);
  for(const side of [-1,1]){
    k.orb(skin,side*w,.187,.006,.026,.052,.035,.16*side,true);
    k.orb(lip,side*(w+.017),.191,.022,.009,.028,.017,.16*side);
    k.orb(skin,side*(w+.016),.18,.027,.01,.017,.014);
    if(slot<2)k.orb(gold,side*(w+.004),.148,.021,.008,.011,.009);
  }
  coiffure(k,o);
  if(slot===0){
    // Specular glints sit on the outer edge of the bridge.
    k.line(antique,.0035,[-.017,.218,.145],[0,.23,.154],[.017,.218,.145]);
    for(const s of [-1,1]){
      const y=.219,r=.047;
      const x=.063*s,z=.143;
      k.ring(antique,x,y,z,r,.0037,.91,true)
        .ring(gold,x,y,z+.003,r,.0016,.91)
        .line(antique,.0037,[x+s*r,y+.008,z],[s*.139,.227,.076],[s*.142,.22,.005]);
      sweep(k,gold,[[x-.039,y+.018,z+.004,.0003],[x-.028,y+.033,z+.005,.0027],[x-.011,y+.04,z+.004,.0001]],.74);
    }
  }
}
