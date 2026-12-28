import type {Picture} from '../../engine/render'
import {type Ctx,layer,paint,rect,oval,halo,white,footMargin} from './pixel'

export type XY=[number,number]
export function poly(c:Ctx,color:string,...points:XY[]){
  c.beginPath()
  for(const [x,y] of points)c.lineTo(x,y)
  c.closePath();c.fillStyle=color;c.fill()
}

// The footprint and emitter are drawn separately, so a warm pool can sit
// below a figure while dust and the bulb itself pass in front of it.
export function pool(c:Ctx,x:number,y:number,rx:number,ry:number,col:string){
  c.save()
  c.globalCompositeOperation='lighter'
  halo(c,x,y,rx,col,ry)
  c.restore()
}
export function shaft(c:Ctx,x:number,y:number,dx:number,dy:number,width:number,color:string){
  const end=x+dx,floor=y+dy
  poly(c,color+'24',[x-2,y],[x+2,y],[end+width,floor],[end-width,floor])
  poly(c,color+'32',[x-1,y],[x+1,y],[end-width*.36,floor],[end-width*.64,floor])
  pool(c,end,floor,width*1.6,width*.65,color+'4a')
  pool(c,x,y,width*.5,width*.34,color+'99')
  rect(c,x-2,y-1,5,2,white)
}
const shadowCache=new WeakMap<HTMLCanvasElement,HTMLCanvasElement>()
const lightCache=new WeakMap<HTMLCanvasElement,HTMLCanvasElement[]>()
function silhouette(img:HTMLCanvasElement){
  let mask=shadowCache.get(img)
  if(mask)return mask
  const c=layer(img.width,img.height)
  paint(c,img,0,0);c.globalCompositeOperation='source-in'
  rect(c,0,0,img.width,img.height,'#030720')
  mask=c.canvas;shadowCache.set(img,mask)
  return mask
}
// Moving figures have a unique silhouette every frame. Stream their
// actual alpha directly instead of allocating and tinting two canvases.
export class CastShadow{
  private c=layer(128,160)
  private data=this.c.createImageData(128,160)
  private mask=new Uint32Array(this.data.data.buffer)
  draw(c:Ctx,p:Picture,x:number,y:number,h:number,dx:number,dy:number){
    if(p.w>this.data.width||p.h>this.data.height){
      const w=Math.max(p.w,this.data.width),h=Math.max(p.h,this.data.height)
      this.c=layer(w,h)
      this.data=this.c.createImageData(w,h)
      this.mask=new Uint32Array(this.data.data.buffer)
    }
    const pitch=this.data.width,mask=this.mask
    for(let j=0;j<p.h;j++)for(let i=0;i<p.w;i++)
      mask[j*pitch+i]=p.pixels[j*p.w+i]?0xff200703:0
    this.c.putImageData(this.data,0,0,0,0,p.w,p.h)
    shadow(c,this.c.canvas,x,y,h,dx,dy,p.left,p.top,p.w,p.h,.5)
  }
}
export function shade(c:Ctx,img:HTMLCanvasElement,x:number,y:number,h:number,dx:number,dy:number,
  origin?:{left:number;top:number}){
  const left=origin?origin.left:-img.width/2,top=origin?origin.top:footMargin-img.height
  const k=origin?.5:h/-top
  shadow(c,silhouette(img),x,y,h,dx,dy,left,top,img.width,img.height,k)
}
function shadow(c:Ctx,img:HTMLCanvasElement,x:number,y:number,h:number,dx:number,dy:number,
    left:number,top:number,w:number,height:number,k:number){
  c.save();c.translate(x,y);c.globalAlpha=.54
  c.transform(1,0,-dx/h,-dy/h,0,0)
  c.drawImage(img,0,0,w,height,left*k,top*k,w*k,height*k);c.restore()
  oval(c,x,y,Math.round(h*.27),Math.max(2,Math.round(h*.08)),'#060b26b8')
}
// Quantised warm key / moon rim. Cache by animation frame and lighting state.
export function lit(img:HTMLCanvasElement,amber:number,reverse=false){
  const idx=(reverse?3:0)+(amber>.65?2:amber>.2?1:0)
  let bank=lightCache.get(img)
  if(!bank){bank=[];lightCache.set(img,bank)}
  if(!bank[idx]){
    const c=layer(img.width,img.height)
    const sign=reverse?-1:1
    paint(c,img,0,0)
    const sun=idx%3
    const edge=layer(img.width,img.height)
    paint(edge,img,0,0);edge.globalCompositeOperation='destination-out'
    paint(edge,img,sign,1)
    edge.globalCompositeOperation='source-in'
    rect(edge,0,0,img.width,img.height,sun===2?'#ffe4a7':sun?'#efb675':'#64c9ed')
    paint(c,edge.canvas,0,0)
    bank[idx]=c.canvas
  }
  return bank[idx]
}

export class Atmosphere{
  readonly reduced=window.matchMedia('(prefers-reduced-motion: reduce)').matches
  private cost=0
  private count=0
  private lean=false
  sample(dt:number){
    if(dt<=0||dt>.1)return
    this.cost+=dt
    if(++this.count<50)return
    if(this.cost/this.count>.034)this.lean=true
    else if(this.cost/this.count<.024)this.lean=false
    this.count=this.cost=0
  }
  get particles(){return !this.lean&&!this.reduced}
}
