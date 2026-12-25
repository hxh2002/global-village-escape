import type { Outfit } from './Characters';
import type { Kit, Paint } from './CharacterSkin';
import { surface, sweep, loft, sin, cos, PI, tau, mix, tone, gold, antique, dark, ivory, type V } from './Sculpt';

type Curve=[number,number,number,number][];
const hair=(color:number):Paint=>({color,rough:.78,surface:'hair'});

// Each group has a dark root, tapered locks and fine, asymmetrical flyaways.
// Detail sweeps disappear with distance, leaving the shaped outer silhouette.
export function coiffure(h:Kit,o:Outfit){
  const old=o.kind==='watchmaker',med=o.kind==='medic',cap=o.kind==='telegraph';
  const lib=o.kind==='librarian',base=o.hair;
  const palette=old?[0xe3d4ba,0xb3a9a2,0xfce0ba,0x776a71]:
    med?[0x1a1927,0x2e283d,0x3e3245,0x191522]:
    cap?[0x7d2921,0xbc4923,0x923023,0xdb6935]:[0x231b30,0x442635,0x382335,0x6a3b39];
  const lock=(n:number,pts:Curve,out:V=[0,0,1],ratio=.55,keep=false)=>{
    if(cap)pts=pts.map(([x,y,z,r])=>{
      const f=1-.137*Math.min(1,Math.max(0,(y-.295)/.05));
      return [x*f,y,z*f,r*f];
    });
    const color=palette[n%4];
    sweep(h,hair(color),pts,ratio,out,keep,10,4,1);
    if(!keep||n%3===0)return;
    sweep(h,hair(mix(color,old?0xffefc4:med?0x8497bc:0xf59d61,old?.46:cap?.31:.16)),
      pts.map(([x,y,z,w],i)=>[x+out[0]*w*ratio,y+out[1]*w*ratio,z+out[2]*w*ratio,
        i===0||i===pts.length-1?.0002:.0017]),.56,out,false,5);
  };
  // A complete swept cap, including nape and temple hair. No horizontal hairline.
  h.shape(hair(mix(base,0x130f20,.32)),surface(40,13,(u,v)=>{
    const a=u*tau,c=cos(a),s=sin(a);
    const root=old?1.62-.85*c:1.87-.65*c+.09*sin(3*a);
    const p=(1-v)*root+.0001,r=sin(p);
    return {point:[(old?.157:.153)*s*r,.272+.19*cos(p),-.02+(.181-.01*c)*c*r]};
  },true),true);

  for(const s of [-1,1]){
    for(let j=0;j<7;j++){
      const q=j/6;
      lock(j+(s===1?1:0),[
        [s*(.031+.04*q),.444-.106*q,.007+.093*q,.017],
        [s*(.106+.023*q),.414-.133*q,.012+.066*q,.032],
        [s*(.146+.005*q),.347-.145*q,-.009-.043*q,.039-.013*q],
        [s*.11,.283-.126*q,-.137,.033],
        [s*.039,.277-.143*q,-.193,.0003]
      ],[s*.65,.5,.21],.62,j===1||j===5);
    }
    if(lib||cap){
      // A long S curl frames each cheek, with a separated tip.
      lock(s<0?1:2,[[s*.113,.342,.103,.022],[s*.134,.277,.08,.025],[s*.122,.209,.078,.013],
        [s*.134,.159,.08,.009],[s*.133,.121,.093,.0002]],[s*.54,0,.84],.65,true);
      lock(3,[[s*.146,.318,.057,.005],[s*.146,.255,.065,.0036],[s*.133,.195,.082,.0025],
        [s*.151,.152,.103,.0002]]);
    }
    if(cap){
      for(let j=0;j<5;j++){
        const q=j*.03;
        lock(j+1,[[s*.123,.292,-.103+q,.029],[s*.168,.203,-.101+q,.032],
          [s*(.172+.013*sin(j)),.125,-.092+q,.036],[s*.19,.092-.008*j,-.071+q,.019],
          [s*(.218-.004*j),.113-.007*j,-.068+q,.001]],[s,0,.05],.89,j%2===0);
      }
    }
    if(old){
      h.orb(hair(0xd6bb99),s*.126,.303,-.033,.044,.083,.103,.03*s,true);
      for(let j=0;j<5;j++){
        const k=j/4;
        lock(j,[[s*.083,.388-k*.071,.057,.012],[s*.153,.341-k*.085,.05,.035],
          [s*.18,.32-k*.071,-.016,.035],[s*.203,.34-k*.107,-.085,.001]],[s,.3,.2],.5,j===1);
      }
      for(let j=0;j<5;j++)lock(j,[[0,.147-j*.002,.152,.006],[s*.029,.15-j*.005,.153,.011],
        [s*.056,.136-j*.004,.144,.009],[s*.077,.143-j*.006,.133,.0008]],[0,0,1],.7,j===2);
      for(let j=0;j<4;j++){
        const x=s*j*.013;
        lock(j+1,[[x,.094,.124-.004*j,.01],[x,.07,.122-.005*j,.017],[x*.6,.037+j*.006,.111-.002*j,.0005]]);
      }
    }
    if(med){
      for(let j=0;j<4;j++){
        const x=s*j*.011;
        lock(j+1,[[x,.092-j*.003,.12-.003*j,.009],[x,.066,.122-.002*j,.01],[x*.8,.043+j*.005,.102-.002*j,.0001]]);
      }
      lock(0,[[s*.127,.305,.077,.028],[s*.138,.245,.048,.026],[s*.134,.175,.044,.003]],[s,0,.4],.47,true);
    }
  }
  // Loose overlap at the nape joins the two swept-back sides.
  for(let j=-4;j<=4;j++){
    const a=j*.27;
    lock(j+6,[[a*.042,.434,-.068,.016],[a*.085,.352,-.174+.035*a*a,.031],
      [a*.118,.233,-.193+.055*a*a,.036],[a*.115,.162,-.174+.065*a*a,.024],
      [a*.087,.119+.014*cos(j*4),-.124+.047*a*a,.0002]],[a,0,-1],.49,j%3===0);
  }
  if(old){
    for(let j=0;j<7;j++){
      const q=j/6;
      lock(j,[[.111,.352,.048,.027],[.06,.44+.026*q,.102-.078*q,.029],
        [-.032,.456+.024*q,.102-.081*q,.031],[-.101,.398+.035*q,.11-.109*q,.02],
        [-.158,.32+.046*q,.059-.096*q,.00025]],[0,.78,.63],.69,j===1||j===4);
    }
    for(let i=0;i<3;i++)lock(i,[[.063,.438,.089,.016],[.023,.469,.08,.019],
      [-.013,.481+i*.012,.081,.009],[-.062,.454+i*.013,.038,.0001]]);
    return;
  }
  if(med){
    for(let j=0;j<10;j++){
      const a=(j-4.5)/4.5;
      lock(j,[[.129*a,.323-.03*a*a,.104*(1-.48*a*a),.026],
        [.132*a-.024,.385,.122-.062*a*a,.036],[.13*a+.013,.472-.084*a*a,.074-.06*a*a,.043],
        [.13*a+.071,.464-.08*a*a,-.048,.026],[.124*a+.05,.465-.127*a*a,-.139,.0001]],[.11,.5,.8],.65,j%2===0);
    }
    for(let j=0;j<4;j++){
      lock(j,[[.05,.413,.113,.022],[.003,.377,.151,.021],[-.067,.34-j*.01,.138,.018],[-.082,.296-j*.007,.13,.0001]]);
    }
    return;
  }
  // Off-centre part. Forelocks are drawn over the cap, not stacked cylinders.
  const dir=cap?-1:1;
  for(let j=0;j<7;j++){
    const q=j/6;
    lock(j%3,[
      [-.054*dir,.405+.043*q,.066-.06*q,.012],
      [-.042*dir,.375+.068*q,.129-.024*q,.031],
      [.039*dir,.32+.081*q,.153-.029*q,.032],
      [.134*dir,.29+.053*q,.079+.025*q,.031],
      [.155*dir,.258+.089*q,-.013,.009],
      [.136*dir,.25+.11*q,-.067,.0001]
    ],[0,.25,1],.61,j===0||j===4);
  }
  for(let j=0;j<4;j++){
    const q=j/3;
    lock(j+1,[[-.046*dir,.39+.038*q,.091,.019],[-.089*dir,.366+.038*q,.135-.032*q,.033],
      [-.135*dir,.308+.041*q,.086-.033*q,.032],[-.149*dir,.268+.022*q,.031-.091*q,.001]],
      [-.56*dir,.2,.72],.71,j===1);
  }
  lock(1,[[-.052*dir,.387,.122,.018],[-.034*dir,.343,.16,.021],
    [.014*dir,.297,.163,.014],[.047*dir,.268,.138,.0001]],[0,0,1],.41,true);
  lock(3,[[-.065*dir,.362,.138,.006],[-.04*dir,.315,.16,.004],[.017*dir,.273,.151,.0003]]);
  if(lib){
    for(const s of [-1,1])for(let j=0;j<4;j++)lock(j,[[s*.067,.425,.073,.013],
      [s*.141,.374,.052,.011],[s*(.166+.006*j),.293,.026,.004],[s*.152,.237,-.101,.00025]],[s,0,.25]);
  }else operatorCap(h,o);
}

function operatorCap(h:Kit,o:Outfit){
  const top=tone(o.top),band=tone(o.topDark);
  loft(h,band,[[.331,.185,.204],[.374,.19,.209],[.41,.181,.201]],.94,40,true,
    ([x,y,z])=>({point:[x,y+x*.11,z]}));
  loft(h,top,[[.396,.18,.191],[.42,.209,.216],[.451,.221,.217],[.479,.186,.19],[.498,.066,.09],[.499,.0001,.0001]],1,40,true,
    ([x,y,z])=>({point:[x-.015,y+x*.11-z*.033,z]}));
  for(const y of [.356,.397,.458]){
    const r=y===.458?.218:.193;
    loft(h,y>.4?gold:antique,[[y,r,r+.021],[y+.006,r+.001,r+.021]],1,36,false,
      ([x,b,z])=>({point:[x-(y>.4?.015:0),b+x*.11-z*(y>.4?.033:0),z]}));
  }
  // Curved visor with a gilt lip.
  for(const k of [0,1,2]){
    h.shape(k===2?gold:dark,surface(32,k===2?1:4,(u,v)=>{
      const a=(u-.5)*PI*.84,r=cos(a),f=k===2?1:v;
      return {point:[.178*sin(a),.336-.005*f*r+.014*sin(a)-.009*(k===2?v:k),(.157+.107*f)*r]};
    },false,k===0),true);
  }
  h.orb(antique,0,.413,.213,.042,.043,.008).ring(gold,0,.413,.222,.034,.003);
  for(let j=0;j<3;j++)h.box(ivory,.007,.023+.019*(1-j%2),.008,j*.012-.012,.413,.224);
  for(const s of [-1,1]){
    for(let j=0;j<4;j++){
      const r=[.068,.059,.045,.029][j];
      h.orb([dark,antique,gold,band][j],s*(.17+.014*j),.211,.021,.023,r,r,0,j<2);
    }
    h.line(gold,.006,[s*.211,.236,.024],[s*.19,.316,-.008],[s*.188,.381,.007]);
    h.orb(gold,s*.188,.376,.019,.017,.016,.016);
  }
}

export function hairKnot(h:Kit,o:Outfit){
  h.orb(hair(o.hair),0,.049,-.073,.115,.129,.116,0,true);
  for(let j=0;j<11;j++){
    const a=j*tau/11;
    sweep(h,hair([0x392439,0x4b2c3b,0x201726][j%3]),[0,.25,.5,.75,1].map(k=>{
      const r=.124*sin(k*PI),t=a+k*1.9;
      return [r*cos(t),.049+r*sin(t),.041-.24*k,.012+r*.25];
    }),.83,[cos(a),sin(a),0],j%2===0,8,4,1);
  }
  sweep(h,gold,[[-.168,.005,-.086,.004],[.052,.103,-.082,.007],[.188,.157,-.078,.006]],1);
  const x=.147,y=.139;
  for(let i=0;i<5;i++){
    const a=i*tau/5;
    h.orb(tone(i%2?0xc92e20:0xe14823),x+.031*sin(a),y+.031*cos(a),-.067,.021,.033,.012,-a);
  }
  h.orb(gold,x,y,-.05,.017,.017,.018).orb(ivory,x-.005,y+.006,-.038,.006,.006,.006);
  h.line(gold,.0027,[.188,.155,-.078],[.202,.094,-.074],[.195,.047,-.071]);
  for(let j=0;j<3;j++)h.orb(j===1?gold:tone(0x3ec9be),.195,.043-j*.021,-.071,.009,.012,.009);
}
