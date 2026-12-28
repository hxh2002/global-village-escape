import {Joint,type Rig,type BoneLine} from '../../engine/model'

type Vec=BoneLine[0]
export type FootTarget={x:number;y:number;z:number;yaw:number}
export type FootPair=[FootTarget,FootTarget]

// Fit the long axis of the bone to both endpoints. The two other axes
// stay unit length so the leg keeps its cross section through a bend.
function segment(root:Joint,a:Vec,b:Vec,length:number){
  const x=a[0]-b[0],y=a[1]-b[1],z=a[2]-b[2]
  const reach=Math.hypot(x,y,z)||1,span=Math.hypot(y,z)||1
  return new Joint(root.skin,a,[span/reach,-x*y/(span*reach),-x*z/(span*reach)],
    [x/length,y/length,z/length],[0,-z/span,y/span])
}
function solveLeg(root:Joint,hip:Vec,goal:FootTarget,upper:number){
  const tall=upper>7,cut=tall?-6:-4,sole=tall?9.5:6.5
  const ankle:Vec=[goal.x,goal.y+sole+cut,goal.z]
  const x=ankle[0]-hip[0],y=ankle[1]-hip[1],z=ankle[2]-hip[2]
  const distance=Math.max(.001,Math.hypot(x,y,z)),xy=Math.max(.001,Math.hypot(x,y))
  // The knee points forward. Compress on the recovery stroke and soften
  // the reach limit to avoid a snap at full extension on a staircase.
  const along=Math.max(.38,Math.min(.64,.5+(upper*upper-cut*cut)/(2*distance*distance)))
  const bend=Math.sqrt(Math.max(.15,upper*upper-(distance*along)**2))
  const k=along-bend*z/(xy*distance)
  const knee:Vec=[hip[0]+x*k,hip[1]+y*k,hip[2]+z*along+bend*xy/distance]
  const shoe=root.joint(goal.x,goal.y+sole,goal.z,0,goal.yaw)
  return {leg:segment(root,hip,knee,upper),shin:segment(root,knee,ankle,-cut),shoe,cut}
}

export function dress(root:Joint,rig:Rig,clip:string,frame:number,palette:number[],feet?:FootPair){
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
  const legs:ReturnType<typeof solveLeg>[]=[]
  const nodes:Joint[]=[],joints:Record<string,Joint>={}
  for(const [i,p] of rig.bind.entries()){
    const [x,y,z]=p.offset,j=1+i*3,up=nodes[p.parent]||root
    let rx=key[j],ry=key[j+1],rz=key[j+2],lift=0
    if(clip==='scoop'){
      if(p.name==='torso')rx+=.92*arc
      if(p.name==='head')rx-=.45*arc
      if(p.name==='armR')rx-=1.34*arc
      if(p.name==='armL')rz-=.7*arc
      if(p.name==='legR'||p.name==='legL')rx-=.63*arc
      if(p.name==='kneeR'||p.name==='kneeL')rx+=1.12*arc
    }else if(clip==='throw'){
      const release=Math.sin(Math.PI*Math.sqrt(beat))
      if(p.name==='torso'){rx+=.33*release;ry+=.48*arc}
      if(p.name==='armR'){rx-=1.98*release;rz+=.25*arc}
      if(p.name==='elbowR')rx-=.42*release
      if(p.name==='armL')rx+=.75*arc
      if(p.name==='head')ry-=.36*arc
    }else if(clip==='swing'){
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
    let part=up.joint(x,(i===0?key[0]:y)+lift,z,rx,ry,rz)
    if(feet){
      const side=p.name.endsWith('L')?0:1
      if(p.name==='legL'||p.name==='legR'){
        const lower=rig.bind.find(b=>b.parent===i&&b.name.startsWith('knee'))!
        const solved=solveLeg(root,part.origin,feet[side],Math.abs(lower.offset[1]))
        legs[side]=solved;part=solved.leg
      }else if(p.name==='kneeL'||p.name==='kneeR'){
        const {shin,shoe,cut}=legs[side]
        // One overlapping row at the cuff covers the ankle through flexion.
        shin.attach(p,palette,cut)
        shoe.attach(p,palette,-Infinity,cut)
        nodes.push(shin);joints[p.name]=shoe
        continue
      }
    }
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
