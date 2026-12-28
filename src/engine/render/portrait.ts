import {type PoseSlices,glow} from '../model'
import {type Picture,tint as rgba} from './project'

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

export type Portrait=Picture & {headX:number;headY:number}
export function projectPose({pieces,head,foot,rate}:PoseSlices,angle:number,zoom:number,tilt=.30):Portrait{
  const vertical=Math.sqrt(1-tilt*tilt)
  const cos=Math.cos(angle),sin=Math.sin(angle),unit=zoom/rate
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
    const onHead=tilt>=0&&joint.headOrigin===head.origin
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
  // Reflections already pass through a broken, reduced-opacity water mask.
  // Keep the full size, but reserve four-sample coverage for the direct view.
  if(startRow<endRow)prepare(w*endRow*4)
  for(const {surfaces,o,a,v,u,onHead} of batches){
    const step=onHead?unit*2:unit,radius=step*.79
    const ox=onHead?(o[0]*zoom-left+headX-hx)*2+.5:o[0]*zoom-left
    const oy=onHead?(o[1]*zoom+ground+headY-hy)*2+.5:o[1]*zoom+ground
    const oz=(o[2]-foot*tilt)*zoom
    const ax=step*a[0],ay=step*a[1],az=unit*a[2]
    const vx=step*v[0],vy=step*v[1],vz=unit*v[2]
    const ux=step*u[0],uy=step*u[1],uz=unit*u[2]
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
        const px=ox+(ax*x+vx*y+ux*z)
        const py=oy+(ay*x+vy*y+uy*z)
        const pz=oz+(az*x+vz*y+uz*z)
        const end=px+radius,start=Math.ceil(px-radius)
        // At play scale the footprint fits in at most two columns.
        if(!onHead&&radius>=.5&&radius<1){
          const row=Math.ceil(py-radius)
          let n=row*w+start
          if(depth[n]<pz){depth[n]=pz;pixels[n]=color;faces[n]=face}
          if(start+1<=end&&depth[n+1]<pz){depth[n+1]=pz;pixels[n+1]=color;faces[n+1]=face}
          if(row+1<=py+radius){
            n+=w
            if(depth[n]<pz){depth[n]=pz;pixels[n]=color;faces[n]=face}
            if(start+1<=end&&depth[n+1]<pz){depth[n+1]=pz;pixels[n+1]=color;faces[n+1]=face}
          }
          continue
        }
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
