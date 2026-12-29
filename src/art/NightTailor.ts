import * as T from 'three';
import type { Outfit } from './Characters';
import type { Kit, Paint } from './CharacterSkin';
import { antique, gold, ivory, loft, mix, power, smooth, surface, sweep, tau, tone, type V } from './Sculpt';

const brass=tone(0xd09847,.43,.43,.024);
const ink=tone(0x0b1525,.67);
const midnight=tone(0x15182b,.83);
const wine=tone(0x9d2428,.74);
const jade=tone(0x1e5659,.48,.16);
const light=tone(0x59dfc6,.32,.07,1.45);
const {cos,sin,abs,PI}=Math;

export function railwayColours(o:Outfit,style:number):Outfit{
  const thread = {
    librarian:{skin:0xf2b389,top:0x25375d,topDark:0x131832,accent:0xd82725,hair:0x231c29,pants:0x37303b,shoes:0x552c25},
    telegraph:{top:0x1b5349,topDark:0x102936,accent:0xe6ad4b,skin:0xbc7045,pants:0x493331,shoes:0x4a2820},
    watchmaker:{top:0xbc7339,topDark:0x623633,accent:0x773327,skin:0xd39266,pants:0x4b3a31,shoes:0x4c2a25},
    medic:{top:0xe9dabe,topDark:0x366766,accent:0x166068,skin:0xac6a41,pants:0x292637,shoes:0x2b2220},
  }[o.kind];
  return style?{...o,skin:thread.skin??o.skin,shoes:thread.shoes}:{...o,...thread};
}

function maple(k:Kit,x:number,y:number,z:number,size:number,red=false) {
  const point=(a:number,r:number):V=>[x+size*r*sin(a),y+size*r*cos(a)*1.1,z+.006*(1-r)];
  const tips=[1,.7,.85,.35,.57,.39,.69,.27,.44,.33,.1,.33,.44,.27,.69,.39,.57,.35,.85,.7];
  for(const f of [1,.81]){
    k.shape(f===1?brass:red?wine:gold,surface(tips.length,1,(u,v)=>{
      const i=Math.round(u*tips.length);
      return {point:point(-tau*u,v*tips[i]*f),tint:[1,.72+i%2*.19,.77]};
    },true,true).translate(0,0,f===1?0:.007));
  }
  k.line(gold,.0021,[x-.007,y-size*.54,z+.01],[x,y,z+.015],point(.02,.94));
}

/** Cut both layers of the coat on the same spline. Drive the two front
 * panels by the corresponding thighs while the back follows the tail spring.
 * Geometry coordinates stay in their bind pose for the woven paint shader. */
export function longCoat(kit:Kit,o:Outfit|null,style:number){
  const guard=!o,lin=o?.kind==='librarian',apron=o?.kind==='watchmaker',medic=o?.kind==='medic';
  const length=guard?.868:lin?.615:medic?.551:apron?.426:.224;
  const half=guard?.213:apron?.214:.189;
  const fan=guard?.342:lin?.237:medic?.168:apron?.108:.054;
  const top=guard?midnight:tone(apron&&!style?o.accent:o.top);
  const inner=guard?wine:tone(lin?0x9b4632:medic?0x18434b:apron?0x542735:o.topDark);
  const trim=guard?brass:lin?gold:tone(mix(top.color,0xffddac,.38));
  const ball=style===2, rain=style===1;
  const point=(u:number,t:number,extra=0):V=>{
    const vent=(guard?.59:medic?.85:lin?.707:apron?.24:.1)*smooth(t,.16,1);
    const a=vent+(tau-vent*2)*u,s=sin(a),c=cos(a);
    const weave=sin(a*12+t*.83)*.021*t+sin(a*19-.38)*.005;
    const r=half+(fan+(ball?.041:rain?.022:0))*t**1.43+.021*sin(t*PI)+weave+extra;
    const back=(.5-c*.5);
    const hem=length*(1+back*.174+.027*sin(3*a)+.036*cos(7*a+.2));
    return [r*power(s,.91),.028-t*(hem+(rain?.043:0)),(.128+(apron?.025:0)+fan*t**1.4*.69+weave+extra)*power(c,.86)-back*t*t*(guard?.167:lin?.111:.043)];
  };
  const panel=(mat:Paint,lo:number,hi:number,a:number,b:number,inset:number,flip=false,keep=false)=>{
    const cols=hi-lo>.5?48:3,rows=b-a>.2?12:1;
    const pull:number[]=[],pattern:number[]=[];
    const g=surface(cols,rows,(s,v)=>{
      const u=lo+s*(hi-lo), t=b-v*(b-a);
      pattern.push(u<=.5?1+4*u:4*u-5,t);
      const w=smooth(Math.abs(u-.5),.12,.425);
      pull.push(smooth(t,0,.45)*(.07+.89*w));
      const value=.94+.116*cos(12*tau*u+t*.83)+.054*sin(18*tau*u+t*.39)-.092*t;
      return {point:point(u,t,inset),tint:[value,value,value]};
    },false,flip);
    g.setAttribute('drape',new T.Float32BufferAttribute(pull,1));
    g.setAttribute('pattern',new T.Float32BufferAttribute(pattern,2));
    kit.shape(mat,g,keep);
  };
  panel(top,0,1,0,1,0,false,true);
  panel(inner,0,1,0,1,-.004,true,true);
  panel(trim,0,1,.962,.974,.004,false,true);
  panel(ball?gold:top,0,1,.988,1,.005);
  for(const s of [0,1]){
    const u=s===0?0:.995;
    panel(trim,u,u+.005,0,.993,.004);
    panel(trim,u,u+.005,0,.993,.003,true);
    if(lin||ball||guard){
      for(let j=0;j<2;j++){
        const a=(s===0?.118:.879)+j*.009;
        panel(j?trim:inner,a,a+(j?.0016:.006),.04,.957,.004);
      }
    }
  }
  if(ball){
    // Two rows of gold braid and the falls of a pleated bustle.
    panel(gold,0,1,.862,.873,.005);
    panel(trim,0,1,.797,.809,.004);
    for(let j=0;j<12;j++){
      const u=(j+.5)/12;
      panel(gold,u-.003,u+.003,.821,.922,.005);
    }
  }else if(rain){
    panel(tone(0x1a3b4c),0,1,.021,.283,.023);
    panel(brass,0,1,.269,.281,.024);
  }else if(style===3){
    panel(ivory,0,1,.913,.996,.012);
  }
  if(guard){
    // Separate central tabard, short enough to leave the brass knees visible.
    for(const flip of [false,true])kit.shape(midnight,surface(10,6,(s,v)=>{
      const t=1-v;
      return {point:[(s-.5)*(.189-.079*t),-.553*t+.19*abs(s-.5)*t**4,.148+t*.22-.021*(s-.5)**2]};
    },false,flip),true);
  }
}

export function accents(torso:Kit,head:Kit,o:Outfit,style:number,tailored=false){
  if(o.kind==='librarian'){
    maple(head,-.144,.435,.111,.07,true);
    head.line(brass,.005,[-.199,.401,.105],[-.123,.421,.101],[.008,.445,.023]);
    head.orb(gold,-.199,.401,.105,.012,.012,.012);
    maple(torso,.129,.469,style?.185:.171,.042,style===2);
  }
  if(o.kind==='telegraph'){
    for(let i=0;i<6;i++){
      const x=-.121+i*.019;
      torso.box(gold,i%3?.016:.007,.005,.008,x,.351,.142);
    }
  }
  if(o.kind==='watchmaker'){
    loft(head,ink,[[.309,.161,.156],[.33,.159,.153]],.88,28);
    head.line(brass,.003,[-.117,.323,.119],[0,.324,.157],[.105,.323,.121]);
    head.orb(ink,.072,.339,.15,.056,.056,.027,0,true)
      .ring(brass,.072,.339,.175,.042,.007,.94,true)
      .orb(jade,.072,.339,.178,.032,.03,.009)
      .orb(ivory,.064,.356,.187,.01,.006,.002);
  }
  if(o.kind==='medic'){
    const scarf=tone(o.accent);
    loft(torso,scarf,[[.542,.114,.102,.008],[.602,.121,.109,.012],[.645,.098,.094,.009],[.651,.066,.065,.018]],.88,28,true,
      ([x,y,z],a)=>({point:[x,y-(tailored?.1*Math.max(0,cos(a))**3:0),z]}));
    for(const s of [-1,1]){
      if(tailored){
        sweep(torso,tone(o.topDark),[[s*.101,.644,-.063,.026],[s*.172,.656,.036,.044],
          [s*.108,.581,.112,.034],[s*.145,.52,.133,.022],[s*.112,.417,.154,.001]],.36,[0,0,1],true);
        sweep(torso,brass,[[s*.149,.674,.015,.001],[s*.193,.667,.052,.004],
          [s*.143,.599,.108,.003],[s*.171,.554,.126,.002],[s*.144,.502,.142,.001]],.65);
      }
      sweep(torso,scarf,[[s*.077,.608,.075,.019],[s*.033,.556,.146,.039],
        [s*.012,.531,.154,.029],[s*.028,.432+.028*s,.159,.001]],.54,[0,0,1],true);
      sweep(torso,antique,[[s*.162,.554,-.083,.014],[s*.17,.577,.026,.026],
        [s*.144,.501,.126,.024],[s*.119,.42,.154,.019]],.37);
    }
    torso.orb(jade,0,.548,.182,.028,.032,.019);
    torso.line(brass,.003,[-.065,.584,.133],[.004,.549,.187],[.069,.584,.133]);
  }
}

export function silhouetteSleeve(k:Kit,o:Outfit,s:number){
  if(o.kind==='telegraph'){
    loft(k,tone(o.top),[[-.226,.066,.068],[-.204,.077,.08],[-.155,.102,.105],
      [-.084,.105,.111],[.006,.081,.084],[.054,.045,.052]],.93,22,true,([x,y,z],a)=>{
        const f=.981+.06*sin(10*a),v=.91+.147*sin(10*a);
        return {point:[x*f,y,z*f],tint:[v,v,v]};
      });
    loft(k,tone(o.topDark),[[-.229,.075,.073],[-.211,.076,.078]],.89,18);
  }else if(o.kind==='medic'){
    loft(k,tone(o.accent),[[-.19,.073,.074],[-.099,.082,.094]],.9,18);
    for(let j=0;j<3;j++)k.box(ivory,.008,.065,.018,s*.079,-.145,0,j*PI/3);
  }
}

/** A glazed station dial: the two stamped hands remain at 20:12.
 * The small sweep pointer alone responds to a roll call. */
export function clockFace(h:Kit,pointer:Kit,engraved=false) {
  const cy=.244,cz=.186;
  loft(h,ink,[[.002,.064,.064],[.066,.061,.067],[.181,.133,.139],[.322,.151,.148],[.41,.133,.13]],.78,24);
  for(let i=0;i<4;i++)loft(h,i%2?brass:jade,[[.016+i*.018,.079,.08],[.024+i*.018,.08,.082]],.87,14);
  h.orb(ink,0,cy,.055,.169,.173,.126,0,true)
    .ring(brass,0,cy,.156,.149,.019,1,true)
    .orb(ivory,0,cy,.16,.145,.145,.029,0,true)
    .ring(antique,0,cy,.178,.133,.005,1,true)
    .ring(gold,0,cy,.181,.129,.0021);
  for(let i=0;i<12;i++){
    const a=i*tau/12,l=i%3?.109:.105;
    h.box(ink,i%3?.008:.012,i%3?.026:.036,.009,l*sin(a),cy+l*cos(a),cz,0,0,-a);
  }
  if(engraved){
    // A recessed minute track and four slotted screws in the brass bezel.
    // Small fittings disappear at distance, leaving the hour indices intact.
    h.ring(brass,0,cy,.185,.09,.0017).ring(antique,0,cy,.188,.073,.001);
    for(let i=0;i<60;i++){
      if(i%5===0)continue;
      const a=i*tau/60;
      h.box(antique,.0026,.011,.004,.12*sin(a),cy+.12*cos(a),.185,0,0,-a);
    }
    for(let i=0;i<4;i++){
      const a=(i+.5)*tau/4,x=.148*sin(a),y=cy+.148*cos(a);
      h.orb(ink,x,y,.176,.008,.008,.004)
        .box(brass,.011,.002,.002,x,y,.18,0,0,a);
      h.orb(brass,.081*sin(a),cy+.081*cos(a),.19,.003,.003,.002);
    }
    pointer.ring(wine,0,-.033,.003,.009,.002);
  }
  for(const [a,r,w] of [[8.2/12,.091,.017],[.2,.123,.011]]){
    const ang=a*tau;
    h.box(ink,w,r,.007,.5*r*sin(ang),cy+.5*r*cos(ang),cz+.008,0,0,-ang);
  }
  pointer.box(wine,.0035,.147,.004,0,.042,.002)
    .orb(ink,0,0,.011,.022,.022,.009,0,true).orb(light,0,0,.019,.013,.013,.007,0,true);
  for(const s of [-1,1]) {
    h.orb(antique,s*.16,cy,-.012,.039,.087,.079,0,true)
      .orb(ink,s*.187,cy,-.012,.019,.066,.066,0,true)
      .orb(light,s*.2,cy,-.012,.012,.033,.034);
  }
}

export function stationMantle(k:Kit) {
  for(const s of [-1,1]){
    sweep(k,jade,[[s*.132,.772,0,.055],[s*.238,.74,-.004,.112],[s*.335,.68,0,.132],
     [s*.386,.605,.006,.082]],.28,[s*.62,.78,0],true);
    k.orb(brass,s*.171,.708,.172,.044,.046,.017,0,true);
    k.orb(antique,s*.17,.708,.19,.027,.029,.009);
    for(let i=0;i<3;i++)k.line(wine,.009,[s*.172,.704,.195],[s*.246,.602+i*.024,.201],
      [s*.313,.58+i*.023,.188],[s*.368,.642,.117]);
  }
  // Caged signal lantern at chest level.
  k.orb(ink,0,.53,.198,.105,.134,.061,0,true);
  for(const y of [.439,.596]){
    loft(k,brass,[[y,.061,.055,.23],[y+.012,.084,.065,.23],[y+.029,.064,.055,.23]],.88,16);
  }
  loft(k,light,[[.461,.048,.045,.232],[.522,.063,.051,.232],[.599,.059,.05,.232]],.78,20);
  for(let i=0;i<8;i++){
    const a=i*tau/8;
    k.line(antique,.005,[.061*sin(a),.463,.233+.054*cos(a)],[.067*sin(a),.537,.233+.056*cos(a)],
      [.059*sin(a),.605,.233+.052*cos(a)]);
  }
  // Exposed winding key reads from the audience's usual rear view.
  k.line(brass,.013,[0,.43,-.187],[0,.442,-.282],[.031,.466,-.333]);
  for(const s of [-1,1])k.ring(brass,.04+s*.041,.485,-.34,.039,.012,1,true);
}
