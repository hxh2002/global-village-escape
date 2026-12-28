/**
 * MapData.ts — 第七示范村·转运站 地图数据（唯一数据源）
 *
 * 渲染（WorldBuilder）、碰撞、视线、AI寻路全部读取本文件，
 * 对应设定集 §10.1「碰撞、可见性、路径和任务数据共用」。
 *
 * 坐标：x 东正 / z 南正，单位=世界单位(≈1米)。北侧是铁路。
 */

import { partitions } from './Levels';

export type BlockKind =
  | 'partition' | 'wagon'
  | 'house' | 'warehouse' | 'station' | 'committee' | 'shedWall'
  | 'lowWall' | 'fence' | 'crates' | 'tower' | 'waterTower' | 'kiosk';

export interface Block {
  kind: BlockKind;
  x0: number; z0: number; x1: number; z1: number;
  h: number;           // 视觉高度
  blocksSight: boolean;
  seed?: number;
}

export interface Spot { id: string; x: number; z: number; rot?: number; label?: string }

export const WORLD = { min: -40, max: 40, north:-29, south:29 } as const;

// The railway continues past the north fence. Its centreline and the
// playable limit are distinct from the edge of the ground texture.
export const NORTH_FENCE=WORLD.north+1.6
export const RAIL_Z=-25.4
export const WAGONS=[-11,-.5,10,20.5].map(x=>{
  const flat=x===20.5,dx=flat?4:4.2,dz=flat?1.3:1.4
  return {x,flat,x0:x-dx,x1:x+dx,z0:RAIL_Z-dz,z1:RAIL_Z+dz}
})

// ── 实心障碍 ────────────────────────────────────────────────────────
const B = (kind: BlockKind, x0: number, z0: number, x1: number, z1: number, h: number, blocksSight = true, seed = 0): Block =>
  ({ kind, x0, z0, x1, z1, h, blocksSight, seed });

export let BLOCKS: Block[] = [
  // 北：站房（电报所在其南侧门廊）
  B('station',    11, -20, 20, -13, 4.2, true, 1),
  // 旧仓库 A / B，中间是装卸巷
  B('warehouse', -23, -15, -13, -6, 5.0, true, 2),
  // 乙仓改成双向穿堂，东西两区为错层建筑
  ...partitions.map(p=>B('partition',p.x0,p.z0,p.x1,p.z1,p.style==='wall'?3.2:1.15,true)),
  ...WAGONS.map(w=>B('wagon',w.x0,w.z0,w.x1,w.z1,w.flat?1.2:3.9,!w.flat)),
  B('house',-37,-19,-31,-13,3.4,true,19),
  B('house',31,-19,37,-14,3.3,true,20),
  B('house',-36,-9,-31,-4,3,true,22),
  B('house',30,-8,36,-4,3,true,23),
  B('crates',-35.5,5,-33.5,6.5,1.6,true,37),
  B('crates',36.5,21,38,22.5,1.6,true,38),
  B('lowWall',-38,-11,-33,-10.5,1.1,false),
  B('lowWall',27,-17,27.5,-12,1.1,false),
  B('lowWall',-31,21,-26,21.5,1.1,false),
  B('lowWall',31,23,35,23.5,1.1,false),
  // 村委会（后院在其南侧）
  B('committee',   6, 4.6,  14,  8, 4.0, true, 4),
  // 维修车间：只有北墙与西墙，南侧敞开
  // （西墙从 z=3.6 起，与北墙首尾相接而不重叠：重叠会让两块墙的侧面/顶面共面，渲染时互相闪烁；
  //   两者的并集与原来完全一致，碰撞、寻路、视线都不受影响）
  B('shedWall',  -21,   3, -11, 3.6, 3.2, true),
  B('shedWall',  -21, 3.6, -20.4, 11, 3.2, true),
  // 民居
  B('house', -28, -10, -23.8, -5, 3.0, true, 11),
  B('house',  18, -8.7,  24, -3.7, 3.0, true, 12),
  B('house',  18,  14,  23,  19, 3.0, true, 13),
  B('house',  -8.5,14, -3.5, 19, 3.0, true, 14),
  B('house',  3.6, 15, 8.6, 20, 3.0, true, 15),
  B('house', -24,  14.5, -19, 19.5, 3.0, true, 16),
  B('house', -16,  21, -11,  26, 3.0, true, 17),
  B('house',  12,  22.5, 17, 26.5, 3.0, true, 18),
  // 地标
  B('waterTower', -21.5,-22,-18.5,-19, 8.0, true),
  B('tower',       24,  22,  26,  24, 10.0, false),
  B('kiosk',       -5.8,4.8,-3.8,6.8, 2.4, true, 21),
  // 矮墙：挡路不挡视线（村委会后院围墙、车站隔离墙）
  B('lowWall',  6,   8,  6.4, 13, 1.1, false),
  B('lowWall', 13.6, 8,  14,  13, 1.1, false),
  // 后院南墙的两段：各自从竖墙的内侧边起，避免与竖墙在转角处重叠（共面闪烁）
  B('lowWall',  6.4, 12.6, 8.5, 13, 1.1, false),
  B('lowWall', 11.5, 12.6, 13.6, 13, 1.1, false),
  B('lowWall', -14, -19, -6, -18.6, 1.1, false),
  B('lowWall', 22, -11, 27, -10.6, 1.1, false),
  // 货箱堆（挡视线的小掩体）
  B('crates', -17.5,-4.8,-16.2,-3.5, 1.6, true, 31),
  B('crates',  4.2, -6.1, 5.5, -4.8, 1.3, true, 32),
  B('crates',   9.5,-8.9,11,-7.4, 1.6, true, 33),
  B('crates', -14.5,  15.5, -13, 17, 1.4, true, 34),
  B('crates',  21.5,   5, 23, 6.5, 1.5, true, 35),
  B('crates', -24.5,   7, -23, 8.5, 1.4, true, 36),
];

// ── 可交互点 ────────────────────────────────────────────────────────
export const TASKS: Spot[] = [
  { id: 'task_0', x:  15.5, z: -11.6, rot: 0,          label: '站内电报机' },
  { id: 'task_1', x:-4, z:-13, rot:0, label:'乙仓交接台' },
  { id: 'task_2', x: -10,   z: -21,   rot: 0,          label: '信号控制箱' },
  { id: 'task_3', x:-34.5,z:11,rot:0,label:'泵房 B1 总闸' },
  { id: 'task_4', x:31,z:11.5,rot:0,label:'东楼 2F 档案室' },
  { id: 'task_5', x:  21,   z:  24.5, rot: Math.PI,    label: '广播站计时器' },
];

export const EXITS: Spot[] = [
  { id: 'exit_a', x: -26, z: NORTH_FENCE+1.3, label: '货运便门' },
  { id: 'exit_b', x: WORLD.max-1.3, z: 0,   label: '东镇公路闸口' },
];

// The lever is inside the playable area. The leaves and fence meet on
// the actual collision limit, so a closed gate has no walkable rear side.
export const GATE_HALF=2.6
export function gateFrame(id:string){
  const e=EXITS.find(e=>e.id===id)!
  return id==='exit_a'?{x:e.x,z:NORTH_FENCE,turn:0}:{x:WORLD.max,z:e.z,turn:Math.PI/2}
}
const {min:west,max:east,south}=WORLD
const north=gateFrame('exit_a'),side=gateFrame('exit_b')
export const FENCE_SEGMENTS:[number,number,number,number][]=[
  [west,NORTH_FENCE,north.x-GATE_HALF,NORTH_FENCE],
  [north.x+GATE_HALF,NORTH_FENCE,east,NORTH_FENCE],
  [east,NORTH_FENCE,east,side.z-GATE_HALF],
  [east,side.z+GATE_HALF,east,south],
  [west,NORTH_FENCE,west,south],
  [west,south,east,south],
]

export const LOCKERS: Spot[] = [
  { id: 'locker_0', x:-7.4,z:-5.05,rot:0 },
  { id: 'locker_1', x:13.6,z:-3.7,rot:0 },
  { id: 'locker_2', x:-22.1,z:4.2,rot:Math.PI },
  { id: 'locker_3', x:25.1,z:-6.2,rot:Math.PI/2 },
  { id: 'locker_4', x:-5.4,z:13, rot: Math.PI },
  { id: 'locker_5', x:-14.2,z:-15.8,rot:Math.PI },
  { id:'locker_6', x:34.55,z:12.8,rot:Math.PI },
  { id:'locker_7', x:-25.2,z:16.7,rot:-Math.PI/2 },
  { id:'locker_8', x:-7.75,z:-8,rot:Math.PI/2 },
];

/** 拘束站：临时登记与等待转运设施（设定集 §8.4） */
export const RESTRAINTS: Spot[] = [
  { id: 'post_0', x:  4.5, z: -9,  label: '临时登记桩' },
  { id: 'post_1', x: -9,   z: 22,  label: '临时登记桩' },
  { id: 'post_2', x: 19,   z: 11,  label: '临时登记桩' },
];

export const LAMPS: Spot[] = [
  { id:'l10',x:-35,z:3.4 }, { id:'l11',x:35,z:3.4 },
  { id:'l12',x:30.5,z:24.6 }, { id:'l13',x:-32,z:24.6 },
  { id:'l14',x:29,z:-11 }, { id:'l15',x:-26.7,z:-3.5 },
  { id: 'l0', x:  3.4, z: -3.4 }, { id: 'l1', x: -3.4, z: 3.4 },
  { id: 'l2', x:  3.4, z: -14 },  { id: 'l3', x:-13.35,z:-4.1 },
  { id: 'l4', x: 11.8, z: -3.5 }, { id: 'l5', x: -3.4, z: 11 },
  { id: 'l6', x:20.8,z:-13.5 },{ id: 'l7', x: -19, z: -4.6 },
  { id: 'l8', x:  3.4, z: 24 },   { id: 'l9', x: 24,  z: 3.4 },
];

export const CIV_SPAWNS: [number, number][] = [[-4, 26], [-1, 27.5], [2, 26], [6, 27.5]];
export const CUSTODIAN_SPAWN: [number, number] = [4, -17];

// 一条贯通的东西主街。北段让出乙仓外墙，西北货道绕开民居，
// 南侧三条步道分别接车间、中庭和广播站。路口共享边界。
const gravel=(x0:number,z0:number,x1:number,z1:number)=>({x0,z0,x1,z1,kind:'gravel' as const})
export const ROADS: { x0:number; z0:number; x1:number; z1:number; kind:'cobble'|'gravel' }[]=[
  {x0:-2.6,z0:-4,x1:2.6,z1:29,kind:'cobble'},
  {x0:-1.5,z0:-19.4,x1:2.6,z1:-4,kind:'cobble'},
  {x0:-40,z0:-2.6,x1:40,z1:2.6,kind:'cobble'},
  gravel(-12.1,-18,-9.6,-2.6),
  gravel(-22.5,-18,-1.5,-16.55),
  gravel(2.6,-12.45,10,-9.65),
  gravel(10,-10.9,21.25,-9.65),
  gravel(-30.5,-12.8,-28.5,-2.6),
  gravel(-28.5,-12.8,-24.8,-10.65),
  gravel(-27.2,NORTH_FENCE,-24.8,-12.8),
  gravel(-10.3,2.6,-8.3,11.6),
  gravel(-25.35,11.6,-6.4,13.4),
  gravel(-18.5,13.4,-16.55,27.4),
  gravel(15,2.6,17.1,20),
  gravel(15,20,22.2,21.8),
  gravel(20.1,21.8,22.2,23.8),
  gravel(9.1,12.75,10.9,20.85),
  gravel(2.6,20.85,10.9,22.65),
]
export const PLATFORM = { x0: -16, z0: -23, x1: 10, z1: -19.4, h: 0.55 };


// ── 碰撞 ────────────────────────────────────────────────────────────
export const UNIT_RADIUS = 0.38;

/** 圆形单位与所有障碍的推出式碰撞，返回修正后坐标 */
export function resolveCollision(x: number, z: number, r = UNIT_RADIUS): [number, number] {
  for (let pass = 0; pass < 2; pass++) {
    for (const b of BLOCKS) {
      const cx = Math.max(b.x0, Math.min(x, b.x1));
      const cz = Math.max(b.z0, Math.min(z, b.z1));
      const dx = x - cx, dz = z - cz;
      const d2 = dx * dx + dz * dz;
      if (d2 >= r * r) continue;
      if (d2 > 1e-8) {
        const d = Math.sqrt(d2), push = r - d;
        x += (dx / d) * push; z += (dz / d) * push;
      } else {
        // 圆心在盒内：沿最短轴推出
        const l = x - b.x0, rr = b.x1 - x, t = z - b.z0, bb = b.z1 - z;
        const m = Math.min(l, rr, t, bb);
        if (m === l) x = b.x0 - r; else if (m === rr) x = b.x1 + r;
        else if (m === t) z = b.z0 - r; else z = b.z1 + r;
      }
    }
  }
  x = Math.max(WORLD.min + r, Math.min(WORLD.max - r, x));
  z = Math.max(NORTH_FENCE + r, Math.min(WORLD.south - r, z));
  return [x, z];
}

// ── 导航网格（0.5单位格）+ 视线 ───────────────────────────────────────
const CELL = 0.5;
const N = Math.round((WORLD.max - WORLD.min) / CELL); // square atlas, clipped to the station bounds
let walk = new Uint8Array(N * N);   // 1 = 可走
let sight = new Uint8Array(N * N);  // 1 = 挡视线

function bake() {
  const pad = UNIT_RADIUS + 0.05;
  for (let gz = 0; gz < N; gz++) for (let gx = 0; gx < N; gx++) {
    const x = WORLD.min + (gx + 0.5) * CELL, z = WORLD.min + (gz + 0.5) * CELL;
    let ok = z > NORTH_FENCE + pad && x > WORLD.min + pad && x < WORLD.max - pad && z < WORLD.south - pad;
    let blk = false;
    for (const b of BLOCKS) {
      if (x > b.x0 - pad && x < b.x1 + pad && z > b.z0 - pad && z < b.z1 + pad) ok = false;
      if (b.blocksSight && x > b.x0 && x < b.x1 && z > b.z0 && z < b.z1) blk = true;
    }
    walk[gz * N + gx] = ok ? 1 : 0;
    sight[gz * N + gx] = blk ? 1 : 0;
  }
}
bake()

// Each district has a cached collision and visibility grid. Legacy world
// queries read the live bindings above. Scope them to one synchronous
// simulation/render call and restore even if a nested preview fails.
const original={blocks:BLOCKS,walk,sight}
const grids=new WeakMap<readonly Block[],typeof original>()
export function withinLayout<T>(extra:readonly Block[],visit:()=>T):T{
  let next=extra.length?grids.get(extra):original
  if(next?.blocks===BLOCKS)return visit()
  const prior={blocks:BLOCKS,walk,sight}
  try{
    if(!next){
      BLOCKS=original.blocks.concat(extra)
      walk=new Uint8Array(N*N);sight=new Uint8Array(N*N)
      bake()
      next={blocks:BLOCKS,walk,sight}
      grids.set(extra,next)
    }else{
      BLOCKS=next.blocks;walk=next.walk;sight=next.sight
    }
    return visit()
  }finally{
    BLOCKS=prior.blocks;walk=prior.walk;sight=prior.sight
  }
}

const toG = (v: number) => Math.max(0, Math.min(N - 1, Math.floor((v - WORLD.min) / CELL)));
const fromG = (g: number) => WORLD.min + (g + 0.5) * CELL;

export function isWalkable(x: number, z: number): boolean { return walk[toG(z) * N + toG(x)] === 1; }

/** 该点是否被"挡视线"的障碍占据（渲染层做有限视野遮罩用；与 hasLineOfSight 共用同一张网格） */
export function sightBlocked(x: number, z: number): boolean { return sight[toG(z) * N + toG(x)] === 1; }

/** 视线检测：两点之间是否被挡视线的障碍遮蔽 */
export function hasLineOfSight(ax: number, az: number, bx: number, bz: number): boolean {
  const dx = bx - ax, dz = bz - az;
  const steps = Math.ceil(Math.hypot(dx, dz) / (CELL * 0.6));
  for (let i = 1; i < steps; i++) {
    const t = i / steps;
    if (sight[toG(az + dz * t) * N + toG(ax + dx * t)]) return false;
  }
  return true;
}

/** 两点之间是否可直线行走（用于路径平滑） */
function clearWalk(ax: number, az: number, bx: number, bz: number): boolean {
  const dx = bx - ax, dz = bz - az;
  const steps = Math.ceil(Math.hypot(dx, dz) / (CELL * 0.5));
  for (let i = 1; i <= steps; i++) {
    const t = i / steps;
    if (!walk[toG(az + dz * t) * N + toG(ax + dx * t)]) return false;
  }
  // An open grid sample can sit up to half a cell nearer a wall than
  // its centre. Reject shortcuts whose swept shoulders graze a corner.
  return clearsBlocks(ax,az,bx,bz,UNIT_RADIUS);
}

function clearsBlocks(ax:number,az:number,bx:number,bz:number,pad:number){
  const x0=Math.min(ax,bx),x1=Math.max(ax,bx),z0=Math.min(az,bz),z1=Math.max(az,bz);
  const nx=bz-az,nz=ax-bx;
  for(const b of BLOCKS){
    if(x1<=b.x0-pad||x0>=b.x1+pad||z1<=b.z0-pad||z0>=b.z1+pad)continue;
    const offset=nx*(b.x0+b.x1-2*ax)+nz*(b.z0+b.z1-2*az);
    if(Math.abs(offset)<=Math.abs(nx)*(b.x1-b.x0+2*pad)+Math.abs(nz)*(b.z1-b.z0+2*pad))return false;
  }
  return true;
}

function nearestWalkable(gx: number, gz: number): [number, number] {
  if (walk[gz * N + gx]) return [gx, gz];
  for (let r = 1; r < 12; r++) {
    for (let dz = -r; dz <= r; dz++) for (let dx = -r; dx <= r; dx++) {
      const x = gx + dx, z = gz + dz;
      if (x < 0 || z < 0 || x >= N || z >= N) continue;
      if (walk[z * N + x]) return [x, z];
    }
  }
  return [gx, gz];
}

/** 仅给 AI 在接近拐角时试探下一段。用线段法向和两个世界轴检查
 * 膨胀后的墙体，防止格心可走但角色肩部擦墙。原路线和目标保持不变。 */
export function cornerAim(x:number, z:number, corner:[number,number], next:[number,number]) {
  const [cx,cz] = corner;
  const distance = Math.hypot(cx-x,cz-z);
  if (distance >= 1.2) return corner;
  const dx = next[0]-cx, dz = next[1]-cz;
  const len = Math.hypot(dx,dz);
  if (len < .05 || (cx-x)*dx+(cz-z)*dz < -.45*distance*len) return corner;
  // 前瞄点保持在 moveTo 的 0.35 米到达圈内，不能绕过尚未消费的路径点。
  const t = Math.min(1,.28/len,(1.2-distance)*.6/len);
  const tx = cx+dx*t, tz = cz+dz*t;
  if(!clearsBlocks(x,z,tx,tz,UNIT_RADIUS+.04))return corner;
  return [tx,tz] as [number,number];
}

// A* 用的复用缓冲
const gScore = new Float32Array(N * N);
const came = new Int32Array(N * N);
const stamp = new Uint32Array(N * N);
const closedStamp = new Uint32Array(N * N);
let curStamp = 1;

/** A* 寻路，返回平滑后的世界坐标路径点（不含起点）；失败返回 [] */
export function findPath(ax: number, az: number, bx: number, bz: number): [number, number][] {
  if (clearWalk(ax, az, bx, bz)) return [[bx, bz]];
  const [sx, sz] = nearestWalkable(toG(ax), toG(az));
  const [tx, tz] = nearestWalkable(toG(bx), toG(bz));
  const start = sz * N + sx, goal = tz * N + tx;
  curStamp++;
  // 二叉堆
  const heap: number[] = []; const fh: number[] = [];
  const push = (n: number, f: number) => {
    heap.push(n); fh.push(f);
    let i = heap.length - 1;
    while (i > 0) {
      const p = (i - 1) >> 1;
      if (fh[p] <= fh[i]) break;
      [heap[p], heap[i]] = [heap[i], heap[p]]; [fh[p], fh[i]] = [fh[i], fh[p]]; i = p;
    }
  };
  const pop = (): number => {
    const top = heap[0];
    const ln = heap.pop()!, lf = fh.pop()!;
    if (heap.length) {
      heap[0] = ln; fh[0] = lf;
      let i = 0;
      for (;;) {
        const l = i * 2 + 1, r = l + 1; let m = i;
        if (l < heap.length && fh[l] < fh[m]) m = l;
        if (r < heap.length && fh[r] < fh[m]) m = r;
        if (m === i) break;
        [heap[m], heap[i]] = [heap[i], heap[m]]; [fh[m], fh[i]] = [fh[i], fh[m]]; i = m;
      }
    }
    return top;
  };
  const h = (n: number) => { const x = n % N, z = (n / N) | 0; const dx = Math.abs(x - tx), dz = Math.abs(z - tz); return Math.max(dx, dz) + 0.414 * Math.min(dx, dz); };
  stamp[start] = curStamp; gScore[start] = 0; came[start] = -1;
  push(start, h(start));
  let found = false, iter = 0;
  while (heap.length && iter++ < N*N*2) {
    const cur = pop();
    if (cur === goal) { found = true; break; }
    if (closedStamp[cur] === curStamp) continue;
    closedStamp[cur] = curStamp;
    const cx = cur % N, cz = (cur / N) | 0;
    for (let dz = -1; dz <= 1; dz++) for (let dx = -1; dx <= 1; dx++) {
      if (!dx && !dz) continue;
      const nx = cx + dx, nz = cz + dz;
      if (nx < 0 || nz < 0 || nx >= N || nz >= N) continue;
      const nb = nz * N + nx;
      if (!walk[nb]) continue;
      if (dx && dz && (!walk[cz * N + nx] || !walk[nz * N + cx])) continue; // 不切角
      const g = gScore[cur] + (dx && dz ? 1.414 : 1);
      if (stamp[nb] === curStamp && g >= gScore[nb]) continue;
      stamp[nb] = curStamp; gScore[nb] = g; came[nb] = cur;
      push(nb, g + h(nb));
    }
  }
  if (!found) return [];
  const raw: [number, number][] = [];
  for (let n = goal; n !== -1 && n !== start; n = came[n]) raw.push([fromG(n % N), fromG((n / N) | 0)]);
  raw.reverse();
  // Keep the safe entry cell when approaching a corner or a snapped target.
  if (isWalkable(bx,bz)) raw.push([bx,bz]);
  if (!raw.length) return [[fromG(tx),fromG(tz)]];
  // 视线平滑
  const out: [number, number][] = [];
  let ox = ax, oz = az, i = 0;
  while (i < raw.length) {
    let j = raw.length - 1;
    while (j > i && !clearWalk(ox, oz, raw[j][0], raw[j][1])) j--;
    out.push(raw[j]); [ox, oz] = raw[j]; i = j + 1;
  }
  return out;
}
