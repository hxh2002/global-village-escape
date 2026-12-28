import {drift,nightInk} from './climate'
import {type Ctx,detail,layer} from './pixel'
import {dice} from '../../engine/random'

// Side view. The front wall, track and back rail lie at different depths.
// Setback moves the object UP in both views. Lift moves the image DOWN.
// All offsets are applied before camera shake and integer pixel sampling.
export class ViaductWater{
  private surface:Ctx
  private line:number
  private ripples:{x:number;y:number;length:number;phase:number;speed:number}[]=[]
  constructor(private w:number,private h:number,private floor:number){
    this.line=floor+18
    const width=w*detail,height=Math.max(1,(h-this.line)*detail)
    this.surface=layer(width,height)
    const roll=dice(891)
    for(let i=0;i<width*height/390;i++){
      this.ripples.push({x:roll(width+42),y:roll(height),length:5+roll(22),
        phase:roll(628)*.01,speed:1.1+roll(18)*.1})
    }
  }
  private plane(setback:number){
    const g=this.surface
    g.setTransform(detail,0,0,-detail,0,(this.line-2*setback)*detail)
    return g
  }
  // Only the distant pass enters here. Never copy an already shaken or
  // composited gameplay canvas, even for a partial frame at the viewport edge.
  begin(backdrop:HTMLCanvasElement,rail:(ctx:Ctx)=>void,sky?:HTMLCanvasElement){
    const g=this.plane(15)
    g.fillStyle='#141e48'
    g.fillRect(0,-g.canvas.height/detail,this.w,this.line+g.canvas.height/detail)
    g.drawImage(backdrop,0,0,this.w,backdrop.height/detail)
    // Reproject the distant sky into the open reach of the canal. Train,
    // parapet, people and props subsequently occlude it at their own depth.
    if(sky){
      g.save()
      g.setTransform(detail,0,0,-detail,0,0)
      const height=Math.min(158,Math.max(56,(this.h-this.line)*1.36))
      g.globalAlpha=.84
      g.drawImage(sky,0,-height,this.w,height)
      g.restore()
    }
    rail(g)
    return this.plane(5)
  }
  draw(c:Ctx,t:number,scroll:number,animated:boolean,wall:(ctx:Ctx)=>void){
    const {line,w,surface}=this
    // The vertical wall hides the same strip of the mirror on every jump.
    wall(c)
    wall(this.plane(0))
    const img=surface.canvas,W=img.width,H=img.height,foot=(line-this.floor-5)*detail
    if(!animated)t=0
    c.save()
    c.translate(0,line)
    c.scale(1/detail,1/detail)
    c.imageSmoothingEnabled=false
    c.fillStyle='#0e1c40'
    c.fillRect(0,0,W,H)
    // Stable near the footing. Farther from the wall, stepped bands
    // interrupt the silhouettes and let the blue of the water show through.
    const wind=drift(t)
    for(let y=0;y<H;y+=2){
      const wave=Math.sin(wind*1.65-y*.19)+.57*Math.sin(t*2.32+y*.57)
      const band=y<foot?0:y<foot+66?1:y<foot+153?2:3
      const peak=Math.abs(wave)>1.08
      const rows=Math.min(H-y,2)
      const shift=y<4?0:Math.round(wave*(.52+band*.62))
      const offset=peak&&band?Math.sign(wave)*band:0
      c.globalAlpha=(band===0?.56:band===1?.47:band===2?.34:.21)*(peak?.72:1)
      c.drawImage(img,0,y+offset,W,rows,shift,y,W,rows)
    }
    // Short wavelets have their own positions in the scrolling water.
    // Refract from the original surface so a ripple can never sample itself.
    const pan=Math.floor(scroll*.47*detail)
    for(const {x,y,length,phase,speed} of this.ripples){
      const wave=Math.sin(t*speed+phase)
      const u=(x-pan%(W+42)+W+42)%(W+42)-28
      if(u+length<0||u>=W||y<3)continue
      const strength=y<foot?1:y<foot+74?2:3
      if(wave<.37){
        const d=Math.round(wave*strength*2)
        c.globalAlpha=wave<-.63?.79:.47
        c.fillStyle=wave<-.63?'#0c1936':'#243861'
        c.fillRect(u,y,length,2)
        c.globalAlpha=.32
        const sampleY=y<foot?Math.min(foot-2,y-d):Math.max(foot,y-d)
        c.drawImage(img,u+d,sampleY,length,2,u,y,length,2)
      }else{
        c.globalAlpha=wave>.95?.58:wave>.76?.29:.14
        c.fillStyle=phase<1.4?nightInk.rim:'#94d9ff'
        const len=Math.ceil(length*wave*.61)
        c.fillRect(u,y,len,1)
        if(wave>.9)c.fillRect(u+len+3,y,3,1)
      }
    }
    c.globalAlpha=1
    c.fillStyle='#070f27'
    c.fillRect(0,0,w*detail,2)
    c.restore()
  }
}
