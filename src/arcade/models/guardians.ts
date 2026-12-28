import {dress,type FootPair} from './animation'
import {Joint} from '../../engine/model'
import {glow} from '../../engine/model'
import type {Pose} from './actors'

// Public service units in the seventh demonstration village, setting §§3.3, 4.2–4.3.
// Trousers, coat, piping, steel, pilot light. All tools follow the wrist or chassis.
const uniforms=[
  [0x272745,0x484075,0xf3b960,0x8c83ae,0xff626b],
  [0x172947,0x2a4972,0xffb345,0x5784ab,0xffdf84],
  [0x432e3a,0xc36932,0xffca54,0x76545a,0xfff1aa],
  [0x132744,0x256179,0x74c4cd,0x5096b5,0x86faff],
  [0x233a3b,0x587748,0xe1b65b,0x92a965,0xbcff7d],
  [0x343044,0xa84840,0xffc486,0x9c7b72,0xff8f6d],
]
const black=0x0d152a,paper=0xffe5b0,brass=0xf2b452,iron=0x59657a,red=0xd5483e
const sides=[-1,1]
function grille(p:Joint,x:number,y:number,z:number,metal:number){
  p.box(x,y,z,11,6,3,black)
  for(let i=-2;i<=2;i++)p.box(x+2*i,y,z+1.6,1.12,4.5,1.34,metal)
}
function lamp(p:Joint,z:number,col:number){
  p.ball(0,0,z,5.7,5.73,4.4,black).ball(0,0,z+2.5,5.3,5.3,3.3,brass)
    .ball(0,0,z+4.5,4.2,4.2,2.7,col).ball(-1,1,z+6.3,2.45,2.3,1.6,0xfff3d7+glow)
}
export function guardian(root:Joint,id:number,frame:number,pose:Pose,rig:Parameters<typeof dress>[1],feet?:FootPair){
  const [base,coat,trim,metal,pilot]=uniforms[id],lit=pilot+glow
  const j=dress(root,rig,pose,frame,[0,base,coat,trim,metal,lit,black,paper,brass,base,iron],feet)
  const wave=Math.sin(frame*Math.PI/2),strike=pose==='swing',active=strike||pose==='scan'||pose==='lock'
  const h=j.head.joint(0,8,0,-.09,.06*wave).asHead(),body=j.torso
  const hand=(side:number)=>(side<0?j.elbowL:j.elbowR).joint(side*2,-7,1)
  const a=hand(-1),b=hand(1)
  for(const d of sides){
    const arm=d<0?j.armL:j.armR
    arm.ball(0,0,0,5.6,4.6,6.3,coat).box(0,1.5,0,10.5,2.35,11,trim)
    const fist=d<0?a:b
    fist.ball(0,0,0,4.1,4.48,4.09,base).box(0,-.56,3,6.2,4.34,2.3,metal)
     .ball(-d*3,.61,2.28,2,2.34,2,trim)
    body.link(d*9,15,4,d*5,2,6,1.43,base)
  }
  body.box(0,6,6,5,8,2.22,black).box(0,7,7,2,3,1.33,lit)
  if(id===0){
    // The school unit has a smooth mask, peaked uniform cap and hinged shoulder covers.
    h.ball(0,0,-2,13.66,12,13.5,base).ball(0,0,4,12.4,10.4,10,metal)
     .box(0,0,12,22,5.12,5,black).box(0,-.13,14.5,17,1.75,1.58,lit)
    grille(h,0,-6,11,base)
    h.ball(0,7,0,16.72,4.13,16,base).ball(0,11,0,18.06,5.9,16,coat)
     .ball(0,8,0,17.4,1.85,16.2,trim).ball(0,5,11,15,1.92,9,black)
     .ball(0,11.23,15,3.26,3.35,1.8,trim).box(0,11.2,16.6,1.8,4,1.4,paper)
    for(const d of sides){
      h.ball(d*12,-1,-1,2.25,4.8,4.7,trim)
      const hinge=body.joint(d*10,14,-7,active?.55:0,0,d*(active?1.03:.28))
      hinge.box(0,-6,0,8,17,4.3,coat).box(0,-6,-2.1,2,12,1.2,lit).box(0,1.5,0,9,2,5,trim)
    }
    a.box(-1,1,2,9,13,4,0x872941).box(-1,2,4,7,8,1.7,paper).box(-1,1,5,5,1,1,red)
    b.link(0,-6,1,3,11,3,1.44,trim).ball(3,11,3,1.85,2,1.8,paper)
  }else if(id===1){
    // Road patrol. Directional acoustic receivers and a gimballed bull's-eye lantern.
    h.ball(0,1,0,14,12.82,13.85,base).ball(0,5,0,15.8,10.4,15,coat)
     .ball(0,4,0,17.8,1.88,17.6,trim).box(0,-2,11,19,7.81,5,black)
     .box(0,-2,13.45,14,2,1.48,lit).box(0,7,14,9,6,3,metal)
    lamp(h.joint(0,7,13),1,lit)
    for(const d of sides){
      const mic=h.joint(d*13,.33,-1,0,d*1.31)
      mic.ball(0,0,0,6.5,7,4,metal).ball(0,0,3,5.32,5.76,2.55,trim).ball(0,0,4,3.6,4,2.13,base)
      mic.link(0,0,2,-3,11,4,1.1,metal).ball(-3,11,4,1.8,1.8,1.8,lit)
    }
    body.box(0,8,-8,14,17,7,base).box(0,12,-12,12,4,2,trim)
    for(let i=-1;i<=1;i++)body.box(4*i,5,-12,2,5+wave*i,2,lit)
    const beam=a.joint(-1,0,3,active?-.68:-.14,0,.12*wave)
    beam.link(0,1,0,0,6,2,1.4,iron).box(0,-1,1,9,10,10,coat)
    lamp(beam,5,lit)
    b.link(0,-4,0,2,9,1,1.79,trim).box(2,10,1,5,6,4,red)
  }else if(id===2){
    // Civil works. A transit telescope on a rotating alidade and a folding staff.
    h.box(0,-3,0,21,14,19,base).box(0,-7,0,23,3,21,trim)
     .ball(0,1,0,16,3.1,15,metal).ball(0,3,0,15,2,14.9,trim)
    const scope=h.joint(0,9,0,.08*wave-.08,.16*wave)
    for(const d of sides){
      scope.box(8*d,-2,0,4,15,11,coat).ball(d*10,1,0,3.5,4.1,4.1,trim)
      scope.box(0,0,d*10,13,13,5,metal)
    }
    scope.box(0,0,0,11,11,30,coat).box(0,0,-14.1,9,8,3,black)
    lamp(scope,14,lit)
    const rod=a.joint(-3,0,1,0,0,-.14)
    rod.box(0,9,0,3.4,37,3,paper)
    for(let i=-2;i<7;i++)rod.box(0,i*4,0,3.8,2,3.7,red)
    rod.box(0,28,0,6.26,4,5,lit)
    b.ball(1,0,0,5.96,6,5,metal).ball(1,0,4,5,5,2.7,trim).ball(1,0,6,2.4,2.4,1.8,black)
    for(const d of sides)body.link(d*2,18,-9,d*10,-7,-9,1.98,brass)
    body.box(0,14,-9,12,6,6,iron)
  }else if(id===3){
    // District radio. A brass pair of horns and a moving level meter.
    h.box(0,0,0,21,19,17,coat).box(0,1,9,19,10,3,black)
      .box(0,10,0,22,2,19,trim)
    for(let i=-3;i<=3;i++)h.box(i*2.14,1,10.82,1.32,3+Math.sin(i*2+frame*1.57)*2.6+2,1.3,lit)
    grille(h,0,-6,8,metal)
    for(const d of sides){
      const horn=h.joint(d*10,3,0,-.17,d*(.85+wave*.08))
      for(let i=0;i<=10;i++){
        const r=3.5+i*.69
        horn.ball(0,0,i,r,r,1.4,i>8?trim:metal)
      }
      horn.ball(0,0,11,8.98,8.98,2,base).ball(0,0,12,6.8,6.8,1.8,black)
        .ball(0,0,13,3.8,3.8,3,lit)
      body.link(d*5,6,-10,d*8,32+d*4,-12,1.17,trim).ball(d*8,32+d*4,-12,2,2,2,lit)
      body.ball(d*5,9,-10,5.6,5.7,4,base).ball(d*5,9,-13,4.8,4.8,2,metal)
       .link(d*5,9,-14,d*5+wave*3,9+Math.cos(frame*1.57)*3,-15,1.22,trim)
    }
    b.link(0,-3,1,1,8,4,1.57,base).ball(1,8,4,3.35,5,3.31,metal)
    grille(b,1,8,6,trim)
    a.box(0,0,1,8,7,7,coat).box(0,0,5,5,3,1.3,lit)
  }else if(id===4){
    // Orchard maintenance. Sunshade, twin water reservoirs, folding stake dispenser.
    h.ball(0,0,0,12.56,12,12.4,base).box(0,0,10,18,9,6,black)
      .ball(0,6,0,22,2.38,20,trim).ball(0,8,0,16,4,15,coat)
      .ball(0,11,0,13,5.6,12.6,metal).ball(0,9,0,14,1.4,13.86,trim)
    grille(h,0,-6,10,metal)
    for(const d of sides){
      h.ball(4.68*d,0,12,3.88,4,3.12,metal).ball(4.68*d,0,14,2.53,2.66,1.89,lit)
      body.ball(d*6,8,-10,5.47,11.44,5.48,metal).box(d*6,8,-10,11,2.64,11,trim)
        .box(d*6,18,-10,6,4,6,base).link(d*7,15,-12,d*13,8,-11,1.65,trim)
      const stake=b.joint(0,1,4,0,0,d*(.33+.16*wave))
      stake.link(0,0,0,0,10,0,1.55,trim).box(0,6,0,3.72,4,3.75,red)
    }
    a.box(0,0,0,7,10,8,metal).link(-2,0,0,-7,5,4,1.84,brass)
     .ball(-7,5,4,2.8,2.44,3,trim)
  }else{
    // Transfer service. Sealed document drum, luggage clamps and tail lamps.
    h.box(0,0,0,24,19,20,base).box(0,6,0,27,9,22,coat)
      .box(0,9,0,25,5,20,metal).box(0,4,5,28,2.5,24,trim)
      .box(0,-1,10,21,7,3,black).box(0,-1,12,17,2,1.42,lit)
      .box(0,13,0,12,4,7,base).box(0,15,0,9,3,6,lit)
    grille(h,0,-7,10,metal)
    body.box(0,8,-12,24,27,11,base).box(0,8,-17,21,24,4,coat)
      .box(0,9,-19,13,9,1.5,paper).box(0,10,-20,9,2,1.49,red)
    for(const d of sides){
      body.box(d*10,8,-18,3.25,25,4.13,trim).ball(d*7,-1,-19,2.1,2.15,1.92,lit)
      const arm=d<0?a:b
      arm.box(d,0,0,8,10,8,coat).box(d,2,0,9,3,9,trim)
      for(const p of sides){
        const jaw=arm.joint(d,3*p,3,active?0:-p*.24)
        jaw.box(0,0,3,5,2.85,8,metal).box(0,-p,7,5,4,2.6,trim)
      }
    }
  }
  return h
}
