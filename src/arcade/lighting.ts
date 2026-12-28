import {type Ctx,layer,paint,rect,oval,halo,white} from './pixel'

export type XY=[number,number]
export function poly(c:Ctx,color:string|CanvasGradient,...points:XY[]){
  c.beginPath()
  for(const [x,y] of points)c.lineTo(x,y)
  c.closePath();c.fillStyle=color;c.fill()
}

// The gradient and the emitter are drawn separately, so a warm pool can sit
// below a figure while dust and the bulb itself pass in front of it.
export function pool(c:Ctx,x:number,y:number,rx:number,ry:number,col:string){
  c.save();c.translate(x,y);c.scale(1,ry/rx)
  c.globalCompositeOperation='lighter'
  halo(c,0,0,rx,col)
  c.restore()
}
export function shaft(c:Ctx,x:number,y:number,dx:number,dy:number,width:number,color:string){
  const end=x+dx,floor=y+dy
  const g=c.createLinearGradient(x,y,end,floor)
  g.addColorStop(0,color+'96');g.addColorStop(.24,color+'38')
  g.addColorStop(.88,color+'13');g.addColorStop(1,color+'00')
  poly(c,g,[x-2,y],[x+2,y],[end+width,floor],[end-width,floor])
  pool(c,end,floor,width*1.6,width*.65,color+'4a')
  pool(c,x,y,width*.78,width*.74,color+'77')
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
export function shade(c:Ctx,img:HTMLCanvasElement,x:number,y:number,h:number,dx:number,dy:number){
  const w=Math.round(img.width*h/img.height)
  c.save();c.translate(x,y);c.globalAlpha=.54
  c.transform(1,0,-dx/h,-dy/h,0,0)
  c.drawImage(silhouette(img),-w/2,-h,w,h);c.restore()
  oval(c,x,y,Math.round(w*.33),Math.max(2,Math.round(w*.1)),'#060b26b8')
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
    c.globalCompositeOperation='source-atop'
    const sun=idx%3
    const wash=c.createLinearGradient(reverse?img.width:0,0,reverse?0:img.width,img.height)
    wash.addColorStop(0,sun?'#ffe09477':'#80efff58')
    wash.addColorStop(.47,sun===2?'#ffae5724':'#a2cfff00')
    wash.addColorStop(1,'#1c126c7c')
    rect(c,0,0,img.width,img.height,wash)
    const edge=layer(img.width,img.height)
    paint(edge,img,0,0);edge.globalCompositeOperation='destination-out'
    paint(edge,img,sign,1)
    edge.globalCompositeOperation='source-in'
    rect(edge,0,0,img.width,img.height,sun?'#ffe4a7':'#80e6ff')
    c.globalAlpha=sun===2?.93:.72
    paint(c,edge.canvas,0,0)
    bank[idx]=c.canvas
  }
  return bank[idx]
}

export class Atmosphere{
  private corners?:HTMLCanvasElement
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
    const {width:w,height:h}=c.canvas
    if(!this.corners||this.corners.width!==w||this.corners.height!==h){
      const l=layer(w,h)
      l.scale(w,h)
      const vignette=l.createRadialGradient(.5,.46,.16,.5,.46,.72)
      vignette.addColorStop(0,'#0e144000')
      vignette.addColorStop(.68,'#060b3321')
      vignette.addColorStop(1,rain?'#040925bf':'#060a284d')
      rect(l,0,0,1,1,vignette)
      this.corners=l.canvas
    }
    if(this.particles&&rain&&!underRoof){
      const n=Math.min(95,w*h/1900)
      for(let i=0;i<n;i++){
        const d=i%3+1
        const x=((i*153.77-t*(32+d*8)-scroll)%(w+12)+w+12)%(w+12)
        const y=(i*109.51+t*(86+d*43))%(h+25)
        rect(c,x,y,1,d+1,'#92d8ff37');rect(c,x-1,y+d+1,1,d+1,'#92d8ff28')
        if(i%3===0){
          const r=(t*3+i*.73)%1
          const u=(i*137.1)%w,v=(i*53.9)%h
          rect(c,u-r*4,v,1+r*8,1,r>.55?'#9ee7ff12':'#abdfff35')
        }
      }
    }
    paint(c,this.corners,0,0)
  }
}
