import * as T from 'three';
import { box, brass, cherry, cyl, group, hoop, ink, orb, stroke, flat } from './Workshop';
import { ease } from './Direction';

const hair=0x291d25, skin=0xffbd8d, shade=0xb66552, blue=0x255071, red=0xc2281b;
const up=new T.Vector3(0,1,0);
function link(g:T.Group,a:T.Vector3,b:T.Vector3){
  g.position.lerpVectors(a,b,.5);
  const dir=b.clone().sub(a);g.scale.y=dir.length();
  g.quaternion.setFromUnitVectors(up,dir.normalize());
}

function face(parent:T.Group){
  const head=group(parent,0,.39,0);
  // Chin, cheekbones and temples have distinct profiles.
  const profile=[[.001,.006],[.03,.012],[.061,.041],[.078,.083],[.078,.129],[.068,.171],[.03,.195],[0,.2]];
  const geo=new T.LatheGeometry(profile.map(([r,y])=>new T.Vector2(r,y)),48,Math.PI);
  const pos=geo.attributes.position;
  for(let i=0;i<pos.count;i++){
    const y=pos.getY(i),z=pos.getZ(i);
    pos.setZ(i,z*(z>0?1:1.21)+.049*(1-ease(y/.102)));
  }
  geo.computeVertexNormals();
  // Hand-painted blush is baked into the cheek vertices. Keep the forehead
  // seam out of the glancing highlight at the centre of the face.
  const tones:number[]=[];
  const cheeks=new T.Color(0xe57c64);
  for(let i=0;i<pos.count;i++){
    const x=Math.abs(pos.getX(i)),y=pos.getY(i),z=pos.getZ(i);
    const w=Math.exp(-((x-.049)**2+(y-.061)**2)/.00082)*ease(z/.052);
    new T.Color(skin).lerp(cheeks,.7*w).toArray(tones,i*3);
  }
  geo.setAttribute('color',new T.Float32BufferAttribute(tones,3));
  // Rotating the lathe start to the nape keeps duplicate normals behind the bun.
  const skull=new T.Mesh(geo,new T.MeshLambertMaterial({vertexColors:true}));
  skull.castShadow=skull.receiveShadow=true;head.add(skull);
  orb(head,skin,.009,.017,.012,0,.068,.091).rotation.x=-.32;
  orb(head,shade,.01,.002,.005,0,.057,.094);
  stroke(head,0x923d39,.0023,[[-.014,.039,.091],[0,.037,.094],[.014,.039,.091]]);
  orb(head,0xf29375,.01,.002,.004,0,.034,.093);
  orb(head,hair, .095,.108,.108,0,.131,-.037);
  orb(head,hair,.081,.072,.069,.018,.157,-.122);
  for(let i=0;i<6;i++){
    const ring=hoop(head,i%3?0x4f2d27:0x673a2a,.06+i*.001,.003,.018,.157,-.122);
    ring.rotation.set(.2*i,.5,.3*i);ring.scale.x=1.2;
  }
  cyl(head,brass,.003,.19,.01,.195,-.12).rotation.z=1.25;
  orb(head,brass,.009,.009,.009,.10,.165,-.12);
  const eyes:T.Group[]=[],irises:T.Group[]=[],brows:T.Group[]=[];
  for(const side of [-1,1]){
    const ear=orb(head,skin,.014,.024,.014,side*.077,.078,-.002);
    ear.rotation.z=-side*.17;
    orb(head,brass,.005,.005,.006,side*.082,.059,.007);
    const eye=group(head,side*.034,.088,.074);
    eye.rotation.y=side*.42;eyes.push(eye);
    orb(eye,0xffefcf,.017,.0086,.004,0,0,0);
    const iris=group(eye);irises.push(iris);
    orb(iris,0x633827,.007,.008,.003,0,.001,.002);
    orb(iris,ink,.005,.006,.003,0,.002,.003);
    orb(iris,flat(0xfff5da),.0017,.0017,.001,-.002,.004,.006);
    stroke(eye,hair,.002,[[-.016,0,.001],[0,.007,.003],[.017,.002,.001]]);
    const brow=group(head,side*.036,.113,.07);
    brows.push(brow);
    stroke(brow,hair,.0027,[[-side*.019,-.002,.007],[side*.004,.002+(side===1?.003:0),0],[side*.02,-.002,-.016]]);
    stroke(eye,0x984c3e,.0009,[[-.012,-.004,.002],[0,-.008,.001],[.014,-.004,.001]]);
    for(let i=0;i<3;i++)orb(head,0xbd7157,.0013,.0011,.001,side*(.043+i*.004),.06+i%2*.003,.066-i*.004);
    stroke(head,0x402226,.003,[[side*.064,.149,.062],[side*.078,.113,.048],[side*.074,.061,.04],[side*.07,.049,.035]]);
    const glass=new T.MeshBasicMaterial({color:0x95daff,transparent:true,opacity:.035,depthWrite:false});
    const pane=orb(head,glass,.027,.024,.001,side*.035,.086,.087);pane.rotation.y=.17*side;
    const lens=hoop(head,0x3e2822,.028,.0023,.035*side,.086,.087);
    lens.rotation.y=.17*side;lens.scale.y=.91;
    stroke(head,brass,.0015,[[side*.061,.095,.082],[side*.077,.096,.05],[side*.085,.09,-.01]]);
    stroke(head,0x392327,.004,[[.021,.189,.047],[.059*side,.139,.07],[side*.078,.102,.028],[side*.073,.043,.038]]);
    for(let i=0;i<8;i++){
      const offset=i*.004;
      stroke(head,[hair,0x3d2222,0x522c26,0x321d21][i%4],.011,
        [[.02,.199+offset,.032-offset*2],[side*.053,.147+offset,.072-offset],
          [side*(.077+offset*.35),.123,.038-offset],[side*.076,.112,-.049]]);
    }
  }
  stroke(head,brass,.002,[[.009,.087,.091],[0,.091,.094],[-.009,.087,.091]]);
  stroke(head,flat(0xffcd8d),.0009,[[-.062,.091,.084],[-.057,.099,.086],[-.05,.104,.088]]);
  const glint=orb(head,flat(0xffe1a1),.004,.0019,.0007,-.055,.103,.088);
  return (t:number,look:number,taking:boolean)=>{
    glint.position.x=-.055+.013*ease((t-1.66)/1.46);
    const gaze=ease((t-2.18)/1.21)*look;
    const turn=taking?ease((t-2.08)/1.54):0;
    const breath=Math.sin(t*2.3);
    head.rotation.set(.34-gaze*.26+.012*breath-turn*.36+(taking?.068*Math.sin(t*4.8)*Math.sin(turn*Math.PI):0),
      taking?.32-turn*.92:-.27+gaze*.44,-.04-gaze*.054+turn*.047);
    head.position.y=.391+.002*breath;
    brows.forEach((b,i)=>{
      const f=ease((t-1.62)/.32)*look;
      b.position.y=.113+f*(i?.004:.001)-turn*.002;
      b.rotation.z=(i?1:-1)*(-f*.18+turn*.12);
    });
    const blink=1-.96*Math.max(0,1-Math.abs(t%4.1-1.4)*9);
    for(const e of eyes)e.scale.y=blink;
    for(const i of irises)i.position.set(taking?.003-.007*ease((t-1.89)/.6):-.004+.007*ease((t-1.85)/.48)*look,-.002+(gaze+turn)*.003,0);
  };
}

export function librarian(parent:T.Group,medicine:T.Group){
  const body=group(parent,.035,0,-.316);
  const pose=face(body);
  body.visible=false;
  cyl(body,skin,.039,.133,0,.359,0,.052);
  orb(body,blue,.208,.129,.107,0,.266,0);
  cyl(body,blue,.137,.33,0,.102,0,.11);
  for(let i=0;i<4;i++){
    const fold=hoop(body,i%2?red:0xa01e1e,.097,.024,0,.306+i*.013,.001);
    fold.rotation.x=Math.PI/2;fold.rotation.y=i*.08-.09;fold.scale.x=1.14;
    cyl(body,brass,.009,.015,-.054,.106+.049*i,.128).rotation.x=Math.PI/2;
  }
  box(body,0x693822,.031,.367,.016,-.006,.172,.151,0,0,.62);
  box(body,brass,.039,.029,.02,-.019,.196,.157,0,0,.62);
  // The scarf wraps over the collar then folds back onto the coat.
  const fall=new T.BoxGeometry(.073,.234,.026,6,12,1);
  const seam=fall.attributes.position;
  for(let i=0;i<seam.count;i++){
    const y=seam.getY(i),x=seam.getX(i);
    seam.setXYZ(i,x+.091+.018*Math.cos(y*25),y+.222-x*.27,
      seam.getZ(i)+.167+.012*Math.sin(92*x)-.092*ease((y-.039)/.076));
  }
  fall.computeVertexNormals();
  const tail=group(body,0,.31,.1),fabric=group(tail,0,-.31,-.1);
  fabric.add(new T.Mesh(fall,new T.MeshLambertMaterial({color:red})));
  for(const s of [-1,1]){
    stroke(body,0x386787,.004,[[s*.184,.306,.024],[s*.149,.285,.083],[s*.134,.189,.09]]);
    stroke(body,ink,.006,[[s*.127,.334,.044],[s*.105,.286,.107],[s*.043,.203,.133]]);
    stroke(body,0x497791,.002,[[s*.147,.299,.064],[s*.11,.267,.094],[s*.06,.202,.125]]);
  }
  for(let i=0;i<16;i++){
    const a=.25*i-1.5;
    box(body,i%2?0xd84d2a:0x932118,.0018,.006,.002,.117*Math.sin(a),.348+.006*Math.cos(a*7),.114*Math.cos(a),0,a,.47);
  }
  for(let i=0;i<9;i++)box(fabric,0xe54323,.003,.026,.005,.06+i*.007,.096-.002*i,.168+.011*Math.sin((i-4)*.65));
  for(let j=0;j<6;j++)box(fabric,0xe98048,.004,.008,.003,.068+.009*j,.14-.0024*j,.181+.012*Math.sin((j-3)*.828),.02,.16,.18);
  for(let j=0;j<11;j++)box(body,brass,.002,.009,.002,-.085+.016*j,.304-.0226*j,.160,0,0,.62);
  const receive=leftHand(parent,body,medicine);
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
    tail.rotation.set(.022*Math.sin(t*1.8)+.11*lag,lag*.63,-.17*lag);
    pose(t,look,taking);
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
function leftHand(parent:T.Group,body:T.Group,medicine:T.Group){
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
