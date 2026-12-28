import {NightSky} from './sky'
import {layer,rect,type Ctx} from './pixel'
import {clipReceiver,tint} from '../../engine/render'
import {ROADS} from '../../world/MapData'
import {receivers,pavers} from '../surface'
import {plane} from './projection'
import type {Point} from '../../core/Pursuit'

const width=384,height=192
// One narrow alpha mask per stretch of pavement. A crossing belongs to
// the last stretch painted, exactly as in the ground pass.
const pavement=ROADS.filter(b=>b.kind==='cobble').map(b=>({
  b,x:Math.round(b.x0*16),z:Math.round(b.z0*16),mask:undefined as HTMLCanvasElement|undefined
}))
function coat(g:Ctx,x:number,z:number){
  g.globalCompositeOperation='destination-out'
  for(const r of pavement){
    const {b}=r,w=Math.round((b.x1-b.x0)*16),h=Math.round((b.z1-b.z0)*16)
    if(x>=r.x+w||z>=r.z+h||x+width<=r.x||z+height<=r.z)continue
    if(!r.mask){
      const mask=layer(w,h)
      rect(mask,0,0,w,h,'#000')
      mask.globalCompositeOperation='destination-out'
      pavers(b,(u,v)=>rect(mask,u-r.x,v-r.z,12,6,((u*31+v*17)&16)?'#000a':'#000'))
      for(let i=pavement.indexOf(r)+1;i<pavement.length;i++){
        const next=pavement[i]
        mask.clearRect(next.x-r.x,next.z-r.z,Math.round((next.b.x1-next.b.x0)*16),Math.round((next.b.z1-next.b.z0)*16))
      }
      r.mask=mask.canvas
    }
    g.drawImage(r.mask,r.x-x,r.z-z)
  }
  g.globalCompositeOperation='source-over'
}
// One virtual sky shared by both planes. Anchor the reflected direction to
// the viewer's world position. A camera turn only affects final projection.
export class SkyMirror{
  private sky=new NightSky(width,height)
  private field=layer(width,height)
  private wet=layer(width,height)
  private pixels?:Uint32Array
  private tick=-1
  private coated?:{x:number;z:number;tick:number;roads:ReturnType<typeof receivers>;visible:boolean}
  private x=0
  private z=0
  update(eye:Point,time:number){
    this.x=Math.round(eye.x*16)-width/2
    this.z=Math.round(eye.z*16)+12
    const tick=Math.floor(time*20)
    if(this.tick===tick)return
    this.tick=tick
    const c=this.field
    c.clearRect(0,0,width,height)
    this.sky.draw(c,tick/20,0,true,width*.53)
    this.pixels=undefined
  }
  bricks(c:Ctx){
    const {x,z,wet:g}=this
    const roads=receivers('cobble'),last=this.coated
    // Clip the sky patch once in pavement texels. Avoid a full-screen
    // device-space path clip every time the camera pans or turns.
    if(!last||last.tick!==this.tick||last.x!==x||last.z!==z||last.roads!==roads){
      g.clearRect(0,0,width,height)
      g.save()
      g.translate(width/2,height/2)
      const visible=clipReceiver(g,roads,(x+width/2)/16,(z+height/2)/16,width/32)
      if(visible){
        g.translate(-width/2,height/2);g.scale(1,-1)
        g.drawImage(this.field.canvas,0,0)
      }
      g.restore()
      if(visible)coat(g,x,z)
      this.coated={x,z,tick:this.tick,roads,visible}
    }
    if(!this.coated?.visible)return
    c.save();plane(c);c.globalAlpha=.22
    c.drawImage(g.canvas,x,z)
    c.restore()
  }
  // Sample the sky only where the reflected ray missed the quay and all
  // local geometry. Read back once per updated sky and only near the river.
  water(x:number,z:number,base:number,crest:number){
    const u=Math.floor(x-this.x),v=height-1-Math.floor(z-this.z)
    if(u<0||u>=width||v<0||v>=height)return base
    if(!this.pixels)this.pixels=new Uint32Array(this.field.getImageData(0,0,width,height).data.buffer)
    const p=this.pixels[u+v*width],lunar=(p&255)>222&&(p>>8&255)>190
    const q=(p>>>24)*(lunar?(crest>46?.00277:crest< -34?.0016:.00215):.00124)
    if(!q)return base
    return tint((p&255)*q+(base&255)*(1-q),(p>>8&255)*q+(base>>8&255)*(1-q),(p>>16&255)*q+(base>>16&255)*(1-q))
  }
}
