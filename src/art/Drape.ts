import {Bone, MathUtils, Vector3} from 'three'
import type {Part} from './CharacterSkin'

type Point={
  rest:Vector3, now:Vector3, last:Vector3, target:Vector3, bone:Bone,
  pinned:boolean, side:number, depth:number, t:number, error:number
}
type Stitch={a:Point,b:Point,length:number}
const columns=7,rows=4,half=columns*rows
const {clamp,smoothstep}=MathUtils
const step=1/60

// Two open strips running from centre front around the hips to centre back.
// Sample the cut, not the UVs of the painted plates. Shell, lining and braid
// share exactly the same deformation, including at the side seams.
export class Drape {
  private points:Point[]=[]
  private seams:Stitch[]=[]
  private remaining=0
  private axis=new Vector3()
  private delta=new Vector3()
  private knee=[new Vector3(),new Vector3()]
  private foot=[new Vector3(),new Vector3()]
  private radius:number
  constructor(hips:Bone,parts:Part[],private shins:Bone[],guard:boolean){
    this.radius=guard?.128:.109
    for(let i=0;i<2*half;i++){
      const bone=new Bone()
      bone.name='hem.'+i
      hips.add(bone)
      this.points.push({bone,rest:new Vector3(),now:new Vector3(),last:new Vector3(),target:new Vector3(),
        pinned:i%half<columns,side:i<half?0:1,depth:1-(i%columns)/3,t:Math.floor(i%half/columns)/3,error:Infinity})
    }
    for(const p of parts){
      const a=p.form?.attributes
      if(!a?.pattern||!p.keep)continue
      for(let i=0;i<a.pattern.count;i++){
        const u=a.pattern.getX(i),x=(Math.abs(u)-1)*3,y=a.pattern.getY(i)*3
        const n=(u<0?0:half)+Math.round(y)*columns+Math.round(x)
        const pt=this.points[n]
        const err=(x-Math.round(x))**2+(y-Math.round(y))**2
        if(err>=pt.error)continue
        pt.error=err
        pt.rest.fromBufferAttribute(a.position,i).add(p.pivot.position)
      }
    }
    const stitch=(a:Point,b:Point)=>this.seams.push({a,b,length:a.rest.distanceTo(b.rest)})
    this.points.forEach((p,i)=>{
      // A single wraparound panel has one shared vertex at centre back.
      if(!Number.isFinite(p.error))p.rest.copy(this.points[(i+half)%(2*half)].rest).setX(0)
      p.now.copy(p.rest)
      p.last.copy(p.rest)
      if(!p.pinned)stitch(this.points[i-columns],p)
      if(i%columns!==0)stitch(this.points[i-1],p)
      if(i>=half&&(i%columns===0||i%columns===columns-1)&&p.rest.distanceTo(this.points[i-half].rest)<.024)
        stitch(this.points[i-half],p)
    })
  }
  // Bilinear GPU weights keep the dense render mesh off the CPU.
  bind(u:number,v:number,id:(b:Bone)=>number,joints:number[],weights:number[]){
    const x=3*(Math.abs(u)-1),y=v*3
    const l=Math.min(5,Math.floor(x)),r=Math.min(2,Math.floor(y))
    const s=x-l,t=y-r,i=(u<0?0:half)+r*columns+l
    joints.push(id(this.points[i].bone),id(this.points[i+1].bone),
      id(this.points[i+columns].bone),id(this.points[i+columns+1].bone))
    weights.push((1-s)*(1-t),s*(1-t),(1-s)*t,s*t)
  }
  private repel(p:Vector3,a:Vector3,b:Vector3,r:number){
    const axis=this.axis.subVectors(b,a)
    const d=this.delta.subVectors(p,a)
    d.addScaledVector(axis,-clamp(d.dot(axis)/axis.lengthSq(),0,1))
    const length=d.lengthSq()
    if(length<r*r&&length>1e-10)p.addScaledVector(d,r/Math.sqrt(length)-1)
  }
  update(dt:number,drive:number,turn:number){
    this.remaining+=clamp(dt,0,4*step)
    if(this.remaining<step)return
    for(let i=0;i<2;i++){
      const shin=this.shins[i],leg=shin.parent as Bone
      this.knee[i].copy(shin.position).applyQuaternion(leg.quaternion).add(leg.position)
      this.foot[i].set(0,-.434,0).applyQuaternion(shin.quaternion).applyQuaternion(leg.quaternion).add(this.knee[i])
    }
    for(const p of this.points){
      if(p.pinned)continue
      // Anticipate the leading thigh before a fast vault crosses the fabric.
      const k=this.knee[p.side],f=this.foot[p.side]
      const front=smoothstep(p.depth,-.18,.82)
      const angle=Math.atan2(k.z,-k.y)
      const advance=Math.max(0,angle)*front
      const trail=Math.min(0,Math.atan2(f.z,-f.y),angle)*(1-front)
      const bend=advance+trail-.24*drive*p.t*(1-front)
      const y=p.rest.y-.06,z=p.rest.z
      p.target.set(p.rest.x-clamp(turn,-4,4)*p.t*z*.04,
        .06+y*Math.cos(bend)+z*Math.sin(bend),z*Math.cos(bend)-y*Math.sin(bend))
    }
    while(this.remaining>=step){
      this.remaining-=step
      for(const p of this.points){
        if(p.pinned)continue
        const speed=this.delta.subVectors(p.now,p.last).clampLength(0,.075)
        p.last.copy(p.now)
        p.now.addScaledVector(speed,.84).lerp(p.target,.19)
        p.now.y-=.0016
      }
      for(let pass=0;pass<4;pass++){
        for(const {a,b,length} of this.seams){
          const d=this.delta.subVectors(b.now,a.now)
          const m=d.length()
          if(m<1e-6)continue
          const q=(m-length)/m*(a.pinned?1:.5)
          if(!a.pinned)a.now.addScaledVector(d,q)
          if(!b.pinned)b.now.addScaledVector(d,-q)
        }
        for(const p of this.points){
          if(p.pinned)continue
          const i=p.side
          this.repel(p.now,this.shins[i].parent!.position,this.knee[i],this.radius)
          this.repel(p.now,this.knee[i],this.foot[i],this.radius*.93)
        }
      }
    }
    for(const p of this.points)p.bone.position.subVectors(p.now,p.rest)
  }
}

// An intermediate joint keeps the elbow and knee section round, including
// when a wrist folds all the way back to the headset.
export class Tailoring {
  readonly folds=new Map<Bone,{middle:Bone,y:number,band:number}>()
  readonly shoulders:Bone[]=[]
  readonly cloth:Drape
  readonly torso:Bone
  constructor(readonly hips:Bone,parts:Part[],private joints:Bone[],guard:boolean){
    this.torso=joints[0].parent!.parent as Bone
    this.cloth=new Drape(hips,parts,joints.slice(2),guard)
    for(const [i,child] of joints.entries()){
      const upper=child.parent as Bone,middle=new Bone()
      upper.add(middle)
      middle.position.copy(child.position)
      middle.name='fold.'+i
      const band=i<2?.094:.12
      this.folds.set(upper,{middle,y:child.position.y,band})
      this.folds.set(child,{middle,y:0,band})
      if(i<2){
        const cap=new Bone()
        upper.parent!.add(cap)
        cap.name='cape.'+i
        cap.position.copy(upper.position)
        this.shoulders.push(cap)
      }
    }
  }
  update(dt:number,drive:number,turn:number){
    for(let i=0;i<4;i++){
      const joint=this.joints[i]
      this.folds.get(joint)!.middle.quaternion.identity().slerp(joint.quaternion,.5)
      if(i<2){
        const cap=this.shoulders[i],arm=joint.parent as Bone
        const lift=Math.min(1,Math.abs(arm.rotation.x)*.91)
        cap.quaternion.identity().slerp(arm.quaternion,.78)
        cap.position.copy(arm.position)
        cap.position.y+=.043*lift
        cap.position.x+=(i?1:-1)*.052*lift
      }
    }
    this.cloth.update(dt,drive,turn)
  }
}
