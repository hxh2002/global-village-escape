/**
 * Cut sheets for the station cast. The image is registered on the **bind**
 * surface, never projected from the camera. Coordinates are from two separate
 * 1024 × 1536 views. Each row gets depth, roundness and spinal displacement
 * from the matching Blender scan. No inference or mesh parsing during play.
 */
import { type BufferGeometry, Float32BufferAttribute, MathUtils } from 'three';
import type { Cut, Kit, Paint } from './CharacterSkin';
import type { Outfit } from './Characters';
import scan from './sections.json';
import { collar, hand } from './Atelier';
import { antique, gold, loft, power, smooth, spline, surface, sweep, tau, tone, type V } from './Sculpt';

const {sin,cos,abs,PI}=Math;
const {lerp,clamp}=MathUtils;
const bronze=tone(0xb98242,.42,.39);
const burnish=tone(0xedae59,.4,.47);
const hide=tone(0x49262b,.61);
const coal=tone(0x101724,.77);
const jade=tone(0x205456,.59,.15);
const seal=tone(0x98212d);

export const castCut={librarian:'lin',telegraph:'mara',watchmaker:'chen',medic:'elias'} as const;
type UV=[number,number];
const tex=(x:number,y:number):UV=>[x/1024,1-y/1536];
const print=(cut:Cut,back:boolean,color:number):Paint=>({
  cut,color,surface:back?'back':'front',rough:.78,
});

// Median filters are applied offline. A small amount of ease is left for
// stride, an open front and volumes the first reconstruction welded together.
function sample(cut:Cut,y:number,i:number){
  const a=scan[cut],v=clamp(y/24-1,0,a.length-1),j=Math.floor(v);
  return lerp(a[j][i],a[Math.min(j+1,a.length-1)][i],v-j);
}
const axes:Record<Cut,[number,number,number,number]>={
  // row through waist, local X scale, local Z scale, vertical reconstruction scale
  lin:[571,.825,1.02,1.89],mara:[576,.875,1.02,1.85],chen:[693,1.135,1.28,1.78],
  elias:[547,1.055,1.11,1.96],guard:[620,1,1,2.42],
};
function crossSection(cut:Cut,y:number,w:number,d:number,section:'body'|'tail'|'arm'|'leg'){
  const [ref,sx,sz,h]=axes[cut];
  const scale=h/1e4;
  const outer=section==='arm',body=section==='body';
  const centre=sample(cut,y,0),span=sample(cut,y,1);
  const observed=sample(cut,y,outer?3:section==='leg'?5:0);
  const z=observed*scale/(body||outer?sz:1);
  const side=sample(cut,y,6);
  const sag=(sample(cut,y,2)-sample(cut,ref,2))*scale;
  const powerZ=clamp(1.32-.66*side/Math.max(centre,1),.69,1.06);
  const x=span*h/96/(body?sx:1);
  return {
    w:outer||section==='leg'?w:lerp(w,clamp(x,.79*w,1.16*w),.42),
    d:observed?lerp(d,clamp(z,.76*d,1.26*d),outer?.5:.62):d,
    shift:section==='leg'||outer?0:clamp(sag*.25,-.021,.019),
    exp:outer||section==='leg'?.93:powerZ,
  };
}

// y, half width, depth, registration Y, X radius, reverse Y, reverse radius.
// A hip belt belongs to the coat, with its lower edge covering the swing bone.
const body:Record<Cut,number[][]>={
  lin:[
    [.019,.196,.126,600,88,599,89],[.059,.195,.127,584,86,585,88],[.097,.186,.121,554,84,555,87],
    [.135,.169,.106,540,84,537,89],[.227,.174,.114,500,89,503,100],[.347,.212,.145,444,109,443,118],
    [.426,.227,.147,395,110,401,121],[.513,.247,.128,355,117,355,118],[.558,.218,.112,328,114,333,111],
    [.609,.121,.091,309,76,301,71],[.617,.071,.068,296,61,288,59],
  ],
  mara:[
    [.022,.172,.122,610,92,592,89],[.073,.184,.132,590,91,578,90],[.114,.177,.121,558,92,544,92],
    [.188,.166,.114,525,92,517,98],[.244,.179,.124,501,101,489,102],[.345,.219,.151,441,118,436,112],
    [.412,.226,.155,403,116,403,119],[.486,.215,.129,355,117,364,115],[.535,.241,.119,324,127,326,121],
    [.568,.194,.104,307,91,301,87],[.606,.09,.077,286,57,276,58],
  ],
  chen:[
    [.009,.19,.143,721,181,703,166],[.053,.201,.146,704,180,686,175],[.104,.197,.149,669,182,644,169],
    [.134,.191,.143,642,184,620,176],[.194,.208,.151,608,186,582,172],[.285,.209,.145,546,172,528,175],
    [.402,.213,.135,465,170,448,176],[.481,.218,.133,409,169,391,173],[.54,.239,.134,355,163,341,158],
    [.584,.174,.112,307,109,293,107],[.624,.081,.072,281,68,275,68],
  ],
  elias:[
    [.018,.169,.13,587,121,580,120],[.07,.177,.127,556,121,555,123],[.112,.165,.118,526,119,528,118],
    [.153,.158,.108,498,121,492,122],[.227,.173,.112,461,128,456,128],[.339,.204,.131,402,130,389,138],
    [.444,.22,.143,343,138,339,146],[.507,.234,.132,303,154,308,159],[.542,.237,.118,284,143,287,147],
    [.58,.178,.101,266,103,264,103],[.603,.085,.075,258,70,246,67],
  ],
  guard:[
    [.007,.229,.147,660,114,651,119],[.059,.235,.158,638,111,631,111],[.126,.223,.149,595,108,596,108],
    [.178,.212,.142,572,109,568,113],[.271,.235,.161,534,116,528,119],[.393,.256,.189,489,133,480,136],
    [.523,.303,.19,427,159,405,146],[.631,.324,.169,372,162,375,165],[.699,.297,.162,344,135,334,132],
    [.757,.162,.145,313,88,303,83],[.789,.096,.088,285,82,291,82],
  ],
};

export function jacket(k:Kit,cut:Cut,o?:Outfit,tailored=false){
  const color=o?.top??0x20223a;
  const rows=body[cut];
  for(const back of [false,true]){
    const form=surface(22,(rows.length-1)*2,(u,v)=>{
      const p=(col:number)=>spline(rows,v,col);
      const y=p(0),a=PI*(u-.5),s=sin(a),c=cos(a),b=back?-1:1;
      const section=crossSection(cut,p(3),p(1),p(2),'body');
      const {exp,shift}=section;
      const belt=1-smooth(y,.076,.167);
      const w=lerp(section.w,cut==='guard'?.226:cut==='chen'?.213:cut==='elias'?.191:.231,belt);
      const d=lerp(section.d,cut==='guard'?.154:cut==='chen'?.139:.138,belt);
      const pleat=.004*(cos(a*11-v*4)+.5*sin(a*18+v*6))*sin(PI*v);
      const fit=cut==='mara'?1-.107*(1-smooth(y,.24,.465)):1;
      const x=b*power(s,.91)*(w+pleat)*fit;
      const z=shift+b*power(c,exp)*(d+pleat);
      const cx=cut==='chen'&&!back?504:cut==='lin'&&!back?515:512;
      const px=cx+power(s,.945)*p(back?6:4);
      return {point:[x,y,z],uv:tex(px,p(back?5:3))};
    });
    k.shape(print(cut,back,color),form,true);
  }
  if(o){
    loft(k,{...tone(o.skin),surface:'skin'},[[.52,.094,.087],[.597,.084,.083],[.687,.075,.074,.007],[.747,.075,.079,.008]],.94,22);
    if(cut==='lin'){
      if(!tailored)collar(k,o,0);
    }
    else if(cut==='mara'){
      loft(k,tone(0xf4d6a1),[[.553,.11,.106],[.601,.092,.094],[.633,.084,.083]],.91,32,true,
        ([x,y,z],a)=>({point:[x,y-(tailored?.056*Math.max(0,cos(a))**6:0),z]}));
      loft(k,tone(0x182d2b),[[.531,.134,.123],[.599,.096,.101]],.94,28);
      loft(k,bronze,[[.594,.103,.107],[.598,.102,.106]],.9,24,false);
    }
    else{
      const velvet=tone(o.topDark);
      const section=(v:number)=>[.548+.11*v,.135-.042*v,.111-.024*v] as [number,number,number];
      for(const [mat,lo,hi] of [[velvet,0,1],[burnish,.88,.96]] as const){
        loft(k,mat,[section(lo),section(hi)],.92,24,true,([x,y,z],a)=>({
          point:[mat===velvet?x:x*1.02,y-(tailored&&cut==='elias'?.089:.041)*cos(a),mat===velvet?z:z*1.02],
        }));
      }
    }
  }
}

// In garment space a vertical station can end at the outer edge of a pocket,
// the cut of a vent, or the tips of the two tails. The slit must open in the
// topology as well as in the print or the texture will bridge the player's knees.
// t = distance from waistband. Rows are equally spaced in local coat length.
// Front row, left/right extent from centre, left/right cut X, reverse row,
// reverse extent, reverse vent (half width).
const tails:Record<Cut,number[][]>={
  lin:[
    [580,82,556,556,584,86,0],[642,111,559,559,643,117,0],[705,142,559,559,706,146,0],
    [767,159,557,559,766,164,0],[824,187,537,563,825,190,0],[881,209,489,575,882,214,0],
    [938,232,446,593,941,240,0],[994,263,410,613,998,276,0],[1043,291,381,641,1051,303,0],
    [1085,324,349,655,1092,326,0],[1110,335,332,668,1122,339,0],
  ],
  mara:[
    [579,89,512,512,564,87,0],[601,95,512,512,585,94,0],[622,106,512,512,607,108,0],
    [644,119,512,512,632,119,0],[666,131,512,512,661,132,0],[688,141,512,512,687,143,0],
  ],
  chen:[
    [685,178,505,505,665,174,110],[743,197,506,506,724,194,119],[807,217,507,507,786,212,121],
    [873,233,508,508,851,232,133],[936,251,497,514,922,245,141],[995,265,490,518,995,262,149],
    [1056,278,480,525,1051,275,156],[1109,288,477,528,1103,288,164],
  ],
  elias:[
    [553,121,512,512,549,117,0],[620,138,430,594,619,142,0],[689,159,429,601,688,163,0],
    [758,188,417,610,756,185,0],[826,207,400,624,821,204,8],[893,228,379,648,888,229,16],
    [956,251,339,676,955,256,24],[1018,282,302,715,1016,280,33],[1076,310,277,750,1074,304,41],
    [1106,335,263,766,1112,317,50],
  ],
  guard:[
    [622,108,512,512,622,110,0],[695,135,512,512,693,136,0],[766,164,512,512,765,157,0],
    [838,193,450,573,835,187,0],[898,221,430,596,904,224,9],[963,254,406,619,974,254,20],
    [1024,279,365,658,1041,278,33],[1082,299,308,714,1102,297,44],[1138,318,283,742,1156,327,55],
    [1193,346,302,715,1212,349,69],[1235,330,311,706,1259,353,79],
  ],
};
const sizes:Record<Cut,number[]>={
  // length, fitted waist, spread, depth, depth at hem, front slit, back slit, lining
  lin:[.483,.165,.302,.126,.264,.64,0,0x983321],
  mara:[.167,.148,.071,.129,.164,.023,0,0x151f2a],
  chen:[.541,.217,.096,.184,.235,.153,1.07,0x43222b],
  elias:[.592,.185,.193,.137,.224,.87,.11,0x18525a],
  guard:[.817,.217,.285,.147,.349,.62,.18,0x881927],
};

export function coatTails(k:Kit,cut:Cut,o?:Outfit,tailored=false){
  const [baseLength,waist,fan,depth,base,frontGap,backGap,inner]=sizes[cut];
  const length=tailored?({chen:.486,elias:.482,guard:.684,lin:.49,mara:.166})[cut]:baseLength;
  const rows=tails[cut];
  const guard=cut==='guard',lin=cut==='lin',aid=cut==='elias',apron=cut==='chen';
  const lining=tone(inner);
  const shell=apron?0x643735:o?.top??0x20263c;
  // The two sides have independent art and opening angles. A common local
  // frame on the outseams keeps both layers together while crouching.
  for(const side of [-1,1])for(const back of [false,true]){
    const direction=back?-1:1;
    function station(q:number,t:number,lift=0){
      const p=(col:number)=>spline(rows,t,col);
      const vent=back?backGap*(apron?.82+.18*t:smooth(t,.26,1)):
        frontGap*smooth(t,aid?0:lin?.32:.29,aid?.68:1);
      const u=lerp(vent,PI/2,q),a=side*u;
      const section=crossSection(cut,p(0),waist+fan*t**(lin?1.12:1.42)+.025*sin(t*PI),
        lerp(depth,base,t**1.33),'tail');
      const {shift,exp}=section;
      const flare=tailored?(guard?.067:apron?.04:aid?.038:0)*t:0;
      const w=cut==='mara'?.152+.072*t:Math.max(section.w,guard?.212:apron?.231:.186)+flare;
      const d=Math.max(section.d,guard?.148:apron?.166:cut==='mara'?.123+.034*t:.13);
      const fold=(.007*sin(7*a+t*2)+.013*cos(12*a+.9*t)+.006*cos(16*a+.23))*t;
      const edge=(1-q)**2;
      // Raise the side seams, leaving a longer lining behind the split front.
      const train=lin?(1-q)*(back?.187:.159):edge*(back?.13:guard?.103:.043);
      const tip=length*(1+train+.022*sin(a*3+.44)+.019*cos(a*6));
      const x=power(sin(a),.93)*(w+fold+lift);
      const z=direction*power(cos(a),exp)*(d+fold+lift)+shift-
        (1-direction*cos(a))*.5*t*t*(guard?.119:lin?.094:.042);
      const y=.028-t*tip;
      const crease=back?512-side*p(6):p(side===1?3:2);
      let px=lerp(crease,512+side*direction*p(back?5:1),sin(q*PI*.5)**.97);
      if(cut==='mara'&&!back&&px<443)px=443+(px-443)*.21;
      const py=p(back?4:0)+t**5*(back?edge*(lin?25:16):(edge-.49)*(lin?53:guard?84:41));
      const pull=smooth(t,.02,.51)*(back?.075+.27*q*q:.94-.595*q*q);
      return {point:[x,y,z] as V,uv:tex(px,py),pull};
    }
    const draw=(mat:Paint,cols:number,sub:number,reverse:boolean,
                l:number,r:number,lo:number,hi:number,lift:number,keep:boolean)=>{
      const pull:number[]=[],pattern:number[]=[];
      const g=surface(cols,sub,(u,v)=>{
        const q=lerp(l,r,u),t=lerp(hi,lo,v);
        const p=station(q,t,lift);
        pattern.push(side*(back?3-q:1+q),t);
        pull.push(p.pull);
        return p;
      },false,(side*direction<0)!==reverse);
      g.setAttribute('drape',new Float32BufferAttribute(pull,1));
      g.setAttribute('pattern',new Float32BufferAttribute(pattern,2));
      k.shape(mat,g,keep);
    };
    const steps=2*(rows.length-1);
    draw(print(cut,back,shell),14,steps,false,0,1,0,1,0,true);
    draw(lining,14,steps,true,0,1,0,1,-.003,false);
    draw(bronze,14,1,false,0,1,.984,1,.003,false);
    draw(lining,14,1,true,0,1,.94,1,-.006,false);
    if(!back||backGap>0)draw(bronze,1,steps,false,0,.009,aid?.08:.43,1,.002,false);
  }
  if(guard||aid){
    // Separate split placket. The guard's long point projects past both knees.
    const at=guard?(tailored?.543:.657):.177;
    for(const back of [false,true]){
      const pull:number[]=[];
      const g=surface(10,10,(u,v)=>{
        const t=1-v;
        const w=guard?.089*(1-.94*t**3):.124;
        const x=2*u-1;
        pull.push(smooth(t,0,.47)*.46);
        const z=(guard?.175:.141)+t*(guard?.22:.06)+.018*(1-x*x);
        return {point:[x*w,.046-at*t+(aid?.043*t**4*(1-abs(x)):0),z-(back?.004:0)],
          uv:tex(512+x*(guard?52*(1-.94*t**2):68),guard?638+t*491:568+t*103)};
      },false,back);
      g.setAttribute('drape',new Float32BufferAttribute(pull,1));
      k.shape(back?lining:print(cut,false,0x282136),g,!back);
    }
  }
}

// A separate cape with a curved hem, rather than painting a dark line on
// the underlying torso. The lower edge peels away from the arm when lifted.
export function cape(k:Kit,cut:'lin'|'guard',tailored=false){
  const lin=cut==='lin';
  for(const back of [false,true])for(const side of [-1,1]){
    const b=back?-1:1;
    const at=(q:number,v:number,extra=0)=>{
      const t=1-v,flare=t**.64,tip=t**2.14;
      const start=back?0:lin?.124*tip:.336+.135*tip;
      const a=lerp(start,PI*.5,q);
      const fold=(.009*cos(14*a+.9)+.004*cos(a*24-.46))*tip;
      // Set the neck seam under the wool. Rise over the sleeve head on
      // both sides of the shoulder without lifting the hem or centre seam.
      const shoulder=lin&&tailored?smooth(q,.36,.81):0;
      const under=lin&&tailored?(1-tip)*(1-shoulder):0;
      const x=(lin?.147+.305*flare**1.24:.159+.333*flare)+fold+extra-.033*under-.032*shoulder*tip;
      const z=(lin?.118+.119*flare:.149+.121*flare)+fold+extra-.045*under;
      const y=(lin?.656:.804)-tip*((lin?.302:.338)+.014*cos(a*5))
        +b*cos(a)*tip*(lin?.066:.069)-.103*under+.055*tip*(1-tip)*shoulder;
      const screenX=side*b;
      const r=lin?lerp(74,245,t):lerp(111,294,t);
      const ux=lerp(back?0:lin?0:48+16*t,r,power(sin(q*PI*.5),.94));
      let uy=lin?lerp(312,487,t):lerp(320,505,t);
      if(!back)uy+=tip*(lin?lerp(-63,23,q):lerp(-35,13,q));
      else uy+=tip*(lin?5:14)*cos(a);
      if(!back&&lin&&side===1)uy+=16*tip;
      const offset=lin&&!back?62*t*(1-q):0;
      return {point:[side*x*power(sin(a),.88),y,b*z*power(cos(a),.79)] as V,uv:tex(512+screenX*ux+offset,uy)};
    };
    const reverse=b*side<0;
    function mantle(p:Paint,g:BufferGeometry,keep=false){
      g.userData.mantle=side;
      k.shape(p,g,keep);
    }
    mantle(print(cut,back,lin?0x21284b:0x1e1d37),surface(16,12,at,false,reverse),true);
    mantle(lin?hide:seal,surface(16,12,(u,v)=>at(u,v,-.005),false,!reverse));
    for(const line of [0,.051]){
      mantle(line?gold:bronze,surface(16,1,(u,v)=>at(u,line+v*(line?.009:.017),.002),false,reverse));
    }
  }
}

// Store the opposing registration at each vertex in two spare fabric
// channels. Only a narrow band at the join needs both projections.
function joinSleeve(pair:BufferGeometry[]){
  for(const [i,g] of pair.entries()){
    const other=pair[1-i].getAttribute('uv');
    const n=g.userData.panel.columns;
    const join:number[]=[];
    for(let j=0;j<other.count;j++){
      const u=j%(n+1),k=j+n-u*2;
      join.push(other.getX(k),other.getY(k),.5*smooth(abs(u*2/n-1),.56,1));
    }
    g.setAttribute('join',new Float32BufferAttribute(join,3));
  }
}

// Along an A-pose arm the central line and sleeve radius move sideways.
// The UV axis follows that line while the actual arm hangs from a ball joint.
// Each row: arc fraction, Y, distance from centre, UV radius, local radius.
const arms:Record<Cut,number[][]>={
  lin:[[0,350,125,19,.02],[.07,379,139,36,.081],[.26,478,174,34,.078],
    [.45,533,191,33,.067],[.56,563,212,34,.068],[.74,612,234,32,.063],
    [.93,659,259,31,.057],[1,677,270,27,.06]],
  mara:[[0,318,150,21,.017],[.07,354,156,43,.081],[.22,425,179,61,.118],
    [.35,474,195,46,.106],[.44,504,210,36,.069],[.55,535,226,35,.061],
    [.69,588,252,34,.058],[.88,653,285,28,.048],[1,679,301,25,.046]],
  chen:[[0,345,167,16,.012],[.08,377,181,29,.083],[.19,418,195,44,.087],
    [.36,483,221,43,.076],[.48,525,244,48,.083],[.58,557,265,48,.089],[.6,574,273,40,.076],
    [.66,604,285,37,.061],[.78,646,317,29,.057],[.96,703,350,23,.043],[1,731,361,22,.04]],
  elias:[[0,302,161,19,.014],[.1,337,173,32,.084],[.19,385,196,39,.082],
    [.37,453,222,44,.085],[.45,509,238,43,.079],[.55,554,258,43,.082],
    [.6,575,268,40,.082],[.65,599,276,38,.059],[.8,647,309,30,.053],[1,715,348,21,.038]],
  guard:[[0,370,190,29,.023],[.1,407,193,52,.096],[.27,477,221,43,.09],
    [.46,543,239,45,.085],[.55,589,257,46,.088],[.7,640,289,42,.087],
    [.85,688,313,38,.075],[1,731,338,35,.073]],
};
// Under a cape the arm is painted from the visible sleeve below the cape.
function underCape(cut:Cut,t:number,py:number){
  if(cut==='lin'&&t<.45)return lerp(551,558,t/.45);
  if(cut==='guard'&&t<.46)return lerp(558,565,t/.46);
  return py;
}
function sleevePlan(cut:Cut,t:number){
  const rows=arms[cut];
  let i=0;
  while(i+2<rows.length&&rows[i+1][0]<t)i++;
  const v=(i+(t-rows[i][0])/(rows[i+1][0]-rows[i][0]))/(rows.length-1);
  return [1,2,3,4].map(col=>spline(rows,v,col));
}

export function sleeves(upper:Kit,lower:Kit,side:number,cut:Cut,o?:Outfit,articulated=false){
  const guard=cut==='guard',bare=cut==='chen'||cut==='elias';
  const top=o?.top??0x202337;
  for(const arm of [false,true]){
    if(bare&&!arm)continue;
    const pair:BufferGeometry[]=[];
    for(const back of [false,true]){
      const g=surface(12,16,(u,v)=>{
        const a=PI*(u-.5),s=sin(a),c=cos(a);
        const t=arm?.574*(1-v):1-.487*v;
        const [py,px,radius,width]=sleevePlan(cut,t);
        const {d}=crossSection(cut,py,width,width*1.045,'arm');
        const b=back?-1:1;
        const crease=.0034*cos(7*a+10*t)*sin(11*t);
        const y=arm?(guard?.084:.07)-t*(guard?.941:.706):
          cut==='lin'?-.182+(1-t)*.442:cut==='mara'?-.236+(1-t)*.534:(guard?-.40:-.288)+(1-t)*(guard?.886:.655);
        // Cloth and bare skin converge inside the wrist. The camera can go
        // behind the shoulder without revealing a painted hand on the cuff.
        const dx=side*b*s;
        const cap=smooth(t,0,.092);
        const reach=cap===1?1:Math.sqrt(1-(1-t/.092)**2);
        const shoulder=cut==='lin'?lerp(.66,1,smooth(t,.09,.39)):1;
        const rw=lerp(guard?.098:.082,width+crease,cap)*shoulder;
        const rd=lerp(guard?.107:.092,d+crease,cap)*shoulder;
        const correction=cut==='mara'?30*smooth(t,.14,.41)*(1-.4*smooth(t,.81,1)):cut==='elias'?8:0;
        const refY=underCape(cut,t,py);
        const refX=refY!==py?(guard?243:195):px-correction;
        return {point:[b*s*rw*reach,y-side*b*s*.007*reach,b*c*rd*reach],
          uv:tex(512+side*b*refX+s*radius*.71*reach,refY+dx*radius*.25*reach)};
      });
      (arm?upper:lower).shape(print(cut,back,top),g,true);
      pair.push(g);
    }
    joinSleeve(pair);
  }
  const w=guard?.084:bare?.073:cut==='mara'?.054:.063;
  lower.orb(tone(top),0,0,0,w,w*.79,w*1.08,0,true);
  if(!o)return;
  if(!articulated)hand(lower,o,side);
  if(cut==='lin'){
    // Rolled sleeves end above the wrist, as on the station plate.
    loft(lower,{...tone(o.skin),surface:'skin'},[[-.31,.032,.03],[-.251,.036,.034],
      [-.211,.042,.038],[-.166,.049,.045],[-.148,.051,.047]],.93,18);
    loft(lower,hide,[[-.19,.049,.05],[-.187,.065,.067],[-.147,.064,.067]],.94,20);
    for(const y of [-.185,-.154])loft(lower,bronze,[[y,.066,.068],[y+.003,.066,.068]],.92,18,false);
    lower.orb(gold,side*.065,-.169,.005,.006,.009,.009);
  }else if(cut==='mara'){
    loft(lower,{...tone(o.skin),surface:'skin'},[[-.311,.031,.029],[-.26,.036,.031],[-.214,.043,.038]],.95,18);
    loft(lower,tone(0x183331),[[-.242,.046,.048],[-.24,.055,.058],[-.192,.059,.064]],.92,22);
    for(const y of [-.239,-.207])loft(lower,bronze,[[y,.058,.064],[y+.004,.059,.065]],.92,22,false);
    lower.orb(gold,side*.056,-.221,.015,.007,.008,.008);
  }else if(bare){
    const skin={...tone(o.skin),surface:'skin' as const};
    loft(lower,skin,[[-.31,.03,.026],[-.26,.036,.033],[-.202,.04,.041],[-.124,.051,.055,.005],
      [-.083,.06,.063,.005],[-.031,.064,.064],[.014,.061,.06]],.94,20);
    loft(lower,tone(cut==='chen'?0xb96a2e:0xe3cdae),
      [[-.058,.055,.055],[-.056,.079,.081],[-.032,.082,.084],[-.018,.077,.078],[.006,.08,.085],[.028,.063,.069]],.88,24,true,
      ([x,y,z],a)=>({point:[x,y+.009*sin(2*a),z]}));
    if(cut==='chen'&&side>0){
      loft(lower,hide,[[-.236,.045,.045],[-.201,.051,.055],[-.187,.051,.055]],.88,18);
      lower.orb(bronze,.034,-.204,.035,.01,.011,.01);
    }
  }else{
    loft(lower,hide,[[-.287,.025,.026],[-.286,.062,.065],[-.276,.062,.065]],.94,18);
    for(const j of [-.281,-.229])loft(lower,bronze,[[j,.063,.066],[j+.004,.063,.066]],.9,18,false);
    lower.orb(gold,side*.06,-.257,.007,.008,.012,.012);
  }
  if(cut==='mara'||cut==='elias'){
    const w=cut==='mara'?.081:.062;
    upper.orb(cut==='mara'?bronze:jade,-side*.011,.043,0,w,.023,.092,0,true);
    upper.orb(burnish,side*.005,.065,.044,.013,.008,.013);
    if(cut==='mara')for(let i=0;i<11;i++){
      const a=PI*(i+.5)/11, x=side*w*sin(a),z=.089*cos(a);
      sweep(upper,i%2?gold:bronze,[[x,.053,z,.008],[x*1.2,.024,z*1.1,.007],
        [x*1.31,-.019,z*1.17,.003]],.8);
    }
  }
}

// Boot shafts and breeches use separate rings. The underside of a sole must
// remain independent of a deep calf flexion (see the ankle weights in Skin).
const legs:Record<Exclude<Cut,'guard'>,number[][]>={
  // source Y, X offset, UV radius, target X radius
  lin:[[980,67,18,.091],[1031,76,23,.084],[1089,83,32,.088],[1127,87,38,.079],
    [1164,91,38,.082],[1209,94,40,.084],[1249,98,37,.075],[1279,101,35,.074]],
  mara:[[705,67,47,.119],[750,78,58,.125],[798,92,73,.107],[868,98,78,.09],
    [942,103,64,.077],[1024,110,49,.069],[1090,116,44,.059],[1155,121,43,.055]],
  chen:[[1138,100,53,.099],[1152,114,66,.098],[1193,125,76,.102],[1234,129,73,.099],
    [1267,132,67,.09],[1300,135,64,.093],[1339,138,52,.089],[1369,140,41,.076]],
  elias:[[856,72,33,.092],[945,92,45,.09],[1026,98,52,.087],[1094,107,54,.09],
    [1149,112,47,.08],[1204,118,51,.089],[1253,122,50,.084],[1313,128,38,.073]],
};

export function breeches(thigh:Kit,calf:Kit,o:Outfit,side:number){
  const cut=castCut[o.kind];
  const tall=cut==='lin'||cut==='mara';
  const rows=legs[cut],lim=cut==='mara'?-.018:tall?-.157:-.278;
  for(const back of [false,true])for(const upper of [false,true]){
    const g=surface(10,14,(u,v)=>{
      const t=cut==='mara'?(upper?.967*(1-v):1-.112*v):upper?.644*(1-v):1-.416*v;
      const py=spline(rows,t,0),r=spline(rows,t,3);
      const {d}=crossSection(cut,py,r,r*1.095,'leg');
      const b=back?-1:1,a=(u-.5)*PI,s=sin(a);
      const x=512+b*side*spline(rows,t,1)+s*spline(rows,t,2)*.76;
      const y=upper?-.454*(1-v):lerp(lim-.018,.027,v);
      const fold=.0045*cos(a*3.7+t*28)+.002*sin(7*a-t*17);
      // Chen's apron hides most of his pants from the front. On the far
      // side, use the exposed lower material too, without the tool pockets.
      const ry=back&&cut==='lin'?Math.max(py,1192):back&&cut==='elias'?Math.max(py,1152):py;
      // Turn the breeches into the waistband. The end of each thigh
      // narrows inwards and overlaps the pelvis under the short tunic.
      const gather=cut==='mara'&&upper?Math.max(0,1-t/.121):0;
      return {point:[b*s*(r+fold)*(cut==='lin'&&upper?.84:1)*(1-.245*gather)-side*.075*gather,
        y+gather*.089,b*cos(a)*(d+fold)*(1-.31*gather)],uv:tex(x,ry)};
    });
    (upper?thigh:calf).shape(print(cut,back,o.pants),g,true);
  }
  calf.orb(tone(o.pants),0,-.003,0,.079,.072,.086,0,true);
}

// Three continuous rolls of wool with an overlapping bias fold. The inner
// edge closes against the neck and the outer one sits on top of the cape.
function wrap(k:Kit){
  for(let j=0;j<3;j++){
    const dye=tone([0x831826,0xac2025,0xbe2d28][j],.97);
    const w=.247-j*.035, d=.208-j*.018, h=.58+.041*j;
    loft(k,dye,[[h-.061,.105,.103],[h-.047,w*.83,d*.87],
      [h-.028,w,d],[h-.006,w+.004,d+.008],[h+.018,w-.007,d],
      [h+.035,w*.81,d*.86],[h+.042,.066,.063]],.92,64,true,([x,y,z],a,v)=>{
      const c=cos(a), s=sin(a);
      const bias=(j===1?-.024:.022)*s+.006*sin(a*3+.62*j);
      const ripple=1+.022*sin(12*a+v*4)+.014*cos(7*a-v*5);
      const edge=.49+.49*sin(PI*v)+.076*sin(11*a+.9*j+v*6);
      return {point:[x*ripple,y-.033*c+bias+.003*sin(16*a+v*3),z*ripple+.009],
        tint:[edge,edge,edge]};
    });
  }
}

export function fittings(k:Kit,cut:Cut,tailored=false){
  if(cut==='lin'){
    cape(k,'lin',tailored);
    // Pleats rise towards the back and cross over the open neckline.
    if(tailored)wrap(k);
    else for(let i=0;i<3;i++){
      const h=.581+.036*i,w=.224-.019*i;
      loft(k,tone([0x8b1d21,0xc12723,0xa92021][i]),[
        [h-.062,w*.75,.135],[h-.042,w,.185],[h-.014,w+.007,.19],
        [h+.012,w,.18],[h+.033,w*.68,.131],[h+.039,.091,.079]
      ],.93,44,true,([x,y,z],a)=>({point:[x,y-.03*cos(a)+.019*sin(a+i*2)+.003*sin(7*a),z*1.125]}));
    }
    sweep(k,tone(0xc02726),[[.093,.595,-.119,.057],[.117,.607,-.17,.063],
      [.119,.599,-.218,.066],[.118,.572,-.251,.047],[.117,.554,-.25,.001]],.36,[0,0,-1],true);
    k.orb(bronze,.144,.483,.156,.032,.037,.015,0,true);
    k.ring(gold,.144,.483,.169,.028,.003);
  }
  if(cut==='mara'){
    loft(k,hide,[[.097,.169,.133],[.114,.171,.14],[.142,.165,.131]],.89,32);
    k.box(bronze,.067,.049,.015,0,.118,.145);
    k.box(hide,.048,.034,.018,0,.118,.15);
    for(const s of [-1,1]){
      sweep(k,bronze,[[s*.004,.542,.138,.011],[s*.053,.545,.141,.034],
        [s*.079,.569,.123,.028],[s*.095,.565,.109,.0002]],.45,[0,0,1],true);
      sweep(k,bronze,[[s*.004,.532,.138,.012],[s*.011,.492,.153,.018],
        [s*.026,.443,.17,.018],[s*.042,.432,.171,.0001]],.27,[0,0,1],true);
      sweep(k,bronze,[[0,.519,.137,.014],[s*.023,.527,.139,.02],[s*.048,.536,.133,.028],
        [s*.061,.54,.124,.0001]],.42,[0,0,1],true);
      sweep(k,burnish,[[0,.521,.144,.009],[s*.021,.515,.145,.013],
        [s*.044,.504,.136,.025],[s*.05,.499,.134,.0001]],.47);
    }
    k.orb(gold,0,.518,.15,.019,.019,.013);
  }
  if(cut==='chen'){
    // A real pendant casts its own shadow across the leather.
    const y=.307,z=tailored?.181:.13;
    if(tailored)k.line(bronze,.005,[-.09,.55,.098],[-.064,.464,.154],[0,.389,z],[.07,.458,.164],[.088,.55,.098]);
    k.orb(antique,0,y,z,.068,.072,.017,0,true);
    k.ring(gold,0,y,z+.016,.058,.006);
    k.orb(tone(0xffe2ad),0,y,z+.015,.056,.055,.009,0,true);
    k.ring(bronze,0,y+.084,z,.014,.004);
    for(let i=0;i<12;i++){
      const a=i*tau/12;
      k.box(coal,.003,i%3?.007:.011,.004,.043*sin(a),y+.043*cos(a),z+.025,0,0,-a);
    }
    k.line(coal,.003,[-.022,y+.018,z+.027],[0,y,z+.027],[.029,y+.012,z+.027]);
    k.orb(seal,0,y,z+.03,.006,.006,.004);
  }
  if(cut==='guard'){
    cape(k,'guard');
    // A dark swivel and raised train collar bridge the moving clock head.
    loft(k,coal,[[.634,.094,.093],[.82,.084,.08],[.939,.071,.069]],.85,20);
    for(let j=0;j<6;j++){
      const y=.769+j*.022;
      loft(k,j%2?bronze:antique,[[y,.088,.087],[y+.014,.088,.086]],.87,18);
    }
    for(const [p,a,b] of [[coal,0,1],[burnish,.929,.967],[seal,0,1]] as const){
      if(!tailored&&p===seal)continue;
      k.shape(p,surface(32,4,(u,v)=>{
        const t=lerp(a,b,v),q=lerp(.62,tau-.62,u),r=.156+t*.037+(p===seal?-.002:p===coal?0:.003);
        return {point:[r*sin(q),.715+t*(tailored?.219:.166)-.041*cos(q),r*cos(q)]};
      },false,p===seal),true);
    }
  }
}

/** Keep sole and heel on the foot bone. The upper rings blend into the shin. */
export function fieldBoots(k:Kit,o:Outfit,side:number){
  const cut=castCut[o.kind];
  const tall=cut==='mara'||cut==='lin',lim=cut==='mara'?-.007:tall?-.157:-.257;
  const [top,cx,bx,r]={
    lin:[1287,107,109,31],mara:[1161,123,123,37],
    chen:[1373,128,143,39],elias:[1321,115,141,34],
  }[cut];
  // Y, width, depth, centre Z, registration row.
  const rows=[
    [-.445,.078,.138,.034,1506],[-.421,.079,.133,.034,1496],[-.398,.075,.118,.022,1484],
    [-.387,.071,.103,.018,1462],[-.367,.064,.091,.011,1440],[-.346,.063,.074,.001,1424],
    [-.313,.067,.074,.001,1412],[lim-.049,cut==='mara'?.095:.077,.089,-.004,top+31],
    [lim-.024,.086,.098,-.004,top+17],[lim,.086,.098,-.005,top],
  ];
  const pair:BufferGeometry[]=[];
  for(const back of [false,true]){
    const g=surface(14,18,(u,v)=>{
      const a=(u-.5)*PI,s=sin(a),c=cos(a),b=back?-1:1;
      const p=(i:number)=>spline(rows,v,i);
      const heel=smooth(p(4),1420,1500),toe=p(3);
      const x=(back?bx:cx)+(back?5:12)*heel;
      return {point:[b*power(s,.82)*p(1),p(0),toe+b*power(c,.77)*p(2)],
        uv:tex(512+side*b*x+power(s,.89)*(r*.78+heel*7),p(4))};
    });
    k.shape(print(cut,back,o.shoes),g,true);
    pair.push(g);
  }
  joinSleeve(pair);
  loft(k,coal,[[-.473,.002,.002,.03],[-.471,.076,.133,.032],[-.464,.079,.138,.034],
    [-.451,.081,.141,.034],[-.442,.079,.138,.034]],.67,20);
  loft(k,hide,[[-.451,.081,.141,.034],[-.446,.082,.142,.034]],.69,20,false);
  loft(k,tone(o.shoes,.61),[[lim-.018,.088,.1,-.005],[lim+.001,.089,.1,-.005],
    [lim+.005,.059,.067,-.005]],.81,18);
  if(tall){
    loft(k,antique,[[lim-.011,.089,.101,-.005],[lim-.006,.09,.102,-.005]],.81,18,false);
    k.orb(gold,side*.081,lim-.021,.037,.009,.011,.009);
    if(cut==='mara'){
      loft(k,hide,[[-.075,.086,.099,-.004],[-.046,.089,.101,-.004]],.83,22);
      k.box(bronze,.018,.038,.059,side*.087,-.06,.027);
      k.box(hide,.019,.023,.039,side*.091,-.06,.027);
    }
  }
}
