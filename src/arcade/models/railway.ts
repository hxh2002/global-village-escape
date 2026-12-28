import {glow,Stack,ModelLibrary} from '../../engine/model'
import type {Attack} from '../game'

const yellow=glow+0xffc766,lit=glow+0xfff8bb,nuit=0x151632,blue=0x414370,red=0xe94c50,rose=0xb4334c
export type Kind=Attack|'ticket'|'coach'|'clerk'|'kite'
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
  if(kind==='clerk'){
    // A clockwork ticket punch. Its sight slit and loping legs stay facing
    // the player even while the strike lever snaps up on every other step.
    s.box(-7,4,-5,14,11,10,rose).box(-8,9,-6,16,6,12,red)
      .box(-6,9,6,12,5,1,nuit).box(-4,11,7,7,1,1,yellow)
      .box(-9,15,-6,18,2,14,nuit).box(-6,17,-4,12,3,9,blue)
      .box(-1,16,7,3,3,1,lit).box(-5,5,5,9,1,1,lit)
    for(const d of [-1,1]){
      const stride=d*[0,1,0,-1][phase]
      s.box(4*d-2,1,2*stride,4,5,4,blue).box(4*d-3,Math.max(0,stride*2),3*stride,6,2,6,nuit)
      s.box(9*d-2,7+stride*2,1,4,3,6,blue).box(d*10-2,7+stride*2,6,5,4,3,yellow)
    }
  }
  if(kind==='kite'){
    // Folded dispatch with flapping carbon-copy wings and a luminous seal.
    s.ball(0,0,0,7,6,5,blue).ball(0,0,4,5,5,2,rose).ball(0,0,6,3,2,1,lit)
    for(const d of [-1,1]){
      for(let i=0;i<12;i++){
        const v=Math.round([0,.58,.2,-.42][phase]*i)
        s.box((i+5)*d,v-2,0,1,6-Math.floor(i/4),4,i>8?0x62dbff:0xdcdeff)
        s.put((i+5)*d,v,4,0x8071c9)
      }
      s.box(d*4,4,0,2,4,2,lit)
    }
  }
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

const library=new ModelLibrary(build)
export const railModel=(kind:Kind,phase:number)=>library.get(kind,phase)
