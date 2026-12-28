import {Stack,glow,project,worldAxes,type Picture} from './stack'
import {basis} from './projection'

const navy=0x1a2450,steel=0x486aaa,edge=0x92ceed,black=0x0c1330
const cyan=glow+0x72ffed,amber=glow+0xffc353,rose=glow+0xff4168
export type Prop='cabinet'|'locker'|'hatch'|'post'|'gate'|'bars'|'pole'|'tree'|'bush'|'barrier'|'bollard'|'cover'
function construct(kind:Prop,state:number){
  const s=new Stack()
  if(kind==='cabinet'){
    const lit=[amber,cyan,rose][state%3]
    s.box(-6,0,-4,12,2,8,black).box(-5,2,-4,10,9,8,steel)
    s.box(-6,11,-5,12,2,10,navy).box(-5,13,-4,10,1,8,edge)
    for(const f of [-1,1]){
      s.box(-5,2,f<0?-5:4,10,9,1,navy).box(-4,3,f<0?-6:5,8,7,1,black)
      for(let i=0;i<3;i++)s.box(f<0?-6:5,4+i*2,-3,1,1,6,edge)
      s.box(-4,11,f<0?-6:5,8,1,1,lit)
    }
    for(let i=0;i<3;i++)s.box(i*3-4,14,-3,2,1,5,i===state%3?lit:steel)
  }else if(kind==='locker'){
    s.box(-5,0,-4,10,15,8,steel).box(-5,15,-4,10,1,8,edge)
    s.box(-4,1,4,8,13,1,black)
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
  }else if(kind==='gate'){
    for(const x of [-12,9]){
      s.box(x,0,-2,4,18,5,navy).box(x,0,-3,4,4,7,steel)
      s.box(x,15,-3,4,2,7,state?cyan:rose)
      s.box(x+1,4,3,1,10,1,edge)
    }
    s.box(-13,18,-3,27,3,7,steel).box(-12,21,-3,25,1,7,edge)
    s.box(-9,19,-4,19,1,9,state?cyan:amber)
  }else if(kind==='bars'){
    for(let x=-8;x<=8;x+=2)s.box(x,0,0,1,18,1,0x8e94b1)
    for(const j of [0,9,17])s.box(-9,j,-1,19,1,3,navy)
  }else if(kind==='pole'||kind==='cover'){
    const h=kind==='pole'?26:23
    s.box(-2,0,-2,4,3,4,black).box(-1,3,-1,2,h,2,navy)
    s.box(0,4,0,1,h-2,1,0x7c7190).box(-2,3,-2,4,1,4,0xc26d52)
    if(kind==='pole'){
      s.box(-1,27,-1,2,2,9,black).box(-3,26,4,6,2,4,navy)
      s.box(-2,25,4,4,1,4,glow+0xffe6aa)
    }else s.box(-1,19,-1,2,4,2,cyan)
  }else if(kind==='barrier'){
    s.box(-2,0,-2,4,5,4,navy).box(-2,5,-2,4,1,4,steel)
    s.box(-1,6,-1,2,1,2,0xafd3ed).box(-8,3,-1,16,1,2,0x495286)
  }else if(kind==='bollard'){
    s.box(-2,0,-2,4,10,4,navy).box(-2,7,-2,4,3,4,amber)
    s.box(-3,10,-3,6,1,6,steel)
  }else{
    const tall=kind==='tree'
    const a=state%3,bend=Math.floor(state/3)-2
    const colors=[[0x103849,0x185559,0x277975,0x48aa87],[0x3c2445,0x753458,0xae5166,0xf69068],[0x173450,0x185070,0x288096,0x46aeba]][a]
    const top=tall?17:3
    if(tall)s.box(-1,0,-1,3,16,3,0x55324a).box(-1,1,1,1,10,1,0x975562)
    for(let j=0;j<(tall?15:9);j++){
      const y=top+Math.floor(j/3)*(tall?2:1)
      const x=Math.sin(7.82*j)*(tall?5:3)+bend*y/(tall?19:5)
      const z=Math.cos(j*3.18)*(tall?4:2.5)
      const r=(tall?4:2)+(j%2)
      s.ball(x,y,z,r,r-1,r,colors[j%2])
      s.ball(x-1,y+1,z,r-1,r-1,r-1,colors[j%2+2])
      if(j%3===0)s.put(x,y+r,z+1,tall?colors[3]:0xffbe72)
    }
  }
  return s.finish()
}
const models=new Map<string,Stack>(),sprites=new Map<string,Picture>()
let azimuth=-1
export function prop(kind:Prop,state=0,turn=0,scale=.13){
  if(azimuth!==basis.angle){sprites.clear();azimuth=basis.angle}
  const key=kind+state,k=key+':'+turn+':'+scale
  let pic=sprites.get(k)
  if(!pic){
    let model=models.get(key)
    if(!model){model=construct(kind,state);models.set(key,model)}
    pic=project(model,worldAxes(scale,turn),true)
    if(sprites.size>82)sprites.clear()
    sprites.set(k,pic)
  }
  return pic
}
