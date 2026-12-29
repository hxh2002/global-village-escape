/** Offline retargeting. Voxelise each bind-space part once, then sample the
 * original animation mixer and procedural joints. No Three dependency in H5. */
import {Box3,Color,Triangle,Vector3,SkinnedMesh,type Bone} from 'three'
import {CharacterRig,OUTFITS} from '../src/art/Characters'
import {writeFileSync} from 'node:fs'
import assert from 'node:assert/strict'
import type {Action,CivState} from '../src/core/GameLogic'

const jointNames=['body','hips','torso','head','legL','legR','kneeL','kneeR','armL','armR','elbowL','elbowR'] as const
const round=(x:number)=>Math.round(x*1000)/1000
const V=(x:number,y:number,z:number)=>new Vector3(x,y,z)
function bake(id:number){
  const guard=id===4,o=OUTFITS[id%4]
  const rig=new CharacterRig(guard?'custodian':'civilian',id,0,'voxel')
  const mesh=rig.root.children.find(m=>m instanceof SkinnedMesh) as SkinnedMesh
  const {bones,boneInverses}=mesh.skeleton,g=mesh.geometry,ix=g.index!,a=g.attributes
  const parts:Bone[]=[],labels:string[]=[],parent:number[]=[],steps:Vector3[]=[]
  const palette=guard?[0x262c33,0x27353d,0xbc9661,0x59646d,0x76b9b5,0x17182d]:
    [o.top,o.topDark,o.accent,o.pants,o.skin,o.shoes]
  palette.push(0xe8dfc8,0xdbad62,0x713a24,0x2a2e33)
  const paint=palette.map(c=>new Color(c))
  function pigment(i:number){
    const p=new Color().fromBufferAttribute(a.color,i)
    let closest=0,best=Infinity
    paint.forEach((q,n)=>{
      const d=(p.r-q.r)**2+(p.g-q.g)**2+(p.b-q.b)**2
      if(d<best){best=d;closest=n}
    })
    return closest+1
  }
  // Sample triangles in their owning joint's space. Keep the original coat,
  // shoes, hands and equipment. Replace the head at the neck with pixel art.
  function visit(b:Bone,up:number){
    if(b===rig['folder'])return
    const name=jointNames.find(k=>b===rig[k])??'gear'
    parts.push(b);labels.push(name);parent.push(up)
    const scale=guard?V(37,16,35):V(29,12,28)
    if(name==='torso')scale.y=guard?22:18
    if(name.startsWith('arm')||name.startsWith('elbow'))scale.set(32,guard?20:14,32)
    if(name==='gear'&&labels[up]==='torso')scale.y=guard?22:18
    steps.push(scale)
    if(name!=='head'){
      const n=parts.length-1
      for(const child of b.children)if(child.type==='Bone')visit(child as Bone,n)
    }
  }
  visit(rig['body'],-1)
  const maps=parts.map(()=>new Map<number,number>())
  const owner=bones.map(b=>b===rig['head']?-1:parts.indexOf(b))
  const tri=new Triangle(),bounds=new Box3(),box=new Box3(),q=new Vector3()
  let triangles=0
  for(let j=g.drawRange.start;j<ix.count;j+=3){
    const i=ix.getX(j),bone=a.skinIndex.getX(i),n=owner[bone]
    if(n<0)continue
    for(const [k,v] of [tri.a,tri.b,tri.c].entries())
      v.fromBufferAttribute(a.position,ix.getX(j+k)).applyMatrix4(boneInverses[bone]).multiply(steps[n])
    if(tri.getArea()<1e-7)continue
    triangles++
    bounds.setFromPoints([tri.a,tri.b,tri.c])
    const lo=bounds.min.addScalar(-.5).ceil(),hi=bounds.max.addScalar(.5).floor(),color=pigment(i)
    for(let y=lo.y;y<=hi.y;y++)for(let z=lo.z;z<=hi.z;z++)for(let x=lo.x;x<=hi.x;x++){
      q.set(x,y,z)
      box.min.copy(q).addScalar(-.5);box.max.copy(q).addScalar(.5)
      if(box.intersectsTriangle(tri))maps[n].set((y+64)*16384+(z+64)*128+x+64,color)
    }
  }
  const bind=parts.map((b,j)=>{
    const p=parent[j],offset=p<0?V(0,0,0):b.position.clone().multiply(steps[p])
    // Pack four bytes per surface cell. Fill enclosed spans for inverse sampling.
    const data:number[]=[],map=maps[j]
    for(const [key,col] of map){
      const x=(key&127)-64,y=(key>>14)-64,z=((key>>7)&127)-64
      assert(Math.max(Math.abs(x),Math.abs(y),Math.abs(z))<64)
      data.push(x+64,y+64,z+64,col)
    }
    return {name:labels[j],parent:p,offset:offset.toArray().map(round),vox:Buffer.from(data).toString('base64')}
  })
  const clips:Record<string,number[][]>={}
  function sample(clip:string,action:Action,state:CivState='healthy',speed=0,frames=4){
    const track=clips[clip]=[] as number[][]
    const rate=speed*(guard?2:speed>4.3?2.6:2.9)
    const dt=speed?2*Math.PI/(frames*rate):action==='work'?Math.PI/26:.135
    const sub=Math.max(2,Math.ceil(dt*60))
    rig['time']=0
    rig['phase']=-(frames+1)*dt*rate
    for(let i=-frames;i<frames;i++){
      if(i===-1&&(clip==='scan'||clip==='lock'))rig.signal(clip)
      for(let k=0;k<sub;k++)rig.update(dt/sub,speed,0,action,state,0,false,false)
      if(i<0)continue
      const key=[round(parts[0].position.y*steps[0].y)]
      for(const b of parts)key.push(round(b.rotation.x),round(b.rotation.y),round(b.rotation.z))
      track.push(key)
    }
  }
  sample('idle','idle')
  sample('walk','walk','healthy',3.5,8)
  sample('run','run','healthy',5,8)
  if(guard){
    sample('swing','swing');sample('carry','carry','healthy',3.5)
    sample('pickup','pickup');sample('scan','idle');sample('lock','idle')
  }else{
    sample('injured','walk','injured',3.2,8)
    sample('vault','vault')
    sample('work','work');sample('heal','heal')
    sample('down','crawl','down',1.2)
    sample('carried','struggle','carried')
    sample('restrained','idle','restrained')
  }
  console.log(guard?'custodian':o.kind,{triangles,bones:bind.length,texels:maps.reduce((t,m)=>t+m.size,0)})
  rig.dispose()
  return {bind,clips}
}

export function bakeRigs(){
  const random=Math.random
  let seed=52195
  Math.random=()=>((seed=Math.imul(seed,1664525)+1013904223>>>0)/4294967296)
  try{
    const rigs=Array.from({length:5},(_,i)=>bake(i))
    writeFileSync('src/arcade/models/rigs.json',JSON.stringify(rigs)+'\n')
  }finally{Math.random=random}
}
