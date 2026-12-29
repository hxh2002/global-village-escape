import type { Kit, Paint } from './CharacterSkin';
import { antique, gold, ivory, loft, mix, surface, sweep, tone, type V } from './Sculpt';

const {sin,cos,PI}=Math;
const walnut=tone(0x552733,.65);
const saddle=tone(0x803e2d,.63);
const cordovan=tone(0x3a212b,.64);
const piping=tone(0xad6a3e,.53);
const brass=tone(0xd68a46,.41,.52);
const bottle=tone(0x1d575c,.44,.14);
const aqua=tone(0x389990,.43,.22,.08);
const ink=tone(0x172136,.72);
const paper=tone(0xffe4af,.82);

function leatherCase(k:Kit,p:Paint,w:number,h:number,d:number,top:number){
  // Curved gusset, rolled rim and recessed clasp. The whole object is
  // authored about the strap attachment, so it can swing independently.
  const bottom=top-h;
  loft(k,p,[[bottom,.001,.001],[bottom+.001,w-.026,d-.018],[bottom+.01,w-.009,d-.009],
    [bottom+.025,w,d],[top-.054,w,d],[top-.025,w-.009,d-.006],
    [top-.007,w-.02,d-.016],[top,w-.04,.016],[top,.001,.001]],.36,28);
  for(const z of [-d,d])for(const s of [-1,1]){
    k.line(cordovan,.004,[s*(w-.011),top-.021,z*.69],[s*(w-.007),top-.047,z*.81],
      [s*(w-.006),bottom+.03,z*.85],[s*(w-.022),bottom+.009,z*.82],[0,bottom+.007,z*.82]);
  }
}

export function satchel(k:Kit,lin:boolean){
  const w=lin?.132:.094,d=lin?.063:.049,h=lin?.208:.158;
  const dir=lin?-1:1;
  const coat=lin?saddle:walnut;
  leatherCase(k,coat,w,h,d,0);
  const shape=(u:number,v:number,lift=0):V=>{
    const x=2*u-1,t=1-v;
    return [dir*x*w*.966,-.014-(h*.56-.031*x*x)*t,
      dir*(d+.009-.039*(1-t)**4-.021*x**6+lift)];
  };
  k.shape(tone(mix(coat.color,0xf99458,.18),.63),surface(20,6,(u,v)=>({point:shape(u,v)})),true);
  k.shape(piping,surface(20,1,(u,v)=>({point:shape(u,.04+.024*v,.001)})));
  for(const side of [-1,1]){
    const x=side*w*.64;
    sweep(k,cordovan,[[x,.004,-dir*.027,.014],[x,-.005,dir*(d-.013),.017],[x,-.033,dir*(d+.008),.017],
      [x,-.103,dir*(d+.012),.017],[x,-h*.75,dir*d,.011],[x,-h*.81,dir*d,.0001]],.36);
    k.box(brass,.042,.033,.009,x,-h*.51,dir*(d+.017));
    k.box(cordovan,.031,.024,.01,x,-h*.51,dir*(d+.019));
    for(let i=0;i<3;i++)k.orb(gold,x,-.043-i*.012,dir*(d+.018),.0024,.0024,.0027);
    k.ring(brass,x,.002,0,.019,.004,.74,true);
    sweep(k,walnut,[[x,-.017,.002,.016],[x,.024,.006,.017],[x*.58,.048,-dir*.039,.02],
      [x*.23-.033*dir,.062,-dir*.096,.019]],.36,[0,0,1],true);
  }
  const z=dir*(d+.012);
  k.orb(antique,0,-h*.438,z,.031,.027,.006,0,true);
  k.ring(brass,0,-h*.438,z+.006*dir,.022,.003,.97);
  k.box(gold,.025,.004,.005,0,-h*.438,z+.009*dir,0,0,-.23);
  if(!lin){
    for(let i=0;i<4;i++){
      const x=.011*i;
      k.box(i%2?ivory:paper,.088,.074,.007,-.021+x,.002+i*.004,-.008*i,-.05*i,0,-.38+.12*i);
      k.box(ink,.049,.002,.008,-.021+x,.021+i*.004,-.008*i,-.05*i,0,-.38+.12*i);
    }
  }else{
    k.box(paper,.076,.03,.006,0,-h*.154,dir*(d+.006));
    for(let i=0;i<2;i++)k.box(ink,.051-i*.013,.003,.003,0,-h*.141-i*.007,dir*(d+.01));
  }
}

export function toolRoll(k:Kit){
  leatherCase(k,walnut,.097,.134,.053,0);
  for(let j=0;j<4;j++){
    const x=(j-1.5)*.037,z=-.048;
    loft(k,cordovan,[[-.114,.014,.014,z,x],[-.104,.021,.018,z,x],[-.035,.019,.018,z,x]],.85,10);
    loft(k,j%2?antique:ink,[[-.06,.01,.01,z,x],[.018+j*.012,.011,.011,z,x],[.04+j*.012,.008,.008,z,x]],1,10);
    if(j===2)k.ring(brass,x,.065,z,.021,.005,1,true);
    else k.orb(j%2?bottle:gold,x,.041+j*.012,z,.013,.013,.013);
  }
  k.box(saddle,.178,.023,.009,0,-.057,-.067);
  k.orb(brass,0,-.057,-.073,.018,.016,.005);
}

export function medicineBag(k:Kit){
  const w=.134,d=.073;
  leatherCase(k,cordovan,w,.173,d,-.04);
  for(const s of [-1,1]){
    const x=.078*s;
    k.line(walnut,.012,[x,-.062,0],[x*.97,-.017,0],[x*.76,.003,0],[0,.005,0]);
    k.ring(brass,x,-.046,0,.014,.004);
    for(const flip of [-1,1]){
      const z=flip*d;
      sweep(k,bottle,[[x,-.036,0,.018],[x,-.055,z*.87,.02],[x,-.092,z,.019],
        [x,-.18,z,.017],[x,-.201,z*.82,.017],[x,-.211,0,.016]],.33,[0,0,1],true);
      k.box(brass,.039,.019,.009,x,-.099,z*1.07);
      k.orb(gold,x,-.128,z*1.08,.006,.006,.004);
    }
  }
  for(const s of [-1,1]){
    k.orb(ink,0,-.133,s*d,.052,.051,.009,0,true);
    k.ring(brass,0,-.133,s*(d+.007),.048,.004,.98);
    for(let j=0;j<6;j++)k.box(j%2?aqua:ivory,.014,.081,.009,0,-.133,s*(d+.009),0,0,j*PI/3);
    k.line(gold,.003,[0,-.155,s*.088],[.011,-.141,s*.088],[-.009,-.121,s*.088],[0,-.114,s*.088]);
  }
}

// Enamel vanes open around a rear lamp during a roll call.
export function shutter(k:Kit,side:number){
  const point=(u:number,t:number,lift:number):V=>{
    const a=PI*u,r=.074+.026*sin(t*PI);
    return [r*cos(a)-side*.039*t,-.017-t*.347+.045*cos(a)*side,-(.043+.019*sin(a)+lift)];
  };
  loft(k,ink,[[-.369,.006,.006,0,-side*.039],[-.339,.063,.044,0,-side*.037],[-.219,.082,.054,0,-side*.029],
    [-.066,.093,.06,0,-side*.01],[.003,.074,.042],[.009,.002,.001]],.8,18);
  k.shape(bottle,surface(12,8,(u,v)=>({point:point(u,1-v,0)})),true);
  for(const t of [.06,.88,.96])k.shape(brass,surface(12,1,(u,v)=>({point:point(u,t-.018*v,.003)})));
  for(let j=0;j<3;j++){
    const u=.32+j*.18;
    k.shape(tone(0x6dd5c7,.4,.12,.67),surface(2,5,(s,v)=>({point:point(u+.035*s,.797-.53*v,.004)})),true);
  }
  k.orb(antique,0,-.038,-.064,.036,.036,.014);
  k.orb(gold,0,-.038,-.077,.014,.014,.004);
}
