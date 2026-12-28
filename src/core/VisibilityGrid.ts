import { WORLD, sightBlocked } from '../world/MapData';

export const N = 320;                                   // 0.25 世界单位 / 格
export const CELL = (WORLD.max - WORLD.min) / N;
const RAYS = 720;                                // 远端相邻射线间距 < 0.25，栅格不会漏格
const STEP = 0.2;

// Both renderers use the same visibility rays, including the first solid
// obstacle. Visibility of individual actors still belongs to GameLogic.
export function castVision(next:Float32Array|Uint8Array,px:number,pz:number,far:number){
  next.fill(0);
  for (let i = 0; i < RAYS; i++) {
    const a = (i / RAYS) * Math.PI * 2;
    const dx = Math.cos(a), dz = Math.sin(a);
    let inBlock = false;
    for (let r = 0; r <= far; r += STEP) {
      const x = px + dx * r, z = pz + dz * r;
      const gx = Math.floor((x - WORLD.min) / CELL), gz = Math.floor((z - WORLD.min) / CELL);
      if (gx < 0 || gz < 0 || gx >= N || gz >= N) break;
      // Keep the facing wall lit without revealing the room beyond.
      const blocked=sightBlocked(x,z);
      if(inBlock&&!blocked)break;
      next[gz*N+gx]=1;
      inBlock=blocked;
    }
  }
}
