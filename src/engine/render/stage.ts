import {type Ctx,viewport,layer,detail} from './pixel'
import {Projection} from './projection'
import {type Picture,tint} from './project'

// The layer stores colour, surface orientation and orthographic depth.
// Occlusion is per pixel, even when roofs, moving hands and stair rails overlap.
// Ordered coverage stays attached to the building during camera movement.
// Each building shares a single opacity, even across separate roof stamps.
const bayer=[0,8,2,10,12,4,14,6,3,11,1,9,15,7,13,5]
export const retained=(x:number,y:number,opacity:number)=>bayer[(x&3)+4*(y&3)]+.5<opacity*16
// dx/dy are screen deltas, dz is the depth delta (lamp minus receiver).
// Separate vertical drop from travel along the street. A lamp projects
// down through its aperture, never through the metal cap above it.
export function inLampCone(dx:number,dy:number,dz:number){
  const drop=(dz-dy)*.5,along=(dz+dy)*.5
  const aperture=2.8+drop*.59
  return drop>0&&dx*dx*.49+along*along<=aperture*aperture
}
export type ReceiveLight=(x:number,z:number,height:number)=>boolean
type Source={accept?:ReceiveLight;x:number;y:number;z:number;r:number;rgb:number;kind:'local'|'lamp'|'sky'}
type Figure={id:string;p:Picture;x:number;y:number;z:number;rim:number;strength:number;color:number}
export class Stage{
  private c=layer(1,1)
  private data=this.c.createImageData(1,1)
  private pixels=new Uint32Array(this.data.data.buffer)
  private depth=new Float32Array(1)
  // One read per light sample. Low six bits are face/emission, bit 6
  // is the roof, bits 7–8 select the finish and the high bits index yaw.
  private normals=new Uint32Array(1)
  private angles:number[]=[]
  private figures:Figure[]=[]
  private outlined=new Set<string>()
  private front=new Float32Array(1)
  private actors=layer(1,1)
  private cast=this.actors.createImageData(1,1)
  private ink=new Uint32Array(this.cast.data.buffer)
  private order=new Float32Array(1)
  private sources:Source[]=[]
  private shafts:{x:number;y:number;z:number;height:number;color:number}[]=[]
  private glints:{x:number;y:number;z:number;r:number;rgb:number}[]=[]
  private ox=0
  private oy=0
  constructor(readonly basis=new Projection()){}
  begin(c:Ctx,x=0,y=0){
    const {width:w,height:h}=viewport(c)
    this.ox=x;this.oy=y
    if(this.data.width!==w||this.data.height!==h){
      this.c=layer(w,h);this.data=this.c.createImageData(w,h)
      this.pixels=new Uint32Array(this.data.data.buffer);this.depth=new Float32Array(w*h)
      this.normals=new Uint32Array(w*h)
      this.front=new Float32Array(w*h)
      this.actors=layer(w*detail,h*detail)
      this.cast=this.actors.createImageData(w*detail,h*detail)
      this.ink=new Uint32Array(this.cast.data.buffer)
      this.order=new Float32Array(this.ink.length)
    }
    this.depth.fill(-1e6);this.pixels.fill(0);this.normals.fill(0)
    this.front.fill(-1e6)
    this.figures.length=this.sources.length=this.glints.length=this.shafts.length=0
    this.angles=[0]
  }
  illuminate(x:number,y:number,z:number,r:number,color:number,kind:Source['kind']='local',accept?:ReceiveLight){
    this.sources.push({x:x+this.ox,y:y+this.oy,z,r,rgb:color,kind,accept})
  }
  // The visible floor has already been painted under decals and shadows.
  // Seed both depth planes so a buried prop and a runner cross the same lip.
  ground(p:Picture,front:Float32Array){
    const w=this.data.width,h=this.data.height,x=p.left+this.ox,y=p.top+this.oy
    const start=Math.max(0,-x),end=Math.min(p.w,w-x)
    if(start>=end)return
    for(let j=Math.max(0,-y);j<Math.min(p.h,h-y);j++){
      const row=j*p.w,at=(j+y)*w+x+start
      this.depth.set(p.z.subarray(row+start,row+end),at)
      this.front.set(front.subarray(row+start,row+end),at)
    }
  }
  figure(id:string,p:Picture,x:number,y:number,z:number,rim:number,strength=0,color=0){
    this.figures.push({id,p,x,y,z,rim,strength,color})
  }
  // A painted receiver (e.g. a river below a ledge) may clip only the
  // submitted object. Its depth must not overwrite unrelated ground layers.
  put(p:Picture,x:number,y:number,z:number,opacity=1,wind=0,roofAt=Infinity,
      surfaceDepth?:(u:number,v:number)=>number){
    const w=this.data.width,h=this.data.height
    const x0=Math.round(x+p.left)+this.ox,y0=Math.round(y+p.top)+this.oy
    const end=Math.min(p.h,h-y0)
    const depth=this.depth,pixels=this.pixels
    const finish=p.finish==='metal'?1:p.finish==='foliage'?2:p.finish==='timber'?3:0
    const angle=p.turn||0
    let turn=this.angles.indexOf(angle)
    if(turn<0)turn=this.angles.push(angle)-1
    const tag=(turn<<9)|(finish<<7)
    for(let j=Math.max(0,-y0);j<end;j++){
      const offset=x0+Math.round(wind*(1-j/p.h)**2)
      const left=Math.max(0,-offset),right=Math.min(p.w,w-offset)
      const row=j*p.w,screen=(j+y0)*w+offset
      for(let i=left;i<right;i++){
        const n=row+i,col=p.pixels[n]
        if(!col)continue
        const dest=screen+i,d=z+p.z[n]
        if(depth[dest]>d)continue
        if(surfaceDepth&&d<surfaceDepth(offset+i+.5-this.ox,j+y0+.5-this.oy))continue
        if(this.front[dest]<d)this.front[dest]=d
        if(opacity<.98){
          const u=i+offset-this.ox,v=j+y0-this.oy
          // A common projected mask keeps stacked roofs and walls in
          // register. Their overlapping fragments cannot fill each other's holes.
          if(!retained(u,v,opacity))continue
        }
        depth[dest]=d
        const roof=d-(j+y0-this.oy)>=roofAt
        this.normals[dest]=tag|p.faces[n]|(roof?64:0)
        pixels[dest]=col
      }
    }
  }
  covered(x:number,y:number,z:number){
    const i=Math.round(x)+this.ox,j=Math.round(y)+this.oy
    return i>=0&&i<this.data.width&&j>=0&&j<this.data.height&&this.depth[i+j*this.data.width]>z+3
  }
  private light(){
    const basis=this.basis
    const normals=this.angles.map(angle=>{
      const c=Math.cos(angle),s=Math.sin(angle)
      return [basis.yz*c+basis.yx*s,basis.xz*c+basis.xx*s,basis.xx*c-basis.xz*s,basis.yx*c-basis.yz*s]
    })
    const w=this.data.width,h=this.data.height
    for(const {x,y,z,r,rgb,kind,accept} of this.sources){
      const r2=r*r,end=Math.min(w,Math.ceil(x+r)),last=Math.min(h,Math.ceil(y+r))
      for(let j=Math.max(0,Math.floor(y-r));j<last;j++)for(let i=Math.max(0,Math.floor(x-r));i<end;i++){
        const n=j*w+i,material=this.normals[n],face=material&63
        if(!face||face===32||((material&64)&&kind!=='sky'))continue
        const dx=x-i,dy=y-j,dz=z-this.depth[n],f=1-(dx*dx+dy*dy+dz*dz*.62)/r2
        if(f<=0||kind==='lamp'&&!inLampCone(dx,dy,dz))continue
        if(kind==='local'&&face===16&&dz<=dy)continue
        // Recover vertical and ground components of the light vector from
        // the projected depth and height. Retain a little diffuse bounce.
        const sign=face===1||face===4?-1:1
        const a=normals[material>>>9]
        const lambert=face===16?(dz-dy)*.67:sign*(face<4?
          (a[0]*dx-a[1]*(dz+dy)*.5):(a[2]*(dz+dy)*.5-a[3]*dx))/13
        const finish=(material>>>7)&3,key=Math.min(.85,Math.max(0,lambert/r*1.9))
        const response=finish===1?(key>.62?1.18:.09+key*.82):
          finish===2?.16+key*.52:finish===3?.09+key*.69:.13+key
        const gain=Math.round(6*f*f*response)/6
        if(!gain)continue
        if(accept){
          const hit=basis.unproject(i+.5-this.ox,j+.5-this.oy,this.depth[n])
          if(!accept(hit.x,hit.z,hit.y))continue
        }
        const col=this.pixels[n]
        this.pixels[n]=tint((col&255)+(rgb>>16)*gain,((col>>8)&255)+((rgb>>8)&255)*gain,((col>>16)&255)+(rgb&255)*gain)
      }
    }
  }
  // Small, discrete glints in the same depth buffer as the light source.
  // Never lay an additive screen-space disc across a roof or a foreground prop.
  glint(x:number,y:number,z:number,r:number,rgb:number){
    this.glints.push({x,y,z,r,rgb})
  }
  private scatter(x:number,y:number,z:number,r:number,rgb:number){
    const w=this.data.width,h=this.data.height
    r=Math.round(r)
    const u=Math.round(x)+this.ox,v=Math.round(y)+this.oy
    if(u>=0&&u<w&&v>=0&&v<h&&this.front[v*w+u]>z+3)return
    for(let j=Math.max(0,v-r);j<=Math.min(h-1,v+r);j++)for(let i=Math.max(0,u-r);i<=Math.min(w-1,u+r);i++){
      const n=j*w+i,d=(i-u)**2+1.32*(j-v)**2
      if(d>=r*r||this.front[n]>z+2||this.normals[n]&64)continue
      const f=d<r*r*.19?.26:d<r*r*.56?.128:.054,col=this.pixels[n]
      const red=rgb>>16,green=rgb>>8&255,blue=rgb&255
      if(!col)this.pixels[n]=(tint(red,green,blue)&0xffffff)|(Math.round(255*f)<<24)
      else if((col>>>24)===255)this.pixels[n]=tint((col&255)+red*f,(col>>8&255)+green*f,(col>>16&255)+blue*f)
    }
  }
  // Scatter in the air column below the lamp. Test the *uncut* geometry
  // per pixel so a roof, pole or shade stays opaque even through stipple.
  shaft(x:number,y:number,z:number,height:number,color:number){
    this.shafts.push({x,y,z,height,color})
  }
  private scatterShaft(x:number,y:number,z:number,height:number,color:number){
    const w=this.data.width,h=this.data.height
    const ox=x+this.ox,oy=y+this.oy
    const rgb=tint(color>>16,color>>8&255,color&255)&0xffffff
    for(let j=Math.max(0,Math.ceil(oy));j<Math.min(h,oy+height);j++){
      const drop=j-oy,r=2.6+drop*.52
      for(let i=Math.max(0,Math.ceil(ox-r));i<Math.min(w,ox+r);i++){
        const n=j*w+i
        if(this.front[n]>z-drop||this.pixels[n])continue
        const across=(i-ox)/r
        const alpha=drop<5?113:across<-.35&&across>-.65?65:across>.82?44:27
        this.pixels[n]=rgb|alpha<<24
      }
    }
  }
  // Depth-test limbs against one another at full resolution. Compare against
  // the *uncut* depth plane for the rim, including the holes in the screen.
  drawFigures(c:Ctx){
    const w=this.data.width,W=this.cast.width,H=this.cast.height
    let l=W,t=H,r=0,b=0
    for(const {p,x,y} of this.figures){
      const u=Math.round((x+this.ox)*detail)+p.left,v=Math.round((y+this.oy)*detail)+p.top
      l=Math.min(l,Math.max(0,u-2));r=Math.max(r,Math.min(W,u+p.w+2))
      t=Math.min(t,Math.max(0,v-2));b=Math.max(b,Math.min(H,v+p.h+2))
    }
    if(l>=r||t>=b)return
    const pixels=this.ink,depth=this.order
    for(let y=t;y<b;y++){
      pixels.fill(0,y*W+l,y*W+r)
      depth.fill(-1e6,y*W+l,y*W+r)
    }
    for(const {id,p,x,y,z,rim,strength,color} of this.figures){
      const u=Math.round((x+this.ox)*detail)+p.left,v=Math.round((y+this.oy)*detail)+p.top
      const x0=Math.max(0,-u),x1=Math.min(p.w,W-u),y0=Math.max(0,-v),y1=Math.min(p.h,H-v)
      // Sample the world depth grid on a fixed parity, even when the pose
      // gains a row or column. Separate on/off thresholds keep the solid
      // outline from flashing when a single point crosses a building edge.
      let hidden=0
      for(let j=y0+((v+y0)&1);j<y1&&hidden<8;j+=2)for(let i=x0+((u+x0)&1);i<x1;i+=2){
        const n=j*p.w+i
        if(!p.faces[n])continue
        const m=((v+j)>>1)*w+((u+i)>>1)
        if(this.front[m]>z+p.z[n]/detail+1)hidden++
      }
      if(hidden>=8)this.outlined.add(id)
      else if(hidden<=1)this.outlined.delete(id)
      const highlight=this.outlined.has(id)
      const key=Math.round(strength*4)/4
      for(let j=y0;j<y1;j++)for(let i=x0;i<x1;i++){
        const n=j*p.w+i,dest=(v+j)*W+u+i
        const col=p.pixels[n]
        if(!col)continue
        const d=z+p.z[n]/detail
        if(depth[dest]>d)continue
        const m=((v+j)>>1)*w+((u+i)>>1)
        // Solid dots remain in front of the body. Only the obstructed
        // section of the silhouette may cross the uncut depth plane.
        const edge=highlight&&!p.faces[n]&&this.front[m]>d+1
        if(!edge&&this.depth[m]>d+1)continue
        depth[dest]=d
        if(!p.faces[n]){
          pixels[dest]=edge?rim:col
          if(edge&&i+u>0&&i+u<W-1){
            for(const q of [dest-1,dest+1,dest-W,dest+W])
              if(!pixels[q]&&depth[q]<d)pixels[q]=rim
          }
          continue
        }
        if(p.faces[n]===32){pixels[dest]=col;continue}
        const top=p.faces[n]===16
        const bounce=key*(top?.81:.36)
        pixels[dest]=tint((col&255)*.94+(color>>16)*bounce,
          ((col>>8)&255)*.97+((color>>8)&255)*bounce+(top?5:0),
          ((col>>16)&255)+(color&255)*bounce+(top?8:2))
      }
    }
    this.actors.putImageData(this.cast,0,0,l,t,r-l,b-t)
    c.drawImage(this.actors.canvas,l,t,r-l,b-t,l/detail-this.ox,t/detail-this.oy,(r-l)/detail,(b-t)/detail)
  }
  flush(c:Ctx){
    this.light()
    for(const s of this.shafts)this.scatterShaft(s.x,s.y,s.z,s.height,s.color)
    for(const g of this.glints)this.scatter(g.x,g.y,g.z,g.r,g.rgb)
    this.c.putImageData(this.data,0,0)
    c.drawImage(this.c.canvas,-this.ox,-this.oy)
    return this.depth
  }
}
