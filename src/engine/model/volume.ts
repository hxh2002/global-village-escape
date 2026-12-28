// A sprite stack is a sparse set of horizontal images. Each occupied texel
// records its material and which of its six neighbours cover its edges.
export const glow=0x1000000
export const rgb=(css:string)=>parseInt(css.slice(1,7),16)
type Cell={x:number;y:number;z:number;col:number;mask:number;noise:number}
// Signed 16-bit cell axes fit exactly in the 53-bit integer mantissa.
// Leave one cell for the six neighbours, including on long scenery strips.
const row=65536,plane=row*row
const index=(x:number,y:number,z:number)=>x+row*y+plane*z
export class Stack{
  private grid=new Map<number,Cell>()
  cells:Cell[]=[]
  protected bounds=[Infinity,Infinity,Infinity,-Infinity,-Infinity,-Infinity]
  put(x:number,y:number,z:number,col:number){
    x=Math.round(x);y=Math.round(y);z=Math.round(z)
    if(!(Math.max(Math.abs(x),Math.abs(y),Math.abs(z))<=32766))throw RangeError('Voxel outside volume')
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
      const m=+g.has(n-1)+2*+g.has(n+1)+4*+g.has(n-plane)+8*+g.has(n+plane)+16*+g.has(n+row)
      // Retain the lower neighbour too. Rebuilding a mirrored stack from
      // just the outer shell would expose the hollow interior.
      p.mask=m+32*+g.has(n-row)
      if(p.mask===63)return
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

// A model key identifies immutable geometry only. A separate small cache
// in the renderer owns projected pictures for a particular camera.
export class ModelLibrary<K extends string>{
  private models=new Map<string,Stack>()
  constructor(private build:(kind:K,variant:number)=>Stack){}
  get(kind:K,variant=0){
    const key=kind+'/'+variant
    let model=this.models.get(key)
    if(!model){
      model=this.build(kind,variant)
      if(!model.cells.length)throw Error('Empty or unfinished model '+key)
      this.models.set(key,model)
    }
    return model
  }
  clear(){this.models.clear()}
}
