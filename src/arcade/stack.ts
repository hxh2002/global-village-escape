import {type Ctx,viewport,layer,detail} from './pixel'
import {basis} from './projection'

// A sprite stack is a sparse set of horizontal images. Each occupied texel
// records its material and which of its six neighbours cover its edges.
export const glow=0x1000000
export const rgb=(css:string)=>parseInt(css.slice(1,7),16)
type Cell={x:number;y:number;z:number;col:number;mask:number;noise:number}
const index=(x:number,y:number,z:number)=>x+512*y+262144*z
export class Stack{
  private grid=new Map<number,Cell>()
  cells:Cell[]=[]
  protected bounds=[Infinity,Infinity,Infinity,-Infinity,-Infinity,-Infinity]
  put(x:number,y:number,z:number,col:number){
    x=Math.round(x);y=Math.round(y);z=Math.round(z)
    const n=Math.imul(x*373+y*109+z*2311,14971361)
    this.grid.set(index(x,y,z),{x,y,z,col,mask:0,noise:((n>>>24)-128)/2150})
    return this
  }
  box(x:number,y:number,z:number,w:number,h:number,d:number,col:number){
    for(let j=0;j<h;j++)for(let k=0;k<d;k++)for(let i=0;i<w;i++)
      this.put(x+i,y+j,z+k,col)
    return this
  }
  ball(x:number,y:number,z:number,w:number,h:number,d:number,col:number){
    for(let j=-h;j<=h;j++)for(let k=-d;k<=d;k++)for(let i=-w;i<=w;i++)
      if((i/w)**2+(j/h)**2+(k/d)**2<=1.05)this.put(x+i,y+j,z+k,col)
    return this
  }
  finish(){
    const b=this.bounds,g=this.grid
    g.forEach((p,n)=>{
      const m=+g.has(n-1)+2*+g.has(n+1)+4*+g.has(n-262144)+8*+g.has(n+262144)+16*+g.has(n+512)
      if(m===31&&g.has(n-512))return
      p.mask=m
      this.cells.push(p)
      b[0]=Math.min(b[0],p.x);b[1]=Math.min(b[1],p.y);b[2]=Math.min(b[2],p.z)
      b[3]=Math.max(b[3],p.x+1);b[4]=Math.max(b[4],p.y+1);b[5]=Math.max(b[5],p.z+1)
    })
    this.cells.sort((a,b)=>a.y-b.y)
    g.clear()
    return this
  }
  // The compact leg proportions change the lowest supporting voxel per pose.
  ground(){
    const dy=-this.bounds[1]
    if(dy){
      for(const p of this.cells)p.y+=dy
      this.bounds[1]=0;this.bounds[4]+=dy
    }
    return dy
  }
  limits(){return this.bounds}
}
type Rows={origin:number[];palette:number[];rows:string}
export function unfold(b:Rows){
  const s=new Stack(),data=atob(b.rows),[x,y,z]=b.origin
  for(let i=0;i<data.length;i+=5){
    const yy=y+data.charCodeAt(i),zz=z+data.charCodeAt(i+1),xx=x+data.charCodeAt(i+2)
    const end=xx+data.charCodeAt(i+3),col=b.palette[data.charCodeAt(i+4)]
    for(let a=xx;a<end;a++)s.put(a,yy,zz,col)
  }
  return s.finish()
}

type Axes={a:number;b:number;d:number;e:number;h:number}
export function worldAxes(step:number,rot=0):Axes{
  const c=Math.cos(rot)*step,s=Math.sin(rot)*step
  return {a:basis.xx*c-basis.xz*s,b:basis.xx*s+basis.xz*c,
    d:basis.yx*c-basis.yz*s,e:basis.yx*s+basis.yz*c,h:step*12}
}
export function objectAxes(angle:number,size:number,tilt=.35):Axes{
  const a=Math.cos(angle)*size,b=Math.sin(angle)*size
  return {a,b,d:-b*tilt,e:a*tilt,h:size*Math.sqrt(1-tilt*tilt)}
}

type Stamp={x:number;y:number;z:number;slot:number;bit:number}
type Kernel={samples:Stamp[][];visible:number}
// Rasterize one slice texel and its exposed vertical edges once per basis.
// A four-by-four subpixel table keeps adjacent slices watertight on turns.
function kernel({a,b,d,e,h}:Axes,fine:boolean):Kernel{
  const samples:Stamp[][]=[]
  const side=d>0?2:1,front=e>0?8:4
  const visible=side+front+16
  for(let j=0;j<4;j++)for(let i=0;i<4;i++){
    const stamps:Stamp[]=[]
    const face=(x:number,y:number,z:number,ux:number,uy:number,uz:number,vx:number,vy:number,vz:number,bit:number,sideIndex:number)=>{
      const det=ux*vy-uy*vx
      if(Math.abs(det)<.000001)return
      const lip=bit===16?.13:.17
      x+=i*.25;y+=j*.25
      const l=Math.floor(x+Math.min(ux,0)+Math.min(vx,0)),r=Math.ceil(x+Math.max(ux,0)+Math.max(vx,0))
      const t=Math.floor(y+Math.min(uy,0)+Math.min(vy,0)),end=Math.ceil(y+Math.max(uy,0)+Math.max(vy,0))
      for(let q=t;q<end;q++)for(let p=l;p<r;p++){
        const u=((p+.5-x)*vy-(q+.5-y)*vx)/det,v=((q+.5-y)*ux-(p+.5-x)*uy)/det
        const pad=fine?.17:.046
        if(u< -pad||v< -pad||u>1+pad||v>1+pad)continue
        const rim=fine?0:bit===16?(u<lip||v<lip?1:u>.86||v>.86?-1:0):v>.81?1:v<.18||u>.9?-1:0
        stamps.push({x:p,y:q,z:z+uz*u+vz*v,bit,slot:fine?sideIndex:sideIndex*3+1+rim})
      }
    }
    const x=d>0?1:0,z=e>0?1:0
    face(x*a,x*d,x*d,b,e,e,0,-h,h,side,0)
    face(z*b,z*e,z*e,a,d,d,0,-h,h,front,1)
    face(0,-h,h,a,d,d,b,e,e,16,2)
    // Partition once for all possible exposed faces at this angle. Shell
    // interiors and the hidden two sides of a wall cost no pixel visits.
    for(let mask=0;mask<32;mask++)if((mask&visible)===mask)
      samples[mask*16+i+4*j]=stamps.filter(s=>(s.bit&mask)===0)
  }
  return {samples,visible}
}
const kernels=new Map<string,Kernel>()
const clamp=(x:number)=>Math.max(0,Math.min(255,x))|0
const tint=(r:number,g:number,b:number)=>clamp(r)|(clamp(g)<<8)|(clamp(b)<<16)|0xff000000
// A camera turn changes which sides are visible, but the palette for a
// given cell and bevel is invariant. Cache once for all intermediate views.
const paintCache=[new WeakMap<Stack,Uint32Array>(),new WeakMap<Stack,Uint32Array>()]
function shades(stack:Stack,fine:boolean){
  const cache=paintCache[+fine],saved=cache.get(stack)
  if(saved)return saved
  const stride=fine?3:9
  const colors=new Uint32Array(stack.cells.length*stride)
  const gains=fine?[.91,1,1.14]:[.68,.81,1.08]
  let n=0
  for(const p of stack.cells){
    const col=p.col,r=col>>16&255,g=col>>8&255,b=col&255
    for(let i=0;i<stride;i++){
      const rim=fine?0:i%3-1,covered=(p.mask&16)!==0
      const light=gains[fine?i:Math.floor(i/3)]
      const value=col&glow?1:light+(fine?p.noise*.44:p.noise+rim*.12)-(covered&&!fine?.065:0)
      const edge=rim>0&&!covered?1:0
      colors[n++]=tint(r*value+edge*7,g*value+edge*17,b*value+edge*22)
    }
  }
  cache.set(stack,colors)
  return colors
}
export type Picture={w:number;h:number;left:number;top:number;pixels:Uint32Array;z:Float32Array;
  faces:Uint8Array;image?:HTMLCanvasElement}
export type Clip={x0:number;y0:number;x1:number;y1:number}
const empty:Picture={w:0,h:0,top:0,left:0,pixels:new Uint32Array(0),z:new Float32Array(0),faces:new Uint8Array(0)}
export function project(stack:Stack,ax:Axes,fine=false,clip?:Clip):Picture{
  const {a,b,d,e,h}=ax
  const key=[a,b,d,e,h,+fine].map(n=>Math.round(n*10000)).join()
  let k=kernels.get(key)
  if(!k){
    if(kernels.size>96)kernels.clear()
    kernels.set(key,k=kernel(ax,fine))
  }
  const [x0,y0,z0,x1,y1,z1]=stack.limits()
  const left=Math.max(clip?.x0??-Infinity,Math.floor(Math.min(x0*a,x1*a)+Math.min(z0*b,z1*b))-2)
  const top=Math.max(clip?.y0??-Infinity,Math.floor(Math.min(x0*d,x1*d)+Math.min(z0*e,z1*e)-y1*h)-2)
  const width=Math.min(clip?.x1??Infinity,Math.ceil(Math.max(x0*a,x1*a)+Math.max(z0*b,z1*b))+3)-left
  const height=Math.min(clip?.y1??Infinity,Math.ceil(Math.max(x0*d,x1*d)+Math.max(z0*e,z1*e)-y0*h)+3)-top
  if(width<=0||height<=0)return empty
  const count=width*height
  const pixels=new Uint32Array(count),depth=new Float32Array(count).fill(-1e6),faces=new Uint8Array(count)
  const colors=shades(stack,fine),stride=fine?3:9
  for(let idx=0;idx<stack.cells.length;idx++){
    const p=stack.cells[idx]
    if((k.visible&p.mask)===k.visible)continue
    const q=p.x*d+p.z*e,up=p.y*h
    const x=Math.round((p.x*a+p.z*b)*4),y=Math.round((q-up)*4)
    if(clip&&(x<4*(clip.x0+11)||x>=4*(clip.x1-11)||y<4*(clip.y0+11)||y>=4*(clip.y1-11)))continue
    const list=k.samples[(k.visible&p.mask)*16+(x&3)+4*(y&3)]
    const offset=(x>>2)-left+((y>>2)-top)*width
    const hot=p.col&glow,swatch=idx*stride
    for(let i=0;i<list.length;i++){
      const s=list[i]
      const n=offset+s.x+s.y*width,z=q+up+s.z
      if(depth[n]>z)continue
      depth[n]=z
      pixels[n]=colors[swatch+s.slot]
      faces[n]=hot?32:s.bit
    }
  }
  const border=tint(7,13,35)
  // A narrow moon-facing edge, broken at changes in relief. It belongs
  // to the surface stamp, so motion cannot make the edge crawl.
  if(!fine)for(let n=width;n<count-width;n++){
    if(faces[n]!==16)continue
    const rim=!faces[n-width]||depth[n]-depth[n-width]>4
    if(!rim&&faces[n-1])continue
    const col=pixels[n],k=rim?1:.5
    pixels[n]=tint((col&255)+26*k,(col>>8&255)+58*k,(col>>16&255)+70*k)
  }
  for(let n=width;n<count-width;n++)if(!pixels[n]){
    const m=faces[n-1]?n-1:faces[n+1]?n+1:faces[n-width]?n-width:faces[n+width]?n+width:0
    if(m){pixels[n]=border;depth[n]=depth[m]-.35}
  }
  return {w:width,h:height,left,top,pixels,z:depth,faces}
}
export function texture(p:Picture){
  if(!p.image){
    const c=layer(p.w,p.h),data=c.createImageData(p.w,p.h)
    new Uint32Array(data.data.buffer).set(p.pixels)
    c.putImageData(data,0,0);p.image=c.canvas
  }
  return p.image
}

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
type Source={x:number;y:number;z:number;r:number;rgb:number;kind:'local'|'lamp'|'sky'}
type Figure={id:string;p:Picture;x:number;y:number;z:number;rim:number;amber:number}
export class Stage{
  private c=layer(1,1)
  private data=this.c.createImageData(1,1)
  private pixels=new Uint32Array(this.data.data.buffer)
  private depth=new Float32Array(1)
  private normals=new Uint8Array(1)
  private figures:Figure[]=[]
  private outlined=new Set<string>()
  private front=new Float32Array(1)
  private actors=layer(1,1)
  private cast=this.actors.createImageData(1,1)
  private ink=new Uint32Array(this.cast.data.buffer)
  private order=new Float32Array(1)
  private sources:Source[]=[]
  private ox=0
  private oy=0
  private lightX=0
  private lightY=0
  private lightZ=0
  private red=false
  begin(c:Ctx,x:number,y:number,lx:number,ly:number,lz:number,red:boolean){
    const {width:w,height:h}=viewport(c)
    this.ox=x;this.oy=y;this.lightX=lx+x;this.lightY=ly+y;this.lightZ=lz;this.red=red
    if(this.data.width!==w||this.data.height!==h){
      this.c=layer(w,h);this.data=this.c.createImageData(w,h)
      this.pixels=new Uint32Array(this.data.data.buffer);this.depth=new Float32Array(w*h)
      this.normals=new Uint8Array(w*h)
      this.front=new Float32Array(w*h)
      this.actors=layer(w*detail,h*detail)
      this.cast=this.actors.createImageData(w*detail,h*detail)
      this.ink=new Uint32Array(this.cast.data.buffer)
      this.order=new Float32Array(this.ink.length)
    }
    this.depth.fill(-1e6);this.pixels.fill(0);this.normals.fill(0)
    this.front.fill(-1e6)
    this.figures.length=this.sources.length=0
  }
  illuminate(x:number,y:number,z:number,r:number,color:number,kind:Source['kind']='local'){
    this.sources.push({x:x+this.ox,y:y+this.oy,z,r,rgb:color,kind})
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
  figure(id:string,p:Picture,x:number,y:number,z:number,rim:number,amber:number){
    this.figures.push({id,p,x,y,z,rim,amber})
  }
  put(p:Picture,x:number,y:number,z:number,opacity=1,wind=0,roofAt=Infinity){
    const w=this.data.width,h=this.data.height
    const x0=Math.round(x+p.left)+this.ox,y0=Math.round(y+p.top)+this.oy
    const end=Math.min(p.h,h-y0)
    const depth=this.depth,pixels=this.pixels
    for(let j=Math.max(0,-y0);j<end;j++){
      const offset=x0+Math.round(wind*(1-j/p.h)**2)
      const left=Math.max(0,-offset),right=Math.min(p.w,w-offset)
      const row=j*p.w,screen=(j+y0)*w+offset,dy=j+y0-this.lightY
      for(let i=left;i<right;i++){
        const n=row+i,col=p.pixels[n]
        if(!col)continue
        const dest=screen+i,d=z+p.z[n]
        if(depth[dest]>d)continue
        if(this.front[dest]<d)this.front[dest]=d
        if(opacity<.98){
          const u=i+offset-this.ox,v=j+y0-this.oy
          // A common projected mask keeps stacked roofs and walls in
          // register. Their overlapping fragments cannot fill each other's holes.
          if(!retained(u,v,opacity))continue
        }
        depth[dest]=d
        const roof=d-(j+y0-this.oy)>=roofAt
        this.normals[dest]=p.faces[n]|(roof?64:0)
        const dx=i+offset-this.lightX,dz=(d-this.lightZ)*.78
        const fall=1-(dx*dx+dy*dy+dz*dz)/3550
        let out=col
        if(!roof&&fall>0&&p.faces[n]&&p.faces[n]!==32&&(p.faces[n]!==16||this.lightZ-d+dy>0)){
          const f=Math.round(fall*fall*4)*.25*(p.faces[n]===16?.44:.84)
          out=tint((col&255)+103*f,((col>>8)&255)+(this.red?15:58)*f,((col>>16)&255)+18*f)
        }
        pixels[dest]=out
      }
    }
  }
  covered(x:number,y:number,z:number){
    const i=Math.round(x)+this.ox,j=Math.round(y)+this.oy
    return i>=0&&i<this.data.width&&j>=0&&j<this.data.height&&this.depth[i+j*this.data.width]>z+3
  }
  private light(){
    const w=this.data.width,h=this.data.height
    for(const {x,y,z,r,rgb,kind} of this.sources){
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
        const lambert=face===16?(dz-dy)*.67:sign*(face<4?
          (basis.yz*dx-basis.xz*(dz+dy)*.5):(basis.xx*(dz+dy)*.5-basis.yx*dx))/13
        const gain=Math.round(6*f*f*(.13+Math.min(.85,Math.max(0,lambert/r*1.9))))/6
        if(!gain)continue
        const col=this.pixels[n]
        this.pixels[n]=tint((col&255)+(rgb>>16)*gain,((col>>8)&255)+((rgb>>8)&255)*gain,((col>>16)&255)+(rgb&255)*gain)
      }
    }
  }
  // Scatter in the air column below the lamp. Test the *uncut* geometry
  // per pixel so a roof, pole or shade stays opaque even through stipple.
  shaft(x:number,y:number,z:number,height:number,lit:boolean){
    const w=this.data.width,h=this.data.height
    const ox=x+this.ox,oy=y+this.oy
    const rgb=lit?0xdcfd58:0x429eff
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
    for(const {id,p,x,y,z,rim,amber} of this.figures){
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
      const warm=Math.round(amber*3)/3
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
        const bounce=p.faces[n]===32?0:warm
        pixels[dest]=tint((col&255)+36*bounce,((col>>8)&255)+17*bounce,((col>>16)&255)+5*bounce)
      }
    }
    this.actors.putImageData(this.cast,0,0,l,t,r-l,b-t)
    c.drawImage(this.actors.canvas,l,t,r-l,b-t,l/detail-this.ox,t/detail-this.oy,(r-l)/detail,(b-t)/detail)
  }
  flush(c:Ctx){
    this.light()
    this.c.putImageData(this.data,0,0)
    c.drawImage(this.c.canvas,-this.ox,-this.oy)
    return this.depth
  }
}
