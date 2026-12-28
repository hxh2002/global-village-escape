import {Box3,Triangle,Vector3,type Mesh,type BufferGeometry} from 'three'

// The same object-space grid is used for inspection and the shipping atlas.
export function pitchFor(id:string){
  if(id.startsWith('crates'))return .2
  if(id==='interior'||id.toLowerCase().includes('tower'))return .28
  if(id==='wagon'||id.startsWith('lowWall'))return .25
  return .375
}
export type Block={x:number;y:number;z:number;rgb:number;lit:boolean;priority:number}
export const key=(x:number,y:number,z:number)=>(x+256)*262144+(z+256)*512+y+256
const limit=(v:number)=>Math.max(0,Math.min(255,Math.round(v)))
export const color=(r:number,g:number,b:number)=>(limit(r)<<16)|(limit(g)<<8)|limit(b)
export const noise=(x:number,y:number,z:number)=>{
  let n=Math.imul(x,34567)^Math.imul(y,934051)^Math.imul(z,12889)
  n=Math.imul(n^(n>>>13),1274126177)
  return ((n>>>24)&255)/255
}
const painted:Record<string,number>={
  'tex:plaster':0x96a7cd,'tex:brick':0x985578,'tex:woodPlank':0x936580,
  'tex:woodCrate':0xd77e49,'tex:shingle':0x3763a7,'tex:roofTile':0x477bd0,
  'tex:tin':0x428cb1,'tex:metalPanel':0x567dac,'tex:rust':0xc66654,
  'tex:poster':0xf09a64,'tex:sign':0x20a9ce,'tex:concrete':0x777ea1,
}
function material(g:BufferGeometry,i:number,tile:string,id:string){
  const a=g.attributes.color,lit=g.attributes.aGlow.getX(i)>0
  const r=Math.sqrt(a.getX(i)),green=Math.sqrt(a.getY(i)),b=Math.sqrt(a.getZ(i))
  let rgb=painted[tile]??color(r*187+8,green*209+14,b*240+39)
  if(id.startsWith('wagon')&&!tile&&r>green*1.25)rgb=0xc34e48
  if(id==='house-15'||id==='house-19'||id==='house-11'){
    if(tile==='tex:roofTile'||tile==='tex:shingle')rgb=0xa84c70
  }
  if(id==='house-14'||id==='house-18'){
    if(tile==='tex:roofTile'||tile==='tex:shingle')rgb=0x237d91
  }
  if(lit)rgb=b>r?0x7dffff:0xffbc4e
  return {rgb,lit,priority:lit?5:tile==='tex:poster'?3:tile?1:2}
}

export function voxelise(mesh:Mesh,id:string,step:number){
  if(!(step>0))throw new Error('Expected a positive grid step')
  const cells=new Map<number,Block>()
  const g=mesh.geometry,a=g.attributes.position,idx=g.index!
  const tri=new Triangle(),box=new Box3(),bound=new Box3(),p=new Vector3()
  for(let j=0;j<idx.count;j+=3){
    const i=idx.getX(j)
    tri.a.fromBufferAttribute(a,i)
    tri.b.fromBufferAttribute(a,idx.getX(j+1))
    tri.c.fromBufferAttribute(a,idx.getX(j+2))
    if(tri.getArea()<1e-8)continue
    const name=mesh.userData.tileNames[g.attributes.aSurface.getX(i)]
    const mat=material(g,i,name,id)
    bound.setFromPoints([tri.a,tri.b,tri.c])
    const lo=bound.min.divideScalar(step).floor(),hi=bound.max.divideScalar(step).floor()
    if(Math.min(lo.x,lo.y,lo.z)<-256||Math.max(hi.x,hi.y,hi.z)>255)
      throw new Error('Voxel extent exceeds 9-bit coordinates on '+id)
    // Test overlap with the triangle, not just vertex samples. This also
    // preserves narrow roof ridges and ironwork on large, sparse meshes.
    for(let x=lo.x;x<=hi.x;x++)for(let z=lo.z;z<=hi.z;z++)for(let y=lo.y;y<=hi.y;y++){
      const k=key(x,y,z),prior=cells.get(k)
      if(prior&&prior.priority>=mat.priority)continue
      p.set(x,y,z).multiplyScalar(step)
      box.min.copy(p);box.max.copy(p).addScalar(step)
      if(box.intersectsTriangle(tri))cells.set(k,{x,y,z,...mat})
    }
  }
  return cells
}
