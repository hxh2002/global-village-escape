/** Purpose-built workstations. Progress is authoritative so a join, a rewind,
 * a bot and a stopped clock all leave the same physical evidence. */
import * as T from 'three';
import {MP,glow} from '../art/Mat';
import {box,cyl} from './StationCraft';
import {worktop} from './Worktops';
import type {WorldBatch} from './WorldBatch';

type Operate=(progress:number,busy:boolean,time:number,sending:boolean)=>void;
type Bench={g:T.Group;motion:(x:number,y:number,z:number)=>T.Group};
const brass=()=>MP.color(0xe6a448,.39,.44);
const teal=()=>MP.color(0x337071,.47,.3);
const lacquer=()=>MP.color(0xa43a29,.47,.14);
const leaf=()=>MP.color(0xffedbe,.84,0);
const indigo=()=>MP.color(0x1d3844,.62,.18);

function plinth(g:T.Group,w:number,d:number,wood:boolean) {
  const legs=wood?MP.woodDark():MP.iron();
  const edge=brass();
  for(const sign of [-1,1]){
    const x=sign*(w/2-.126);
    for(const dz of [d/2-.116,-d/2+.116]){
      box(g,.124,1.01,.113,legs,x,.528,dz);
      for(const y of [.109,.832])box(g,.139,.116,.129,edge,x,y,dz);
    }
    box(g,.127,.078,d-.15,legs,x,.24,0);
    box(g,w-.148,.124,.092,legs,0,.862,sign*(d/2-.122));
  }
  box(g,w-.11,.08,.088,legs,0,.202,-.04);
  box(g,w,.102,d,wood?MP.plank(1,.5):MP.panel(),0,.979,0);
  box(g,w+.013,.042,d+.013,edge,0,.963,0);
}

function volume(g:T.Group,x:number,y:number,z:number,w:number,d:number,cover:T.Material,turn=0) {
  const book=new T.Group();
  book.position.set(x,y,z);book.rotation.y=turn;g.add(book);
  box(book,w-.021,.079,d-.021,leaf(),0,.059,0);
  for(const dy of [.013,.103])box(book,w,.019,d,cover,0,dy,0);
  box(book,.048,.109,d,cover,-w/2+.017,.06,0);
  for(const dz of [-.27,.27])box(book,.057,.116,.023,brass(),-w/2+.017,.06,dz*d);
  box(book,w*.36,.011,d*.53,leaf(),w*.184,.115,-.044);
}

function docket({g,motion}:Bench,archive:boolean):Operate {
  const wood=MP.woodDark(),green=teal(),slip=leaf(),seal=lacquer(),iron=MP.iron(),gold=brass();
  const side=archive?1:-1, px=side*-.127;
  // Wire file tray vs. pigeonholes. The shallow drawer stays inside the working edge.
  let drawer!:T.Group;
  const drawers=archive?5:3;
  const face=archive?green:MP.color(0x9c5330);
  for(let i=0;i<drawers;i++){
    const dx=side*.484;
    const y=.208+i*.156;
    const holder=i===drawers-1?motion(dx,y,.08):undefined;
    box(holder??g,.55,.144,.618,face,holder?0:dx,holder?0:y,holder?0:.08);
    box(holder??g,.232,.064,.016,slip,holder?0:dx,holder?0:y,holder ? .317 : .397);
    box(holder??g,.164,.028,.045,gold,holder?0:dx,holder?-.015:y-.015,holder ? .344 : .424);
    if(holder)drawer=holder;
  }
  // A hinged leaf turns around the binding. Printed rules are part of the leaf.
  box(g,1.016,.047,.662,archive?seal:green,px,1.058,.104,-.01);
  for(const s of [-1,1]){
    box(g,.469,.067,.618,slip,px+s*.243,1.096,.104);
    for(let n=0;n<7;n++)
      box(g,.29+.015*(n%4),.004,.014,n===1?seal:indigo(),px+s*.243,1.131,-.108+n*.064);
    box(g,.023,.009,.57,gold,px+s*.018,1.139,.104);
  }
  const page=motion(px,1.148,.104);
  box(page,.455,.009,.599,slip,.241,0,0);
  for(let n=0;n<6;n++)
    box(page,.338,.012,.012,n===0?seal:iron,.24,0,-.213+n*.071);
  const stamp=motion(px+.259,1.458,.27);
  box(stamp,.103,.062,.103,seal,0,.028,0);
  cyl(stamp,.024,.038,.105,8,wood,0,.103,0);
  cyl(stamp,.052,.053,.061,8,seal,0,.177,0);
  if(archive){
    // A set of bundled cloth ledgers and an angled five-bay card rack.
    for(let i=0;i<4;i++)volume(g,.648,1.04+i*.117,.064,.39,.568,[seal,indigo(),green,seal][i],i%2?.058:-.03);
    box(g,1.73,.711,.177,wood,0,1.386,-.413);
    for(let i=0;i<5;i++){
      const x=(i-2)*.324;
      for(let j=0;j<3;j++){
        const y=1.168+j*.208;
        box(g,.29,.183,.093,(i+j)%4?green:seal,x,y,-.31);
        box(g,.147,.074,.014,slip,x,y+.018,-.257);
        box(g,.113,.023,.054,gold,x,y-.025,-.238);
      }
    }
    for(let j=0;j<2;j++)volume(g,-.18,1.746+j*.116,-.343,.564,.281,j?green:seal,j*.12);
  }else{
    // Freight office pigeonholes and a string-tied parcel, stamped on delivery.
    for(const y of [1.092,1.48,1.856])box(g,1.58,.057,.321,wood,.02,y,-.356);
    for(let i=0;i<5;i++){
      const x=(i-2)*.376;
      box(g,.047,.837,.302,wood,x,1.466,-.357);
      if(i>0)for(let j=0;j<2;j++){
        const count=1+(i*13+j*7)%5;
        for(let k=0;k<count;k++)
          box(g,.278,.045,.309,k%2?slip:MP.color(0xc28956),x-.183,1.149+j*.38+k*.054,-.342,(j-k)*.021);
      }
    }
    box(g,.441,.308,.461,MP.crate(),-.687,1.194,.105);
    box(g,.046,.331,.473,slip,-.687,1.195,.105);
    box(g,.45,.328,.033,slip,-.687,1.193,.108);
    box(g,.128,.096,.022,seal,-.81,1.232,.344);
    box(g,.539,.178,.428,MP.crate(),.424,.346,0);
  }
  return(p,active)=>{
    const turn=p*(archive?8:5);
    const t=turn-Math.floor(turn);
    page.rotation.z=p===1?Math.PI:Math.PI*t*t*(3-2*t);
    drawer.position.z=.08+Math.sin(Math.PI*p)*.192;
    stamp.position.y=active?1.18+.39*Math.sin(Math.PI*t):1.146;
    stamp.position.x=px+(active ? .287 : .536);
  };
}

export function recordsDesk(g:T.Group,id:string,batch:WorldBatch) {
  const {width,depth}=worktop(id);
  const moving:T.Group[]=[];
  function motion(x:number,y:number,z:number){
    const part=new T.Group();g.add(part);part.position.set(x,y,z);moving.push(part);
    return part;
  }
  plinth(g,width,depth,true);
  const operate=docket({g,motion},id==='task_4');
  const shade=teal(),metal=brass();
  cyl(g,.035,.042,.992,8,metal,-.792,1.51,-.29);
  box(g,.041,.045,.547,metal,-.792,1.998,-.04);
  cyl(g,.08,.193,.144,10,shade,-.792,1.934,.21);
  const lamp=cyl(g,.142,.106,.104,10,glow(0xffc05e,1.21),-.792,1.821,.21);
  const lockBars=new T.Group();
  lockBars.visible=false;
  for(const y of [.57,1.18])box(lockBars,width+.059,.042,.042,glow(0x78b8b5,2.2),0,y,depth*.5+.075);
  g.add(lockBars);
  for(const part of moving)batch.pack(part);
  batch.pack(g,[lamp,lockBars,...moving]);
  return {operate,lamp,lockBars};
}
