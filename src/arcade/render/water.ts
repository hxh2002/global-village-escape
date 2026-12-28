import {drift} from './climate'
import {detail,project,tint,type Picture} from '../../engine/render'
import {dice} from '../../engine/random'
import {WORLD} from '../../world/MapData'
import type {Stack} from '../models'
import {basis,worldAxes,sx,sy} from './projection'
import {type Ctx,layer} from './pixel'
import {waterLevel} from '../surface'
import {actorTilt} from './portrait'

const drop=-12*waterLevel
const edge=WORLD.south
const pad=3

// Periodic value noise. Long swells, broken crests and a slow
// cloud layer share one small, seamless lattice. No random draws per frame.
function makeWaves(){
  const random=dice(3701),grid=new Int8Array(65536),map=new Int8Array(65536)
  for(let i=0;i<grid.length;i++)grid[i]=random(255)-127
  const noise=(x:number,y:number,w:number,h:number)=>{
    const i=x/w|0,j=y/h|0,u=x/w-i,v=y/h-j
    const a=i+256*j,b=(i+1)%(256/w),c=256*((j+1)%(256/h))
    return (grid[a]*(1-u)+grid[b+256*j]*u)*(1-v)+(grid[i+c]*(1-u)+grid[b+c]*u)*v
  }
  clouds=new Int8Array(65536)
  for(let v=0;v<256;v++)for(let u=0;u<256;u++){
    map[u+256*v]=noise(u,v,32,8)*.42+noise(u,v,16,2)*.36+noise(u,v,8,1)*.22
    // Stationary sky at half map density, also periodic across X/Z zero.
    const x=(u+64)&255,z=(v+192)&255
    clouds[u+256*v]=noise(x,z,64,16)*.42+noise(x,z,32,4)*.36+noise(x,z,16,2)*.22
  }
  return map
}
let waves:Int8Array,clouds:Int8Array
const index=(x:number,y:number)=>(x&255)+((y&255)<<8)

const mirrors=new WeakMap<Stack,{angle:number;views:Map<string,Picture>}>()
function underside(source:Stack,size:number,turn:number){
  let entry=mirrors.get(source)
  if(!entry){
    entry={angle:NaN,views:new Map()}
    mirrors.set(source,entry)
  }
  if(entry.angle!==basis.angle){entry.views.clear();entry.angle=basis.angle}
  const key=size+':'+turn
  let pic=entry.views.get(key)
  if(!pic){
    pic=project(source,{...worldAxes(size,turn),mirrorY:true},true)
    entry.views.set(key,pic)
  }
  return pic
}

// Depth of the first opaque receiver along the camera ray. Land, masonry
// and water are distinct even at a grazing angle. Use the same two lips
// for clipping floating models, the mirror and the rain/wake pass.
export const bankLimit=()=>edge+drop*Math.max(0,-basis.xx)/200
export function bankDepth(u:number,v:number){
  const {xx,yx}=basis
  const above=xx*v-yx*u-200*edge
  if(above<=0)return v
  if(above>=xx*drop)return v-2*drop
  return v-2*above/xx
}

const inks=[
  [tint(9,20,41),tint(13,26,48),tint(17,34,57),tint(22,44,66),tint(34,57,77)],
  [tint(13,24,49),tint(18,32,60),tint(24,40,72),tint(33,49,83),tint(44,62,96)]
]
const quayInks=[tint(8,14,31),tint(11,18,37),tint(14,22,43),tint(17,26,48),tint(21,31,52)]
// The scratch mirror has no translucent pixels. Reserve one alpha value
// for actual luminous faces. A bright plank or a foam crest cannot emit.
const emitted=254,portrait=253
export class Canal{
  private ctx!:Ctx
  private image!:ImageData
  private pixels=new Uint32Array(1)
  private mirror=new Uint32Array(1)
  private depth=new Float32Array(1)
  private travel=new Uint8Array(1)
  private crests=new Uint8Array(1)
  private bulbs:number[]=[]
  private ox=0
  private oy=0
  private first=0
  private end=0
  private time=0
  active=false

  constructor(private create=layer){}

  begin(w:number,h:number,dx:number,dy:number,t:number){
    const {xx,yx}=basis
    // The bank hides water up to its lower lip, or its upper lip when
    // seen from the other side. Skip the whole pass for inland views.
    const cut=200*edge+Math.min(yx*(-dx),yx*(w-dx))+Math.max(0,xx*drop)
    this.first=xx>0?Math.max(0,Math.floor(dy+cut/xx)):0
    this.end=xx<0?Math.min(h,Math.ceil(dy+cut/xx)):h
    this.active=this.first<this.end&&(xx!==0||cut<=0)
    if(!this.active)return
    if(!waves)waves=makeWaves()
    if(!this.image||w!==this.image.width||h!==this.image.height){
      this.ctx=this.create(w,h)
      this.image=this.ctx.createImageData(w,h)
      this.pixels=new Uint32Array(this.image.data.buffer)
      this.mirror=new Uint32Array((w+2*pad)*(h+2*pad))
      this.depth=new Float32Array(this.mirror.length)
      this.travel=new Uint8Array(w*h)
      this.crests=new Uint8Array(w*h)
    }
    this.ox=dx;this.oy=dy;this.time=t
    const stride=w+2*pad
    this.mirror.fill(0,this.first*stride,(this.end+2*pad)*stride)
    this.depth.fill(-1e6,this.first*stride,(this.end+2*pad)*stride)
  }

  // One world plane for every model. Keep X and Z unchanged on turns.
  stamp(model:Stack,x:number,z:number,size:number,turn=0,height=waterLevel,wind=0){
    if(!this.active)return
    const reflected=2*waterLevel-height
    const [x0,y0,z0,x1,y1,z1]=model.limits()
    const extent=size*Math.hypot(Math.max(-x0,x1),Math.max(-z0,z1))
    const v=sy(x,z,reflected)+this.oy
    if(v+12*size*y1+13*extent+pad<this.first||v+12*size*y0-13*extent-pad>=this.end)return
    const pic=underside(model,size,turn)
    this.put(pic,sx(x,z),sy(x,z,reflected),basis.depth(x,z,reflected),wind)
  }
  private put(pic:Picture,u:number,v:number,d:number,wind:number){
    const stride=this.image.width+2*pad
    const left=Math.round(u)+this.ox+pic.left+pad,top=Math.round(v)+this.oy+pic.top+pad
    const end=Math.min(pic.h,this.end+2*pad-top)
    for(let j=Math.max(0,this.first-top);j<end;j++){
      const x=left+Math.round(wind*(j/pic.h)**2)
      const offset=x+(top+j)*stride,right=Math.min(pic.w,stride-x)
      for(let i=Math.max(0,-x);i<right;i++){
        const n=i+j*pic.w,color=pic.pixels[n],at=offset+i
        if(!color)continue
        // Reflected fragments above the water belong to submerged parts
        // of the model. The surface itself has depth screenY - 2*drop.
        const depth=d+pic.z[n]
        if(depth>v+pic.top+j+1-2*drop||depth<this.depth[at])continue
        // A reflected upward-facing voxel face is an unlit soffit.
        this.mirror[at]=pic.faces[n]===32?(color&0xffffff)|(emitted<<24):
          pic.faces[n]===16?tint((color&255)*.57,(color>>8&255)*.6,(color>>16&255)*.66):color
        this.depth[at]=depth
      }
    }
  }
  // The underside pose uses a negative pitch and the same foot pivot.
  // Resolve its orthogonal portrait depth into the world's depth basis:
  // d = 2 * projected horizontal distance - screenY.
  figure(p:Picture,x:number,z:number,rise:number){
    if(!this.active||basis.xx<=0)return
    const stride=this.image.width+2*pad,ground=sy(x,z)
    const left=Math.round(sx(x,z))+this.ox+pad
    const top=Math.round(ground+2*drop+rise)+this.oy+pad
    const vertical=Math.sqrt(1-actorTilt*actorTilt)
    // Fix sample parity to the foot pivot. A one-texel change in the
    // animated bounds must not make the whole reflection jump by a column.
    for(let j=(-p.top%detail+detail)%detail;j<p.h;j+=detail){
      const v=-(j+p.top)/detail,y=top+v
      if(y<this.first||y>=this.end+2*pad)continue
      for(let i=(-p.left%detail+detail)%detail;i<p.w;i+=detail){
        const u=left+(i+p.left)/detail,n=j*p.w+i,col=p.pixels[n]
        if(!col||u<0||u>=stride)continue
        const q=v*actorTilt+p.z[n]*vertical/detail
        const at=u+stride*y,depth=ground-2*drop-rise+2*q*actorTilt-v
        if(this.depth[at]<depth){
          this.mirror[at]=(col&0xffffff)|(portrait<<24)
          this.depth[at]=depth
        }
      }
    }
  }

  draw(c:Ctx,wall?:Uint32Array){
    if(!this.active)return
    const {xx,xz,yx,yz}=basis,{width:w}=this.image,stride=w+2*pad
    const dst=this.pixels,mirror=this.mirror,t=this.time
    const stepX=yz*.08,stepZ=-yx*.08,lip=(bankLimit()-edge)*16
    // Each wave field drifts on one axis. Interpolate its two phases
    // instead of fetching four neighbours per field per screen pixel.
    const wind=drift(t),along=wind*4.5,cross=t*2.2+wind*.32
    const dx0=Math.floor(along),dz0=Math.floor(cross),tx=along-dx0,tz=cross-dz0
    this.bulbs.length=0
    for(let j=this.first;j<this.end;j++){
      const v=j+.5-this.oy-drop
      let x=(.5-this.ox)*stepX-xz*v*.08
      let z=(.5-this.ox)*stepZ+xx*v*.08-edge*16
      for(let i=0;i<w;i++,x+=stepX,z+=stepZ){
        const n=i+w*j
        if(z<lip){dst[n]=0;continue}
        // Both trains of waves travel in world X/Z. Their broken edges
        // follow the quay through a turn. No noise indexed by screen row.
        const a=Math.floor(x),b=Math.floor(z)
        const waveX=Math.floor(x*.59)+dx0,waveZ=Math.floor(z*.68)
        const q=Math.floor(z*1.52)-dz0
        const swell=waves[index(waveX,waveZ)]*(1-tx)+waves[index(waveX+1,waveZ)]*tx
        const chop=waves[index(a+91,q)]*(1-tz)+waves[index(a+91,q-1)]*tz
        const sky=clouds[index(a>>1,b>>1)]
        const crest=chop+swell*.48
        const mass=sky+swell*.51+chop*.18
        const tone=mass<-35?0:mass<-9?1:mass<17?2:mass<43?3:4
        const open=z+swell*.38+sky*.21>62?1:0
        let color=inks[open][tone]
        // Suppress displacement at contact. Slopes bend the sampled ray,
        // never the boundary of the water or the position of a real object.
        const center=(j+pad)*stride+i+pad
        const anchored=z-lip<2.5||v-drop-this.depth[center]<10
        const slope=chop*.94-swell*.27
        const dx=anchored?0:slope>51?1:slope< -51?-1:0
        const dy=anchored?0:crest>74?1:crest< -74?-1:0
        const at=center+dx+dy*stride,col=mirror[at]
        const distance=(v+dy-drop-this.depth[at])*.5
        const bank=xx>0?(z+stepZ*dx+xx*.08*dy)/(xx*.08):Infinity
        let path=127,hot=false
        // Intersect the *same* ray used for the voxel with the wall.
        // Below its foot and above its cap are not wall texels.
        const wallHit=bank>=0&&bank<drop&&distance>bank
        if(wallHit){
          const wx=Math.floor((i+.5-this.ox+dx-xz*edge)*16/xx)+640
          if(wall&&wx>=0&&wx<1280){
            const wy=Math.floor((1-bank/drop)*16.999),brick=wall[wy*1280+wx]
            color=tint((brick&255)*.44+4,(brick>>8&255)*.47+7,(brick>>16&255)*.5+11)
          }else color=quayInks[tone]
          path=bank
        }else if(col){
          const r=col&255,g=col>>8&255,b=col>>16&255
          hot=(col>>>24)===emitted
          path=Math.min(126,Math.max(0,distance))
          const deep=(col>>>24)===portrait?.68:path>32?.51:path>16?.58:.65
          const k=(hot?.88:deep)*(crest>55?.78:crest< -52?.9:1)
          color=tint(r*k+(color&255)*.28,g*k+(color>>8&255)*.37,b*k+(color>>16&255)*.47)
        }
        this.crests[n]=crest>0?crest:0
        this.travel[n]=path+(hot?128:0)
        if(hot)this.bulbs.push(n)
        else if(crest>46){
          const light=(crest>77?86:crest>60?46:20)*(col&&!wallHit?.48:1)
          color=tint((color&255)+light*.68,(color>>8&255)+light,(color>>16&255)+light*1.13)
        }
        if(z<1.2&&swell>3)color=tint(62,103,127)
        dst[n]=color
      }
    }
    this.glitter()
    this.ctx.putImageData(this.image,0,0,0,this.first,w,this.end-this.first)
    c.drawImage(this.ctx.canvas,0,this.first,w,this.end-this.first,-this.ox,this.first-this.oy,w,this.end-this.first)
  }

  // Spread only surviving emitter samples. One broken column per lamp
  // edge. Stop each column at the first nearer hull, wall or silhouette.
  private glitter(){
    const w=this.image.width,dst=this.pixels,d=this.travel
    for(const n of this.bulbs){
      const source=dst[n],start=d[n]&127
      for(const direction of [-1,1]){
        const step=direction*w
        for(let j=1;j<=13;j++){
          const m=n+step*j
          if(m<this.first*w||m>=this.end*w||!dst[m]||d[m]>=128||d[m]+2<start+j*direction*.5)break
          const crest=this.crests[m]
          if(j>3&&crest<14||j>8&&crest<32)continue
          const k=crest>34?.53:crest>14?.32:.14
          const col=dst[m]
          dst[m]=tint((col&255)+(source&255)*k,(col>>8&255)+(source>>8&255)*k,
            (col>>16&255)+(source>>16&255)*k)
        }
      }
    }
  }
}
