import {workboat,shrub,reedBed} from './shore'
import {dice} from '../../engine/random'
import {Stack,ModelLibrary,glow} from '../../engine/model'

const navy=0x1a2450,steel=0x486aaa,edge=0x92ceed,black=0x0c1330
const cyan=glow+0x72ffed,amber=glow+0xffc353,rose=glow+0xff4168
// Default voxel pitch in metres, light response, and emitter mount in cells.
// Placement may override pitch for distant scenery. Mounts scale with it.
export const fixtures={
  cabinet:[.13,'metal',12],locker:[.13,'metal'],hatch:[.13,'metal',6],
  post:[.13,'metal',17],gate:[.13,'metal',20],bars:[.13,'metal'],
  switchbox:[.105,'metal'],fence:[.12,'metal'],pole:[.146,'metal',24],cover:[.15,'metal',21],barrier:[.064,'metal'],
  bollard:[.064,'metal',9],signal:[.14,'metal',20],cargo:[.16,'metal'],
  skiff:[.127,'timber',12],pier:[.14,'timber',18],shed:[.19,'timber',9],buoy:[.105,'metal',8],
  pebble:[.083,'matte'],bush:[.076,'foliage'],reeds:[.125,'foliage'],
} as const
export type Prop=keyof typeof fixtures
export function mount(kind:Prop,pitch:number=fixtures[kind][0]){
  return (fixtures[kind][2]??0)*pitch
}

function construct(kind:Prop,state:number){
  const s=new Stack()
  if(kind==='pebble'){
    if(state)s.ball(0,1,0,2,1,2,0x364268).box(-1,2,-1,2,1,2,0x90a8ba)
    else s.ball(0,1,0,3,1,2,0x242d53).ball(0,2,0,2,1,2,0x829eb7)
      .box(-2,3,-1,3,1,2,0xe6f5ea).put(-1,3,1,0xffdb8c)
  }else if(kind==='skiff'){
    workboat(s,state)
  }else if(kind==='pier'){
    const roll=dice(state)
    for(const x of [-6,5])s.box(x,2,-17,2,3,34,0x482644)
    for(let i=-5;i<=5;i++){
      s.box(-7,5,i*3,14,1,3,i%2?0x915764:0x865268)
      s.box(-7,6,i*3,14,1,2,i%2?0xbb7b69:0xa96d64)
      s.put(roll(12)-6,6,i*3,0x653c50)
      s.box(roll(7)-6,6,i*3+1,2+roll(5),1,1,roll(2)?0xaa6663:0xc8896d)
    }
    for(const x of [-7,6])for(const z of [-15,0,15]){
      s.box(x-1,0,z-1,3,10,3,0x503043).box(x-1,10,z-1,3,1,3,0xf8b774)
        .box(x-1,8,z-1,3,1,3,0xd48d66)
      if(z>0)s.box(x,11,z,1,5,1,black).box(x-1,16,z-1,3,4,3,amber).box(x-2,20,z-2,5,1,5,navy)
    }
  }else if(kind==='buoy'){
    s.ball(0,1,0,4,2,4,0xb33852).ball(0,2,0,3,1,3,0xff9769)
      .box(-1,2,-1,2,5,2,navy).box(-1,7,-1,2,2,2,state?cyan:rose)
  }else if(kind==='reeds'){
    reedBed(s,state)
  }else if(kind==='signal'){
    s.box(-2,0,-2,4,3,4,steel).box(-1,3,-1,2,20,2,0x323354)
      .box(-3,17,-2,6,12,4,navy).box(-4,29,-3,8,1,6,steel)
    for(const z of [-2,2])for(const j of [0,1])
      s.ball(0,20+j*5,z,2,2,1,j===state?state?rose:cyan:black)
    s.box(-2,7,-2,4,2,4,0xffc071)
  }else if(kind==='shed'){
    s.box(-15,0,-7,30,13,14,0x22274c).box(-16,13,-8,32,2,16,0x42587b)
    for(let i=0;i<5;i++)s.box(-16,15+i,-8+i,32,1,16-2*i,i%2?0x344b6a:0x384465)
    for(const z of [-8,7]){
      s.box(-14,6,z,28,5,1,0x101835)
      for(let x=-13;x<13;x+=4)s.box(x,7,z,3,3,1,(x+state)%3?0xe2995e:0x446390)
      s.box(-15,3,z,30,1,1,0x8d4956)
    }
    s.box(-12,17,1,3,7,3,0x2d3153).box(-13,24,0,5,1,5,0x8f5a6a)
  }else if(kind==='cargo'){
    s.box(-9,0,-5,18,9,10,state?0x894050:0x275375)
    for(const z of [-6,5])for(let x=-9;x<9;x+=3)s.box(x,0,z,1,9,1,state?0xad5958:0x386483)
    for(const y of [0,9])s.box(-10,y,-6,20,1,12,state?0xc5755c:0x5887a3)
    for(const x of [-10,9])for(const z of [-4,0,4])s.box(x,0,z,1,9,1,navy)
    s.box(2,4,6,4,3,1,0xe4b484)
  }else if(kind==='cabinet'){
    const lit=[amber,cyan,rose][state%3]
    s.box(-6,0,-4,12,2,8,black).box(-5,2,-4,10,9,8,steel)
    s.box(-6,11,-5,12,2,10,navy).box(-5,13,-4,10,1,8,edge)
    for(const f of [-1,1]){
      s.box(-5,2,f<0?-5:4,10,9,1,navy).box(-4,3,f<0?-6:5,8,7,1,black)
      for(let i=0;i<3;i++)s.box(f<0?-6:5,4+i*2,-3,1,1,6,edge)
      s.box(-4,11,f<0?-6:5,8,1,1,lit)
    }
    // Porcelain terminals, contact plates, recessed louvres and live meter.
    for(let i=0;i<3;i++){
      s.box(i*3-4,14,-3,2,1,5,i===state%3?lit:steel)
      s.box(i*3-4,15,-3,2,2,2,navy).put(i*3-4,17,-3,0xe1c094)
      s.box(-3,4+2*i,6,4,1,1,0x55658a)
    }
    s.box(1,4,6,2,5,1,steel).box(1,7,7,2,2,1,lit)
    s.box(-4,1,5,8,1,1,0x936059)
  }else if(kind==='locker'){
    s.box(-5,0,-4,10,15,8,steel).box(-5,15,-4,10,1,8,edge)
    s.box(-4,1,4,8,13,1,black)
    for(const d of [-5,4]){
      s.box(d,1,-5,1,14,1,navy)
      for(let j=0;j<3;j++)s.box(d<0?-6:5,9+j*2,-2,1,1,4,0x26375c)
      s.box(d<0?-6:5,2,-4,1,1,8,0x927264)
    }
    s.box(-4,3,-5,8,1,1,0x1b2d5b).box(-2,6,-5,4,2,1,0xd6a66c)
    s.box(-4,16,-3,8,1,6,0x536d99).box(-3,16,-2,6,1,4,0x3a5278)
    for(let i=0;i<4;i++)s.box(-4,9+i*1.5,-5,8,1,1,navy)
    for(const d of [-5,4])s.box(d,1,4,1,14,1,0xa1a7d6)
  }else if(kind==='hatch'){
    s.box(0,1,0,8,13,1,navy)
    for(let i=0;i<3;i++)s.box(1,9+i*2,1,6,1,1,edge)
    s.box(6,5,1,1,2,1,amber).box(1,2,1,6,1,1,steel)
  }else if(kind==='post'){
    s.box(-4,0,-4,8,2,8,navy).box(-3,2,-3,6,1,6,0xb34361)
    s.box(-1,3,-1,2,12,2,0x734764).box(-4,14,-2,8,3,4,black)
    s.box(-3,15,-3,6,2,6,rose).box(-2,17,-2,4,1,4,0xff9e96)
    for(const j of [5,9])s.box(-2,j,-2,4,1,4,state?rose:0xc46367)
  }else if(kind==='switchbox'){
    s.box(-3,0,-2,6,11,4,navy).box(-3,11,-2,6,1,4,edge)
    for(const d of [-1,1]){
      s.box(-2,7,d<0?-3:2,4,2,1,state?cyan:rose).box(-1,3,d<0?-3:2,2,4,1,steel)
      s.box(-2,state===2?3:6,d<0?-4:2,4,1,2,amber)
    }
  }else if(kind==='gate'){
    for(const x of [-22,18]){
      s.box(x,0,-2,4,18,5,navy).box(x,0,-3,4,4,7,steel)
      s.box(x,15,-3,4,2,7,state?cyan:rose)
      s.box(x+1,4,3,1,10,1,edge)
    }
    s.box(-23,18,-3,46,3,7,steel).box(-22,21,-3,44,1,7,edge)
    s.box(-9,19,-4,19,1,9,state?cyan:amber)
  }else if(kind==='bars'){
    for(let x=-17;x<=17;x+=2)s.box(x,0,0,1,18,1,0x8e94b1)
    for(const j of [0,9,17])s.box(-18,j,-1,36,1,3,navy)
  }else if(kind==='pole'||kind==='cover'){
    const h=kind==='pole'?26:23
    s.box(-2,0,-2,4,3,4,black).box(-1,3,-1,2,h,2,navy)
    s.box(0,4,0,1,h-2,1,0x7c7190).box(-2,3,-2,4,1,4,0xc26d52)
    if(kind==='pole'){
      s.box(-1,27,-1,2,2,9,black).box(-3,26,4,6,2,4,navy)
      const bottom=fixtures.pole[2]
      s.box(-2,bottom,4,4,2,4,glow+(state?0x92ffec:0xffe6aa))
      s.box(-2,28,4,4,1,4,steel).box(-1,29,5,2,1,2,0x7390b2)
      s.box(-2,19,-1,4,1,2,0x996754).box(0,22,1,1,5,1,steel)
      for(let i=0;i<4;i++)s.put(0,23+i,2+i,0x49577c)
    }else s.box(-1,19,-1,2,4,2,cyan)
  }else if(kind==='fence'){
    s.box(-1,0,-1,2,11,2,navy).box(-1,10,-1,2,1,2,edge)
    for(const y of [3,8])s.box(-8,y,-1,16,2,2,0x3f5377).box(-8,y+1,-1,16,1,2,0x8192aa)
    if(state)s.box(-1,8,-1,2,2,2,amber)
  }else if(kind==='barrier'){
    s.box(-2,0,-2,4,5,4,navy).box(-2,5,-2,4,1,4,steel)
    s.box(-1,6,-1,2,1,2,0xafd3ed).box(-8,3,-1,16,1,2,0x495286)
  }else if(kind==='bollard'){
    s.box(-2,0,-2,4,10,4,navy).box(-2,7,-2,4,3,4,amber)
    s.box(-3,10,-3,6,1,6,steel)
  }else if(kind==='bush'){
    shrub(s,state)
  }
  return s.finish()
}
const library=new ModelLibrary(construct)
export const fixture=(kind:Prop,state=0)=>library.get(kind,state)
