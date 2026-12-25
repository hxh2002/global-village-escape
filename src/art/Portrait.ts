import type { Outfit } from './Characters';
import { type Kit, type Paint } from './CharacterSkin';
import { abs, cos, sin, smooth, gauss, tau, PI, surface, sweep, loft, spline, gold, antique, ivory, mix, tone } from './Sculpt';
import { coiffure } from './Coiffure';

const ink:Paint={...tone(0x231421),surface:'ink'};

export const eyeHeight=.218;

// The face is one continuous displaced surface from the chin to the crown.
// Eye rims, makeup and lips sample the same profile as the underlying skin.
export function portrait(head:Kit,eyes:Kit,o:Outfit){
  const lib=o.kind==='librarian', old=o.kind==='watchmaker', cap=o.kind==='telegraph',med=o.kind==='medic';
  const width=old?1.066:med?1.018:cap?1:.98, jaw=old?1.18:med?1.15:cap?1.045:1;
  const skin:Paint={color:o.skin,rough:.72,surface:'skin'};
  const shadow:Paint={...skin,color:mix(o.skin,0x912641,.46)};
  // Half width, front depth and centre at intervals of 25 mm.
  const rows=[
    [.002,.002,.088],[.048*jaw,.073,.042],[.078*jaw,.105,.016],
    [.098*jaw,.126,.004],[.117*(1+.52*(jaw-1)),.134,-.003],[.13,.136,0],[.137,.139,-.002],
    [.138,.14,-.004],[.139,.142,-.005],[.14,.143,-.006],[.14,.144,-.009],
    [.138,.14,-.011],[.13,.131,-.014],[.112,.112,-.014],[.088,.089,-.014],
    [.062,.064,-.013],[.006,.006,-.013]
  ];
  const profile=(y:number,k:number)=>spline(rows,Math.max(0,Math.min(1,(y-.044)/.4)),k)*(!k?width:1);
  const xEye=old?.061:med?.058:.056;
  const broad=old?1.3:med?1.23:1;
  const tip=med||old?.164:.17;
  function front(x:number,y:number){
    const t=abs(x),q=t/profile(y,0);
    const base=profile(y,2)+profile(y,1)*Math.sqrt(Math.max(0,1-powRound(q)));
    const bridge=.018*gauss(y-.199,.05)*gauss(x,.014*broad);
    const nose=(.021+(old?.009:med?.005:0))*gauss(y-tip,.014)*gauss(x,.018*broad)
      +.007*gauss(y-tip+.005,.008)*gauss(t-.016*broad,.008);
    const lips=.0043*gauss(y-.119,.016)*gauss(x,.034);
    return base + bridge+nose+lips+.008*gauss(y-.179,.024)*gauss(t-.08,.038)
      -.0024*gauss(y-eyeHeight,.021)*gauss(t-xEye,.036)
      +(med?.008:.003)*gauss(y-.256,.014)*gauss(t-.055,.041);
  }
  function powRound(q:number){return q*q*(.7+.3*q)}
  const skull=(sides:number,bands:number)=>surface(sides,bands,(u,v)=>{
    // More angular resolution around the nose, fewer samples at the nape.
    const a=tau*(u-.5)-.52*sin(tau*(u-.5));
    const y=.044+.4*v, x=sin(a)*profile(y,0),f=cos(a);
    const z=f>0?front(x,y):profile(y,2)+profile(y,1)*1.22*f;
    const lit=smooth(f,0,.55);
    const cheek=lit*gauss(abs(x)-.084,.039)*gauss(y-.18,.024);
    const ridge=lit*gauss(x,.012)*gauss(y-tip,.016);
    const blush=cheek+ridge*.72;
    const socket=lit*gauss(abs(x)-xEye,.048)*gauss(y-.237,.026);
    const shade=1-.26*socket-.13*gauss(y-.054,.029)-.14*(1-lit)
      -.16*smooth(y,.278,.37)*(old?.22:1);
    const beard=(med||old)?.44*(1-smooth(y,.092+.29*abs(x),.12+.29*abs(x))):0;
    return {point:[x,y+(.013*(1-lit)+.008*(1-f))*gauss(y-.093,.077),z],
      tint:[shade+.12*blush-beard,shade-.3*blush-.11*socket-beard*.61,shade-.15*blush+.025*socket-beard*.23]};
  },true);
  head.shape(skin,skull(88,68)).shape(skin,skull(20,14),'proxy');
  // A thin mouth crease and a rolled lower lip share the muzzle profile.
  const lip:Paint={...skin,color:mix(o.skin,0xb32e46,med||old?.32:.66)};
  const mouth=(t:number)=>.115+(cap?.006:old?.001:med?-.002:.003)*t*t+.0014*gauss(t,.14)+(cap?.002*t:0);
  for(const upper of [false,true]){
    head.shape(upper?lip:{...lip,color:mix(lip.color,o.skin,.43)},surface(24,4,(u,v)=>{
      const t=2*u-1,x=.031*t,k=upper?.0058+.002*gauss(abs(t)-.33,.18):.007;
      const y=mouth(t)+(upper?v:v-1)*k*(1-t*t);
      return {point:[x,y,front(x,y)+.0009+.0013*sin(v*PI)*(1-t*t)]};
    }));
  }
  sweep(head,{...ink,color:med?0x4a2229:0x7f3138},[-1,-.6,0,.6,1].map(t=>{
    const x=.032*t,y=mouth(t);
    return [x,y,front(x,y)+.0022,.0003+.0013*(1-abs(t))];
  }),.54,[0,0,1],true);
  head.orb({...ivory,surface:'ink'},-.005,.1104,front(-.005,.1104)+.0021,.0075,.00083,.0006);
  const gleam:Paint={...skin,color:mix(o.skin,0xffe6bd,med?.28:.55)};
  head.orb(gleam,-.002,tip+.002,front(-.002,tip+.002),.0035,.0028,.0016);
  if(old)for(let j=0;j<2;j++){
    sweep(head,{...shadow,color:mix(o.skin,shadow.color,.42)},[-1,-.48,0,.51,1].map(t=>{
      const x=.068*t,y=.308+.013*j+.0024*cos(t*4+j);
      return [x,y,front(x,y)+.00085,.0001+.0011*(1-abs(t))];
    }));
  }
  const iris:Paint={...tone(lib?0xc96927:cap?0x198a83:old?0x547770:0x8f4821),surface:'iris'};
  const brow:Paint={...ink,color:old?0x745448:cap?0x57252a:0x301d26};
  for(const s of [-1,1]){
    const ear=.134*width*s;
    head.orb(skin,ear,.182,-.002,.027,.044,.022,-s*.22,true)
      .orb(shadow,ear+s*.009,.184,.014,.013,.026,.008,-s*.21);
    sweep(head,skin,[[ear,.203,.018,.002],[ear+s*.015,.195,.023,.005],[ear+s*.004,.18,.024,.004],[ear+s*.009,.167,.019,.001]]);
    if(lib||cap){
      head.orb(gold,ear,.148,.018,.01,.011,.01)
        .ring(antique,ear,.132,.018,.007,.0016,1.34);
      const gem=tone(lib?0x42cebf:0xd8452a,.26,.27,.32);
      loft(head,gem,[[.095,.0002,.0002,.019,ear],[.113,.008,.008,.019,ear],[.123,.001,.001,.019,ear]],1,6,false);
    }
    const nx=.0125*broad*s;
    head.orb({...ink,color:mix(o.skin,0x58181e,.64)},nx,tip-.008,front(nx,tip-.008)+.00005,.0041,.0015,.00125,-s*.3);
    // Curved almond aperture. Iris UV is measured in the tangent plane so it
    // stays round even when the upper lid obscures part of the iris.
    const span=med?.035:old?.032:cap?.04:.039;
    const rad=med?.014:old?.013:cap?.0189:.0195;
    const xAt=(t:number)=>s*(xEye+span*t);
    const rise=med?.005:old?-.004:cap?.008:.004;
    const eyeY=(t:number,up:boolean)=>{
      const bulge=Math.max(.001,1-t*t);
      return rise*t+(up?(med?.013:old?.011:.02)*bulge**.79:-(med?.011:old?.009:.0145)*bulge**.91);
    };
    const eyeZ=(t:number,y:number)=>front(xAt(t),eyeHeight+y)+.002+.004*(1-t*t);
    eyes.shape(iris,surface(20,8,(u,v)=>{
      const t=u*2-1,x=xAt(t);
      const y=eyeY(t,false)*(1-v)+eyeY(t,true)*v;
      return {point:[x,y,eyeZ(t,y)+.002*sin(PI*v)],uv:[(x-s*(xEye-.0025))/rad,(y-.0012)/rad]};
    },false,s<0),true);
    const lash=(t:number,up:boolean,r:number):[number,number,number,number]=>{
      const y=eyeY(t,up);
      return [xAt(t),y,eyeZ(t,y)+.001,r];
    };
    sweep(eyes,ink,[lash(-1,true,.00035),lash(-.69,true,.0024),lash(-.08,true,.0037),
      lash(.5,true,.0041),lash(.9,true,.0036),lash(1,true,.003),[xAt(1.22),rise+.008,eyeZ(1,0)-.007,.0001]],.68,[0,0,1],true);
    sweep(eyes,brow,[lash(-.94,false,.00015),lash(-.42,false,.00068),lash(.4,false,.0011),
      lash(.83,false,.0018),lash(1,false,.0026)],.69);
    if(lib||cap){
      for(let i=0;i<2;i++)sweep(eyes,ink,[lash(.64+i*.14,true,.002),[xAt(1+i*.13),rise+.014-i*.002,eyeZ(1,0)-.001,.00018]]);
      for(let j=0;j<(lib?3:7);j++){
        const x=s*(.065+j*.005),y=.181+sin(j*1.76+s)*.006;
        head.orb({...ink,color:mix(o.skin,0x772827,.68)},x,y,front(x,y)+.0007,.0016,.0014,.001);
      }
    }
    const arch=[-.92,-.5,.03,.61,1.12];
    sweep(head,brow,arch.map((t,i)=>{
      const x=xAt(t),y=.259+.011*(1-t*t)+(med?.012:cap?.004:old?-.009:-.002)*t+(old?.006:0);
      return [x,y,front(x,y)+.002,[.001,.0047,.0046,.0034,.00012][i]*(old?2.15:med?1.64:1)];
    }),.66,[0,0,1],true);
    for(let j=0;j<(old?3:1);j++){
      const upper=j===0;
      sweep(head,shadow,[-.86,-.32,.2,.64,.98].map(t=>{
        const x=xAt(t),y=eyeHeight+eyeY(t,upper)+(upper?.0078:-.0055*j);
        return [x,y,front(x,y)+.001,.0002+.0009*(1-t*t)];
      }));
    }
    if(lib||old&&s>0){
      const r=old?.047:.048,z=.152;
      head.ring(old?antique:ink,s*xEye,.219,z,r,old?.006:.0029,.9,true)
        .ring(gold,s*xEye,.219,z+.0026,r,old?.0038:.00128,.9)
        .line(gold,.0024,[s*(xEye+r),.224,z],[s*.131,.229,.096],[s*.146,.216,-.013])
        .orb(gold,s*(xEye+r),.223,z,.0045,.0053,.0055);
      sweep(head,ivory,[[s*xEye-.043,.224,z+.005,.0002],[s*xEye-.034,.242,z+.005,.00125],[s*xEye-.02,.252,z+.005,.0001]]);
      if(old){
        head.ring(gold,s*xEye,.219,z+.004,r+.008,.0018,.9);
        head.line(antique,.002,[.101,.197,.161],[.138,.128,.14],[.135,.049,.081],[.101,.019,.07]);
      }
    }
  }
  if(lib)head.line(gold,.003,[-.011,.222,.152],[0,.229,.158],[.011,.222,.152]);
  coiffure(head,o);
}
