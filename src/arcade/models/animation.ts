import {Joint,type Rig} from '../../engine/model'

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
