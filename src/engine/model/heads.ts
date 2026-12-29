import {rgb,glow} from './volume'

// Both the pixel lattice and the continuous story mesh consume this drawing.
export interface HeadPen {
  joint(x:number,y:number,z:number,rx?:number,ry?:number,rz?:number):HeadPen
  ball(x:number,y:number,z:number,u:number,v:number,w:number,c:number):HeadPen
  box(x:number,y:number,z:number,u:number,v:number,w:number,c:number):HeadPen
  link(x:number,y:number,z:number,x2:number,y2:number,z2:number,r:number,c:number):HeadPen
}
export const suits=[
  // hair shadow / base / rim, coat / shade / trim
  ['#24234f','#39376e','#6568ad','#30bba9','#166279','#ff5548'],
  ['#822b49','#ee603f','#ffb645','#ffba36','#c14c28','#ffea86'],
  ['#316392','#99dcfa','#f7ffff','#4183e4','#203f97','#57f8ef'],
  ['#633450','#985b59','#e59377','#fbf7df','#9a94cb','#f35683'],
  ['#542973','#a05ee2','#f3a9ff','#8849bf','#4a3b9c','#ffc340'],
  ['#2c2349','#423863','#78689a','#ff8938','#b93b44','#ffdb45'],
]

const ink=0x120f31,gold=0xffbf38,ivory=0xfff4d9,red=0xf53b59,ice=0x71faff+glow
const sides=[-1,1]
export function runnerHead(h:HeadPen,id:number,skin:number,frame:number,eyesClosed:boolean,eyes:HeadPen=h){
  const [dark,hair,rim,coat,hem,trim]=suits[id].map(rgb)
  const cat=id===5,sign=Math.sin(frame*Math.PI/2)
  // Occiput, jaw, cheeks and fringe wrap around the neck. +Z is forward.
  h.ball(0,1,-1.5,12.9,11.6,11.7,dark)
   .ball(0,2,-1,12.8,11.5,11.8,hair)
   .ball(0,-.65,2,11.4,9.25,9.45,skin)
   .ball(0,-5.45,4,8.8,4.4,6.75,skin)
  for(let d=-2;d<=2;d++){
    const x=d*4
    h.ball(x,1.6,-9+Math.abs(d)*1.5,4.6,9.5-Math.abs(d)*.5,4.7,d%2?dark:hair)
     .link(x-1,4,-13+Math.abs(d)*1.5,x+1,5,-13+Math.abs(d)*1.5,.94,rim)
  }
  for(const d of sides){
    if(!cat)h.ball(d*10.8,-2,2.5,2.3,2.8,2,skin).ball(d*11.8,-3,4,1.2,1.4,1.2,gold)
    h.ball(d*10,2.6,4,3,7.3,4.1,hair)
     .link(d*9,3,7,d*10,-2,6,1.37,dark)
     .link(d*9,6,7,d*10,4,7,1.1,rim)
     .ball(d*7,-4.2,9,2.3,1.28,1.28,cat?0xff947d:0xff8979)
    if(eyesClosed)eyes.link(d*3.5,-2,11,d*6.5,-1,10,1.1,ink)
    else{
      eyes.ball(d*4.65,-1.45,10.05,2.05,3.15,1.55,ink)
       .ball(d*4.6,-2,11.2,1.38,1.95,.86,cat?gold:dark)
       .box(d*4.6-.45,-.52,11.8,1.35,1.6,1.1,ivory)
    }
    if(cat){
      h.link(d*6,-5,10,d*13,-4,8,.78,ivory).link(d*7,-6,9,d*13,-7,7,.75,rim)
      h.ball(d*1.86,-5,10.8,2.7,2,1.65,0xffd9ac)
    }
  }
  h.ball(0,-4.75,11,1.6,.9,.94,cat?0xff768f:0x973f47)
  if(!cat){
    for(let i=-2;i<=2;i++){
      const lock=h.joint(i*3.75,6.5+Math.abs(i)*.6,8.6-Math.abs(i)*.88,.12,0,-.35+i*.1)
      lock.ball(0,0,0,3.7,i===-1?6.55:5.1,2.93,hair)
      if(i<1)lock.ball(-.25,1.5,2.7,1.95,.88,.64,rim)
    }
  }
  if(id===0){
    const pony=h.joint(-5,7,-10,.28+sign*.14,.2,-.21)
    pony.ball(0,1,0,5.7,5.5,5.5,dark).ball(0,-3,-1,4,2,4,red)
      .ball(0,-10,-2,4.6,7.4,4.8,hair).link(-3,-10,-4,-2,-16,-6,1.3,rim)
    for(const d of sides){
      const lens=h.joint(d*5,-1.25,11.45,0,d*.33)
      for(const t of sides){
        lens.box(0,t*3.5,0,8.8,1.28,1.23,ink)
        lens.box(t*4,0,0,1.33,6.67,1.36,ink)
      }
      lens.box(-2.6,2.24,.1,1.6,1.25,1.1,ivory)
      h.link(d*9,-1,10,d*12,0,2,1.03,ink)
    }
    h.box(0,-.57,12.4,3,1.34,1.3,ink).link(-10,3.2,8.4,-6,3.9,10.1,1.1,gold)
  }else if(id===1){
    for(const d of sides){
      const p=h.joint(d*11,3,-4,sign*.19,0,d*.1)
      p.ball(0,0,0,4.1,4,4.4,hem).ball(d*3,-2,-2,4.8,6,5,hair)
       .ball(d*3,-6,-2,3.9,4,4.1,dark).ball(d*4,0,-.4,3.2,3.1,3.1,rim)
      const lens=h.joint(d*5.3,7.3,9,-.39,d*.3)
      lens.ball(0,0,0,5.25,5,2.4,dark).ball(0,0,1,4.6,4.45,2,gold)
        .ball(0,0,2.5,3.45,3.55,1.5,0x15559f).ball(-1,1,3.7,1.7,1.55,1,ice)
      h.link(d*9,7,7,d*12,5,-3,1.7,hem)
    }
    h.box(0,7,10,4,2,2,gold)
  }else if(id===2||id===4){
    h.ball(0,9,-1,14,5.7,13,coat).ball(0,7,0,13.6,3.15,12.8,hem)
      .ball(0,6.4,0,13.8,1.45,13,trim)
      .ball(0,5.55,10,11,1.65,6,hem).ball(0,6.5,10,11.1,.9,6,coat)
      .ball(0,9,12,3.3,3.3,1.45,gold).box(0,9,13,2,3.9,1.18,ivory)
    if(id===2)for(const d of sides)
      h.ball(d*12,.12,1,3.36,5,5,hem).ball(d*14,.12,1,2.4,4,4,coat)
       .ball(d*16,.12,1,1.38,2.7,2.7,ice)
    else for(const d of sides){
      h.ball(d*10,-4,-5,4.24,8,5,hair)
       .link(d*11,-4,-2,d*13,-12,-4,1.5,rim)
      h.ball(d*11,-5,3,1.55,2,1.55,gold)
    }
  }else if(id===3){
    h.box(0,9,1,19,8,17,ivory).ball(0,9,1,12.5,4.24,11.35,ivory)
     .box(0,9,11.9,2.6,7.1,1.68,red).box(0,9,11.9,7,2.5,1.68,red)
     .box(0,9,-8.25,17,2,1.4,trim)
  }else{
    for(const d of sides){
      const ear=h.joint(d*8,7,0,.08,0,-d*(.44+.1*sign))
      for(let i=0;i<10;i++){
        const w=5.9-.5*i
        ear.box(0,i,0,w*2,1.2,w*1.34,dark)
        if(i<8)ear.box(0,i,w*.67,1.18*w,1.2,1.18,0xff8979)
      }
      h.link(d*5,3,10,d*8,4,8,1.2,rim)
    }
    h.ball(0,3.8,10,1.64,2.54,1.36,rim)
  }
}

const black=0x0d152a,paper=0xffe5b0
export function grille(p:HeadPen,x:number,y:number,z:number,metal:number){
  p.box(x,y,z,11,6,3,black)
  for(let i=-2;i<=2;i++)p.box(x+2*i,y,z+1.6,1.12,4.5,1.34,metal)
}
export function schoolHead(h:HeadPen,base:number,coat:number,trim:number,metal:number,lit:number,visor:HeadPen=h){
  h.ball(0,0,-2,13.66,12,13.5,base).ball(0,0,4,12.4,10.4,10,metal)
   .box(0,0,12,22,5.12,5,black)
  visor.box(0,-.13,14.5,17,1.75,1.58,lit)
  grille(h,0,-6,11,base)
  h.ball(0,7,0,16.72,4.13,16,base).ball(0,11,0,18.06,5.9,16,coat)
   .ball(0,8,0,17.4,1.85,16.2,trim).ball(0,5,11,15,1.92,9,black)
   .ball(0,11.23,15,3.26,3.35,1.8,trim).box(0,11.2,16.6,1.8,4,1.4,paper)
  for(const d of sides)
    h.ball(d*12,-1,-1,2.25,4.8,4.7,trim)
}
