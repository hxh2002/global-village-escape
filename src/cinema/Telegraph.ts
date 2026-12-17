import * as T from 'three';
import { telegram } from '../core/NightShift';
import { box, brass, canvas, cherry, cyl, flat, glow, grain, group, hoop, ink, plane } from './Workshop';
import { ease } from './Direction';

export function telegraph(root:T.Group){
  box(root,0x462228,4,.04,3,0,-.056,0);
  box(root,ink,.72,.05,.51,0,-.009,0);
  box(root,0x2a5157,.679,.012,.47,0,.021,0);
  for(let i=-3;i<=3;i++){
    box(root,brass,.014,.035,.09,i*.063,.043,.193);
    cyl(root,ink,.024,.016,i*.063,.062,.196);
    cyl(root,brass,.012,.016,i*.063,.067,.196);
  }
  const reels=[-1,1].map(s=>{
    const o=group(root,s*.165,.034,-.107);
    cyl(o,ink,.112,.01,0,0,0);
    cyl(o,brass,.109,.003,0,.006,0);
    cyl(o,ink,.102,.006,0,.011,0);
    hoop(o,brass,.083,.002,0,.016,0).rotation.x=1.57;
    cyl(o,brass,.024,.018,0,.02,0);
    for(let i=0;i<6;i++)cyl(o,0x486067,.017,.004,.061*Math.cos(i*1.047),.015,.061*Math.sin(i*1.047));
    return o;
  });
  cyl(root,flat(0xffdf83),.019,.02,0,.063,-.145);
  glow(root,0,.094,-.145,.28,0xffaa22,.82);
  const tracks=[telegram.received+'　南岸签收',telegram.revoked+'　撤下回执'].map((name,i)=>{
    const map=canvas(1536,144,g=>{
      g.fillStyle='#ffe2ab';g.fillRect(0,0,1536,144);g.fillStyle='#402520';
      for(let j=0;j<88;j++){
        g.beginPath();g.arc(18*j,j%3?15:124,6,0,7);g.fill();
      }
      g.font='bold 64px "Songti SC",serif';g.textAlign='center';
      g.fillText(telegram.number+'   /   '+name,768,95);
      g.strokeStyle='#88431a';g.lineWidth=5;g.strokeRect(422,23,184,93);
      grain(g,1536,144);
    });
    const o=group(root,0,.071,.026+i*.082);
    plane(o,new T.MeshLambertMaterial({map}),.854,.08,0,0,0);return o;
  });
  const address=canvas(896,146,g=>{
    g.fillStyle='#ffeac2';g.fillRect(0,0,896,146);g.fillStyle='#254452';
    g.font='bold 80px "Songti SC",serif';g.textAlign='center';g.fillText('南岸　'+telegram.address,448,102);
    grain(g,896,146);
  });
  const slip=plane(root,new T.MeshLambertMaterial({map:address}),.49,.08,0,.079,.12);
  for(const x of [-.313,.313])box(root,cherry,.015,.069,.37,x,.067,-.019);
  return (t:number,drag:number,done:boolean)=>{
    const turn=done?1:drag;
    reels.forEach((o,i)=>o.rotation.y=turn*3.14+(i?0:2*ease(t/3)));
    tracks[1].position.x=-.088*(1-turn);
    slip.visible=done;slip.position.z=-.24+.176*ease(t/1.27);
  };
}
