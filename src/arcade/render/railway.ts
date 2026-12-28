import {texture,objectAxes,project} from '../../engine/render'
import {railModel,type Kind} from '../models'
import {type Ctx,layer,rect,star,white} from './pixel'
import {pool} from './lighting'
import type {Attack} from '../game'

const angles=new Map<string,HTMLCanvasElement>()
function frame(kind:Kind,angle:number,phase=0){
  const base=kind+phase,key=base+'/'+angle
  let img=angles.get(key)
  if(img)return img
  const model=railModel(kind,phase)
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
  const a=Math.floor(t*33)%48
  const img=frame('ticket',a*Math.PI/24)
  pool(c,x,y,14,12,'#ffb1206d')
  const w=Math.round(img.width*.61)
  c.drawImage(img,Math.round(2*x-w)/2,Math.round(y*2)/2-5,w,10)
  if(a===0||a===24)star(c,x-4,y-3,white,2)
}
export function obstacle(c:Ctx,x:number,y:number,r:number,h:number,kind:Attack,t:number){
  const phase=Math.floor(t*18)%4
  const spin=Math.floor(t*36)%48*Math.PI/24
  if(kind==='ray'){
    rect(c,x-r,y,2*r,h,'#df0d64')
    rect(c,x-r,y,2*r,Math.ceil(h*.72),'#ff2354')
    rect(c,x-r,y+h*.28,2*r,Math.max(1,h*.34),white)
    star(c,x-r,y+h/2,white,6)
    return
  }
  const dynamic=kind==='drone'||kind==='speaker'
  const img=frame(kind,kind==='beacon'||kind==='bell'||kind==='book'?spin:-.31,dynamic?phase:0)
  c.drawImage(img,Math.round((x-r)*2)/2,Math.round(y*2)/2,Math.round(2*r),h)
  if(kind==='beacon'||kind==='speaker')star(c,x,y+h*.5,white,4)
}
