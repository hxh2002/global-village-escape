import {poseModel,type Pose} from './actors'
import {Joint,type Parts,type BoneLine,type Brush} from './joint'
import {glow,type Picture} from './stack'

// Bake each rigid piece in its own joint coordinates. A moving elbow, scarf
// or ponytail only changes the basis used to draw its cached horizontal slices.
export const density=2
type Surface={data:Int16Array;col:number;nx:number;ny:number;nz:number}
type Shell={surfaces:Surface[];cx:number;cy:number;cz:number;rx:number;ry:number;rz:number}
const bank=new Map<string,Shell>()
const scratch=new Uint32Array(96**3)

function slices(id:number,brushes:Brush[]){
  const key=id+'|'+brushes.map(b=>[b.material,b.x,b.y,b.z,b.u,b.v,b.w].join()).join('|')
  const old=bank.get(key)
  if(old){bank.delete(key);bank.set(key,old);return old}
  let x0=Infinity,y0=Infinity,z0=Infinity,x1=-Infinity,y1=-Infinity,z1=-Infinity
  for(const b of brushes){
    x0=Math.min(x0,b.x-b.u);y0=Math.min(y0,b.y-b.v);z0=Math.min(z0,b.z-b.w)
    x1=Math.max(x1,b.x+b.u);y1=Math.max(y1,b.y+b.v);z1=Math.max(z1,b.z+b.w)
  }
  const left=Math.floor(x0*density)-1,bottom=Math.floor(y0*density)-1,back=Math.floor(z0*density)-1
  const w=Math.ceil(x1*density)-left+1,h=Math.ceil(y1*density)-bottom+1,d=Math.ceil(z1*density)-back+1
  const plane=w*d,g=scratch
  if(plane*h>g.length)throw Error('Part exceeds slice buffer')
  g.fill(0,0,plane*h)
  for(const b of brushes){
    const lastX=(b.x+b.u)*density,lastY=(b.y+b.v)*density,lastZ=(b.z+b.w)*density
    const firstX=Math.ceil((b.x-b.u)*density),firstZ=Math.ceil((b.z-b.w)*density)
    for(let y=Math.ceil((b.y-b.v)*density);y<lastY;y++)for(let z=firstZ;z<lastZ;z++){
      let n=(y-bottom)*plane+(z-back)*w+firstX-left
      for(let x=firstX;x<lastX;x++,n++){
        const col=b.pixel(x/density-b.x,y/density-b.y,z/density-b.z)
        if(col)g[n]=col
      }
    }
  }
  // All samples with the same material and normal share one lighting
  // calculation. An entire back-facing group can be skipped together.
  const groups=new Map<number,number[]>()
  for(let y=1;y<h-1;y++)for(let z=1;z<d-1;z++){
    let n=y*plane+z*w+1
    for(let x=1;x<w-1;x++,n++){
      const col=g[n]
      if(!col)continue
      const a=+!g[n+1],b=+!g[n-1],c=+!g[n+plane],e=+!g[n-plane],f=+!g[n+w],k=+!g[n-w]
      if(!(a|b|c|e|f|k))continue
      const code=col*32+13+a-b+3*(c-e)+9*(f-k)
      let packed=groups.get(code)
      if(!packed)groups.set(code,packed=[])
      packed.push(x+left,y+bottom,z+back)
    }
  }
  const surfaces:Surface[]=[]
  groups.forEach((values,code)=>{
    const normal=code%32
    surfaces.push({data:new Int16Array(values),col:code>>>5,nx:normal%3-1,
      ny:Math.floor(normal/3)%3-1,nz:Math.floor(normal/9)-1})
  })
  if(bank.size>=420)bank.delete(bank.keys().next().value!)
  const shell={surfaces,cx:(x0+x1)/2,cy:(y0+y1)/2,cz:(z0+z1)/2,rx:(x1-x0)/2,ry:(y1-y0)/2,rz:(z1-z0)/2}
  bank.set(key,shell)
  return shell
}

const clamp=(v:number)=>Math.max(0,Math.min(255,v))|0
const rgba=(r:number,g:number,b:number)=>clamp(r)|(clamp(g)<<8)|(clamp(b)<<16)|0xff000000
const ink=rgba(8,13,37)

// Four depth-tested samples per head pixel. Reuse transient buffers across
// actors. Only the resolved frame enters the image cache.
let materials=new Uint32Array(0),colors=new Uint32Array(0),tags=new Uint8Array(0),distances=new Float32Array(0)
function prepare(size:number){
  if(distances.length<size){
    const capacity=Math.ceil(size/16384)*16384
    colors=new Uint32Array(capacity)
    materials=new Uint32Array(capacity)
    tags=new Uint8Array(capacity)
    distances=new Float32Array(capacity)
  }
  distances.fill(-1e6,0,size)
}
// A body pixel is one opaque sample. Test the four head samples against
// that depth independently so a raised hand can cover the face.
function resolve(w:number,start:number,end:number,pixels:Uint32Array,depth:Float32Array,faces:Uint8Array){
  const pitch=w*2
  for(let j=start;j<end;j++)for(let i=0;i<w;i++){
    const out=j*w+i,s=j*2*pitch+i*2
    // Pick a single material and keep its colour. A tied vote goes to
    // the first matching sample, so coincident surfaces have a stable order.
    const z=depth[out]
    const a=distances[s]>z?materials[s]:0,b=distances[s+1]>z?materials[s+1]:0
    const c=distances[s+pitch]>z?materials[s+pitch]:0,d=distances[s+pitch+1]>z?materials[s+pitch+1]:0
    const pick=a===b||a===c||a===d?s:b===c||b===d?s+1:c===d?s+pitch:s
    if(distances[pick]<=z)continue
    pixels[out]=colors[pick]
    depth[out]=distances[pick]
    faces[out]=tags[pick]
  }
}

export function poseSlices(id:number,boss:boolean,pose:Pose,frame:number,bones?:BoneLine[]){
  const parts:Parts=new Map()
  const head=poseModel(new Joint(parts,undefined,undefined,undefined,undefined,bones),id,boss,pose,frame)
  const pieces=[]
  let foot=Infinity
  for(const [joint,brushes] of parts){
    const shell=slices(id+(boss?6:0),brushes)
    const a=joint.point(1,0,0,0),v=joint.point(0,1,0,0),u=joint.point(0,0,1,0)
    pieces.push({joint,shell,a,v,u})
    // Use the actual lowest voxel for ground support. Skip entire pieces
    // whose lower bound cannot reach the ground.
    const {cx,cy,cz,rx,ry,rz,surfaces}=shell,y=joint.origin[1]
    const bottom=y+a[1]*cx+v[1]*cy+u[1]*cz-Math.abs(a[1])*rx-Math.abs(v[1])*ry-Math.abs(u[1])*rz
    if(bottom<foot)for(const {data} of surfaces)for(let i=0;i<data.length;i+=3)
      foot=Math.min(foot,y+(data[i]*a[1]+data[i+1]*v[1]+data[i+2]*u[1])/density)
  }
  return {pieces,head,foot}
}
export type Portrait=Picture & {headX:number;headY:number}
export function portraitFrame(id:number,boss:boolean,angle:number,frame:number,pose:Pose,large:boolean,scale=1):Portrait{
  const {pieces,head,foot}=poseSlices(id,boss,pose,frame)
  const tilt=large?.2:.30,vertical=Math.sqrt(1-tilt*tilt)
  const zoom=(large?2.24:boss?1.7:1.76)*scale
  const cos=Math.cos(angle),sin=Math.sin(angle),unit=zoom/density
  const transform=(x:number,y:number,z:number)=>{
    const q=z*cos-x*sin
    return [cos*x+sin*z,q*tilt-y*vertical,q*vertical+y*tilt]
  }
  // Keep the projection scale fixed as pose bounds change through a stride.
  let headTop=Infinity,headBottom=-Infinity
  let l=Infinity,r=-Infinity,t=Infinity,b=-Infinity
  const batches=[]
  for(const piece of pieces){
    const {joint,shell}=piece
    const {surfaces,cx,cy,cz,rx,ry,rz}=shell
    const o=transform(...joint.origin),a=transform(...piece.a),v=transform(...piece.v),u=transform(...piece.u)
    const onHead=joint.headOrigin===head.origin
    batches.push({o,a,v,u,surfaces,onHead})
    const center=(k:number)=>o[k]+a[k]*cx+v[k]*cy+u[k]*cz
    const extent=(k:number)=>Math.abs(a[k])*rx+Math.abs(v[k])*ry+Math.abs(u[k])*rz
    l=Math.min(l,(center(0)-extent(0))*zoom);r=Math.max(r,(center(0)+extent(0))*zoom)
    const y0=(center(1)-extent(1))*zoom,y1=(center(1)+extent(1))*zoom
    t=Math.min(t,y0);b=Math.max(b,y1)
    if(onHead){headTop=Math.min(headTop,y0);headBottom=Math.max(headBottom,y1)}
  }
  const left=Math.floor(l)-3,top=Math.floor(t+foot*vertical*zoom)-3
  const w=Math.ceil(r)-left+4,h=Math.ceil(b+foot*vertical*zoom)-top+4
  const pixels=new Uint32Array(w*h),faces=new Uint8Array(w*h),depth=new Float32Array(w*h).fill(-1e6)
  // Snap only the head assembly in screen space. Never change the world
  // pose or the support height to line up the glasses with a pixel centre.
  const center=transform(...head.origin)
  const hx=center[0]*zoom,hy=(center[1]+foot*vertical)*zoom
  const headX=Math.round(hx),headY=Math.round(hy)
  const ground=foot*vertical*zoom-top
  const startRow=Math.max(0,Math.floor(headTop+ground)-3),endRow=Math.min(h,Math.ceil(headBottom+ground)+4)
  prepare(w*endRow*4)
  for(const {surfaces,o,a,v,u,onHead} of batches){
    const step=onHead?unit*2:unit,radius=step*.79
    const ox=onHead?(o[0]*zoom-left+headX-hx)*2+.5:o[0]*zoom-left
    const oy=onHead?(o[1]*zoom+ground+headY-hy)*2+.5:o[1]*zoom+ground
    const oz=(o[2]-foot*tilt)*zoom
    for(const {nx,ny,nz,data,col} of surfaces){
      const facing=a[2]*nx+v[2]*ny+u[2]*nz
      if(facing<-.68)continue
      const xx=a[0]*nx+v[0]*ny+u[0]*nz,yy=a[1]*nx+v[1]*ny+u[1]*nz
      const hot=col&glow
      // Flat material swatches with a single cool rim on exposed edges.
      const tone=.89+.095*facing-.13*yy-.068*xx
      const light=hot?1:tone<.76?.71:tone<.9?.84:tone<1.06?1:1.13
      const rim=!hot&&xx-yy*.5-facing*.68>.82?.58:0
      const color=rgba(((col>>16)&255)*light+rim*28,((col>>8)&255)*light+rim*56,(col&255)*light+rim*80)
      const face=hot?32:yy<-.7?16:8
      for(let i=0;i<data.length;i+=3){
        const x=data[i],y=data[i+1],z=data[i+2]
        const px=ox+step*(a[0]*x+v[0]*y+u[0]*z)
        const py=oy+step*(a[1]*x+v[1]*y+u[1]*z)
        const pz=oz+unit*(a[2]*x+v[2]*y+u[2]*z)
        const end=px+radius,start=Math.ceil(px-radius)
        if(!onHead){
          for(let j=Math.ceil(py-radius);j<=py+radius;j++)for(let k=start;k<=end;k++){
            const n=j*w+k
            if(depth[n]>=pz)continue
            depth[n]=pz;pixels[n]=color;faces[n]=face
          }
          continue
        }
        // Sample at x/y ± 1/4 around the integer pixel centre. A shallow
        // depth falloff favours the middle of a voxel over overlapping rims.
        for(let j=Math.ceil(py-radius);j<=py+radius;j++){
          const dy=j-py,zRow=pz-.09*dy*dy
          for(let k=start;k<=end;k++){
            const n=j*w*2+k,dx=k-px
            const d=Math.fround(zRow-.09*dx*dx)
            if(distances[n]>=d)continue
            distances[n]=d;colors[n]=color;materials[n]=col;tags[n]=face
          }
        }
      }
    }
  }
  resolve(w,startRow,endRow,pixels,depth,faces)
  for(let i=w;i<pixels.length-w;i++)if(!pixels[i]){
    const n=faces[i-1]?i-1:faces[i+1]?i+1:faces[i-w]?i-w:faces[i+w]?i+w:0
    if(n){pixels[i]=ink;depth[i]=depth[n]-.35}
  }
  return {w,h,left,top,pixels,z:depth,faces,headX,headY}
}
