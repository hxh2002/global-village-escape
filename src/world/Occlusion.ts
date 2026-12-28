import {inside,type Rect} from './Levels';

export interface Subject {
  x:number;y:number;z:number; height:number; radius:number;
}
export interface Volume extends Rect { bottom:number;h:number;canopy?:boolean }

// Sweep the full vertical interval (including crawling and carried poses)
// towards the actual orthographic camera. Slab tests also handle axial views.
export function obstructs(o:Volume,w:Subject,dir:{x:number;y:number;z:number},releasing=false){
  if(w.y+.14>=o.h)return false;
  const margin=w.radius+(releasing?.19:.04);
  if(o.canopy&&inside(o,w.x,w.z,margin))return true;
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
