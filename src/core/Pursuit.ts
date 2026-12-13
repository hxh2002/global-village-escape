import { BLOCKS, isWalkable, findPath, resolveCollision, hasLineOfSight } from '../world/MapData';
import type { Unit } from './GameLogic';

export type Point = { x: number; z: number };
export const range = (a:Point,b:Point) => Math.hypot(a.x-b.x,a.z-b.z);
export const mobile = (u:Unit) => !u.hidden && (u.state==='healthy'||u.state==='injured');
export const departed = (u:Unit) => u.state==='removed'||u.state==='escaped';
export const needsHelp = (u:Unit) => u.state==='restrained'||u.state==='down';
export type Order = { target:string; helper:string };
export type Jump = { from:Point; to:Point; progress:number };

export function landing(u:Point) {
  for(const b of BLOCKS) {
    if(b.kind!=='lowWall') continue;
    const vertical=b.x1-b.x0<b.z1-b.z0;
    const across=vertical ? u.x : u.z, along=vertical ? u.z : u.x;
    const lo=vertical?b.x0:b.z0, hi=vertical?b.x1:b.z1;
    if(along<(vertical?b.z0:b.x0)+.35 || along>(vertical?b.z1:b.x1)-.35) continue;
    if(across<lo-1.12 || across>hi+1.12 || (across>=lo && across<=hi))continue;
    const end=across<lo?hi+.82:lo-.82;
    const x=vertical?end:u.x, z=vertical?u.z:end;
    const [rx,rz]=resolveCollision(x,z);
    if(isWalkable(x,z) && Math.hypot(x-rx,z-rz)<.001)return {x,z};
  }
  return null;
}

export function soundTarget(u:Unit) {
  let target={x:u.x,z:u.z};
  for(let i=.5;i<=9;i+=.5){
    const x=u.x+Math.sin(u.rot)*i, z=u.z+Math.cos(u.rot)*i;
    if(!hasLineOfSight(u.x,u.z,x,z))break;
    if(isWalkable(x,z))target={x,z};
  }
  return target;
}

export function waypoint(u:Point,target:Point) {
  const path=findPath(u.x,u.z,target.x,target.z);
  let x=u.x,z=u.z,metres=0;
  for(const p of path){metres+=Math.hypot(x-p[0],z-p[1]);[x,z]=p}
  const [nx,nz]=path[0]??[target.x,target.z];
  return {bearing:Math.atan2(nx-u.x,u.z-nz),metres:metres||range(u,target)};
}
