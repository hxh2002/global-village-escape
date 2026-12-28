import {visibility} from '../engine/spatial'
import { WORLD, sightBlocked } from '../world/MapData';

export const N = 320;                                   // 0.25 世界单位 / 格
export const CELL = (WORLD.max - WORLD.min) / N;
const RAYS = 720;                                // 远端相邻射线间距 < 0.25，栅格不会漏格
const STEP = 0.2;

// Both renderers use the same visibility rays, including the first solid
// obstacle. Visibility of individual actors still belongs to GameLogic.
export const castVision=visibility({min:WORLD.min,size:N,cell:CELL,rays:RAYS,step:STEP,blocked:sightBlocked})
