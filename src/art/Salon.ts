/** Hair is cut in head space. A fitted scalp carries the large painted
 * planes. Tapered ribbons curl over it, with a few silhouettes kept for LOD. */
import { type Bone, Float32BufferAttribute, Vector3 } from 'three';
import type { Kit, Paint } from './CharacterSkin';
import type { Outfit } from './Characters';
import { antique, gold, loft, mix, smooth, surface, sweep, tau, tone, type V } from './Sculpt';
import { castCut } from './DressForms';
const {cos,sin,PI}=Math;
const hair=(color:number):Paint=>({color,rough:.79,surface:'hair'});
const onyx=tone(0x231b2a,.5);
const honey=tone(0xbc732b,.34,.37);
type Curve=[number,number,number,number][];

// Solder the first end to the moving earcup and pin the other to her
// lapel. The cord stretches along the span, following both bones.
export function signalLead(k:Kit,head:Bone){
  const cup=new Vector3(.204,.145,.039).multiply(head.scale).add(head.position);
  const plug=new Vector3(.124,.37,.129),weight:number[]=[];
  const cable=surface(6,68,(u,v)=>{
    const p=plug.clone().lerp(cup,v),a=u*tau;
    const coil=.009*smooth(v,0,.05)*(1-smooth(v,.36,.5));
    weight.push(smooth(v,.06,.97));
    return {point:[p.x+.0033*sin(a)+.023*sin(v*PI)+coil*sin(v*17*tau),p.y,
      p.z+.0033*cos(a)+.031*sin(v*PI)+coil*cos(v*17*tau)]};
  },true);
  cable.setAttribute('follow',new Float32BufferAttribute(weight,1));
  k.shape(antique,cable,false,head);
  k.orb(gold,plug.x,plug.y,plug.z,.011,.012,.01);
}

function headset(k:Kit,o:Outfit,tailored:boolean){
  // The smaller side cap leaves the coils against her temples visible.
  const green=tone(o.top),band=tone(o.topDark);
  const pose=([x,y,z]:V)=>{
    const pleat=tailored?.007*sin(x*58+z*9)*Math.max(0,(.51-y)*10):0;
    return {point:[x-.043,y+.369*x-.084*z-.023+pleat,z-.01] as V};
  };
  loft(k,band,[[.382,.046,.05],[.403,.146,.147],[.423,.151,.15]],.94,26,true,pose);
  loft(k,green,[[.42,.149,.149],[.452,.154,.151],[.486,.162,.16],
    [.511,.145,.142],[.526,.051,.058],[.526,.0001,.0001]],.96,28,true,pose);
  for(const y of [.425,.488])loft(k,honey,[[y,y>.45?.164:.155,y>.45?.161:.153],
    [y+.004,y>.45?.163:.154,y>.45?.161:.153]],.96,32,false,pose);
  k.orb(gold,-.054,.429,.144,.015,.017,.006);
  if(tailored){
    // The cockade and braid sit above the curls on the tilted front panel.
    k.orb(honey,-.067,.449,.154,.029,.026,.006)
      .orb(gold,-.067,.449,.161,.012,.012,.004);
    for(const s of [-1,1])for(let j=0;j<3;j++){
      const y=.448-.006*j;
      sweep(k,gold,[[-.067,y,.161,.002],[-.067+s*.034,y+.01*s,.155,.004],
        [-.067+s*(.067-.004*j),y+.021*s+.014,.143,.0002]],.54);
    }
  }
  for(const s of [-1,1]){
    for(let j=0;j<3;j++){
      sweep(k,j===2?honey:gold,[[-.054,.43-j*.006,.144,.004],[-.054+s*.023,.437-j*.006+s*.007,.143,.004],
        [-.054+s*(.056-.009*j),.45+s*.014-j*.011,.137,.0002]],.46);
    }
    for(let j=0;j<5;j++){
      const r=[.068,.063,.052,.046,.036][j];
      k.orb([onyx,honey,antique,gold,band][j],s*(.157+.013*j),.189,.026,.019,r*1.09,r,0,j<3);
    }
    k.orb(gold,s*.225,.188,.027,.009,.015,.015);
    k.line(honey,.005,[s*.211,.221,.024],[s*.193,.301,-.008],[s*.157,.351,-.002]);
  }
}

export function comb(k:Kit,o:Outfit,slot:number,tailored=false){
  const cut=castCut[o.kind];
  const lin=slot===0,mara=slot===1,chen=slot===2;
  const dye=[
    [0x231927,0x402733,0x291a28,0x4d2e33],
    tailored?[0x551f18,0x90361f,0x71291a,0x9f4a27]:[0x70261c,0xab4723,0x88311b,0xb95a2b],
    tailored?[0x78635a,0xb09b8d,0x947d71,0xbda995]:[0x968075,0xceac93,0xb6a299,0xe2cdb3],
    [0x201722,0x37242a,0x17161e,0x4d3231],
  ][slot];
  const lock=(i:number,points:Curve,out:V,keep=false,thickness=.66)=>{
    const color=dye[(i+32)%4];
    sweep(k,hair(color),points,thickness,out,keep,8,3,.73);
    if(!keep&&i%4!==0)return;
    // An offset foil catches light on turns without alpha cards.
    const glint=mix(color,chen?0xffefd4:mara?0xe78545:0xb58061,chen?.44:mara?.39:.13);
    const trail:Curve=points.map(([x,y,z,w],j)=>[x+out[0]*w*thickness,y+out[1]*w*thickness,z+out[2]*w*thickness,
      !j||j===points.length-1?.0002:.00155]);
    sweep(k,hair(glint),trail,.44,out,false,5,2);
    if(tailored&&points.length>=4){
      // A warm, broken edge on one side of the lock. Sweep the flyaway
      // along the strand's local tangent so the tip separates in profile.
      const curl:Curve=points.map(([x,y,z,w],j)=>{
        const t=j/(points.length-1),a=points[Math.max(0,j-1)],b=points[Math.min(j+1,points.length-1)];
        const tangent=new Vector3(b[0]-a[0],b[1]-a[1],b[2]-a[2]).normalize();
        const lift=sin(PI*t)*(.003+.004*sin(i*2+t*PI));
        const offset=tangent.cross(new Vector3(...out)).normalize().multiplyScalar(w*.49+.008*t)
          .addScaledVector(new Vector3(...out),w*thickness*.87+lift);
        return [x+offset.x,y+offset.y,z+offset.z,.00015+.0018*sin(PI*t)];
      });
      sweep(k,hair(mix(color,glint,.59)),curl,.79,out,false,5,3);
    }
  };
  // Camera-independent projection of the back plate. Never project skin or
  // the face over the nape. The fringe above the brow has its own geometry.
  const [r,d,top,low,rx,centre]=[
    [.16,.191,94,187,54,512],[.18,.192,108,227,73,512],
    [.176,.196,22,207,87,511],[.165,.184,23,167,73,512],
  ][slot];
  const base=surface(48,20,(u,v)=>{
    const a=tau*u,c=cos(a),s=sin(a),back=smooth(-c,-.72,.85);
    const end=(chen?.845:1.09)+(chen?1.78:1.58)*back+.056*sin(5*a-.31);
    const theta=.001+(1-v)*end;
    const ripple=.004*sin(13*a+theta*3)*sin(theta);
    const x=(r+ripple)*sin(theta)*s;
    const y=.269+.185*cos(theta)+.022*Math.max(0,c)*sin(theta);
    const z=-.022+(d+ripple)*sin(theta)*c;
    const range=lin?.44:chen?.454:.458;
    const py=top+(low-top)*range*(1-cos(theta));
    return {point:[x,y,z],uv:[(centre-rx*x/r)/1024,1-py/1536]};
  },true);
  k.shape({color:dye[0],cut,surface:'back',rough:.79},base,true);

  if(lin){
    // A middle part that sweeps back to the high knot. The pair of loose
    // tendrils are open curves with a distinct outer contour at profile.
    for(const s of [-1,1]){
      for(let j=0;j<10;j++){
        const q=j/9,y=.318+.109*q+.007*sin(j*.61);
        const part=tailored?.014*(1-q):0;
        lock(j,[[-.012+.019*q-part*.48,y+.009+part,.159-.087*q,.018],
          [s*.053-.007,y+.029+.012*cos(q*PI*1.27*s+.54),.147-.079*q,.023],
          [s*(.128-.019*q),y-.019,.113-.098*q,.029],
          [s*(.153-.015*q),y-.072+.014*q,.00-.083*q,.029],
          [s*(.138-.051*q),.214+.161*q,-.132,.024],
          [s*.026,.347+.066*q,-.19,.0004]],[s*.56,.54,.68],j===1||j===6,.73);
      }
      for(let j=0;j<7;j++){
        const q=j/6;
        lock(j,[[s*.12,.301-.057*q,.087,.009],[s*.154,.289-.052*q,.029,.014],
          [s*.162,.293-.079*q,-.051,.023],[s*.128,.319-.124*q,-.131,.027],
          [s*.078,.374-.157*q,-.186,.015],[s*.014,.391-.061*q,-.186,.0001]],
          [s*.94,.18,-.27],j===2||j===5,.68);
      }
      lock(2,[[s*.12,.303,.096,.017],[s*.131,.249,.074,.017],
        [s*.134,.19,.069,.007],[s*.136,.149,.078,.0001]],[s,0,.4],true);
      for(let j=0;j<3;j++)lock(j+1,[[s*.123,.297,.093,.007],[s*.153,.235,.067,.006],
        [s*(.172+.006*j),.183,.071,.003],[s*(.188-.005*j),.133,.093,.0022],
        [s*(.168+.004*j),.076,.11,.0002]],[s*.57,.07,.82]);
    }
    return;
  }

  if(mara){
    // Tight asymmetric copper coils. Their radii decrease towards the nape.
    for(let band=0;band<4;band++){
      const count=band<2?17:13;
      for(let i=0;i<count;i++){
        const a=(i+band*.381)/count*tau,c=cos(a),s=sin(a);
        const rear=(1-c)*.5;
        const wave=tailored?.034*s+.014*sin(7*a+.71*band):0;
        const y=.362+.038*band-.021*band*band-rear*(.039+.034*band)-Math.max(0,1-c*c)*.021*band+wave;
        if(c>.47&&band>1)continue;
        const w=.02+.008*sin(34*a+.86*band);
        const r=.184-.014*band;
        const path:Curve=[];
        for(let j=0;j<=8;j++){
          const t=j/8,u=t*tau*1.09+i*.8;
          const side=.03*cos(u)+.041*(t-.51);
          const rad=r+.016*sin(u+.61)+.014*sin(t*PI);
          const floor=.225+.115*smooth(c,.35,.79);
          const height=c>0?Math.max(floor,y):y;
          path.push([s*rad+c*side,height+w*sin(u)-t*.016,c*rad-s*side-.016,
            (.013+.012*sin(t*PI))*(j===8?.026:1)]);
        }
        lock(i+band,path,[s,.23,c],i%4===1&&band<3,.84);
      }
    }
    for(const s of [-1,1])for(let i=0;i<5;i++){
      const f=i*.019;
      lock(i,[[s*.117,.354-f,.111,.019],[s*.158,.321-f,.113,.021],
        [s*.171,.305-f,.066,.022],[s*.163,.339-f,.036,.016],
        [s*.174,.353-f,.065,.0001]],[s,.23,.24],i%2===0,.81);
    }
    for(let j=0;j<6;j++){
      const x=-.093+j*.038;
      lock(j,[[x,.375,.102,.013],[x-.026,.359+.014*cos(j),.142,.022],
        [x-.008,.335+.009*sin(j),.156,.013],[x+.011,.346,.151,.007],
        [x+.009,.362,.141,.0001]],[0,.21,.93],j%3===0);
    }
    headset(k,o,tailored);
    return;
  }

  if(chen){
    for(const s of [-1,1]){
      for(let j=0;j<8;j++){
        const t=j/7,recede=tailored?.036*t:0;
        lock(j,[[s*(.097+recede),.36-.107*t,.091-recede,.012],[s*.149,.367-.119*t,.073-recede,.027],
          [s*.174,.347-.101*t,.018,.027],[s*.17,.311-.128*t,-.063,.022],
          [s*.125,.293-.156*t,-.128,.018],[s*.066,.267-.122*t,-.154,.0002]],
          [s*.91,.261,.28],j%3===1,.61);
      }
      lock(1,[[s*.144,.318,.063,.023],[s*.149,.241,.041,.014],[s*.142,.172,.036,.0001]],[s,0,.24],true);
      for(let j=0;j<6;j++){
        const t=j/5;
        lock(3,[[0,.145-t*.009,.148,.005],[s*.027,.14-t*.009,.149,.009],
          [s*.052,.137-t*.015,.139,.007],[s*.066,.129-t*.012,.126,.007],
          [s*.077,.105+t*.019,.104,.0002]],[0,0,1],j===2,.55);
      }
      for(let j=0;j<12;j++){
        const a=j/12*PI*.5,c=cos(a);
        const x=s*.118*sin(a),z=.103*c;
        lock(j%2?2:3,[[x,.077+.05*(1-c),z,.003],[x,.058+.035*(1-c),z+.01,.012],
          [x*.89,.042+.047*(1-c),z+.009,.012],[x*.83,.024+.052*(1-c)+.005*cos(j*3.414),z-.009,.0001]],
          [s*sin(a),-.22,c],j%4===0);
      }
    }
    for(let j=-7;j<=7;j++){
      const a=j/7,x=.12*a,y=.448-.072*a*a+.01*cos(j*1.94);
      lock(j,[[x,.37-.036*a*a,.114-.033*a*a,.014],[x-.023,y-.028,.107-.027*a*a,.025],
        [x+.013,y+.018,.034,.026],[x+.04,y-.013,-.069,.025],
        [x+.022,y-.042,-.149,.015],[x*.81,.312,-.189,.0001]],[a*.7,.77,.51],j%3===0);
    }
    return;
  }
  // Short dark waves, broken at the temples. Keep negative space between
  // the crest and the small lock falling onto the forehead.
  for(let j=-6;j<=6;j++){
    const t=j/6,x=t*.128,y=.366-.067*t*t+.014*cos(j*1.37),w=.027+.004*sin(j*33);
    lock(j,[[x,y-.018,.119-.071*t*t,.008],[x-.031+.018*sin(j),y+.023,.132-.062*t*t,w],
      [x+.008+.015*sin(j),y+.078,.096-.028*t*t,w*1.14],[x+.036,y+.078,-.018,w],
      [x-.005,y+.067,-.076,w],[x+.031,y+.013,-.126,w*.83],
      [x*.87,y-.023,-.165,.0002]],[t*.54,.62,.72],j%3===0,.93);
  }
  for(const s of [-1,1])for(let i=0;i<7;i++){
    const t=i/6;
    lock(i,[[s*.113,.351-.074*t,.085,.019],[s*.151,.37-.115*t,.069,.021],
      [s*.168,.351-.105*t,.011,.024],[s*.154,.328-.111*t,-.058,.021],
      [s*.14,.352-.158*t,-.094,.016],[s*.12,.282-.151*t,-.145,.0002]],[s,.19,.27],i%3===0,.78);
  }
  for(let j=0;j<3;j++)lock(j,[[.041,.419,.087,.021],[.021,.393,.147,.023],
    [-.036,.361-j*.004,.147,.016],[-.049,.316,.141,.007],[-.073,.319-j*.005,.127,.0001]],[0,.27,.94],j===0,.75);
}

export function chignon(k:Kit){
  k.orb(hair(0x231824),0,.089,-.035,.113,.114,.12,0,true);
  for(let j=0;j<17;j++){
    const a=j*tau/17;
    const path:Curve=[];
    for(let i=0;i<9;i++){
      const t=i/8,u=a+t*2.6,r=.121*sin(PI*t);
      path.push([r*cos(u),.089+r*sin(u),.079-.221*t,.007+.025*sin(PI*t)]);
    }
    sweep(k,hair([0x30202a,0x40262c,0x1f1925,0x412531][j%4]),path,.76,
      [cos(a),sin(a),-.27],j%3===0,8,3,.8);
  }
}
