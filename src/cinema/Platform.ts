import * as T from 'three';
import { CharacterRig } from '../art/Characters';
import { ease } from './Direction';
import { Steam } from '../art/Steam';

// Wet stone picks up broken, elongated bands of window light.
function reflections(root:T.Group){
  const map=canvas(256,512,g=>{
    const random=rng(42);
    const bloom=g.createRadialGradient(128,255,0,128,255,128);
    bloom.addColorStop(0,'#ffeda2ac');bloom.addColorStop(1,'#fd942000');
    g.fillStyle=bloom;g.fillRect(0,0,256,512);
    for(let i=0;i<410;i++){
      const y=random()*512,x=(random()-.5)*(random()*212);
      const w=3+random()**3*80;
      g.globalAlpha=random()*(1-Math.abs(y-256)/256)**.7*(1-Math.abs(x)/118);
      g.fillStyle=i%5?'#ffbd5a':'#fff7b7';g.fillRect(128+x-w*.5,y,w,1+random()*4);
    }
    // 横向短笔也要在反光片的四边以内消失。
    g.globalCompositeOperation='destination-in';
    g.globalAlpha=1;
    g.save(); g.scale(1,2);
    const fade=g.createRadialGradient(128,128,68,128,128,126);
    fade.addColorStop(0,'#fff');fade.addColorStop(1,'#fff0');
    g.fillStyle=fade;g.fillRect(0,0,256,256);
    g.restore();
  });
  const m=new T.MeshBasicMaterial({map,transparent:true,depthWrite:false,opacity:.89,blending:T.AdditiveBlending});
  for(const x of [-5.2,-1.9,.88,1.56,4.5,6.2]){
    plane(root,m,1.52,7.2,x,.026,1.35).rotation.z=-x*.085;
  }
}
import { box, brass, canvas, cyl, flat, glow, group, hoop, ink, orb, plane, rng, stroke } from './Workshop';

function stationClock(root:T.Group){
  const clock=group(root,-.71,3.66,.04);
  const dial=canvas(512,512,g=>{
    g.fillStyle='#ffde8c';g.fillRect(0,0,512,512);g.translate(256,256);
    g.fillStyle='#2d211a';g.textAlign='center';g.textBaseline='middle';g.font='bold 51px Georgia';
    for(let i=0;i<60;i++){
      const a=Math.PI*i/30;
      if(i%5===0)g.fillText(String(i?i/5:12),Math.sin(a)*178,-Math.cos(a)*178);
      g.save();g.rotate(a);g.fillRect(-3,-232,i%5?4:8,i%5?13:22);g.restore();
    }
  });
  cyl(clock,ink,.82,.17,0,0,0).rotation.x=Math.PI/2;
  cyl(clock,new T.MeshBasicMaterial({map:dial}),.72,.018,0,0,.092).rotation.set(Math.PI/2,Math.PI/2,0);
  hoop(clock,brass,.746,.034,0,0,.115);
  hoop(clock,ink,.695,.011,0,0,.117);
  for(const [angle,length] of [[(9+52/60)/6,.38],[52/30,.53]]){
    const hand=group(clock,0,0,.126);hand.rotation.z=-angle*Math.PI;
    box(hand,ink,.04,length,.014,0,length*.39,0);
  }
  orb(clock,brass,.067,.067,.04,0,0,.149);
  for(const x of [-.19,.19])cyl(clock,ink,.03,2,x,1.6,0);
  glow(clock,0,0,.26,2.65,0xff9d32,.43);
}

export function platform(root:T.Group,low:boolean,particles:boolean){
  const r=rng(719);
  const floor=new T.MeshPhongMaterial({color:0x142339,shininess:55,specular:0x896448});
  const slab=plane(root,floor,60,21,0,0,1);slab.receiveShadow=true;
  for(let i=0;i<18;i++)box(root,0x0c1823,38,.01,.018,0,.002,i*.65-2);
  reflections(root);
  const mint=flat(0x5bb4be),honey=flat(0xffc466);
  for(let i=0;i<530;i++){
    const x=r()*23-12,z=r()*10-2;
    const warm=Math.abs(x-1.7)<1.9||Math.abs(x+4)<.92;
    const edge=warm?0xfa9737:0x4b94ae;
    box(root,r()<.16?edge:0x23445a,.04+r()**3*.62,.006,.012+r()*.072,x,.008,z);
  }
  box(root,brass,36,.015,.068,0,.012,-.94);
  for(let i=-8;i<=8;i++){
    box(root,0x19293d,1.9,3.6+r()*3,1,i*2,2,-10);
    for(let j=0;j<3;j++)box(root,r()<.45?mint:honey,.29,.34,.1,i*2-.54+j*.5,2.9,-9.46);
  }
  for(const x of [-8,-3.1,4.85,9]){
    for(const z of [0,-4]){
      box(root,ink,.19,7,.27,x,3,z);
      box(root,0x335067,.25,1.1,.34,x,.55,z);
      box(root,brass,.29,.06,.38,x,1.1,z);
      for(const s of [-1,1]){
        box(root,0x3e4b57,.019,5,.025,x+s*.083,2.5,z+.14);
        for(let k=0;k<7;k++)orb(root,brass,.019,.019,.019,x+s*.062,1.23+k*.53,z+.146);
        box(root,ink,.125,2.3,.18,x+.77*s,4.52,z,0,0,-s*.74);
        stroke(root,ink,.032,[[x,3.04,z],[x+.42*s,4.32,z],[x+1.64*s,5.01,z]]);
      }
    }
  }
  for(let i=0;i<13;i++){
    box(root,ink,32,.12,.146,0,5.41,i-8);
    box(root,ink,.117,.15,18,i*2-12,5.52,0);
    box(root,ink,.08,2.13,.117,i*2-11,5.94,.12,0,0,i%2?1.2:-1.2);
  }
  for(let i=-2;i<3;i++){
    const x=i*5+1.61;
    cyl(root,ink,.024,1.5,x,4.91,-.63);
    cyl(root,ink,.084,.17,x,4.16,-.63,.292);
    orb(root,flat(0xffedad),.143,.12,.143,x,4.08,-.63);
    cyl(root,brass,.292,.022,x,4.075,-.63,.294);
    glow(root,x,3.875,-.63,.39,0xffb965,.57);
  }
  stationClock(root);
  for(const s of [-1,1]){
    const board=group(root,s*4.34,3.12,-1.45);
    for(const side of [-1,1])cyl(board,ink,.018,2.13,side*.52,1.174,0);
    box(board,ink,1.76,.78,.092);
    const sign=canvas(428,182,g=>{
      g.fillStyle='#142f3c';g.fillRect(0,0,428,182);
      g.strokeStyle='#ba925c';g.lineWidth=5;g.strokeRect(7,7,414,168);
      g.textAlign='center';g.fillStyle='#ffe2a5';g.font='bold 94px Georgia';
      g.fillText('07',214,101);g.font='bold 35px serif';g.fillText('转  运  站',214,151);
    });
    plane(board,new T.MeshBasicMaterial({map:sign}),1.68,.714,0,0,.048).rotation.x=0;
  }
  for(let i=0;i<6;i++){
    const bulb=glow(root,i*3.3-8,2.4,-3.3,3,0xf6a44a,.28);
    bulb.scale.y=1.6;
  }
  const train=group(root,0,0,-5);
  train.rotation.y=.19;
  for(let i=-1;i<=1;i++){
    const car=group(train,i*9.4,0,0);
    box(car,0x103344,9.1,2.6,2.1,0,1.93,0);
    box(car,ink,9.36,.26,2.34,0,3.25,0);
    for(const y of [.91,1.04,2.94])box(car,brass,9.04,.041,.026,0,y,1.06);
    for(let j=-4;j<=4;j++){
      box(car,0x192439,.024,2.31,.05,j+.466,1.9,1.067);
      box(car,brass,.058,.095,.06,j+.463,1.213,1.089);
      box(car,ink,.91,1.18,.18,j,2.16,1.06);
      box(car,j%4?honey:mint,.73,.94,.03,j,2.16,1.16);
      // Empty seat backs pass behind the platform posts. Light stays in the glass.
      if(j%3){
        box(car,0x162637,.48,.27,.022,j-.105,1.824,1.193);
        box(car,0x384048,.32,.074,.023,j-.105,1.989,1.193);
      }
      box(car,brass,.033,.92,.022,j+.21,2.16,1.19);
      box(car,ink,.28,.049,.04,j-.16,1.132,1.114);
      box(car,ink,.752,.044,.04,j,2.39,1.19);
    }
  }
  const steam=new Steam(low);root.add(steam);
  // A thin platform lip and worn safety dashes give the actors a shared scale.
  for(let i=-30;i<=30;i++){
    box(root,0xb78a49,.21,.008,.087,i*.373,.023,-.64);
    if(i%4===0)box(root,ink,.74,.014,.028,i*.38,.017,.46);
  }
  const post=group(root,3.21,0,-1.38);
  cyl(post,ink,.047,2.18,0,1.09,0);
  cyl(post,brass,.082,.2,0,.11,0);
  box(post,ink,.325,.744,.22,0,2.09,0);
  for(let i=0;i<3;i++){
    cyl(post,brass,.112,.077,0,2.33-.24*i,.123).rotation.x=Math.PI/2;
    cyl(post,i===0?flat(0xff733c):ink,.087,.09,0,2.33-.24*i,.14).rotation.x=Math.PI/2;
  }
  glow(post,0,2.33,.21,.83,0xff6a27,.68);
  steam.position.set(1.16,0,-2.62);
  steam.scale.setScalar(.92);
  const lamp=new T.SpotLight(0xffb445,44,11,1.14,.58,2);
  lamp.position.set(1.61,4.015,-.63);lamp.target.position.set(1.61,0,-.63);
  root.add(lamp,lamp.target);
  const rainPoints:number[]=[];
  for(let i=0;i<(low?220:520);i++){
    const x=r()*15-7.5,y=r()*10,z=r()*6+1;
    rainPoints.push(x,y,z,x-.022,y-.115,z);
  }
  const geo=new T.BufferGeometry();geo.setAttribute('position',new T.Float32BufferAttribute(rainPoints,3));
  const rain=new T.LineSegments(geo,new T.LineBasicMaterial({color:0xb6dce4,transparent:true,opacity:.29,depthWrite:false}));
  const flecks:number[]=[];
  for(let i=0;i<190;i++){
    const x=r()*13-6.5,y=r()**2*4.63,z=r()*7-1;
    flecks.push(x,y,z);
  }
  const fleckGeo=new T.BufferGeometry();
  fleckGeo.setAttribute('position',new T.Float32BufferAttribute(flecks,3));
  const dust=new T.Points(fleckGeo,new T.PointsMaterial({size:.026,color:0xffcb71,transparent:true,opacity:.81,depthWrite:false,blending:T.AdditiveBlending}));
  dust.visible=particles;root.add(dust);
  root.add(rain);
  rain.visible=particles;
  return (t:number)=>{
    steam.update(t,true);
    dust.position.set(.51*Math.sin(.85*t),.064*Math.sin(t*1.6),.25*Math.cos(t));
    dust.rotation.y=.046*t;
    train.position.x=-.151*Math.max(0,6-t)**2;
    train.position.z=-5-train.position.x*.19;
    rain.position.y=-(t*5%4);
  };
}

// Keep gameplay skeletons out of the scenery merge and dispose them separately.
export function cast(root:T.Group){
  const lin=new CharacterRig('civilian',0),warden=new CharacterRig('custodian');
  const operator=new CharacterRig('civilian',1);
  root.add(lin.root,warden.root,operator.root);
  let prev=0;
  lin.root.position.set(-1.43,0,4.86);
  warden.root.position.set(-.23,0,-.29);
  warden.setFaceAlert(1);
  return {
    frame(dt:number,narrow:boolean,t:number){
      lin.root.position.x=narrow?-.91:-1.43;
      lin.root.position.z=narrow?4.36:4.86;
      const handoff=ease((t-6.5)/1.55);
      const leave=ease((t-15.5)/2.3);
      operator.root.visible=t>=6.5;
      if(operator.root.visible){
        operator.root.position.set(lin.root.position.x+1.06+2.1*(1-handoff)+leave*1.4,0,lin.root.position.z-.37-leave*2.6);
        const walking=(t>6.5&&t<8.05)||(t>15.5&&t<17.8);
        if(t>=8.09&&prev<8.09){operator.exchange(-1.28);lin.exchange(1.86)}
        if(t>=8.53&&prev<8.53)lin.readSlip();
        operator.setDocument(t<8.53);
        lin.setDocument(t>=8.53&&t<15.5);
        operator.update(dt,walking?2.1:0,-1.28-2.22*leave,walking?'walk':'idle','healthy',0,false,false);
      }
      prev=t;
      const notice=ease((t-1.38)/1.13);
      lin.update(dt,0,Math.PI-.61+.39*notice-1.06*handoff*(1-leave),'idle','healthy',0,false,false);
      warden.setFaceAlert(ease((t-1.17)/.43));
      warden.update(dt,0,.63-.78*notice,'idle','healthy',0,false,false);
    },
    dispose(){
      root.remove(lin.root,warden.root,operator.root);lin.dispose();warden.dispose();operator.dispose();
    }
  };
}
