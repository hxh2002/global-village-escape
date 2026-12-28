import {glow,Stack,texture,objectAxes,project} from './stack'
import {type Ctx,layer,rect,star,white} from './pixel'
import {pool} from './lighting'
import type {Attack} from './game'

const yellow=glow+0xffc766,lit=glow+0xfff8bb,nuit=0x151632,blue=0x414370,red=0xe94c50,rose=0xb4334c
type Kind=Attack|'ticket'|'coach'
const models=new Map<string,Stack>()
const angles=new Map<string,HTMLCanvasElement>()
function vehicle(s:Stack){
  s.box(-72,3,-7,144,24,15,blue).box(-71,2,-7,142,4,15,nuit)
  s.box(-74,6,-6,148,16,13,0x222046)
  s.box(-70,27,-6,140,2,13,0xa8708b).box(-68,29,-5,136,1,11,0x653c72)
  for(let i=-57;i<60;i+=38){
    s.box(i-8,30,-3,16,2,7,blue)
    for(let x=-6;x<8;x+=3)s.box(i+x,32,-2,2,1,5,0xb17c95)
  }
  for(const z of [-8,8]){
    s.box(-71,6,z,142,4,1,rose).box(-71,10,z,142,1,1,yellow)
    s.box(-71,25,z,142,1,1,0xff9f73)
    for(let x=-60;x<60;x+=17){
      s.box(x,13,z,15,11,1,nuit)
      s.box(x+1,14,z+1,13,9,1,yellow).box(x+1,19,z+1,13,4,1,lit)
      s.box(x+1,19,z+2,13,1,1,0xb2635d)
      if(x%3===0)s.ball(x+9,17,z+2,2,2,1,0x94515c).box(x+6,14,z+2,6,2,1,0x873e56)
      s.box(x+6,14,z+2,1,9,1,0x4b3658)
    }
    for(const x of [-70,61]){
      s.box(x,6,z,9,18,1,0x252654).box(x+1,7,z+1,7,16,1,0x715980)
      s.box(x+2,13,z+2,5,9,1,yellow)
    }
    for(const x of [-60,-51,51,60])s.ball(x,3,z,3,3,1,nuit)
  }
}
function build(kind:Kind,phase:number){
  const s=new Stack()
  if(kind==='coach')vehicle(s)
  if(kind==='ticket'){
    s.box(-7,-4,-1,15,9,2,0x80394c).box(-6,-3,-2,13,7,4,yellow)
    for(const z of [-3,2]){
      s.box(-5,2,z,11,1,1,lit)
      s.box(3,-3,z,1,6,1,0xde6636)
      s.box(-3,-1,z,4,2,1,0x964958)
    }
  }
  if(kind==='bell'){
    for(let j=0;j<16;j++){
      const r=9-Math.floor(Math.min(j,9)*.36)-Math.max(0,j-12)
      for(let z=-r;z<=r;z++)for(let x=-r;x<=r;x++)if(x*x+z*z<=r*r)
        s.put(x,j,z,j<3?red:j===3?lit:x===-3?0xffed93:0xe79334)
    }
    s.ball(0,16,0,2,2,2,nuit).ball(0,0,0,3,3,3,red)
  }
  if(kind==='train'){
    s.box(-16,1,-9,32,21,18,red).box(-17,20,-10,34,4,20,nuit)
    s.box(-13,24,-8,26,2,17,rose).box(-14,11,9,28,9,1,nuit)
    s.box(-12,12,10,24,6,1,yellow).box(-1,11,11,2,9,1,nuit)
    s.box(-17,0,-9,34,4,19,nuit).box(-16,4,9,32,2,2,yellow)
    for(const x of [-10,10])s.ball(x,8,10,3,3,2,lit)
  }
  if(kind==='book'){
    s.box(-11,-4,-6,22,8,12,rose).box(-10,-3,-6,20,6,13,0xfff1ce)
     .box(-12,3,-6,24,2,13,red).box(-11,-4,-7,22,8,2,red).box(-2,-5,-7,4,11,15,yellow)
  }
  if(kind==='drone'){
    s.box(-7,-4,-5,14,8,10,blue).box(-6,0,5,12,3,1,lit)
    for(const d of [-1,1]){
      s.box(d*10-6,1,-1,12,2,3,nuit)
      const arm=phase%2?2:7
      s.box(d*14-arm,4,arm-9,2*arm,1,18-2*arm,0x83deee)
      s.ball(d*14,3,0,2,2,2,red)
    }
  }
  if(kind==='cone'){
    s.box(-10,0,-10,21,3,21,nuit)
    for(let j=3;j<31;j++){
      const r=Math.ceil((34-j)*.24)
      s.box(-r,j,-r,2*r+1,1,2*r+1,j>=13&&j<=17||j>23?lit:0xff5726)
    }
  }
  if(kind==='fence'){
    for(const d of [-1,1])s.box(d*8-2,0,-2,5,42,5,blue).ball(d*8,42,0,3,3,3,lit)
    for(const y of [7,21,35])for(let x=-11;x<=11;x++)
      s.box(x,y,-3,1,7,7,(x>>2)&1?yellow:nuit)
    for(let j=0;j<20;j++)s.ball(Math.sin(2.4*j)*7,j*1.5,0,3,4,5,j%2?0x89a847:0x467452)
  }
  if(kind==='speaker'){
    s.box(-6,-6,-6,12,12,12,blue)
    for(let i=0;i<7;i++)s.ball(0,0,i,6+i,6+i,2,i===6?yellow:0x2eb1cb)
    s.ball(0,0,8,10,10,2,nuit).ball(0,0,9,4,4,3,phase%2?lit:0x55cbe2)
  }
  if(kind==='beacon'){
    s.ball(0,3,0,9,11,9,red).box(-10,-8,-10,20,6,20,nuit)
      .box(-10,-4,-10,20,2,20,yellow).ball(0,4,6,5,6,4,lit)
  }
  return s.finish()
}

function frame(kind:Kind,angle:number,phase=0){
  const base=kind+phase,key=base+'/'+angle
  let img=angles.get(key)
  if(img)return img
  let model=models.get(base)
  if(!model){model=build(kind,phase);models.set(base,model)}
  const p=project(model,objectAxes(angle,kind==='coach'?1:1.4,kind==='coach'?.34:.31),true)
  let x0=p.w,y0=p.h,x1=0,y1=0
  for(let j=0;j<p.pixels.length;j++)if(p.pixels[j]){
    const x=j%p.w,y=Math.floor(j/p.w)
    x0=Math.min(x0,x);x1=Math.max(x1,x);y0=Math.min(y0,y);y1=Math.max(y1,y)
  }
  const c=layer(x1-x0+1,y1-y0+1)
  c.drawImage(texture(p),-x0,-y0)
  img=c.canvas
  angles.set(key,img)
  return img
}
export function coach(){
  const c=layer(151,43)
  c.drawImage(frame('coach',0),0,0,151,43)
  for(let j=0;j<7;j++)pool(c,21+j*17,20,17,17,'#ff932f57')
  return c.canvas
}
export function token(c:Ctx,x:number,y:number,t:number){
  const a=Math.floor(t*11)%16
  const img=frame('ticket',a*.392699)
  pool(c,x,y,14,12,'#ffb1206d')
  const w=Math.round(img.width*.61)
  c.drawImage(img,Math.round(x-w/2),Math.round(y)-5,w,10)
  if(a===0||a===8)star(c,x-4,y-3,white,2)
}
export function obstacle(c:Ctx,x:number,y:number,r:number,h:number,kind:Attack,t:number){
  const phase=Math.floor(t*9)%4
  const spin=Math.floor(t*12)%16*Math.PI/8
  if(kind==='ray'){
    const g=c.createLinearGradient(0,y,0,y+h)
    g.addColorStop(0,'#ff2354');g.addColorStop(.45,'#fffcea');g.addColorStop(1,'#df0d64')
    rect(c,x-r,y,2*r,h,g)
    star(c,x-r,y+h/2,white,6)
    return
  }
  const dynamic=kind==='drone'||kind==='speaker'
  const img=frame(kind,kind==='beacon'||kind==='bell'||kind==='book'?spin:-.31,dynamic?phase:0)
  c.drawImage(img,Math.round(x-r),Math.round(y),Math.round(2*r),h)
  if(kind==='beacon'||kind==='speaker')star(c,x,y+h*.5,white,4)
}
