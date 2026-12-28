import {layer} from './pixel'
import type {Projection} from './projection'
import {glow,type Stack} from '../model'

type Axes={turn?:number;a:number;b:number;d:number;e:number;h:number;mirrorY?:boolean}
export function axesFor(basis:Projection,step:number,rot=0):Axes{
  const c=Math.cos(rot)*step,s=Math.sin(rot)*step
  return {turn:rot,a:basis.xx*c-basis.xz*s,b:basis.xx*s+basis.xz*c,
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
export const tint=(r:number,g:number,b:number)=>clamp(r)|(clamp(g)<<8)|(clamp(b)<<16)|0xff000000
// A camera turn changes which sides are visible, but the palette for a
// given cell and bevel is invariant. Cache once for all intermediate views.
const paintCache=[new WeakMap<Stack,Uint32Array>(),new WeakMap<Stack,Uint32Array>()]
function shades(stack:Stack,fine:boolean){
  const cache=paintCache[+fine],saved=cache.get(stack)
  if(saved)return saved
  const stride=fine?3:9
  const colors=new Uint32Array(stack.cells.length*stride)
  const gains=fine?[.82,.94,1.06]:[.66,.81,1.05]
  let n=0
  for(const p of stack.cells){
    const col=p.col,r=col>>16&255,g=col>>8&255,b=col&255
    for(let i=0;i<stride;i++){
      const rim=fine?0:i%3-1,covered=(p.mask&16)!==0
      const light=gains[fine?i:Math.floor(i/3)]
      const value=col&glow?1:light+(fine?p.noise*.36:p.noise*.59+rim*.075)-(covered?.055:0)
      const edge=rim>0&&!covered&&!(col&glow)?.58:0
      colors[n++]=tint(r*value+edge*7,g*value+edge*17,b*value+edge*22)
    }
  }
  cache.set(stack,colors)
  return colors
}
export type Finish='matte'|'foliage'|'metal'|'timber'
export type Picture={finish?:Finish;turn?:number;w:number;h:number;left:number;top:number;pixels:Uint32Array;z:Float32Array;
  faces:Uint8Array;image?:HTMLCanvasElement}
export type Clip={x0:number;y0:number;x1:number;y1:number}
const empty:Picture={w:0,h:0,top:0,left:0,pixels:new Uint32Array(0),z:new Float32Array(0),faces:new Uint8Array(0)}
export function project(stack:Stack,ax:Axes,fine=false,clip?:Clip):Picture{
  if(!stack.cells.length)return empty
  const {a,b,d,e,h}=ax
  const key=[a,b,d,e,h,+fine].map(n=>Math.round(n*10000)).join()
  let k=kernels.get(key)
  if(!k){
    if(kernels.size>=96)kernels.delete(kernels.keys().next().value!)
    kernels.set(key,k=kernel(ax,fine))
  }
  const [x0,bottom,z0,x1,topY,z1]=stack.limits()
  const mirrored=ax.mirrorY===true
  const y0=mirrored?-topY:bottom,y1=mirrored?-bottom:topY
  // Clip denotes the area the caller needs. Keep a kernel-width apron so
  // no clipped voxel wraps a scanline or punches a hole at the viewport edge.
  const margin=Math.ceil(1.3*Math.max(Math.abs(a)+Math.abs(b),Math.abs(d)+Math.abs(e)+h))+2
  const left=Math.max(clip?Math.floor(clip.x0)-margin:-Infinity,Math.floor(Math.min(x0*a,x1*a)+Math.min(z0*b,z1*b))-2)
  const top=Math.max(clip?Math.floor(clip.y0)-margin:-Infinity,Math.floor(Math.min(x0*d,x1*d)+Math.min(z0*e,z1*e)-y1*h)-2)
  const width=Math.min(clip?Math.ceil(clip.x1)+margin:Infinity,Math.ceil(Math.max(x0*a,x1*a)+Math.max(z0*b,z1*b))+3)-left
  const height=Math.min(clip?Math.ceil(clip.y1)+margin:Infinity,Math.ceil(Math.max(x0*d,x1*d)+Math.max(z0*e,z1*e)-y0*h)+3)-top
  if(width<=0||height<=0)return empty
  const count=width*height
  const pixels=new Uint32Array(count),depth=new Float32Array(count).fill(-1e6),faces=new Uint8Array(count)
  const colors=shades(stack,fine),stride=fine?3:9
  const minX=clip?(clip.x0-margin)*4:0,maxX=clip?(clip.x1+margin)*4:0
  const minY=clip?(clip.y0-margin)*4:0,maxY=clip?(clip.y1+margin)*4:0
  for(let idx=0;idx<stack.cells.length;idx++){
    const p=stack.cells[idx]
    // Reflection swaps top and bottom and maps [y,y+1] to [-y-1,-y].
    // Keep the original material, grain and illumination on each cell.
    const mask=mirrored?(p.mask&15)|((p.mask&32)>>1):p.mask
    if((k.visible&mask)===k.visible)continue
    const q=p.x*d+p.z*e,up=(mirrored?-1-p.y:p.y)*h
    const x=Math.round((p.x*a+p.z*b)*4),y=Math.round((q-up)*4)
    if(clip&&(x<minX||x>=maxX||y<minY||y>=maxY))continue
    const list=k.samples[(k.visible&mask)*16+(x&3)+4*(y&3)]
    const u=(x>>2)-left,v=(y>>2)-top,offset=u+v*width
    const edge=clip&&(u<margin||v<margin||u>=width-margin||v>=height-margin)
    const hot=p.col&glow,swatch=idx*stride
    for(let i=0;i<list.length;i++){
      const s=list[i]
      const n=offset+s.x+s.y*width,z=q+up+s.z
      if(edge&&(u+s.x<1||u+s.x>=width-1||v+s.y<1||v+s.y>=height-1))continue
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
  return {turn:ax.turn,w:width,h:height,left,top,pixels,z:depth,faces}
}
export function texture(p:Picture){
  if(!p.image){
    const c=layer(p.w,p.h),data=c.createImageData(p.w,p.h)
    new Uint32Array(data.data.buffer).set(p.pixels)
    c.putImageData(data,0,0);p.image=c.canvas
  }
  return p.image
}
