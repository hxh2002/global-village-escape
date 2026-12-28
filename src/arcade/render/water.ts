import {detail,project,tint,type Picture} from '../../engine/render'
import {dice} from '../../engine/random'
import {WORLD} from '../../world/MapData'
import {Stack} from '../models'
import {basis,worldAxes,sx,sy} from './projection'
import {type Ctx,layer} from './pixel'
import {waterLevel} from '../surface'
import {actorTilt} from './portrait'

const drop=-12*waterLevel
const edge=WORLD.south
const pad=8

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
  for(let v=0;v<256;v++)for(let u=0;u<256;u++){
    map[u+256*v]=noise(u,v,32,8)*.42+noise(u,v,16,2)*.36+noise(u,v,8,1)*.22
  }
  return map
}
let waves:Int8Array
const index=(x:number,y:number)=>(x&255)+((y&255)<<8)

// A reflected voxel extends from -y-1 to -y. Rebuild its exposed faces
// once, so the underside of a pier, not its deck, faces the observer.
const mirrors=new WeakMap<Stack,{model:Stack;angle:number;views:Map<string,Picture>}>()
function underside(source:Stack,size:number,turn:number){
  let entry=mirrors.get(source)
  if(!entry){
    const model=new Stack()
    for(const p of source.cells)model.put(p.x,-1-p.y,p.z,p.col)
    entry={model:model.finish(),angle:NaN,views:new Map()}
    mirrors.set(source,entry)
  }
  if(entry.angle!==basis.angle){entry.views.clear();entry.angle=basis.angle}
  const key=size+':'+turn
  let pic=entry.views.get(key)
  if(!pic){
    pic=project(entry.model,worldAxes(size,turn),true)
    entry.views.set(key,pic)
  }
  return pic
}

const inks=[
  [tint(13,22,44),tint(17,28,52),tint(23,36,63),tint(29,43,70),tint(39,50,77)],
  [tint(15,24,49),tint(21,31,57),tint(28,39,68),tint(36,45,75),tint(46,53,84)]
]
const quayInks=[tint(8,14,31),tint(11,18,37),tint(14,22,43),tint(17,26,48),tint(21,31,52)]
type Source={x:number;y:number;color:number;radius:number;phase:number}
export class Canal{
  private ctx!:Ctx
  private image!:ImageData
  private pixels=new Uint32Array(1)
  private mirror=new Uint32Array(1)
  private depth=new Float32Array(1)
  private lights:Source[]=[]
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
    }
    this.ox=dx;this.oy=dy;this.time=t
    this.lights.length=0
    const stride=w+2*pad
    this.mirror.fill(0,this.first*stride,(this.end+2*pad)*stride)
    this.depth.fill(-1e6,this.first*stride,(this.end+2*pad)*stride)
  }

  // One world plane for every model. Keep X and Z unchanged on turns.
  stamp(model:Stack,x:number,z:number,size:number,turn=0,height=waterLevel,wind=0){
    if(!this.active)return
    const reflected=2*waterLevel-height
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
        this.mirror[at]=pic.faces[n]===16?tint((color&255)*.57,(color>>8&255)*.6,(color>>16&255)*.66):color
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
    const left=Math.round(sx(x,z)+this.ox+p.left/detail)+pad
    const top=Math.round(ground+this.oy+2*drop+rise)+pad
    const vertical=Math.sqrt(1-actorTilt*actorTilt)
    for(let j=0;j<p.h;j+=detail){
      const v=-(j+p.top)/detail,y=top+Math.round(v)
      if(y<this.first||y>=this.end+2*pad)continue
      for(let i=0;i<p.w;i+=detail){
        const u=left+i/detail,n=j*p.w+i,col=p.pixels[n]
        if(!col||u<0||u>=stride)continue
        const q=v*actorTilt+p.z[n]*vertical/detail
        const at=u+stride*y,depth=ground-2*drop-rise+2*q*actorTilt-v
        if(this.depth[at]<depth){this.mirror[at]=col;this.depth[at]=depth}
      }
    }
  }
  light(x:number,z:number,height:number,color:number,radius:number){
    if(!this.active)return
    const u=sx(x,z)+this.ox,v=sy(x,z,2*waterLevel-height)+this.oy
    if(u< -radius||u>this.image.width+radius||v<this.first-4*radius||v>this.end+radius)return
    this.lights.push({x:Math.round(u),y:Math.round(v),color,radius,phase:x+z})
  }

  draw(c:Ctx,wall?:Uint32Array){
    if(!this.active)return
    const {xx,xz,yx,yz}=basis,{width:w}=this.image,stride=w+2*pad
    const dst=this.pixels,mirror=this.mirror,t=this.time
    const drift=Math.floor(t*6),phase=t*6-drift
    const stepX=yz*.08,stepZ=-yx*.08
    const lip=drop*16*Math.max(0,-xx)/200
    for(let j=this.first;j<this.end;j++){
      const v=j+.5-this.oy-drop
      let x=(.5-this.ox)*stepX-xz*v*.08
      let z=(.5-this.ox)*stepZ+xx*v*.08-edge*16
      // Only wave crests break the image. Most rows sample the original
      // column, and never interpolate the reflected colour across texels.
      const row=j-this.oy,flow=Math.sin(row*1.62+t*2.4)*.56
      for(let i=0;i<w;i++,x+=stepX,z+=stepZ){
        const n=i+w*j
        if(z<lip){dst[n]=0;continue}
        const a=Math.floor(x),b=Math.floor(z),u=i-this.ox
        const long=waves[index(a+drift,b)]*(1-phase)+waves[index(a+drift+1,b)]*phase
        const fine=waves[index(u-drift,row*11)]*(1-phase)+waves[index(u-drift-1,row*11)]*phase
        const ripple=long*.5+fine+flow*32
        const shift=Math.abs(ripple)<58?0:Math.round(ripple/58)
        const at=(j+pad)*stride+i+pad+shift,col=mirror[at]
        // A few flat inks for cloud masses. Keep the darks unbroken
        // between highlights instead of adding noise to every channel.
        const cloud=waves[index(a>>2,(b>>2)-32+(a>>6))]
        const mass=cloud+long*.38+fine*.11
        const tone=mass<-32?0:mass<-7?1:mass<21?2:mass<46?3:4
        const open=z+long*.42+cloud*.23>60?1:0
        let color=inks[open][tone]
        // Intersect the reflected ray with z = south. Its distance to
        // the bank controls both the visible brick row and wall depth.
        const bank=xx>0?(z+stepZ*shift)/(xx*.08):Infinity
        if(bank<drop&&this.depth[at]<v-2*bank-drop){
          const wx=Math.floor((u+.5+shift-xz*edge)*16/xx)+640
          if(wall&&wx>=0&&wx<1280){
            const wy=Math.min(16,Math.floor((1-bank/drop)*17)),brick=wall[wy*1280+wx]
            color=tint((brick&255)*.54+4,(brick>>8&255)*.54+6,(brick>>16&255)*.54+12)
          }else color=quayInks[tone]
        }else if(col){
          const r=col&255,g=col>>8&255,blue=col>>16&255
          const k=r>228&&g>156||g>226?.88:.61
          color=tint(r*k+5,g*k+8,blue*k+17)
        }
        if(z<1.4&&long>0)color=tint(80,113,139)
        dst[n]=color
      }
    }
    for(const l of this.lights)this.glitter(l)
    this.facets(t)
    this.ctx.putImageData(this.image,0,0,0,this.first,w,this.end-this.first)
    c.drawImage(this.ctx.canvas,0,this.first,w,this.end-this.first,-this.ox,this.first-this.oy,w,this.end-this.first)
  }

  // Sparse broken facets on the view-facing slopes. The points move
  // with the projected scene, rather than hopping as the camera scrolls.
  private facets(t:number){
    const w=this.image.width,dst=this.pixels
    for(let j=this.first;j<this.end;j++){
      const row=j-this.oy
      for(let k=Math.floor(-this.ox/34);k*34<w-this.ox;k++){
        const seed=waves[index(k*61,row*27)]
        const q=Math.sin(seed*1.21+row*2.19+k+t*(1.7+(seed&7)*.14))
        if(q<.84)continue
        const start=this.ox+k*34+(seed&31)+Math.round(q*5)
        const len=1+Math.floor((q-.84)*(16+(seed&31)))
        const gain=q>.983?116:q>.94?65:32
        for(let a=0;a<len;a++){
          const x=start+a,n=j*w+x
          if(x<0||x>=w||a===2&&(seed&2)||!dst[n])continue
          const col=dst[n]
          dst[n]=tint((col&255)+gain,(col>>8&255)+gain,(col>>16&255)+gain)
        }
      }
    }
  }

  // The source itself is in the reflection. A short glimmer catches
  // only a handful of wavelets around it, leaving the silhouette intact.
  private glitter({x,y,color,radius,phase}:Source){
    const w=this.image.width,dst=this.pixels,t=this.time
    // No ghost glint on a wall or hull that occludes the lamp.
    let visible=false
    for(let j=Math.max(this.first,y-3);j<Math.min(this.end,y+4)&&!visible;j++){
      for(let i=Math.max(0,x-4);i<Math.min(w,x+5);i++){
        const col=dst[j*w+i]
        if((col&255)>180||(col>>8&255)>180){visible=true;break}
      }
    }
    if(!visible)return
    const r=Math.ceil(radius*.66)
    for(let j=Math.max(this.first-y,-r);j<Math.min(this.end-y,2*r);j++){
      const wave=Math.sin(phase+j*1.71+t*2.8)+.58*Math.sin(j*4.72-t*3.7)
      const mid=x+Math.round(wave*1.5)
      for(let i=Math.max(0,mid-r);i<Math.min(w,mid+r);i++){
        const n=(y+j)*w+i,col=dst[n]
        if(!col)continue
        const d=Math.abs(i-mid),fall=Math.max(0,1-(d*d+j*j)/(r*r))
        const k=fall*.145+(wave>.56&&d<r*.48?.25*(1-Math.abs(j)/(2*r)):0)
        if(k>0)dst[n]=tint((col&255)+k*(color>>16),(col>>8&255)+k*(color>>8&255),(col>>16&255)+k*(color&255))
      }
    }
  }
}

// Orthographic side stage. Its near edge is 5 pixels in front of the
// track, the distant rail is 15 pixels behind that edge. At a setback s
// a point moves up s pixels in BOTH views. Flipping a single screenshot
// would instead move it down s and show the entire top of the deck.
export class ViaductWater{
  private surface:Ctx
  private line:number
  private span:number
  private lip:number
  constructor(private w:number,private h:number,private floor:number){
    this.lip=floor+5
    this.line=floor+18
    this.span=Math.max(1,Math.min(this.line,h-this.line))
    this.surface=layer(w*detail,this.span*detail)
  }
  // Capture the distant scenery before shadows, effects and actors. The
  // returned context uses the same track coordinates as the main scene.
  begin(c:Ctx,shakeX=0,shakeY=0){
    const {surface:g,span,line,lip,floor,w}=this
    g.setTransform(1,0,0,1,0,0)
    g.fillStyle='#101d4a';g.fillRect(0,0,w*detail,span*detail)
    const far=lip-(floor-10)
    g.drawImage(c.canvas,shakeX*detail,(line-span-2*far+shakeY)*detail,
      w*detail,span*detail,0,0,w*detail,span*detail)
    g.setTransform(detail,0,0,detail,0,(span-line+2*(lip-floor))*detail)
    return g
  }
  draw(c:Ctx,t:number,scroll:number,animated:boolean,shakeX=0,shakeY=0){
    const {w,h,line,span,surface,lip}=this
    const height=h-line
    if(height<=0)return
    if(!animated)t=0
    const W=w*detail,H=span*detail,wall=(line-lip)*detail
    // The vertical fascia occludes the actors' feet and meets its own
    // reflection. Neither pavement nor cast shadows face the mirror.
    surface.setTransform(1,0,0,1,0,0)
    surface.drawImage(c.canvas,shakeX*detail,(lip+shakeY)*detail,W,wall,0,H-wall,W,wall)
    c.save()
    c.translate(0,line);c.scale(1/detail,-1/detail)
    c.fillStyle='#0a1329';c.fillRect(0,-height*detail,W,height*detail)
    c.imageSmoothingEnabled=false
    for(let j=0;j<H;){
      const wave=Math.sin(t*2+j*.33)+Math.sin(t*2.8-j*1.42)*.63
      const rows=Math.min(H-j,Math.abs(wave)>1.22?1:4)
      const shift=j<3||Math.abs(wave)<1.22?0:Math.round(wave)
      c.globalAlpha=.67-.25*j/H
      c.drawImage(surface.canvas,0,H-j-rows,W,rows,shift,-j-rows,W,rows)
      j+=rows
    }
    for(let i=0;i<W*H/210;i++){
      const x=Math.round(((i*113.41-scroll*.41)%(W+20)+W+20)%(W+20))-10
      const j=Math.floor(i*73.45%H),q=Math.sin(i*2.23+t*(1.5+i%4*.5))
      if(q<-.52||j+2>=H)continue
      const len=3+i%16
      if(q<.36){
        const u=Math.round(Math.sin(i+t)*4)
        c.globalAlpha=.66
        c.drawImage(surface.canvas,x+u,H-j-2,len,2,x,-j-2,len,2)
      }else{
        c.fillStyle=i%6?'#cad9f5':'#fff0d3'
        c.globalAlpha=(q-.36)*.69
        c.fillRect(x,-j-1,Math.ceil(len*q*.51),1)
        if(i%3===1)c.fillRect(x-4,-j-1,2,1)
      }
    }
    c.restore()
  }
}
