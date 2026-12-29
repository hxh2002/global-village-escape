import {TASKS, type Block, type Spot, withinLayout, findPath} from './MapData';

/** Plan, navigation and props use the same footprint. Keep papers, bulbs
 * and the edge of a handle out of the collision box. */
export function worktop(id:string){
  switch(id){
    case 'task_1':return {width:1.96,depth:.94};
    case 'task_4':return {width:1.86,depth:1};
    case 'task_0':return {width:1.32,depth:.72};
    default:return {width:1.42,depth:.77};
  }
}
export function workingSide(t:Spot){
  const d=worktop(t.id).depth*.5+.62;
  return {x:t.x+Math.sin(t.rot??0)*d,z:t.z+Math.cos(t.rot??0)*d};
}
export const furniture:Block[]=TASKS.map(t=>{
  const {width,depth}=worktop(t.id);
  const c=Math.abs(Math.cos(t.rot??0)),s=Math.abs(Math.sin(t.rot??0));
  const dx=(width*c+depth*s)*.5,dz=(depth*c+width*s)*.5;
  return {kind:'partition',blocksSight:false,h:1.08,x0:t.x-dx,x1:t.x+dx,z0:t.z-dz,z1:t.z+dz};
});
export function atStation<T>(visit:()=>T){return withinLayout(furniture,visit)}

export function stationPath(ax:number,az:number,bx:number,bz:number) {
  const desk=TASKS.find(t=>t.x===bx&&t.z===bz);
  const end=desk?workingSide(desk):{x:bx,z:bz};
  return atStation(()=>findPath(ax,az,end.x,end.z));
}
