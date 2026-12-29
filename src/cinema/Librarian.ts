import { equipped, dye, sixHeads } from '../art/Costumes';
import { illustratedHead,uniform } from '../art/Illustration';
import * as T from 'three';
import { box, brass, cherry, cyl, group, ink, orb, stroke } from './Workshop';
import { ease } from './Direction';

import { CharacterSkin, Kit, type Part } from '../art/CharacterSkin';
import { OUTFITS, type Outfit } from '../art/Characters';
import { castFace } from '../art/CastFace';
import { railwayColours, accents } from '../art/NightTailor';
import { eyeHeight } from '../art/Portrait';
import { chignon } from '../art/Salon';
import { jacket, fittings } from '../art/DressForms';
import { upperCoat, pennant } from '../art/Atelier';

const up=new T.Vector3(0,1,0);
function link(g:T.Group,a:T.Vector3,b:T.Vector3){
  g.position.lerpVectors(a,b,.5);
  const dir=b.clone().sub(a);g.scale.y=dir.length();
  g.quaternion.setFromUnitVectors(up,dir.normalize());
}

// Use the wardrobe sculpt, but keep the two hand IK chains specific to the desk.
function portraitRig(parent:T.Group,o:Outfit,style:number){
  const model=new T.Group(),parts:Part[]=[];
  function joint(parent:T.Object3D,x:number,y:number,z:number){
    const b=new T.Bone();b.position.set(x,y,z);parent.add(b);return b;
  }
  const coat=joint(model,0,.014,0);coat.scale.set(.66,.573,.75);
  const cloth=new Kit(coat,parts);
  if(style)upperCoat(cloth,o,style,true);
  else{jacket(cloth,'lin',o);fittings(cloth,'lin');}
  const tail=style?joint(coat,.13,.57,-.16):joint(coat,.118,.592,-.218);
  pennant(new Kit(tail,parts),o,false);
  const head=joint(model,0,.391,0);
  let eye:T.Bone;
  if(sixHeads())eye=illustratedHead(head,parts,0,1.564,.67);
  else{
    const skull=joint(head,0,-.022,.012);skull.scale.set(.566,.497,.56);
    eye=joint(skull,0,eyeHeight,0);
    castFace(new Kit(skull,parts),eye,o,0);
    accents(new Kit(coat,parts),new Kit(skull,parts),o,style);
    chignon(new Kit(joint(skull,0,.3,-.15),parts));
  }
  const mesh=new CharacterSkin(model,parts,undefined,sixHeads());
  parent.add(model);
  return (t:number,look:number,taking:boolean,lag:number)=>{
    tail.rotation.set(.022*Math.sin(t*1.8)+.11*lag,lag*.63,-.17*lag);
    const gaze=ease((t-2.18)/1.21)*look;
    const turn=taking?ease((t-2.08)/1.54):0;
    const breath=Math.sin(t*2.3);
    head.rotation.set(.34-gaze*.26+.012*breath-turn*.36+(taking?.068*Math.sin(t*4.8)*Math.sin(turn*Math.PI):0),
      taking?.32-turn*.92:-.27+gaze*.44,-.04-gaze*.054+turn*.047);
    head.position.y=.391+.002*breath;
    eye.scale.y=1-.96*Math.max(0,1-Math.abs(t%4.1-1.4)*9);
    const focus=ease((t-1.85)/.48)*look;
    mesh.aim(taking?.16-.34*focus:-.18+.31*focus,-.23+(gaze+turn)*.21);
  };
}

export function librarian(parent:T.Group,medicine:T.Group){
  const style=equipped(0),base=railwayColours(dye(OUTFITS[0],style),style);
  const suit=sixHeads()?uniform(base,0,style):base,blue=suit.top,skin=suit.skin;
  const body=group(parent,.035,0,-.316);
  const pose=portraitRig(body,suit,style);
  body.visible=false;
  const receive=leftHand(parent,body,medicine,blue,skin);
  // The right hand and handle move together. Solve the two sleeve segments
  // from shoulder, elbow and wrist, so the cuff follows the grip.
  const arm=group(parent),sleeve=group(parent);
  cyl(arm,blue,.06,1,0,0,0,.044);
  cyl(sleeve,blue,.04,1,0,0,0,.052);
  cyl(sleeve,ink,.042,.18,0,.41,0);
  cyl(sleeve,0xb89f76,.0425,.015,0,.45,0);
  const grip=group(parent);
  box(grip,cherry,.099,.009,.063,0,.005,0);
  box(grip,brass,.103,.008,.067,0,.013,0);
  box(grip,0x592518,.107,.025,.069,0,.029,0);
  cyl(grip,brass,.02,.012,0,.047,0,.026);
  cyl(grip,0x5f2c1d,.019,.082,0,.094,0,.014);
  orb(grip,0x6a301d,.03,.021,.03,0,.131,0);
  cyl(grip,brass,.024,.004,0,.145,0);
  const fingers=group(grip);
  orb(fingers,skin,.038,.042,.031,-.023,.091,-.021);
  for(let i=0;i<4;i++){
    const h=.113-.016*i;
    stroke(fingers,skin,.0086,[[-.029,h,-.019],[.009,h,-.024],[.026,h,-.01],[.021,h,.011],[.006,h,.016]]);
  }
  orb(fingers,0xb54836,.005,.005,.004,.009,.115,.022);
  const thumb=group(fingers,-.021,.091,.018);
  orb(thumb,skin,.014,.031,.012,0,0,0);
  orb(thumb,0xe6a182,.007,.01,.002,0,.015,.011);
  for(let i=0;i<14;i++){
    const a=i*Math.PI/7;
    box(sleeve,0xd1b68b,.003,.027,.001,.042*Math.sin(a),.355,.042*Math.cos(a),0,a,0);
  }
  const resting=group(body,-.154,.283,.004);
  cyl(resting,blue,.058,.245,0,-.108,0,.047);
  cyl(resting,blue,.049,.196,.005,-.292,.031,.034).rotation.x=-.32;
  resting.rotation.z=-.24;
  return (t:number,move:number,look:number,showHand:boolean,taking:boolean)=>{
    body.visible=showHand;
    const turn=taking?ease((t-2.64)/1.55):0;
    const lag=turn-(taking?ease((t-2.95)/1.55):0);
    body.rotation.y=-.94*turn;
    resting.visible=taking;
    body.position.x=.035-.073*turn;
    body.position.z=-.316-.084*turn;
    body.position.y=.003*Math.sin(t*2.3);
    pose(t,look,taking,lag);
    receive(t,taking,turn,showHand);
    thumb.rotation.z=-.54-.25*ease(t/.73);
    arm.visible=sleeve.visible=fingers.visible=showHand&&!taking;
    grip.visible=showHand;
    grip.position.set(-.095-.145*move,.004+(1-move)*(.013+.002*Math.sin(t*2))+.054*Math.sin(move*Math.PI),.011+.022*move);
    grip.rotation.y=.087-.21*move+.06*Math.sin(Math.min(1,t/2)*Math.PI);
    const elbow=new T.Vector3(-.24-move*.1,.1,-.226);
    link(arm,elbow,new T.Vector3(-.115,.266,-.308));
    link(sleeve,elbow,new T.Vector3(grip.position.x-.027,grip.position.y+.094,grip.position.z-.033));
  };
}

// A parcel picked up by its string. The package and the closed fingers
// share one transform, while the elbow stays on the outer side of the arm.
function leftHand(parent:T.Group,body:T.Group,medicine:T.Group,blue:number,skin:number){
  const upper=group(parent),lower=group(parent),hand=group(parent);
  cyl(upper,blue,.057,1,0,0,0,.046);
  cyl(lower,blue,.039,1,0,0,0,.048);
  cyl(lower,ink,.041,.22,0,.41,0);
  cyl(lower,0xb39368,.042,.018,0,.475,0);
  for(let i=0;i<12;i++){
    const a=i*Math.PI/6;
    box(lower,0xb9a07e,.003,.038,.002,.041*Math.sin(a),.37,.041*Math.cos(a),0,a);
  }
  const bend=group(parent);orb(bend,blue,.046,.046,.046,0,0,0);
  stroke(medicine,cherry,.0026,[[0,.041,-.024],[0,.077,-.02],[0,.083,0],[0,.077,.021],[0,.041,.025]]);
  orb(hand,skin,.038,.021,.046,.006,.014,-.022).rotation.x=.28;
  orb(hand,skin,.034,.026,.034,.011,.022,-.053);
  const fingers=Array.from({length:4},(_,i)=>{
    const f=group(hand,(i-1.5)*.016,.019,.001);
    const length=1-Math.abs(1-i)*.086;
    stroke(f,skin,.0083,[[0,0,-.009],[0,-.006,.017],[0,-.023,.026],[0,-.038*length,.019],[0,-.041*length,.001]]);
    orb(f,0xf3ba91,.005,.007,.003,0,-.028,.024);
    return f;
  });
  stroke(hand,skin,.011,[[-.019,.019,-.042],[-.038,.001,-.028],[-.035,-.021,-.008],[-.023,-.024,.01]]);
  const elbow=new T.Vector3(),shoulder=new T.Vector3(),wrist=new T.Vector3(),axis=new T.Vector3(),pole=new T.Vector3();
  const resting=new T.Vector3(),lifted=new T.Vector3();
  return (time:number,taking:boolean,turn:number,visible:boolean)=>{
    upper.visible=lower.visible=bend.visible=hand.visible=visible;
    const approach=taking?ease((time-.08)/1.12):0;
    const close=taking?ease((time-1.08)/.41):0;
    const rise=taking?ease((time-1.52)/1.03):0;
    body.updateMatrix();
    lifted.set(.125,.171,.249).applyMatrix4(body.matrix);
    medicine.position.set(taking?.283-.12*ease(time/.81):.283,.039,taking?-.106+.101*ease(time/.81):-.106).lerp(lifted,rise);
    medicine.rotation.set(-rise*.09,-.25+body.rotation.y,-.086*rise);
    hand.quaternion.copy(medicine.quaternion);
    resting.set(.248,.096,.128).applyMatrix4(body.matrix);
    hand.position.set(0,.079,0).applyQuaternion(hand.quaternion).add(medicine.position).lerp(resting,1-approach);
    hand.position.y+=.063*Math.sin(approach*Math.PI);
    hand.rotation.x-=.47*(1-approach);
    fingers.forEach((f,i)=>f.rotation.x=.94*(1-close)+.045*i);
    shoulder.set(.157,.274,0).applyMatrix4(body.matrix);
    wrist.set(.015,.025,-.063).applyQuaternion(hand.quaternion).add(hand.position);
    axis.subVectors(wrist,shoulder);
    const d=Math.max(.001,axis.length());axis.divideScalar(d);
    pole.set(.86,-1,.22+turn*.41);
    pole.addScaledVector(axis,-pole.dot(axis)).normalize();
    // Law of cosines with a 228 mm upper arm and 211 mm forearm.
    const x=(.228**2-.211**2+d*d)/(2*d);
    elbow.copy(shoulder).addScaledVector(axis,x).addScaledVector(pole,Math.sqrt(Math.max(0,.228**2-x*x)));
    bend.position.copy(elbow);
    link(upper,elbow,shoulder);link(lower,elbow,wrist);
  };
}
