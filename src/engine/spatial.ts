import {contains,type Rect} from './world'

export interface Subject {
  x:number;y:number;z:number; height:number; radius:number;
}
export interface Volume extends Rect { bottom:number;h:number;canopy?:boolean }

// Sweep the full vertical interval (including crawling and carried poses)
// towards the actual orthographic camera. Slab tests also handle axial views.
export function obstructs(o:Volume,w:Subject,dir:{x:number;y:number;z:number},releasing=false){
  if(w.y+.14>=o.h)return false;
  const margin=w.radius+(releasing?.19:.04);
  if(o.canopy&&contains(o,w.x,w.z,margin))return true;
  let near=0,far=Infinity;
  function slab(a:number,b:number,at:number,d:number){
    if(Math.abs(d)<1e-7)return at>=a&&at<=b;
    const left=(a-at)/d,right=(b-at)/d;
    near=Math.max(near,Math.min(left,right));
    far=Math.min(far,Math.max(left,right));
    return near<=far;
  }
  return slab(o.bottom-w.height,o.h-.14,w.y,dir.y)
    &&slab(o.x0-margin,o.x1+margin,w.x,dir.x)
    &&slab(o.z0-margin,o.z1+margin,w.z,dir.z);
}

export type VisionOptions={
  min:number;size:number;cell:number;rays:number;step:number
  blocked:(x:number,z:number)=>boolean
}
// Precompute headings, then reuse the caller's square visibility buffer.
export function visibility({min,size,cell,rays,step,blocked}:VisionOptions){
  if(!Number.isInteger(size)||!Number.isInteger(rays)||size<1||rays<1||!(cell>0&&step>0))
    throw RangeError('Invalid vision grid')
  const headings=Array.from({length:rays},(_,i)=>{
    const a=(i/rays)*Math.PI*2
    return {dx:Math.cos(a),dz:Math.sin(a)}
  })
  return (next:Float32Array|Uint8Array,px:number,pz:number,far:number)=>{
    if(next.length!==size*size)throw RangeError('Wrong visibility buffer size')
    next.fill(0)
    for(const {dx,dz} of headings){
      let inBlock=false
      for(let r=0;r<=far;r+=step){
        const x=px+dx*r,z=pz+dz*r
        const gx=Math.floor((x-min)/cell),gz=Math.floor((z-min)/cell)
        if(gx<0||gz<0||gx>=size||gz>=size)break
        const solid=blocked(x,z)
        if(inBlock&&!solid)break
        next[gz*size+gx]=1
        inBlock=solid
      }
    }
  }
}
