import {project,objectAxes,texture} from '../../engine/render'
import {hall} from '../models/market'
import {pagoda} from './market'
import {type Ctx,line,rect,oval,gold,ink} from './pixel'
import {pool} from './lighting'

// Shallow perspective for the menu. Only the two oblique projections of
// the actual East Tower and a shop are needed for all viewport sizes.
function streetscape(){
  const tower=texture(project(pagoda.shape,objectAxes(.32,1.6,.11),true))
  const shop=texture(project(hall(18,10,2),objectAxes(-.27,1.45,.14),true))
  return {tower,shop}
}
let scene:ReturnType<typeof streetscape>|undefined
function lantern(c:Ctx,x:number,y:number,r:number,t:number){
  const a=Math.round(r*.33*Math.sin(t*1.8+x*.1))
  line(c,x,y,x+a,y+r,ink)
  const u=x+a
  pool(c,u,y+r*2,r*3.4,r*3.6,'#ff542666')
  oval(c,u,y+r*2,r,Math.round(1.24*r),'#cf253e')
  oval(c,u,y+r*2,Math.round(.76*r),r,'#ff542c')
  rect(c,u-r*.25,y+r*1.3,Math.max(1,r*.32),r*1.3,'#ffaf48')
  for(const i of [1,3])rect(c,u-.6*r,y+r*i,1+r,1,gold)
  line(c,u,y+3*r+1,u+a,y+4.3*r,'#ff923e')
}
export function marketSkyline(c:Ctx,w:number,y:number,k:number,vx:number,t:number,lens:number){
  const {tower,shop}=scene??(scene=streetscape())
  const row=(width:number,height:number,offset:number,base:number)=>{
    const step=Math.max(1,Math.round(width*k))
    for(let i=-Math.round(offset*k)%step;i<w;i+=step){
      const h=Math.round(k*(height+(Math.floor((i+offset*k+1)/step)%3)*3))
      c.drawImage(shop,i-2,base-h,step+4,h)
    }
  }
  c.globalAlpha=.52
  row(51,29,t*2+lens*50,y-9*k)
  c.globalAlpha=1
  const height=Math.round(116*k),width=Math.round(tower.width*height/tower.height)
  pool(c,vx,y-54*k,62*k,62*k,'#ff845049')
  c.drawImage(tower,Math.round(vx-width/2),y-height,width,height)
  row(69,27,t*13+lens*67,y)
  // Keep the middle of the sky open for the moon and the tower spire.
  for(const dir of [-1,1]){
    const start=dir===1?0:w
    let u=start,v=y-103*k
    const end=dir===1?vx-width*.28:w-vx-width*.28
    const count=Math.max(2,Math.round(end/(19*k)))
    for(let i=1;i<=count;i++){
      const q=i/count,x=start+dir*q*end
      const z=y+(-103+q*51+q*(1-q)*57)*k
      line(c,u,v,x,z,ink)
      if(i<count)lantern(c,x,z,Math.max(2,Math.round(k*(4.9-2.4*q))),t)
      u=x;v=z
    }
    const x=start+dir*9*k
    rect(c,x-2,y-114*k,5,114*k,'#3b1e38')
    rect(c,x,y-114*k,1,114*k,'#b94939')
    rect(c,x-11*k,y-105*k,22*k,2,ink)
    lantern(c,x+dir*9*k,y-103*k,Math.max(3,Math.round(6*k)),t)
  }
}
