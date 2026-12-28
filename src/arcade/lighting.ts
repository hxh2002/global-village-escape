import {type Ctx,viewport,layer,paint,rect,oval,halo,white,footMargin} from './pixel'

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
export function shade(c:Ctx,img:HTMLCanvasElement,x:number,y:number,h:number,dx:number,dy:number,
  origin?:{left:number;top:number}){
  const left=origin?origin.left:-img.width/2,top=origin?origin.top:footMargin-img.height
  const k=origin?.5:h/-top
  const w=img.width*k
  c.save();c.translate(x,y);c.globalAlpha=.54
  c.transform(1,0,-dx/h,-dy/h,0,0)
  c.drawImage(silhouette(img),left*k,top*k,w,img.height*k);c.restore()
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
  private reduced=window.matchMedia('(prefers-reduced-motion: reduce)').matches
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
  finish(c:Ctx,t:number,rain=false,scroll=0,underRoof=false){
    const {width:w,height:h}=viewport(c)
    if(this.particles&&rain&&!underRoof){
      const n=Math.min(95,w*h/1900)
      for(let i=0;i<n;i++){
        const d=i%3+1
        const x=((i*153.77-t*(32+d*8)-scroll)%(w+12)+w+12)%(w+12)
        const y=(i*109.51+t*(86+d*43))%(h+25)
        c.fillStyle='#99dcff44'
        c.fillRect(x,y,.64,d+1);c.fillStyle='#92d8ff33'
        c.fillRect(x-.65,y+d+.85,.65,d+1)
        if(i%3===0){
          const r=(t*3+i*.73)%1
          const u=(i*137.1)%w,v=(i*53.9)%h
          c.globalAlpha=(1-r)*.38
          c.fillStyle='#abe2ff';c.fillRect(u-r*4,v,1+r*8,.6)
          c.globalAlpha=1
        }
      }
    }
  }
}
