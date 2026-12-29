import type { Kit } from './CharacterSkin';
import type { Outfit } from './Characters';
import { type V, type Section, abs, cos, sin, PI, tau, gauss, power, mix, loft, sweep, surface, tone, gold, antique, dark, ivory } from './Sculpt';

const calf=tone(0x613332,.62), sole=tone(0x21192a), stitch=tone(0xf6c17d,.84);
const teal=tone(0x2ecaac,.34,.27,.3);
const cord=tone(0x462633,.69);
const piping=tone(0xd78c42,.47,.18);
const buckle=tone(0xffd590,.31,.5);
const dull=tone(0x8a5040,.58);
const seal=tone(0xb32824);
function paints(o:Outfit){
  return {coat:tone(o.top,.89),fold:tone(o.topDark,.91),edge:tone(o.accent,.79),
    tint:tone(mix(o.top,o.topDark,.49),.83)};
}

export function boots(k:Kit,o:Outfit,s:number){
  const leather=tone(mix(o.shoes,0x5c3440,.34),.53);
  const tall=o.kind==='telegraph'||o.kind==='librarian';
  const lim=tall?-.16:-.273;
  const accent=tone(mix(o.accent,0x522b36,.45));
  loft(k,sole,[[-.472,.001,.001,.03],[-.471,.073,.131,.031],[-.46,.081,.14,.035],[-.44,.08,.136,.035]],.62,20);
  loft(k,leather,[[-.444,.079,.136,.035],[-.415,.079,.135,.035],[-.395,.074,.117,.025],
    [-.371,.071,.089,.01],[-.338,.067,.073],[-.305,.071,.08],[lim-.017,.09,.094,-.006],
    [lim,.09,.095,-.006],[lim+.004,.063,.074,-.006]],.76);
  loft(k,calf,[[-.45,.082,.14,.036],[-.442,.082,.14,.036]],.64,20);
  loft(k,accent,[[lim-.037,.091,.098,-.006],[lim-.01,.096,.102,-.006],[lim,.094,.102,-.006]],.71);
  loft(k,piping,[[lim-.013,.097,.104,-.006],[lim-.006,.097,.104,-.006]],.72,16,false);
  loft(k,calf,[[-.34,.073,.08],[-.312,.075,.084]],.78,16);
  k.orb(gold,s*.067,-.325,.035,.014,.014,.013);
  for(let j=0;j<4;j++){
    const z=.139-j*.018,y=-.391+.011*j;
    k.line(stitch,.0036,[-.04,y,z-.005],[0,y+.01,z+.008],[.04,y+.011,z-.012]);
  }
  k.line(dull,.004,[-.067,-.417,.118],[0,-.397,.148],[.067,-.417,.118]);
  if(tall)for(const side of [-1,1]){
    k.line(calf,.004,[side*.05,-.317,.058],[side*.055,-.25,.071],[side*.059,lim-.031,.077]);
  }
}

export function hand(k:Kit,o:Outfit,s:number){
  const skin={...tone(o.skin),surface:'skin' as const};
  const bent=(o.kind==='librarian'&&s<0)||(o.kind==='medic'&&s>0);
  const nail={...skin,color:mix(o.skin,0xffdaba,.45)};
  loft(k,skin,[[-.37,.032,.016,.006],[-.354,.039,.02,.005],[-.332,.04,.025,.002],
    [-.306,.034,.023],[-.286,.029,.024],[-.25,.034,.031]],.85,16);
  k.orb(skin,0,-.378,.012,.036,.039,.017,0,'proxy');
  for(let i=0;i<4;i++){
    const len=[.063,.072,.069,.054][i],x=s*(i-1.5)*.018,y=-.351+i*.002;
    const bend=bent?.039:.013+i*.003;
    sweep(k,skin,[[x,y,0,.0098],[x,y-len*.32,.004,.01],
      [x,y-len*.66,bend*.59,.0086],[x*.91,y-len*(bent?.62:.91),bend,.0076],
      [x*.89,y-len*(bent?.57:1),bend+.004,.002]],1,[0,0,1],false,8,2);
    if(!bent)k.orb(nail,x*.93,y-.85*len,bend-.009,.0052,.0066,.002);
  }
  sweep(k,skin,[[-s*.019,-.31,0,.014],[-s*.037,-.335,.014,.015],[-s*.045,-.354,.034,.012],
    [-s*.043,-.368,.04,.009],[-s*.041,-.372,.041,.002]],1);
}

export function sleeve(arm:Kit,wrist:Kit,o:Outfit,side:number,style:number,articulated=false){
  const {edge,fold,tint}=paints(o);
  const old=o.kind==='watchmaker';
  const band=style===2?gold:o.kind==='medic'?edge:fold;
  if(o.kind==='medic')loft(arm,edge,[[-.137,.081,.086],[-.105,.085,.091],[-.04,.091,.099]],.76,20);
  for(const y of [-.047,-.12]){
    loft(arm,band,[[y-.009,.09,.099],[y-.004,.092,.102],[y+.004,.092,.102]],.78,20,false);
  }
  for(let i=0;i<3;i++){
    const h=-.174-i*.027;
    sweep(arm,tint,[[-side*.041,h,.055,.001],[side*.01,h-.011,.069,.008],[side*.058,h+.025,.048,.001]]);
  }
  const dy=old?-.211:-.25;
  if(!old)loft(wrist,tint,[[-.287,.027,.026],[-.286,.058,.062],[-.28,.063,.068],[-.229,.065,.069],[-.219,.055,.057]],.88,20);
  for(const y of [dy-.022,dy+.013])loft(wrist,piping,[[y,old?.055:.065,old?.058:.07],[y+.006,old?.055:.065,old?.058:.07]],.88,20,false);
  for(let j=0;j<3;j++)wrist.orb(j===1?gold:antique,side*(old?.055:.063),dy-.01,.028-j*.025,.006,.009,.007);
  // Enamel shield on both sleeves.
  const x=side*.091;
  arm.orb(fold,x,-.083,.014,.009,.041,.044,0,true);
  for(let i=0;i<3;i++)arm.box(gold,.009,.048-.01*i,.006,x+side*.009,-.083,-.003+.014*i,.3);
  if(!articulated)hand(wrist,o,side);
}

function pin(k:Kit,x:number,y:number,z:number,r:number){
  k.orb(antique,x,y,z,r,r,.012,0,true).ring(gold,x,y,z+.01,r,.0034)
    .orb(dark,x,y,z+.011,r*.87,r*.87,.006);
  for(let j=0;j<5;j++){
    const a=j*tau/5;
    k.orb(gold,x+sin(a)*r*.5,y+cos(a)*r*.5,z+.018,r*.16,r*.39,.002,-a);
  }
  k.orb(teal,x,y,z+.022,r*.22,r*.22,.005);
}

// Embroidered, sloping shoulder panels. Each band is generated from the same
// cut as the mantle, including the flutes and asymmetric hem.
function mantle(k:Kit,o:Outfit,style:number,story=false){
  const {coat,fold,edge,tint}=paints(o);
  const rain=style===1,ball=style===2;
  const point=(a:number,t:number,offset=0):V=>{
    const s=sin(a),c=cos(a),flute=cos(a*12+.45*t);
    const r=t*(1+.027*flute)+offset;
    const front=Math.max(0,c)**2;
    if(story&&o.kind==='librarian'&&!style){
      const drop=.082+.078*s*s+.034*(1-c)-.066*s*front;
      return [(.131+.296*r)*s,.638-.05*front-.024*t-(.128+drop)*t*t+.029*sin(PI*t)*s*s,
        (.115+.13*r)*power(c,.86)-.029*t];
    }
    return [(.117+(.263+(rain?.052:0))*r)*s,
      .649-.045*front-(.075+(rain?.138:.047)+.033*sin(3*a)+.103*(1-c)/2)*t*t-(.014+.031*front)*t+.035*sin(t*PI)*s*s,
      (.118-.016*front+(.104-.016*front+(rain?.055:0))*r)*power(c,.81)-.009*t];
  };
  for(const [paint,a,b,offset] of [[ball?fold:coat,0,.93,0],[tint,.925,.952,.003],[gold,.95,.966,.003],[fold,.964,1,0],[piping,.996,1.01,0]] as const){
    k.shape(paint,surface(72,!a?8:1,(u,v)=>{
      const angle=tau*u,t=b+(a-b)*v;
      const f=.9+.16*cos(12*angle+.45*t)+.06*sin(23*angle);
      return {point:point(angle,t,offset),tint:[f,f,f]};
    },true),true);
  }
  for(let i=0;i<12;i++){
    const a=i*PI/6;
    const pts=[.35,.63,.91].map(t=>point(a,t,.017));
    k.line(ball?gold:tint,.0028,...pts);
    if(rain||ball){
      const [x,y,z]=point(a,.91,.025);
      k.orb(i%3?edge:gold,x,y,z,.007,.011,.007);
    }
  }
}

// Both lengths meet at the secondary sway bone. The forked end is cut
// into the surface, so the outline works from the back as well.
export function pennant(k:Kit,o:Outfit,end:boolean){
  const {edge}=paints(o);
  const pt=(u:number,t:number):V=>{
    const f=u*2-1;
    return [(.079-.014*sin(PI*t))*f+.024*sin(PI*t),
      -.362*t+(end?.109*gauss(f,.38)*t**5:0),-.038+.012*sin(8*u+tau*t)+.01*f*f];
  };
  for(const rev of [false,true]){
    k.shape(edge,surface(20,10,(u,v)=>{
      const f=.92+.15*sin(u*14-v*tau);
      return {point:pt(u,1-v),tint:[f,f,f]};
    },false,rev),true);
  }
  for(const u of [.066,.897,.944])k.line(stitch,.0025,...Array.from({length:10},(_,i)=>pt(u,i/9)));
  if(end)for(const v of [.78,.81,.94])k.line(piping,.003,...Array.from({length:15},(_,i)=>pt(i/14,v)));
}

function skirt(k:Kit,o:Outfit,style:number){
  const {coat,tint,fold,edge}=paints(o);
  const apron=o.kind==='watchmaker',ball=style===2;
  const length=[apron?.31:o.kind==='medic'?.4:o.kind==='telegraph'?.26:.235,.349,.455,.375][style];
  const pt=(a:number,t:number):V=>{
    const c=cos(a),s=sin(a),flute=sin(14*a+.46*t);
    const flare=(ball?.104:.058)*t+.018*sin(PI*t)+.009*flute*t;
    const vent=gauss(s,.33)*Math.max(0,c);
    return [(.185+flare+.025*sin(Math.min(1,t*1.56)*PI*.82))*power(s,.71),
      .012-length*t+(.073*vent-.039*(1-c)+.022*s+(ball?.018*flute:0))*t**3,
      (.122+flare*.94+.015*sin(t*PI))*power(c,.66)];
  };
  for(const [mat,bottom,top] of [[fold,1,.96],[ball?gold:piping,.96,.945],[tint,.945,.885],[ball?gold:tint,.885,.876],[apron?style?tint:edge:coat,.876,0]] as const){
    k.shape(mat,surface(84,top?1:10,(u,v)=>{
      const a=u*tau,t=bottom+(top-bottom)*v;
      const shade=.88+(.14*sin(14*a+.46*t)-.09*cos(28*a))*t;
      return {point:pt(a,t),tint:[shade,shade,shade]};
    },true),true);
  }
  for(let i=0;i<(ball?14:7);i++){
    const a=tau*i/(ball?14:7);
    k.line(ball?gold:fold,.0036,...[0,.21,.47,.62,.78,.945].map(t=>pt(a,t)));
    if(ball){
      // Three-point embroidered leaf motif.
      const [x,y,z]=pt(a,.833);
      for(let j=-1;j<=1;j++){
        const [dx,dy,dz]=pt(a+.074*j,.76+.037*abs(j));
        sweep(k,gold,[[x,y,z,.001],[.5*(x+dx),.5*(y+dy),.5*(z+dz),.007],[dx,dy,dz,.0001]],.84,[sin(a),0,cos(a)],false,5,2);
      }
    }
  }
}

export function collar(k:Kit,o:Outfit,style:number){
  const {fold,edge}=paints(o);
  const lib=o.kind==='librarian',snow=style===3;
  const cloth=lib?edge:fold;
  const shade=tone(mix(cloth.color,0x321533,.39));
  if(snow){
    loft(k,ivory,[[.509,.232,.161],[.541,.263,.191],[.596,.249,.175],[.639,.163,.139],[.643,.101,.095]],.94,52,true,
      ([x,y,z],a,v)=>({point:[x,y+.014*cos(17*a+2*v)-.056*cos(a),z]}));
    for(let j=0;j<32;j++){
      const a=tau*j/32,c=cos(a),s=sin(a),h=.56-.062*c+.016*sin(4*a);
      sweep(k,j%3?ivory:stitch,[[.192*s,h+.063,.14*c,.019],[.244*s,h,.185*c,.041],
        [.27*sin(a-.053),h-.081-.017*sin(7*a),.204*cos(a-.053),.001]],.49,[s,0,c],false,6,3,.45);
    }
  }
  if(!lib&&!style)return;
  loft(k,shade,[[.55,.14,.135],[.604,.146,.123],[.631,.121,.108],[.617,.062,.061]],.89,28);
  for(let i=0;i<2;i++){
    const base:Section[]=[[.492,.121,.117],[.507,.164,.162],[.545,.183,.167],[.565,.164,.151],[.587,.125,.12],[.59,.083,.082]];
    loft(k,i?cloth:shade,base,.97,48,true,([x,y,z],a,v)=>{
      const tilt=.034*sin(a)*(i?-1:1)-.033*cos(a);
      const wave=.012*sin(a*3+v*3.4)+.004*sin(a*8-v*2);
      const f=.87+.16*sin(a*3+v*4);
      return {point:[x*1.13,y+.068*i+tilt+wave+.003,z*1.13+.012],tint:[f,f,f]};
    });
  }
  for(let i=0;i<3;i++){
    sweep(k,i===1?shade:tone(mix(cloth.color,0xffcc91,.23)),[
      [-.188,.601,.072,.001],[-.129,.552+i*.019,.163,.007],[-.01,.524+i*.019,.203,.005],
      [.048,.531+i*.018,.194,.003],[.089,.554+i*.013,.144,.0001]],.48);
  }
  if(lib){
    for(let j=0;j<4;j++){
      const z=.161+.009*j;
      sweep(k,shade,[[-.122,.529,z,.001],[-.065,.5,z+.023,.008],[.023,.501,z+.023,.003],[.081,.54,.165,.001]],.51);
    }
    sweep(k,cloth,[[-.158,.583,.136,.043],[-.144,.524,.206,.06],[-.152,.426,.204,.041],
      [-.119,.368,.182,.034],[-.102,.324,.192,.003]],.34,[0,0,1],true);
    pin(k,-.14,.544,.221,.038);
  }
}

function faceWatch(k:Kit,x:number,y:number,z:number){
  k.orb(antique,x,y,z,.063,.065,.019,0,true)
   .ring(buckle,x,y,z+.013,.056,.007).orb(ivory,x,y,z+.013,.053,.053,.012,0,true);
  for(let i=0;i<12;i++){
    const a=tau*i/12;
    k.box(dark,.003,i%3?.006:.011,.004,x+.043*sin(a),y+.043*cos(a),z+.023,0,0,-a);
  }
  k.line(dark,.003,[x-.023,y+.011,z+.027],[x,y,z+.028],[x+.009,y+.037,z+.027]);
  k.orb(seal,x,y,z+.029,.006,.006,.004);
  k.ring(gold,x,y+.074,z,.013,.004);
}

export function tailor(tk:Kit,hk:Kit,hem:Kit,o:Outfit,style:number,split=false){
  if(!split)skirt(hem,o,style);
  if(split&&o.kind==='watchmaker'){
    loft(hk,cord,[[.047,.235,.163],[.061,.243,.17],[.109,.24,.171],[.135,.223,.16]],.85);
    hk.box(buckle,.079,.063,.021,0,.083,.182).box(calf,.061,.042,.024,0,.083,.188);
  }
  loft(hk,cord,[[.048,.19,.123],[.056,.196,.133],[.112,.19,.125],[.12,.164,.111]],.78);
  for(const y of [.057,.103])loft(hk,dull,[[y,.195,.133],[y+.005,.195,.133]],.8,24,false);
  hk.box(buckle,.093,.056,.025,0,.083,.138).box(calf,.071,.036,.025,0,.083,.143)
    .orb(gold,0,.083,.162,.014,.014,.007);
  for(const s of [-1,1]){
    hk.box(calf,.026,.073,.023,s*.128,.08,.111,0,s*.59);
    hk.orb(gold,s*.131,.094,.124,.007,.007,.008);
  }
  upperCoat(tk,o,style,split);
}

export function upperCoat(tk:Kit,o:Outfit,style:number,story=false){
  const {coat,tint,fold,edge}=paints(o);
  const lib=o.kind==='librarian',cap=o.kind==='telegraph',med=o.kind==='medic',old=o.kind==='watchmaker';
    tk.cutCloth(coat,[[.024,.168,.102],[.089,.174,.108],[.14,.167,.105],[.233,.158,.106],
      [.3,.183,.116],[.404,.208,.135],[.477,.213,.139],[.53,.223,.121],
      [.563,.204,.109],[.59,.162,.095],[.609,.081,.079]],.015);

    tk.cutCloth({...tone(o.skin),surface:'skin'},[[.544,.104,.09],[.603,.074,.069],[.648,.061,.059,-.006],[.714,.068,.077,-.012],[.742,.077,.084,-.015]]);

  if(!lib){
    loft(tk,fold,[[.54,.134,.105],[.589,.129,.112],[.633,.103,.096],[.638,.072,.069]],.96,28,true,
      ([x,y,z],a)=>({point:[x,y-.035*cos(a),z]}));
    loft(tk,piping,[[.62,.112,.103],[.626,.108,.103]],.95,28,false,
      ([x,y,z],a)=>({point:[x,y-.035*cos(a),z]}));
    if(cap||old){
      const bow=cap?gold:cord;
      for(const s of [-1,1])sweep(tk,bow,[[0,.559,.122,.011],[s*.027,.563,.122,.018],[s*.052,.572,.112,.029],[s*.058,.575,.111,.001]],.54);
      tk.orb(cap?teal:antique,0,.559,.133,.017,.018,.013);
    }
  }
  for(const s of [-1,1]){
    tk.line(fold,.004,[s*.116,.088,.084],[s*.11,.242,.088],[s*.152,.425,.103],[s*.146,.529,.103]);
    tk.line(tint,.005,[s*.102,.07,-.087],[s*.103,.229,-.085],[s*.145,.468,-.106],[s*.118,.575,-.081]);
    if(!lib){
      sweep(tk,old?calf:fold,[[s*.081,.594,.038,.02],[s*.114,.549,.108,.045],
        [s*.078,.485,.142,.034],[s*.059,.441,.15,.038],[s*.014,.309,.139,.003]],.28,[0,0,1],true);
      tk.line(old?stitch:piping,.0035,[s*.103,.55,.126],[s*.078,.475,.159],[s*.059,.439,.163],[s*.015,.326,.15]);
    }
  }
  if(!old){
    for(const x of cap?[-.06,.06]:[.013])for(let i=0;i<4;i++){
      const y=.16+i*.076,z=.114+.01*i;
      tk.orb(antique,x,y,z,.015,.015,.011).orb(buckle,x,y+.002,z+.009,.01,.01,.006);
    }
  }
  if(lib||cap){
    const s=lib?1:-1;
    sweep(tk,calf,[[s*.154,.548,.078,.026],[s*.107,.47,.143,.028],[s*.015,.344,.154,.027],
      [-s*.096,.197,.116,.027],[-s*.18,.078,.052,.025]],.29,[0,0,1],true);
    tk.line(stitch,.0022,[s*.145,.537,.096],[s*.129,.464,.144],[s*.033,.328,.159],
      [-s*.076,.188,.12],[-s*.165,.072,.065]);
    sweep(tk,calf,[[s*.154,.548,-.078,.026],[s*.107,.47,-.143,.028],[s*.015,.344,-.137,.027],
      [-s*.096,.197,-.106,.027],[-s*.18,.078,-.052,.025]],.29,[0,0,-1],true);
    tk.box(buckle,.068,.045,.021,s*.047,.381,.161,0,0,-s*.65)
      .box(calf,.049,.025,.018,s*.047,.381,.166,0,0,-s*.65);
  }
  if(cap&&!style){
    for(const s of [-1,1]){
      tk.orb(fold,s*.219,.567,0,.111,.04,.117,-s*.15,true);
      tk.orb(gold,s*.213,.586,0,.105,.028,.109,-s*.15,true);
      for(let j=0;j<7;j++){
        const a=j*.49;
        tk.line(gold,.006,[s*(.22+.11*sin(a)),.565,.115*cos(a)],[s*(.234+.11*sin(a)),.503,.113*cos(a)]);
      }
    }
    pin(tk,.129,.468,.139,.034);
    for(const y of [.36,.38])tk.line(gold,.0035,[.128,.462,.15],[.121,y,.158],[.055,y+.011,.16],[.029,.437,.166]);
  }
  if(old){
    loft(tk,style?tint:edge,[[.073,.182,.116],[.21,.188,.13],[.345,.211,.15],[.427,.22,.151]],.86,32,true,
      ([x,y,z],a,v)=>({point:[x,y-.109*v**2*sin(a)**2,z]}));
    tk.line(stitch,.003,[-.179,.355,.1],[-.108,.399,.14],[0,.418,.154],[.108,.399,.14],[.179,.355,.1]);
    faceWatch(tk,-.052,.35,.16);
    for(let i=0;i<14;i++){
      const t=i/13;
      tk.ring(gold,-.036+t*.182,.414-.085*sin(PI*t)-.024*t,.165-t**3*.048,.008,.0024,i%2?.61:1);
    }
  }
  if(med){
    tk.box(coat,.085,.095,.017,.128,.366,.112,0,.38)
      .box(tint,.092,.019,.024,.128,.407,.119,0,.38);
    for(const s of [-1,1]){
      tk.line(cord,.009,[s*.092,.586,.031],[s*.151,.507,.126],[s*.121,.379,.163],[s*.055,.319,.163],[0,.297,.157]);
    }
    tk.ring(buckle,0,.28,.166,.038,.007).orb(dark,0,.28,.168,.038,.038,.013)
      .orb(teal,0,.281,.182,.028,.028,.005,0,true);
    pin(tk,.117,.426,.166,.029);
  }
  if((lib&&style===0)||style===1||style===2)mantle(tk,o,style,story);
  collar(tk,o,style);
  if(!lib&&style)pin(tk,-.093,.513,.21,.035);
}
