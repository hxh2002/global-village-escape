import type {Joint,Parts,Brush} from './joint'

// Bake each rigid piece in its own joint coordinates. A moving elbow, scarf
// or ponytail only changes the basis used to draw its cached horizontal slices.
export const density=2
type Surface={data:Int16Array;col:number;nx:number;ny:number;nz:number}
type Shell={surfaces:Surface[];cx:number;cy:number;cz:number;rx:number;ry:number;rz:number}
const bank=new Map<string,Shell>()
const scratch=new Uint32Array(96**3)

function slices(id:string,brushes:Brush[],density:number){
  const key=id+'@'+density+'|'+brushes.map(b=>[b.material,b.x,b.y,b.z,b.u,b.v,b.w].join()).join('|')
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
  if(bank.size>=640)bank.delete(bank.keys().next().value!)
  const shell={surfaces,cx:(x0+x1)/2,cy:(y0+y1)/2,cz:(z0+z1)/2,rx:(x1-x0)/2,ry:(y1-y0)/2,rz:(z1-z0)/2}
  bank.set(key,shell)
  return shell
}

export function samplePose(namespace:string,parts:Parts,head:Joint,support?:number,rate:1|2=density){
  const pieces=[]
  let foot=support??Infinity
  for(const [joint,brushes] of parts){
    const shell=slices(namespace,brushes,rate)
    const a=joint.point(1,0,0,0),v=joint.point(0,1,0,0),u=joint.point(0,0,1,0)
    pieces.push({joint,shell,a,v,u})
    // Use the actual lowest voxel for ground support. Skip entire pieces
    // whose lower bound cannot reach the ground.
    const {cx,cy,cz,rx,ry,rz,surfaces}=shell,y=joint.origin[1]
    const bottom=y+a[1]*cx+v[1]*cy+u[1]*cz-Math.abs(a[1])*rx-Math.abs(v[1])*ry-Math.abs(u[1])*rz
    if(support===undefined&&bottom<foot)for(const {data} of surfaces)for(let i=0;i<data.length;i+=3)
      foot=Math.min(foot,y+(data[i]*a[1]+data[i+1]*v[1]+data[i+2]*u[1])/rate)
  }
  return {pieces,head,foot,rate}
}

export type PoseSlices=ReturnType<typeof samplePose>
