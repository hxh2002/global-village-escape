import {Stack} from './stack'

// Only the active pose needs a working volume. The cache retains its shell.
// Scan in slice order for a stable tie-break between coincident surfaces.
const stride=96,plane=stride*stride
let spare:Uint32Array|undefined
export class Sculpture extends Stack{
  private buffer=spare??new Uint32Array(plane*stride)
  constructor(){
    super()
    spare=undefined
  }
  put(x:number,y:number,z:number,col:number){
    // scan() visits integer lattice points only. Reserve an empty border.
    if(x<=-48||x>=47||z<=-48||z>=47||y<=-16||y>=79)
      throw new RangeError('Character pose exceeds the volume')
    this.buffer[(y+16)*plane+(z+48)*stride+x+48]=col
    const b=this.bounds
    if(x<b[0])b[0]=x
    if(y<b[1])b[1]=y
    if(z<b[2])b[2]=z
    if(x>=b[3])b[3]=x+1
    if(y>=b[4])b[4]=y+1
    if(z>=b[5])b[5]=z+1
    return this
  }
  finish(){
    const g=this.buffer,[x0,y0,z0,x1,y1,z1]=this.bounds
    for(let y=y0;y<y1;y++)for(let z=z0;z<z1;z++){
      let n=(y+16)*plane+(z+48)*stride+x0+48
      for(let x=x0;x<x1;x++,n++){
        const col=g[n]
        if(!col)continue
        const mask=(g[n-1]?1:0)|(g[n+1]?2:0)|(g[n-stride]?4:0)|(g[n+stride]?8:0)|(g[n+plane]?16:0)
        if(mask===31&&g[n-plane])continue
        const seed=Math.imul(x*373+y*109+z*2311,14971361)
        this.cells.push({x,y,z,col,mask,noise:((seed>>>24)-128)/2150})
      }
    }
    for(let y=y0;y<y1;y++){
      const start=(y+16)*plane+(z0+48)*stride
      g.fill(0,start,start+(z1-z0)*stride)
    }
    spare=g
    this.buffer=empty
    return this
  }
}
const empty=new Uint32Array(0)
type V=[number,number,number]
export type BoneLine=[V,V]
type Part={offset:number[];vox:string;parent:number;name:string}
type Rig={bind:Part[];clips:{idle:number[][];[name:string]:number[][]|undefined}}
const cache=new WeakMap<Part,{data:Uint8Array;lo:V;hi:V;w:number;d:number}>()
// Volumes are sampled backwards on the destination grid. Forward rounding
// the vertices of a rotating limb would leave pinholes between cells.
function volume(b:Part){
  let v=cache.get(b)
  if(!v){
    const buf=atob(b.vox),lo:V=[64,64,64],hi:V=[-64,-64,-64]
    for(let i=0;i<buf.length;i+=4)for(let j=0;j<3;j++){
      const k=buf.charCodeAt(i+j)-64
      lo[j]=Math.min(lo[j],k);hi[j]=Math.max(hi[j],k)
    }
    const w=hi[0]-lo[0]+1,d=hi[2]-lo[2]+1
    const data=new Uint8Array(w*d*(hi[1]-lo[1]+1))
    for(let i=0;i<buf.length;i+=4){
      const x=buf.charCodeAt(i)-64-lo[0],y=buf.charCodeAt(i+1)-64-lo[1],z=buf.charCodeAt(i+2)-64-lo[2]
      data[x+w*(z+d*y)]=buf.charCodeAt(i+3)
    }
    // Fill narrow closed cross-sections within one bone only.
    for(let i=0;i<data.length;i+=w){
      let a=i,b=i+w-1
      while(a<b&&!data[a])a++
      while(b>a&&!data[b])b--
      for(let j=a+1;j<b;j++)if(!data[j])data[j]=data[j-1]
    }
    v={data,w,d,lo,hi}
    cache.set(b,v)
  }
  return v
}

export type Brush={x:number;y:number;z:number;u:number;v:number;w:number;
  pixel:(x:number,y:number,z:number)=>number;material:string}
export type Parts=Map<Joint,Brush[]>
export class Joint{
  constructor(readonly skin:Stack|Parts,readonly origin:V=[0,0,0],
    private a:V=[1,0,0],private b:V=[0,1,0],private c:V=[0,0,1],readonly bones?:BoneLine[],
    public headOrigin?:V){}
  // Mark the centre of the skull, not the pivot at the base of the neck.
  // Descendants keep their own rotations but share one sampling origin.
  asHead(){
    this.headOrigin=this.origin
    return this
  }
  point(x:number,y:number,z:number,offset=1):V{
    const {origin:o,a,b,c}=this
    return [a[0]*x+b[0]*y+c[0]*z+o[0]*offset,a[1]*x+b[1]*y+c[1]*z+o[1]*offset,a[2]*x+b[2]*y+c[2]*z+o[2]*offset]
  }
  joint(x:number,y:number,z:number,rx=0,ry=0,rz=0){
    const o=this.point(x,y,z)
    if(this.bones&&(x||y||z))this.bones.push([this.origin,o])
    const sx=Math.sin(rx),cx=Math.cos(rx),sy=Math.sin(ry),cy=Math.cos(ry),sz=Math.sin(rz),cz=Math.cos(rz)
    return new Joint(this.skin,o,
      this.point(cy*cz,cx*sz+sx*sy*cz,sx*sz-cx*sy*cz,0),
      this.point(-cy*sz,cx*cz-sx*sy*sz,sx*cz+cx*sy*sz,0),
      this.point(sy,-sx*cy,cx*cy,0),this.bones,this.headOrigin)
  }
  private scan(material:string,x:number,y:number,z:number,u:number,v:number,w:number,pixel:(x:number,y:number,z:number)=>number){
    const {a,b,c,skin}=this,[cx,cy,cz]=this.point(x,y,z)
    if(skin instanceof Map){
      let group=skin.get(this)
      if(!group)skin.set(this,group=[])
      group.push({x,y,z,u,v,w,pixel,material})
      return this
    }
    const extent=(i:number)=>Math.abs(a[i])*u+Math.abs(b[i])*v+Math.abs(c[i])*w
    const dx=extent(0),dy=extent(1),dz=extent(2)
    for(let j=Math.ceil(cy-dy);j<=cy+dy;j++)for(let k=Math.ceil(cz-dz);k<=cz+dz;k++){
      const ty=j-cy,tz=k-cz
      const ax=ty*a[1]+tz*a[2],by=ty*b[1]+tz*b[2],cz0=ty*c[1]+tz*c[2]
      for(let i=Math.ceil(cx-dx);i<=cx+dx;i++){
        const tx=i-cx
        const px=tx*a[0]+ax,py=tx*b[0]+by,pz=tx*c[0]+cz0
        if(px< -u||py< -v||pz< -w||px>=u||py>=v||pz>=w)continue
        const col=pixel(px,py,pz)
        if(col)skin.put(i,j,k,col)
      }
    }
    return this
  }
  // Centre and radii in joint-local coordinates.
  ball(x:number,y:number,z:number,u:number,v:number,w:number,col:number){
    return this.scan('s'+col,x,y,z,u,v,w,(a,b,c)=>a*a/(u*u)+b*b/(v*v)+c*c/(w*w)<=1.018?col:0)
  }
  // Centre and full widths.
  box(x:number,y:number,z:number,u:number,v:number,w:number,col:number){
    return this.scan('b'+col,x,y,z,u*.5,v*.5,w*.5,()=>col)
  }
  link(x:number,y:number,z:number,i:number,j:number,k:number,r:number,col:number){
    const a=i-x,b=j-y,c=k-z,n=a*a+b*b+c*c||1
    return this.scan('l'+[a,b,c,r,col],x+a/2,y+b/2,z+c/2,Math.abs(a)/2+r,Math.abs(b)/2+r,Math.abs(c)/2+r,(u,v,w)=>{
      const t=Math.max(-.5,Math.min(.5,(a*u+b*v+c*w)/n))
      return (u-t*a)**2+(v-t*b)**2+(w-t*c)**2<=r*r?col:0
    })
  }
  attach(part:Part,paint:number[]){
    const {lo,hi,w,d,data}=volume(part),h=hi[1]-lo[1]+1
    this.scan('a'+[part.name,paint],lo[0]+(w-1)/2,lo[1]+(h-1)/2,lo[2]+(d-1)/2,w/2,h/2,d/2,
      (a,b,c)=>paint[data[Math.floor(a+w/2)+w*(Math.floor(c+d/2)+d*Math.floor(b+h/2))]])
  }
}

export function dress(root:Joint,rig:Rig,clip:string,frame:number,palette:number[]){
  const track=rig.clips[clip]||rig.clips.idle,n=track.length
  // Interpolate rotations before voxel projection. Clamp one-shot gestures
  // at the last key so a landing or wind-up never wraps back to its start.
  const once=clip==='swing'||clip==='vault'||clip==='lock'||clip==='scan'
  const index=(i:number)=>track[once?Math.max(0,Math.min(n-1,i)):(i+n)%n]
  const i=Math.floor(frame),t=frame-i
  const a=index(i-1),b=index(i),c=index(i+1),d=index(i+2)
  const key=t===0?b:b.map((v,j)=>v+.5*t*(c[j]-a[j]+t*(2*a[j]-5*v+4*c[j]-d[j]+t*(3*(v-c[j])+d[j]-a[j]))))
  // The source mixer holds a single attack and vault stance. Layer timing
  // on those joints rather than stretching the completed screen image.
  const beat=Math.min(1,frame/3)
  const arc=Math.sin(Math.PI*beat),breath=Math.sin(frame*Math.PI/2)
  const snap=Math.max(0,Math.min(1,(beat-.53)/.4))
  const follow=snap*snap*(3-2*snap)
  const nodes:Joint[]=[],joints:Record<string,Joint>={}
  for(const [i,p] of rig.bind.entries()){
    const [x,y,z]=p.offset,j=1+i*3,up=nodes[p.parent]||root
    let rx=key[j],ry=key[j+1],rz=key[j+2],lift=0
    if(clip==='swing'){
      if(p.name==='torso'){rx+=.25*follow-.17*arc;ry+=.85*follow-.24*arc;rz+=.18*follow}
      if(p.name==='armR'){rx+=.95*(1-arc)+1.28*follow;ry-=.7*follow}
      if(p.name==='elbowR')rx-=.51*arc
      if(p.name==='armL')rx-=.8*arc
      if(p.name==='head'){rx-=.14*follow;ry-=.36*follow}
      if(p.name==='kneeL')rx+=.45*follow
    }else if(clip==='vault'){
      if(p.name==='torso')rx-=.28*(1-arc)
      if(p.name==='armL')rx+=.75*(beat-.5)
      if(p.name==='armR')rx-=.85*(beat-.5)
      if(p.name==='legL')rx+=.95*(1-arc)
      if(p.name==='legR')rx+=.78*(1-beat)
      if(p.name==='kneeL')rx-=1.48*(1-arc)
      if(p.name==='kneeR')rx-=1.12*beat
    }else if(clip==='idle'){
      if(p.name==='torso'){lift=.34*breath;rz+=.018*breath}
      if(p.name==='head'){rx+=.043*breath;ry+=.051*Math.cos(frame*Math.PI/2)}
      if(p.name==='armR'||p.name==='armL')rx+=.065*breath
    }
    const part=up.joint(x,(i===0?key[0]:y)+lift,z,rx,ry,rz)
    nodes.push(part)
    joints[p.name]=part
    if(root.bones&&(p.name.startsWith('knee')||p.name.startsWith('elbow'))){
      const length=p.name.startsWith('knee')?Math.abs(y):Math.abs(y)*1.12
      root.bones.push([part.origin,part.point(0,-length,0)])
    }
    if(p.vox)part.attach(p,palette)
  }
  return joints
}
