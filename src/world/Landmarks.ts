/**
 * Station landmarks. The roofs change the silhouette and the entrance,
 * never the walkable cross section or the collision map. A prop here must
 * stand on a blocked wall, sit on a roof or clear a running adult.
 */
import * as T from 'three';
import {MP,glow} from '../art/Mat';
import {box,cyl} from './StationCraft';
import {lettering,plaque} from './StationLettering';
import {registry,depot,substation,type Room} from './Levels';

export interface Fan {
  blades:T.Group;
  centre:T.Vector3;
  speed:number;
}
export interface Foundry {
  fans:Fan[];
  drips:T.Vector3[];
  steam:{x:number;y:number;z:number}[];
  light:(spec:{id:string;x:number;y:number;z:number;color:number;intensity:number;distance:number})=>unknown;
}

const brass=()=>MP.color(0xf4ae53,.39,.46), bronze=()=>MP.color(0xb76939,.51,.36);
const patina=()=>MP.color(0x3f8281,.54,.3), ink=()=>MP.color(0x123641,.52,.21);
const cinnabar=()=>MP.color(0xb13f27,.62,.19);
const V=T.Vector3;

function strut(root:T.Object3D,a:T.Vector3,b:T.Vector3,w:number,h:number,m:T.Material) {
  const mid=a.clone().lerp(b,.5);
  const bar=box(root,w,h,a.distanceTo(b)+.015,m,mid.x,mid.y,mid.z);
  bar.quaternion.setFromUnitVectors(new V(0,0,1),b.clone().sub(a).normalize());
  return bar;
}

/** Eaves rise smoothly to each corner. All four fields share the exact hip line. */
export function glazedRoof(root:T.Group,x:number,y:number,z:number,w:number,d:number,ridge:number,rise:number) {
  const tile=MP.roof(), wood=MP.woodDark(),trim=brass(),teal=patina();
  const bend=Math.min(.31,d*.056);
  const point=(side:number,u:number,v:number)=>{
    const across=(w+(ridge-w)*v)*.5, end=d*.5*(1-v);
    const lift=rise*v*(.49+.51*v)+bend*(u**4)*(1-v)**2;
    switch(side){
      case 0:return new V(x+u*across,y+lift,z+end);
      case 1:return new V(x+across,y+lift,z-u*end);
      case 2:return new V(x-u*across,y+lift,z-end);
      default:return new V(x-across,y+lift,z+u*end);
    }
  };
  const ring=5;
  for(let side=0;side<4;side++){
    const span=side%2?d:w,n=Math.ceil(span*1.75);
    const pos:number[]=[],uv:number[]=[],idx:number[]=[];
    for(let i=0;i<=n;i++){
      const u=i/n*2-1;
      let last=point(side,u,0);
      for(let j=0;j<=ring;j++){
        const v=j/ring,p=point(side,u,v);
        pos.push(p.x,p.y,p.z);
        uv.push((side%2?p.z:p.x)*.45,v*Math.hypot((side%2?w-ridge:d)*.5,rise)*.52);
        if(i&&j){
          const k=i*(ring+1)+j;
          idx.push(k-ring-2,k-1,k,k-ring-2,k,k-ring-1);
        }
        if(j&&i===0)strut(root,last,p,.129,.155,teal);
        last=p;
      }
      if(i){
        const a=point(side,(i-1)/n*2-1,0),b=point(side,u,0);
        strut(root,a,b,.152,.162,wood);
        strut(root,a.clone().add(new V(0,.049,0)),b.clone().add(new V(0,.049,0)),.163,.048,trim);
      }
    }
    const geo=new T.BufferGeometry();
    geo.setAttribute('position',new T.Float32BufferAttribute(pos,3));
    geo.setAttribute('uv',new T.Float32BufferAttribute(uv,2));
    geo.setIndex(idx);geo.computeVertexNormals();
    root.add(new T.Mesh(geo,tile));
    const corner=point(side,-1,0);
    cyl(root,.043,.11,.27,6,trim,corner.x,corner.y+.109,corner.z);
  }
  box(root,ridge+.38,.19,.23,teal,x,y+rise,z);
  box(root,ridge+.41,.04,.25,trim,x,y+rise+.057,z);
  for(const side of [-1,1]){
    const px=x+side*(ridge*.5+.05);
    box(root,.128,.46,.192,teal,px,y+rise+.13,z).rotation.z=-side*.52;
    box(root,.155,.084,.198,trim,px+side*.073,y+rise+.25,z).rotation.z=-side*.52;
  }
}

/** Paper shades are small, self-lit facets. Each has an opaque cap and frame. */
export function shade(root:T.Group,x:number,y:number,z:number,scale=1){
  const g=new T.Group();root.add(g);g.position.set(x,y,z);g.scale.setScalar(scale);
  const trim=brass(),dark=MP.woodDark();
  cyl(g,.022,.022,.49,5,dark,0,.57,0);
  for(let i=-3;i<=3;i++){
    const r=(k:number)=>.268*Math.cos(k*.241);
    cyl(g,r(i+.5),r(i-.5),.101,10,glow(i%2?0xff9144:0xffb051,i%2?.97:1.05),0,i*.1,0);
  }
  for(const side of [-1,1]){
    cyl(g,.194,.194,.085,10,dark,0,side*.374,0);
    cyl(g,.181,.181,.04,10,trim,0,side*.423,0);
  }
  cyl(g,.031,.024,.238,6,trim,0,-.54,0);
  cyl(g,.023,.09,.22,7,cinnabar(),0,-.73,0).userData.pin='top';
}

function archive(g:T.Group,base:T.Group,f:Foundry){
  const wood=MP.woodDark(),red=cinnabar(),gold=brass(),green=patina();
  box(g,10.3,.25,5.19,wood,31,6.15,12.5);
  glazedRoof(g,31,6.31,12.5,11.04,6.16,6.14,1.41);
  // Lit clerestory with a ribbed window and a smaller tiled saddle.
  box(g,3.34,1.61,1.88,wood,31.4,7.66,12.5);
  for(const s of [-1,1]){
    for(let i=0;i<7;i++){
      const x=31.4+(i-3)*.43;
      box(g,.36,.69,.054,i%3?glow(0xffb74e,1.04):glow(0xffce75,.74),x,7.95,12.5+s*.949);
    }
    for(const dz of [-.59,-.2,.2,.59])
      box(g,.079,.63,.313,glow(0xffb345,.83),31.4+s*1.673,7.975,12.5+dz);
  }
  for(const y of [7.55,8.08,8.31]){
    box(g,3.54,.062,2.04,y===7.55?gold:green,31.4,y,12.5);
  }
  glazedRoof(g,31.4,8.5,12.5,4.28,2.67,2.92,.71);
  box(g,10.58,.13,.23,red,31,6.1,15.117);
  for(let i=0;i<=10;i++){
    const x=26+i;
    box(g,.124,.224,.65,green,x,6.014,15.17);
    box(g,.18,.052,.116,gold,x,6.06,15.456);
  }
  for(const x of [26.21,29.89,33.115,35.782]){
    cyl(g,.126,.153,2.98,8,red,x,4.6,15.09);
    for(const y of [3.22,3.51,5.66,5.91])cyl(g,.168,.168,.089,8,gold,x,y,15.09);
    for(const side of [-1,1])
      box(g,.47,.14,.32,wood,x+side*.157,5.825,15.138).rotation.z=side*.57;
  }
  // The return-window plaque is high enough to run underneath.
  plaque(g,'档案室',.68,31.49,5.86,15.49,0x14524f);
  plaque(g,'东楼',.77,26.1,4.96,14.2,0xa83326,true).rotation.y=-Math.PI/2;
  for(const x of [26.78,29.42,33.56,35.28])shade(g,x,5.53,15.51,.93);
  for(const x of [27.01,29.995,32.6,34.14,35.95])f.drips.push(new V(x,6.31,15.54));
  // Ground-level brick piers belong to the slab, never the upper cutaway.
  for(const px of [26.22,30.99,33.38,35.78]){
    box(base,.28,2.9,.29,MP.brick(1,2),px,1.48,18.038);
    box(base,.38,.158,.39,green,px,2.7,18.06);
  }
  for(const y of [.24,2.87]){
    box(base,10.12,.17,.26,green,31,y,18.134);
    box(base,10.18,.038,.32,gold,31,y+.084,18.134);
  }
  f.light({id:'archive-candle',x:31.46,y:5.13,z:15.93,color:0xffab51,intensity:3,distance:5.1});
}

function freight(g:T.Group,f:Foundry) {
  const iron=MP.iron(),red=cinnabar(),yellow=MP.color(0xe19a30);
  const rust=bronze(),paper=glow(0xffda96,.88);
  // South-facing loading clerestories. The saw teeth have solid end caps.
  box(g,7.11,.22,9.11,iron,-5.5,3.18,-10.5);
  for(let i=0;i<3;i++){
    const z=-12.02+i*3;
    const rise=1.04;
    const cut=new T.Shape();
    cut.moveTo(-3,0);cut.lineTo(0,0);cut.lineTo(0,rise);cut.closePath();
    const cap=new T.ExtrudeGeometry(cut,{depth:7.08,bevelEnabled:false});
    cap.rotateY(-Math.PI*.5);
    const ledge=new T.Mesh(cap,MP.plank(.46,.46));
    ledge.position.set(-1.96,3.245,z);g.add(ledge);
    const slope=Math.atan(rise/3),length=Math.hypot(rise,3)+.19;
    box(g,7.54,.137,length,MP.tin(3,2),-5.5,3.795,z-1.5).rotation.x=-slope;
    for(let j=0;j<=12;j++)
      box(g,.05,.073,length+.012,iron,-9.22+j*.62,3.889,z-1.533).rotation.x=-slope;
    for(let j=0;j<10;j++){
      const px=-8.58+j*.684;
      box(g,.601,.674,.059,j===i*3||j===7?ink():glow(0xffbf69,.86),px,3.826,z+.021);
      box(g,.657,.054,.082,iron,px,3.907,z+.029);
    }
    for(const h of [3.35,4.283]){
      box(g,7.55,.126,.192,rust,-5.5,h,z+.02);
      box(g,7.59,.031,.195,yellow,-5.5,h+.047,z+.023);
    }
    for(const s of [-1,1])box(g,.106,.146,length+.026,red,-5.5+s*3.722,3.82,z-1.5).rotation.x=-slope;
  }
  const paint=MP.color(0x985239),dark=ink();
  for(const x of [-8.935,-6.09,-2.916,-2.07]){
    box(g,.198,3.28,.237,paint,x,1.646,-5.955);
    for(const h of [.27,.54,.81,1.08])
      box(g,.212,.176,.251,yellow,x,h,-5.955);
  }
  for(const x of [-8.921,-5.775,-3.639,-2.24]){
    for(const z of [-5.39,-6.42])box(g,.149,.16,1.24,iron,x,3.075,z);
    box(g,.105,.062,1.531,red,x,3.19,-5.66);
    strut(g,new V(x,3.28,-5.02),new V(x,3.974,-6.02),.058,.062,rust);
    f.drips.push(new V(x,3.04,-4.956));
  }
  box(g,7.69,.105,1.38,MP.tin(3,1),-5.5,3.197,-5.432);
  box(g,7.66,.198,.122,iron,-5.5,3.096,-4.762);
  for(let i=0;i<23;i++)
    box(g,.17,.146,.013,yellow,-9.1+.326*i,3.086,-4.695).rotation.z=-.45;
  plaque(g,'乙仓',.925,-7.551,3.745,-5.472,0x942f20);
  for(const x of [-8.59,-6.508])box(g,.088,1.11,.14,iron,x,3.64,-5.559);
  // Painted roundel faces the east approach, directly on the siding.
  cyl(g,1.237,1.237,.078,36,dark,-1.89,1.739,-9.211).rotation.z=Math.PI/2;
  cyl(g,1.125,1.125,.082,36,red,-1.858,1.739,-9.211).rotation.z=Math.PI/2;
  lettering(g,'乙',1.85,-1.81,1.839,-9.211,paper).rotation.y=Math.PI/2;
  // I beam, trolley and an unloaded chain above the through-route.
  for(const h of [2.857,3.048])box(g,.459,.067,4.13,paint,-4.36,h,-5.862);
  box(g,.098,.221,4.129,iron,-4.36,2.95,-5.86);
  for(const s of [-1,1]){
    cyl(g,.141,.141,.079,10,iron,-4.36+s*.228,2.927,-4.128).rotation.z=Math.PI/2;
    box(g,.097,.281,.358,yellow,-4.36+s*.223,2.793,-4.128);
  }
  cyl(g,.144,.144,.539,10,yellow,-4.36,2.657,-4.128).rotation.z=Math.PI/2;
  for(const off of [-.11,.11])
    cyl(g,.019,.019,.32,6,iron,-4.36+off,2.43,-4.128);
  const hook=new T.Mesh(new T.TorusGeometry(.119,.035,5,12,1.62*Math.PI),rust);
  hook.rotation.z=.52*Math.PI;hook.position.set(-4.36,2.266,-4.128);g.add(hook);
  // A hand-painted strip of canvas between fixtures responds to the wind.
  for(const x of [-6.48,-2.439]){
    cyl(g,.036,.163,.163,10,iron,x,2.864,-5.4);
    cyl(g,.126,.103,.091,10,glow(0xffd278,1.31),x,2.755,-5.4);
  }
  for(let i=0;i<4;i++){
    const panel=box(g,.247,.71-.08*(i%2),.028,i%2?rust:red,-8.58+i*.347,2.582,-5.64);
    panel.userData.pin='top';
  }
  f.light({id:'freight-bulb',x:-5.71,y:2.61,z:-5.008,color:0xffbd6f,intensity:2.85,distance:5});
}

function turbine(g:T.Group,f:Foundry,x:number,z:number,direction:number) {
  const green=patina(),metal=MP.iron(),trim=brass();
  const ring=(r:number,w:number,y:number,m:T.Material)=>{
    const mesh=new T.Mesh(new T.TorusGeometry(r,w,6,36),m);
    mesh.rotation.x=Math.PI/2;mesh.position.set(x,y,z);g.add(mesh);
  };
  cyl(g,1.88,1.947,.478,36,green,x,.579,z);
  cyl(g,1.711,1.711,.224,36,ink(),x,.788,z);
  cyl(g,1.497,1.497,.061,36,glow(0x4cb6ac,.66),x,.883,z);
  ring(1.739,.092,.88,trim);
  ring(1.548,.121,.96,metal);
  ring(1.571,.041,1.044,green);
  const blades=new T.Group();
  for(let i=0;i<7;i++){
    const a=i*Math.PI*2/7;
    const pivot=new T.Group();pivot.rotation.y=a;
    const blade=box(pivot,.53,.066,1.122,green,0,0,.805,-.27);
    blade.rotation.z=.212;
    box(pivot,.088,.048,1.09,metal,.197,.038,.87,-.27).rotation.z=.212;
    blades.add(pivot);
  }
  f.fans.push({blades,centre:new V(x,.985,z),speed:direction*1.62});
  for(let i=0;i<10;i++){
    const a=i*Math.PI*.2;
    cyl(g,.046,.053,.088,6,metal,x+1.806*Math.cos(a),.923,z+1.806*Math.sin(a));
    if(i<5)box(g,.04,.048,3.18,metal,x,1.11,z,a);
  }
  for(const r of [.72,1.179])ring(r,.024,1.103,metal);
  cyl(g,.274,.38,.303,12,metal,x,1.095,z);
  cyl(g,.129,.155,.123,8,trim,x,1.278,z);
}

function pumps(g:T.Group,f:Foundry) {
  const metal=MP.iron(),green=patina(),copper=bronze(),trim=brass(),slate=ink();
  box(g,10.09,.25,9.09,MP.panel(4,4),-32,.281,13.5);
  for(let i=0;i<8;i++)box(g,9.84,.055,.044,slate,-32,.418,9.51+i*1.13);
  for(const z of [9.14,17.88]){
    box(g,10.12,.19,.264,green,-32,.443,z);
    box(g,10.18,.05,.284,trim,-32,.503,z);
  }
  turbine(g,f,-34.33,12.91,1);
  turbine(g,f,-29.71,12.91,-1.15);
  for(const dir of [-1,1]){
    const px=-32+dir*4.66;
    for(let i=0;i<11;i++){
      box(g,.42,.051,.182,i%2?trim:metal,px,.459,14.51+i*.29,dir*.49);
    }
    // Return pipes, collared vertical exhaust and rain cap.
    for(let i=0;i<2;i++){
      const z=(dir>0?9.671:15.464)+i*.479;
      const x=-32+dir*(3.97-i*.65);
      const length=8.043-i*1.346;
      cyl(g,.163,.163,length,10,copper,-32,.648,z).rotation.z=Math.PI/2;
      for(let j=-2;j<=2;j++)
        cyl(g,.213,.213,.098,10,trim,-32+j*1.36,.648,z).rotation.z=Math.PI/2;
      for(const side of [-1,1]){
        const cx=-32+side*(length/2-.06);
        cyl(g,.178,.178,.422,10,metal,cx,.59,z);
      }
      const h=1.663-i*.49;
      cyl(g,.185,.198,h,12,copper,x,.501+h/2,z);
      for(const y of [.854,h+.42])cyl(g,.239,.233,.095,12,trim,x,y,z);
      cyl(g,.171,.172,.067,12,slate,x,h+.536,z);
      for(const s of [-1,1])box(g,.033,.353,.059,metal,x+s*.191,h+.63,z);
      cyl(g,.085,.359,.163,10,green,x,h+.854,z);
      if(!i)f.steam.push({x,y:h+.649,z});
    }
  }
  // Both stair flights have an illuminated marker above the actual opening.
  for(const dir of [-1,1]){
    const x=dir===1?substation.south:substation.north,z=dir===1?17.81:9.21;
    const frame=new T.Group();frame.position.set(x,0,z);frame.rotation.y=dir===1?0:Math.PI;g.add(frame);
    for(const s of [-1,1]){
      box(frame,.175,1.23,.18,metal,s*1.31,.953,0);
      box(frame,.146,.11,.722,metal,s*1.31,1.14,-.166).rotation.x=.61;
      box(frame,.164,.496,.105,glow(0x70e2d4,1),s*1.31,.958,.086);
      box(frame,.279,.088,.282,trim,s*1.31,1.503,0);
    }
    plaque(frame,'泵房',.786,0,1.103,.216,0x125453).rotation.x=-.44;
    box(frame,3.09,.125,.62,green,0,1.76,-.14).rotation.x=.18;
    box(frame,3.14,.056,.074,trim,0,1.728,.16);
    box(frame,1.986,.052,.131,glow(0x78fdda,.88),0,.287,.322);
    f.light({id:'pump-stair'+dir,x,y:-.29,z:z+dir*.433,color:0x60e3ca,intensity:2.93,distance:4.2});
  }
}

export function landmark(r:Room,roof:T.Group,base:T.Group,f:Foundry) {
  if(r===registry)archive(roof,base,f);
  if(r===depot)freight(roof,f);
  if(r===substation)pumps(roof,f);
}
