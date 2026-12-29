import {recordsDesk} from './StationInstruments';
import type { Foundry } from './Landmarks';
import { box, cyl, stationMetalwork, eaves, streets } from './StationCraft';
/**
 * WorldBuilder.ts — 由 MapData 生成第七示范村·转运站的全部可见场景
 *
 * 设计原则（设定集 §9.1/§9.2）：
 *  - 建筑轮廓优先于装饰；大块遮挡在小屏上必须读得懂
 *  - 日常生活痕迹：晾衣绳、自行车、长凳、告示栏、盆栽、亮着灯的窗
 *  - 村镇暖光 vs 工业设施冷光；不全靠灰雾与暗色
 *
 * 性能：静态网格按遮挡区域与活动轴合并，图集与顶点属性保留材质差异，
 *      光源只登记为 Emitter，由渲染器的光源池按距离分配真实 PointLight。
 */
import * as THREE from 'three';
import {cutaway,type Cutaway} from './Cutaway';
import { interiors } from './Interiors';
import { elevation, substation, stairs, inside } from './Levels';
import { roadside } from './Roadside';
import { canopy } from './Canopy';
import { mergeGeometries } from 'three/examples/jsm/utils/BufferGeometryUtils.js';
import {
  BLOCKS, TASKS, EXITS, LOCKERS, RESTRAINTS, LAMPS, ROADS, PLATFORM, RAIL_Z, WAGONS, FENCE_SEGMENTS, gateFrame, GATE_HALF, type Block,
} from './MapData';
import { MP, mat, glow } from '../art/Mat';
import { WorldBatch, bakeOcclusion } from './WorldBatch';
import {
  houseTrim, warehouseTrim, stationTrim, hedge, pipeRun, pipeUp, manhole, pallet, tarp, poleGear,
  windsock, pendulum, fan, semaphore, valve, gauge, hangingLamp, flow, type Animator,
} from './WorldDetail';

export interface Emitter {
  id: string; x: number; y: number; z: number;
  color: THREE.Color; intensity: number; distance: number;
  flicker: number;         // 0=稳定，>0 闪烁强度
  priority: number;        // 越大越优先分配真实光源
  on: boolean;
}

export interface Cover { x0: number; z0: number; x1: number; z1: number; h: number }
export type Occluder = Cutaway;

export interface ConsoleHandle { id: string; group: THREE.Group; lamp: THREE.Mesh; lockBars: THREE.Object3D; emitter: Emitter; operate:(progress:number,active:boolean,time:number,sending:boolean)=>void }
export interface GateHandle { id: string; leafA: THREE.Object3D; leafB: THREE.Object3D; lampR: THREE.Mesh; lampG: THREE.Mesh; emitter: Emitter; lever: THREE.Object3D; axis: 'x' | 'z' }
export interface LockerHandle { id: string; door: THREE.Object3D; open: number }
export interface PostHandle { id: string; lamp: THREE.Mesh; ring: THREE.Mesh; emitter: Emitter }

export interface World {
  root: THREE.Group;
  updateLOD(x: number, z: number, radius: number): void;
  dispose(): void;
  emitters: Emitter[];
  occluders: Occluder[];
  covers: Cover[];
  consoles: Map<string, ConsoleHandle>;
  gates: Map<string, GateHandle>;
  lockers: Map<string, LockerHandle>;
  posts: Map<string, PostHandle>;
  windows: { mesh: THREE.Mesh; base: number }[];
  beacon: THREE.Mesh;
  clockHand: THREE.Object3D;
  hourHand: THREE.Object3D;
  /** 环境动画：每帧由渲染层调用（旗、晾衣、水面、钟摆、烟雾阀…）。可选。 */
  animators?: ((t: number, dt: number) => void)[];
  /** 特效挂点：蒸汽/烟柱、电弧源。可选。 */
  vfx?: { drips: THREE.Vector3[]; steam: { x: number; y: number; z: number }[]; arcs: { x: number; y: number; z: number }[] };
  /** 可行走的高台（站台、门廊、装卸台）：碰撞与寻路不含它们，渲染层据此把角色抬到台面上 */
  slabs?: { x0: number; z0: number; x1: number; z1: number; h: number }[];
}

// ── 小工具 ──────────────────────────────────────────────────────────
function rng(seed: number) { let s = seed | 0; return () => { s = (s + 0x6D2B79F5) | 0; let t = Math.imul(s ^ (s >>> 15), 1 | s); t = (t + Math.imul(t ^ (t >>> 7), 61 | t)) ^ t; return ((t ^ (t >>> 14)) >>> 0) / 4294967296; }; }

/** 两坡屋顶：沿 along 轴的三角棱柱。ridge 给出时在屋脊上压一条脊木 */
function gable(parent: THREE.Object3D, w: number, d: number, rise: number, m: THREE.Material, x: number, y: number, z: number, alongX: boolean, over = 0.35, ridge?: THREE.Material): THREE.Mesh {
  const span = (alongX ? d : w) + over * 2, len = (alongX ? w : d) + over * 2;
  const shape = new THREE.Shape();
  shape.moveTo(-span / 2, 0); shape.lineTo(span / 2, 0); shape.lineTo(0, rise); shape.closePath();
  const g = new THREE.ExtrudeGeometry(shape, { depth: len, bevelEnabled: false });
  g.translate(0, 0, -len / 2);
  if (alongX) g.rotateY(Math.PI / 2);
  // 盒状UV：让瓦片纹理按世界尺寸铺开
  const pos = g.attributes.position, uv = g.attributes.uv;
  for (let i = 0; i < pos.count; i++) {
    const px = pos.getX(i), py = pos.getY(i), pz = pos.getZ(i);
    const slope = Math.hypot(rise, span / 2);
    const end = Math.abs(alongX ? g.attributes.normal.getX(i) : g.attributes.normal.getZ(i)) > 0.99;
    if (end) uv.setXY(i, (alongX ? pz : px) * 0.4, py * 0.4);
    else uv.setXY(i, (alongX ? px : pz) * 0.38, py * slope / rise * 0.38);
  }
  g.computeVertexNormals();
  const mesh = new THREE.Mesh(g, m);
  mesh.position.set(x, y, z); mesh.castShadow = true; mesh.receiveShadow = true;
  parent.add(mesh);
  if (ridge) {
    // 脊木：压在屋脊上，下半截埋进两坡屋面（侧面是竖直面，与斜屋面不共面）；
    // 两端各伸出 3cm，与山墙端面错开
    const rl = len + 0.06;
    const rb = new THREE.Mesh(new THREE.BoxGeometry(alongX ? rl : 0.14, 0.14, alongX ? 0.14 : rl), ridge);
    rb.position.set(x, y + rise, z); rb.castShadow = true; rb.receiveShadow = true;
    parent.add(rb);
  }
  return mesh;
}
/** 给 BoxGeometry 设置按世界尺寸的 UV（贴图密度一致） */
function worldUV(mesh: THREE.Mesh, scale = 0.5) {
  const g = mesh.geometry as THREE.BufferGeometry;
  const p = g.attributes.position, n = g.attributes.normal, uv = g.attributes.uv;
  const s = mesh.scale;
  for (let i = 0; i < p.count; i++) {
    const x = p.getX(i) * s.x, y = p.getY(i) * s.y, z = p.getZ(i) * s.z;
    const nx = Math.abs(n.getX(i)), ny = Math.abs(n.getY(i));
    if (ny > 0.5) uv.setXY(i, x * scale, z * scale);
    else if (nx > 0.5) uv.setXY(i, z * scale, y * scale);
    else uv.setXY(i, x * scale, y * scale);
  }
  uv.needsUpdate = true;
}

const WINDOW_ON = 0xF0B862, WINDOW_OFF = 0x1c2530;

// ── 主构建 ──────────────────────────────────────────────────────────
export function buildWorld(facades: 0 | 1 | 2 = 0, edition: 'story' | 'voxel' = 'story'): World {
  const root = new THREE.Group();
  root.name = 'world';
  const statics = new THREE.Group();
  const batch = new WorldBatch(), ao = bakeOcclusion();
  const drips: THREE.Vector3[] = [];
  const emitters: Emitter[] = [];
  const occluders:Occluder[]=[];
  let tower:Occluder|undefined, station:Occluder|undefined;
  const covers: Cover[] = [];
  const windows: { mesh: THREE.Mesh; base: number }[] = [];
  const R = rng(707);
  const animators: Animator[] = [];
  const steamPts: { x: number; y: number; z: number }[] = [];
  const arcPts: { x: number; y: number; z: number }[] = [];
  const slabs: { x0: number; z0: number; x1: number; z1: number; h: number }[] = [];

  interface EmitterSpec { id: string; x: number; y: number; z: number; color: number; intensity?: number; distance?: number; flicker?: number; priority?: number; on?: boolean }
  const addEmitter = (e: EmitterSpec) => {
    const em: Emitter = {
      id: e.id, x: e.x, y: e.y, z: e.z, color: new THREE.Color(e.color), intensity: e.intensity ?? 1.6,
      distance: e.distance ?? 8, flicker: e.flicker ?? 0, priority: e.priority ?? 1, on: e.on ?? true,
    };
    emitters.push(em); return em;
  };

  // 亮窗和窗框一起烘焙，遮挡淡出时不会留下悬空的窗。保留定位数据供地面窗光投射。
  const winOn = glow(WINDOW_ON, 1.25);
  const winOff = mat('winOff', { color: WINDOW_OFF, rough: 0.15, metal: 0.4, rim: 0 });
  const addWindow = (frameParent: THREE.Object3D, x: number, y: number, z: number, ry: number, w = 0.7, h = 0.9, lit = R() < 0.55, shutters = false, sill = true) => {
    const g = new THREE.Group(); g.position.set(x, y, z); g.rotation.y = ry; frameParent.add(g);
    const frame = MP.color(0x3a2c20);
    box(g, w + 0.16, 0.08, 0.1, frame, 0, -h / 2 - 0.04, 0.02);
    box(g, w + 0.16, 0.06, 0.08, frame, 0, h / 2 + 0.03, 0.01);
    box(g, 0.05, h, 0.06, frame, 0, 0, 0.02);
    box(g, w, 0.05, 0.05, frame, 0, h * 0.15, 0.02);   // 横档比竖档薄 1cm：两者在十字交叉处不共面
    // 窗台：比下框宽出 5cm、向外挑出 7cm；顶面比下框底面低 5mm，不与下框共面
    if (sill) box(g, w + 0.26, 0.05, 0.16, frame, 0, -h / 2 - 0.11, 0.06);
    // 百叶：只在民居上开，窗两侧各一片。面板正面比窗框正面多挑出 5mm（否则与上下框正面共面）
    if (shutters) for (const s of [-1, 1]) box(g, 0.2, h + 0.06, 0.04, frame, s * (w / 2 + 0.14), 0, 0.035);
    const pane = new THREE.Mesh(new THREE.PlaneGeometry(w, h), lit ? winOn : winOff);
    pane.position.set(x, y, z); pane.rotation.y = ry;
    const off = new THREE.Vector3(0, 0, 0.005).applyAxisAngle(new THREE.Vector3(0, 1, 0), ry);
    pane.position.add(off);
    pane.castShadow = false; frameParent.add(pane);
    if (lit) windows.push({ mesh: pane, base: 1 });
    return lit;
  };

  // ── 地面 ──
  const roads = new Map<THREE.MeshStandardMaterial, THREE.BufferGeometry[]>();
  const road = (w: number, d: number, m: THREE.MeshStandardMaterial, x: number, y: number, z: number, scale: number) => {
    const g = new THREE.PlaneGeometry(w, d).rotateX(-Math.PI / 2).translate(x, y, z);
    const pos = g.getAttribute('position'), uv = g.getAttribute('uv'), uv1 = uv.clone();
    for (let i = 0; i < pos.count; i++) {
      uv.setXY(i, pos.getX(i) / scale, -pos.getZ(i) / scale);
      uv1.setXY(i, pos.getX(i) / 80 + 0.5, pos.getZ(i) / 80 + 0.5);
    }
    g.setAttribute('uv1', uv1);
    m.aoMap = ao;
    if (!roads.has(m)) roads.set(m, []);
    roads.get(m)!.push(g);
  };
  // Split terrain at every edge of the B1 stairwell. No transparent
  // ground plane or depth-only mask above the basement.
  const voids=[substation,...stairs.filter(s=>s.room===substation)];
  const cuts=[...new Set([-55,55,...voids.flatMap(r=>[r.z0,r.z1])])].sort((a,b)=>a-b);
  const earth=batch.terrain();
  for(let i=1;i<cuts.length;i++){
    const d=cuts[i]-cuts[i-1], z=cuts[i]-d/2;
    const hole=voids.find(r=>r.z0<z && r.z1>z);
    for(const [a,b] of hole?[[-55,hole.x0],[hole.x1,55]]:[[-55,55]])
      road(b-a,d,earth,(a+b)/2,0,z,4);
  }
  // 路缘石：只铺在"没有其它道路横穿"的路段上。
  // 路口处两条路相交，如果路缘整条铺过去，既会横在别的路面上（视觉错误），
  // 又会与另一条路的路缘在交点处共面重叠 → 渲染时来回闪烁。
  const kerbRuns = (r: typeof ROADS[number], line: number, alongX: boolean): [number, number][] => {
    const a0 = alongX ? r.x0 : r.z0, a1 = alongX ? r.x1 : r.z1;
    const cuts: [number, number][] = [];
    for (const o of ROADS) {
      if (o === r) continue;
      const lo = alongX ? o.z0 : o.x0, hi = alongX ? o.z1 : o.x1;      // 另一条路在垂直方向上的范围
      if (line < lo - 0.15 || line > hi + 0.15) continue;              // 碰不到这条路缘
      cuts.push(alongX ? [o.x0 - 0.12, o.x1 + 0.12] : [o.z0 - 0.12, o.z1 + 0.12]);
    }
    cuts.sort((p, q) => p[0] - q[0]);
    const out: [number, number][] = [];
    let s = a0;
    for (const [c0, c1] of cuts) {
      if (c0 > s + 0.3) out.push([s, Math.min(c0, a1)]);
      s = Math.max(s, c1);
    }
    if (a1 > s + 0.3) out.push([s, a1]);
    return out;
  };
  ROADS.forEach((r, ri) => {
    const w = r.x1 - r.x0, d = r.z1 - r.z0;
    const m = r.kind === 'cobble' ? MP.cobble() : MP.gravel();
    // 每条路错开一点点高度：两条路十字相交时，路面如果完全共面就会互相闪烁
    road(w, d, m, (r.x0 + r.x1) / 2, (r.kind === 'cobble' ? 0.014 : 0.01) + ri * 0.0012, (r.z0 + r.z1) / 2, r.kind === 'cobble' ? 2.5 : 3);
    if (r.kind !== 'cobble') return;
    const kerb = MP.concrete(4, 1);
    if (w < d) {
      for (const [s0, s1] of kerbRuns(r, r.x0, false)) box(statics, 0.18, 0.08, s1 - s0, kerb, r.x0, 0.04, (s0 + s1) / 2);
      for (const [s0, s1] of kerbRuns(r, r.x1, false)) box(statics, 0.18, 0.08, s1 - s0, kerb, r.x1, 0.04, (s0 + s1) / 2);
    } else {
      for (const [s0, s1] of kerbRuns(r, r.z0, true)) box(statics, s1 - s0, 0.08, 0.18, kerb, (s0 + s1) / 2, 0.04, r.z0);
      for (const [s0, s1] of kerbRuns(r, r.z1, true)) box(statics, s1 - s0, 0.08, 0.18, kerb, (s0 + s1) / 2, 0.04, r.z1);
    }
  });
  // 积水轮廓跟随道路，不以规整的圆形贴片叠亮地面。
  const pools: THREE.BufferGeometry[] = [];
  const erode = rng(103);
  for (let i = 0; i < 34; i++) {
    const ri = i % ROADS.length, r = ROADS[ri];
    const x = r.x0 + R() * (r.x1 - r.x0), z = r.z0 + R() * (r.z1 - r.z0);
    const a = 0.35 + R() * 0.8, b = 0.25 + R() * 0.5, angle = R() * Math.PI;
    const g = new THREE.CircleGeometry(1, 22).scale(a, b, 1).rotateZ(angle).rotateX(-Math.PI / 2);
    const pos = g.attributes.position;
    const y = (r.kind === 'cobble' ? 0.014 : 0.01) + ri * 0.0012 + 0.002;
    for (let k = 0; k < pos.count; k++) {
      const v = k === pos.count - 1 ? 1 : k, e = erode() * 0.42 + 0.58;
      if (k !== v) pos.setXYZ(k, pos.getX(v), pos.getY(v), pos.getZ(v));
      else pos.setXYZ(k, THREE.MathUtils.clamp(x + pos.getX(k) * e, r.x0, r.x1), y,
        THREE.MathUtils.clamp(z + pos.getZ(k) * e, r.z0, r.z1));
    }
    pools.push(g);
  }
  const water = new THREE.Mesh(mergeGeometries(pools), MP.puddleRain());
  water.receiveShadow = true; water.material.depthWrite = false;
  root.add(water);
  for (const g of pools) g.dispose();

  // ── 站台与铁路 ──
  {
    const P = PLATFORM, w = P.x1 - P.x0, d = P.z1 - P.z0, cx = (P.x0 + P.x1) / 2, cz = (P.z0 + P.z1) / 2;
    const slab = box(statics, w, P.h, d, MP.concrete(1, 1), cx, P.h / 2, cz); worldUV(slab, 0.35);
    slabs.push({ x0: P.x0, z0: P.z0, x1: P.x1, z1: P.z1, h: P.h });
    box(statics, w, 0.03, 0.14, glow(0xc9a24a, 0.85), cx, P.h + 0.016, P.z0 + 0.25);   // 黄色安全线
    // 站台边：顶面比站台面高出 4mm —— 与站台面完全齐平的话，两者共面会互相闪烁
    box(statics, w + 0.1, 0.104, 0.25, MP.concrete(6, 1), cx, P.h - 0.05, P.z0 + 0.06);  // 站台边
    // 雨棚：铁柱 + 波纹铁皮
    for (let x = P.x0 + 2; x <= P.x1 - 1; x += 4.5) {
      cyl(statics, 0.07, 0.09, 3.1, 6, MP.iron(), x, P.h + 1.55, P.z1 - 0.6);
      box(statics, 0.08, 0.08, 2.4, MP.iron(), x, P.h + 3.05, cz - 0.1);
    }
    // 可通行的整个站台都不能挡住角色，分成三跨单独淡出。
    for (let i = 0; i < 3; i++) {
      const roof = new THREE.Group(), span = (w - 4) / 3, x = cx - 1 + (i - 1) * span;
      const deck = box(roof, span, 0.1, 3.0, i === 1 ? MP.rustMap() : MP.tin(2, 1), x, P.h + 3.15, cz - 0.1);
      deck.rotation.x = 0.06;
      box(roof, span, 0.22, 0.095, MP.iron(), x, P.h + 3.02, cz + 1.4);
      for (const k of [-1, 1]) box(roof, 0.08, 0.1, 3.1, MP.iron(), x + k * (span * 0.5 - 0.05), P.h + 3.2, cz - 0.1).rotation.x = 0.06;
      const cover = batch.bake(roof, true);
      root.add(cover);
      occluders.push(cutaway(cover,{ x0: x - span / 2, z0: cz - 1.6, x1: x + span / 2, z1: cz + 1.4},true));
      for (const side of [-1, 1]) drips.push(new THREE.Vector3(x + side * span * 0.37, P.h + 2.92, cz + 1.42));
    }
    // 长凳、行李推车、时刻牌
    for (const x of [-12, -2, 6]) bench(statics, x, P.h, P.z1 - 0.8, 0);
    luggageCart(statics, -7, P.h, cz);
    const sign = box(statics, 1.6, 1.0, 0.06, MP.sign(), 2.5, P.h + 2.25, P.z1 - 0.61);
    cyl(statics, 0.035, 0.065, 4.65, 6, MP.iron(), -15.2, P.h + 2.325, -19.2);
    cyl(statics, 0.045, 0.07, 2.82, 6, MP.iron(), -10.6, P.h + 1.41, -20.4);
    sign.castShadow = false;
    box(statics, 0.06, 2.2, 0.06, MP.iron(), 1.85, P.h + 1.1, P.z1 - 0.62);
    box(statics, 0.06, 2.2, 0.06, MP.iron(), 3.15, P.h + 1.1, P.z1 - 0.62);
    addEmitter({ id: 'platform_lamp_a', x: -8, y: P.h + 2.9, z: cz, color: 0xffc070, intensity: 1.4, distance: 9, priority: 1 });
    box(statics, 0.3, 0.12, 0.3, glow(0xffd090, 1.5), -8, P.h + 3.05, cz);
    addEmitter({ id: 'platform_lamp_b', x: 4, y: P.h + 2.9, z: cz, color: 0xffc070, intensity: 1.4, distance: 9, priority: 1 });
    box(statics, 0.3, 0.12, 0.3, glow(0xffd090, 1.5), 4, P.h + 3.05, cz);

    // 铁轨：枕木实例化 + 钢轨。枕木横跨轨道（长边沿 z），两根钢轨正好压在它上面
    const sleeperGeo = new THREE.BoxGeometry(0.26, 0.14, 2.3);
    const count = 90;
    const sleepers = new THREE.InstancedMesh(sleeperGeo, MP.woodDark(), count * 2);
    const m4 = new THREE.Matrix4();
    for (let i = 0; i < count; i++) {
      const x = -44 + i * 0.98;
      m4.makeRotationY((R() - 0.5) * 0.05).setPosition(x, 0.07, RAIL_Z); sleepers.setMatrixAt(i, m4);
      m4.makeRotationY((R() - 0.5) * 0.05).setPosition(x, 0.07, RAIL_Z - 3.6); sleepers.setMatrixAt(count + i, m4);
    }
    sleepers.receiveShadow = true; sleepers.castShadow = true;
    root.add(sleepers);
    for (const zz of [RAIL_Z, RAIL_Z - 3.6]) {
      for (const off of [-0.72, 0.72]) box(statics, 90, 0.12, 0.08, MP.iron(), 0, 0.2, zz + off);
      road(90, 3, MP.gravel(), 0, 0.012, zz, 3);
    }
    // 货运车厢（关闭的转运车——设定集 §7.5「不肯停下的转运车」）
    for(const wagon of WAGONS){
      const {x,flat}=wagon;
      const car=new THREE.Group();
      if(flat)flatcar(car,x,RAIL_Z);
      else boxcar(car,x,RAIL_Z,x===-.5?0x3d4a50:0x5a3328,R);
      if(x===-.5)box(car,.16,.16,.08,glow(0x9fe0dc,2),x,3.15,RAIL_Z+1.35);
      const mesh=batch.bake(car,true);
      root.add(mesh);
      const cover=cutaway(mesh,wagon);
      cover.sill=1.16; // the chassis and wheels remain visible
      occluders.push(cover);
    }
    boxcar(statics, 12, RAIL_Z - 3.6, 0x3d4a50, R);
    boxcar(statics, 21.5, RAIL_Z - 3.6, 0x4a3a2c, R);
    // 车厢上的转运标记灯（冷色，非人尺度的设施提示）
    addEmitter({ id: 'wagon_lamp', x: -0.5, y: 3.2, z: RAIL_Z + 1.3, color: 0x78b8b5, intensity: 1.2, distance: 6, priority: 1 });
  }

  for (const [m, geometries] of roads) {
    const mesh = new THREE.Mesh(mergeGeometries(geometries), m);
    mesh.name = 'ground'; mesh.receiveShadow = true;
    root.add(mesh);
    for (const g of geometries) g.dispose();
  }

  // ── 建筑 ──
  for (const b of BLOCKS) if(b.kind!=='partition'&&b.kind!=='wagon')buildBlock(b);
  const foundry:Foundry|undefined=edition==='story'?{fans:[],drips,steam:steamPts,light:addEmitter}:undefined;
  interiors((g,footprint,h,canopy,group)=>{
    const mesh=batch.bake(g,true);
    root.add(mesh);
    if(footprint&&h!==undefined) {
      const shell=cutaway(mesh,footprint,canopy);
      shell.group=group;
      // Share the roof's stipple uniform and LOD. No moving part can
      // remain suspended above the player after the shell opens.
      if(canopy&&foundry){
        for(const {blades,centre,speed} of foundry.fans.splice(0)){
          const hub=batch.bake(blades,false,true);
          hub.material=shell.material;
          hub.position.copy(centre);
          mesh.add(hub);
          animators.push(t=>{hub.rotation.y=speed*t});
        }
      }
      occluders.push(shell);
    }
  },addEmitter,foundry);

  function buildBlock(b: Block) {
    const firstWindow=windows.length,firstShell=occluders.length;
    const g = new THREE.Group();
    const w = b.x1 - b.x0, d = b.z1 - b.z0, cx = (b.x0 + b.x1) / 2, cz = (b.z0 + b.z1) / 2;
    // Reproducible art sets never change collision, AI seeds or task sites.
    const variant=(b.seed ?? 0)+facades;
    const r = rng((b.seed ?? 1) + facades*439);
    switch (b.kind) {
      case 'house': {
        const style = (Math.floor(rng(b.seed ?? 1)() * 3)+facades)%3;
        r();
        const wallM = style === 0 ? MP.plaster(1, 1) : style === 1 ? MP.plank(1, 1) : MP.brick(1, 1);
        const walls = box(g, w, b.h, d, wallM, cx, b.h / 2, cz); worldUV(walls, style === 2 ? 0.45 : 0.4);
        const plinth = box(g, w + 0.06, 0.45, d + 0.06, MP.brick(1, 1), cx, 0.225, cz); worldUV(plinth, 0.45);
        // 三类屋脊：正面老虎窗、山墙气窗、砖宅偏厦。保留相同的碰撞轮廓。
        const alongX = style !== 1 || variant % 2 === 0;
        const rise = 1.48 + r() * 0.46;
        gable(g, w, d, rise, style === 1 ? MP.shingle() : MP.roof(), cx, b.h, cz, alongX, 0.35, MP.woodDark());
        eaves(g, b, alongX, rise, .35);
        if (alongX) {
          const dx = style === 2 ? cx + w * 0.22 : cx - w * 0.19;
          box(g, 1.38, 1.1, 1.44, MP.plank(), dx, b.h + 0.59, b.z1 - 0.79);
          gable(g, 1.38, 1.44, 0.58, MP.tin(), dx, b.h + 1.14, b.z1 - 0.79, false, 0.13, MP.iron());
          box(g, 0.9, 0.54, 0.05, style ? winOff : glow(0xeab170, 0.8), dx, b.h + 0.75, b.z1 - 0.035);
          for (const o of [-0.42, 0, 0.42]) box(g, 0.05, 0.61, 0.075, MP.woodDark(), dx + o, b.h + 0.75, b.z1 - 0.012);
          drips.push(new THREE.Vector3(b.x0 + 0.48, b.h, b.z1 + 0.35), new THREE.Vector3(b.x1 - 0.27, b.h, b.z0 - 0.35));
        } else {
          for (let k = 0; k < 3; k++) box(g, 0.96 - k * 0.18, 0.083, 0.08, MP.woodDark(), cx, b.h + 0.55 + k * 0.16, b.z1 + 0.37);
          for (const dir of [-1, 1]) {
            const span = w / 2 + 0.35;
            box(g, Math.hypot(span, rise), 0.11, 0.14, MP.color(0x764231),
              cx + dir * span / 2, b.h + rise / 2, b.z1 + 0.36).rotation.z = -dir * Math.atan2(rise, span);
            drips.push(new THREE.Vector3(cx + dir * span, b.h, b.z1 - 0.24));
          }
        }
        // 烟囱 + 雨帽（四角短柱撑一块石板）
        const chx = cx + (r() - 0.5) * w * 0.5, chz = cz - (0.12 + r() * 0.16) * d;
        if (b.seed === 12 || b.seed === 15) steamPts.push({ x: chx, y: b.h + 2.13, z: chz });
        box(g, 0.45, 1.6, 0.45, MP.brick(1, 1), chx, b.h + 1.0, chz);
        box(g, 0.55, 0.1, 0.55, MP.concrete(1, 1), chx, b.h + 1.85, chz);
        for (const sx of [-1, 1]) for (const sz of [-1, 1]) box(g, 0.07, 0.14, 0.07, MP.color(0x3a2c20), chx + sx * 0.2, b.h + 1.97, chz + sz * 0.2);
        box(g, 0.62, 0.06, 0.62, MP.concrete(1, 1), chx, b.h + 2.07, chz);
        // 半木构：灰泥墙（style 0）才加——腰梁、四角立柱、檐下斜撑。
        // 三者压在墙面外的深度各不相同（立柱 4cm > 腰梁 3.5cm > 斜撑 2.6cm），正面互不共面
        if (style === 0) {
          const beam = MP.color(0x3a2c20);
          for (const s of [1, -1]) {
            const zf = s > 0 ? b.z1 : b.z0;
            box(g, w + 0.02, 0.12, 0.05, beam, cx, 2.35, zf + s * 0.010);              // 腰梁
            for (const e of [-1, 1]) {                                                  // 檐下斜撑
              const br = box(g, 0.08, 0.62, 0.04, beam, cx + e * (w / 2 - 0.42), 2.63, zf + s * 0.006);
              br.rotation.z = e * 0.72;
            }
          }
          for (const sx of [-1, 1]) for (const sz of [-1, 1]) {
            box(g, 0.14, b.h - 0.47, 0.14, beam, sx > 0 ? b.x1 - 0.03 : b.x0 + 0.03, 0.46 + (b.h - 0.47) / 2, sz > 0 ? b.z1 - 0.03 : b.z0 + 0.03);
          }
        }
        // 门（朝南 = +z，面向镜头）与门灯
        const doorX = cx + (r() - 0.5) * (w - 1.6);
        box(g, 0.95, 1.85, 0.08, MP.woodDark(), doorX, 0.93, b.z1 + 0.03);
        box(g, 1.15, 0.12, 0.35, MP.color(0x3a2c20), doorX, 2.0, b.z1 + 0.15);
        box(g, 0.16, 0.2, 0.16, glow(0xffcf80, 1.4), doorX + 0.6, 1.9, b.z1 + 0.12);
        addEmitter({ id: `door_${b.seed}`, x: doorX + 0.6, y: 1.9, z: b.z1 + 0.5, color: 0xffb860, intensity: 0.9, distance: 4.5, flicker: 0.03, priority: 0.6 });
        if (style !== 0) {
          const cover = 1.53 + 0.35 * style;
          covers.push({ x0:doorX-cover/2,z0:b.z1,x1:doorX+cover/2,z1:b.z1+.9,h:2.49 });
          box(g, cover, 0.08, 0.95, style === 2 ? MP.tin() : MP.shingle(), doorX, 2.34, b.z1 + 0.43).rotation.x = 0.25;
          for (const dx of [-1, 1]) box(g, 0.055, 0.48, 0.05, MP.woodDark(),
            doorX + dx * (cover / 2 - 0.14), 2.08, b.z1 + 0.26).rotation.x = 0.87;
        }
        // 窗：南北立面（民居带百叶）
        const nW = Math.max(1, Math.floor((w - 1) / 1.6));
        for (let i = 0; i < nW; i++) {
          const x = b.x0 + (i + 0.5) * (w / nW);
          if (Math.abs(x - doorX) > 0.9) addWindow(g, x, 1.65, b.z1 + 0.06, 0, 0.7, 0.9, undefined, true);
          addWindow(g, x, 1.65, b.z0 - 0.06, Math.PI, 0.7, 0.9, undefined, true);
        }
        const nD = Math.max(1, Math.floor((d - 1) / 1.8));
        for (let i = 0; i < nD; i++) {
          const z = b.z0 + (i + 0.5) * (d / nD);
          addWindow(g, b.x1 + 0.06, 1.65, z, Math.PI / 2, 0.7, 0.9, undefined, true);
          addWindow(g, b.x0 - 0.06, 1.65, z, -Math.PI / 2, 0.7, 0.9, undefined, true);
        }
        // 生活痕迹：花盆、靠墙自行车、雨水桶
        if (r() < 0.7) planter(g, doorX - 0.9, b.z1 + 0.35);
        if (r() < 0.5) bicycle(g, b.x0 + 0.6, b.z1 + 0.45, 0.15);
        if (r() < 0.6) barrel(g, b.x1 - 0.35, b.z1 + 0.35);
        if (r() < 0.5) poster(g, b.x0 + 0.5 + r() * (w - 1), 1.5, b.z1 + 0.05, 0);
        // 建筑细节：檐板、落水管、门台阶、信箱门牌（复用已有材质，不增加 draw call）
        houseTrim(g, b.x0, b.z0, b.x1, b.z1, b.h, doorX);
        break;
      }
      case 'warehouse': {
        // 3 种仓库外观：砖墙旧仓 / 混凝土预制板 / 铁皮拼装棚
        const whStyle = variant % 3;
        const wallM = whStyle === 0 ? MP.brick(1, 1) : whStyle === 1 ? MP.concrete(1, 1) : MP.tin(2, 2);
        const roofM = whStyle === 2 ? MP.tin(1.4, 1.4) : MP.rustMap();
        const walls = box(g, w, b.h, d, wallM, cx, b.h / 2, cz); worldUV(walls, whStyle === 0 ? 0.45 : 0.35);
        if (whStyle === 2) {
          // 双跨压型铁皮屋面，两个山墙端面各留一排换气孔。
          for (const s of [-1, 1]) {
            const x = cx + s * (w / 4 + 0.18);
            gable(g, w * 0.5, d, 1.44, roofM, x, b.h, cz, false, 0.18, MP.iron());
            for (let k = -2; k <= 2; k++) box(g, 0.18, 0.5 - Math.abs(k) * 0.1, 0.07, MP.coal(), x + k * 0.26, b.h + 0.55, b.z1 + 0.2);
          }
          drips.push(new THREE.Vector3(cx, b.h, b.z1 + 0.18), new THREE.Vector3(b.x1 + 0.36, b.h, cz));
        } else {
          eaves(g, b, true, 1.1, .4);
          // 旧仓的抬高天窗让屋脊在窄屏上也有前后落差。
          gable(g, w, d, 1.1, roofM, cx, b.h, cz, true, 0.4, MP.iron());
          box(g, w * 0.78, 0.94, 1.8, MP.iron(), cx, b.h + 1.21, cz);
          for (const k of [-2, -1, 0, 1, 2])
            box(g, w * 0.13, 0.48, 0.08, k === 1 ? glow(0x98b6a4, 0.43) : MP.color(0x344653), cx + k * w * 0.15, b.h + 1.32, cz + 0.9);
          gable(g, w * 0.78, 1.8, 0.38, MP.tin(), cx, b.h + 1.68, cz, true, 0.19, MP.iron());
          drips.push(new THREE.Vector3(cx - w * 0.28, b.h, b.z1 + 0.4), new THREE.Vector3(cx + w * 0.42, b.h, b.z1 + 0.4));
        }
        // 大推拉门（朝装卸巷）与装卸平台
        const doorSide = cx < -10 ? b.x1 : b.x0, dir = cx < -10 ? 1 : -1;
        box(g, 0.1, 3.4, 3.6, MP.tin(1, 1), doorSide + dir * 0.06, 1.7, cz - 1);
        box(g, 0.16, 0.18, 4.4, MP.iron(), doorSide + dir * 0.1, 3.5, cz - 1);
        const dock = box(g, 1.4, 0.7, 6, MP.concrete(1, 1), doorSide + dir * 0.7, 0.35, cz); worldUV(dock, 0.4);
        slabs.push({ x0: Math.min(doorSide, doorSide + dir * 1.4), z0: cz - 3, x1: Math.max(doorSide, doorSide + dir * 1.4), z1: cz + 3, h: 0.7 });
        // 高窗：一排暗窗，个别有值班灯
        const winXs: number[] = [];
        for (let i = 0; i < Math.floor(w / 2.2); i++) {
          winXs.push(b.x0 + 1.1 + i * 2.2);
          addWindow(g, b.x0 + 1.1 + i * 2.2, 3.7, b.z1 + 0.06, 0, 1.2, 0.7, r() < 0.2, false, false);
        }
        // 变体外观细节
        if (whStyle === 1) {
          // 混凝土预制板：竖向分缝线 + 墙顶水平压条 + 铁锈痕
          const nSeams = Math.max(2, Math.round(w / 2.5));
          for (let i = 1; i < nSeams; i++) {
            const sx = b.x0 + w * i / nSeams;
            box(g, 0.04, b.h, 0.03, MP.color(0x222a28), sx, b.h / 2, b.z1 + 0.015);
          }
          box(g, w + 0.1, 0.18, 0.1, MP.concrete(1, 1), cx, b.h + 0.09, b.z1 + 0.04);
        } else if (whStyle === 2) {
          // 铁皮拼装：横向波纹肋条 + 外露拉杆
          for (let y = 1.2; y < b.h - 0.4; y += 0.9) box(g, w + 0.1, 0.06, 0.04, MP.iron(), cx, y, b.z1 + 0.02);
          box(g, 0.04, b.h, 0.04, MP.iron(), b.x0 + 0.4, b.h / 2, b.z1 + 0.03);
          box(g, 0.04, b.h, 0.04, MP.iron(), b.x1 - 0.4, b.h / 2, b.z1 + 0.03);
        } else {
          box(g, w + 0.1, 0.25, 0.12, MP.concrete(1, 1), cx, b.h - 0.1, b.z1 + 0.05);
        }
        // 墙上编号牌
        box(g, 0.9, 0.6, 0.05, MP.sign(), cx, 4.0, b.z0 - 0.04, Math.PI);
        addEmitter({ id: `wh_${b.seed}`, x: doorSide + dir * 1.2, y: 3.8, z: cz - 1, color: 0xffd8a0, intensity: 1.3, distance: 7, priority: 0.9 });
        box(g, 0.4, 0.2, 0.3, glow(0xffe0b0, 1.5), doorSide + dir * 0.25, 3.85, cz - 1);
        // 建筑细节：壁柱、墙顶铁皮压条、通风百叶
        warehouseTrim(g, b.x0, b.z0, b.x1, b.z1, b.h, winXs);
        break;
      }
      case 'station': {
        // 3 种站房外观：砖下灰泥上（原版）/ 全砖拱窗 / 木板小站
        const stStyle = (Math.floor(rng(b.seed ?? 1)() * 3)+facades)%3;
        const lowerM = stStyle === 2 ? MP.plank(1, 1) : MP.brick(1, 1);
        const upperM = stStyle === 1 ? MP.brick(1, 1) : MP.plaster(1, 1);
        const lower = box(g, w, 1.4, d, lowerM, cx, 0.7, cz); worldUV(lower, 0.45);
        const upper = box(g, w - 0.1, b.h - 1.4, d - 0.1, upperM, cx, 1.4 + (b.h - 1.4) / 2, cz); worldUV(upper, stStyle === 1 ? 0.45 : 0.35);
        gable(g, w, d, 1.8, stStyle === 2 ? MP.shingle(2, 2) : MP.roof(1, 1), cx, b.h, cz, true, 0.5, MP.iron());
        // 钟楼小阁 + 钟面
        box(g, 1.8, 1.6, 1.8, stStyle === 1 ? MP.brick(1, 1) : MP.plaster(1, 1), cx, b.h + 1.6, cz + 1.2);
        gable(g, 1.8, 1.8, 0.9, stStyle === 2 ? MP.shingle(1, 1) : MP.roof(1, 1), cx, b.h + 2.4, cz + 1.2, true, 0.15, MP.iron());
        const face = new THREE.Mesh(new THREE.CircleGeometry(0.62, 20), glow(0xf3e2b8, 1.1));
        face.position.set(cx, b.h + 1.65, cz + 2.11); g.add(face);
        const clockTrim = new THREE.Mesh(new THREE.TorusGeometry(0.635, 0.055, 5, 24), MP.iron());
        clockTrim.position.copy(face.position); g.add(clockTrim);
        for (let k = 0; k < 12; k++) {
          const a = Math.PI * k / 6;
          box(g, 0.035, k % 3 ? 0.065 : 0.12, 0.014, MP.woodDark(), cx + Math.sin(a) * 0.52,
            b.h + 1.65 + Math.cos(a) * 0.52, cz + 2.126).rotation.z = -a;
        }
        cyl(g, 0.025, 0.038, 1.04, 6, MP.iron(), cx, b.h + 3.78, cz + 1.2);
        box(g, 0.78, 0.18, 0.04, MP.color(0x99533a), cx + 0.35, b.h + 4.12, cz + 1.2);
        for (const x of [b.x0 + 0.8, b.x1 - 0.8]) drips.push(new THREE.Vector3(x, 2.92, b.z1 + 2.02));
        // 变体外观细节
        if (stStyle === 1) {
          // 砖拱窗：每扇窗上方加半圆砖拱
          for (let i = 0; i < 4; i++) {
            const ax = b.x0 + 1.2 + i * 2.2;
            const arch = new THREE.Mesh(new THREE.CircleGeometry(0.58, 8, 0, Math.PI), MP.brick(1, 1));
            arch.position.set(ax, 2.84, b.z1 + 0.07); g.add(arch);
          }
        } else if (stStyle === 2) {
          // 木板小站：前廊屋檐延伸 + 木纹斜撑
          for (const sx of [b.x0 + 0.5, b.x1 - 0.5]) {
            box(g, 0.08, 0.6, 0.08, MP.woodDark(), sx, 3.3, b.z1 + 1.9);
          }
          box(g, 0.07, 0.65, 0.06, MP.woodDark(), cx - 1.5, 2.9, b.z1 + 0.07).rotation.z = 0.55;
          box(g, 0.07, 0.65, 0.06, MP.woodDark(), cx + 1.5, 2.9, b.z1 + 0.07).rotation.z = -0.55;
        }
        const awning = new THREE.Group();
        // 门廊（电报所窗口在门廊下）
        const colM = stStyle === 2 ? MP.woodDark() : MP.color(0xd8ccaf);
        for (const x of [b.x0 + 1.5, cx - 1.2, cx + 1.2, b.x1 - 1.5]) cyl(g, 0.1, 0.12, 3.0, stStyle === 2 ? 4 : 6, colM, x, 1.5, b.z1 + 1.6);
        box(awning, w, 0.14, 2.0, MP.tin(3, 1), cx, 3.05, b.z1 + 1.0).rotation.x = 0.12;
        for(let j=0;j<=8;j++) box(awning,.04,.05,2.01,MP.iron(),b.x0+j*w/8,3.132,b.z1+1.0).rotation.x=.12;
        stationMetalwork(g, awning, b);
        const awningMesh=batch.bake(awning,true);
        root.add(awningMesh);
        occluders.push(cutaway(awningMesh,{x0:b.x0,z0:b.z1,x1:b.x1,z1:b.z1+2},true));
        box(statics, w - 0.04, 0.18, 2.1, MP.concrete(1, 1), cx, 0.09, b.z1 + 1.0);
        slabs.push({ x0: b.x0 + 0.02, z0: b.z1 - 0.05, x1: b.x1 - 0.02, z1: b.z1 + 2.05, h: 0.18 });
        for (let i = 0; i < 4; i++) addWindow(g, b.x0 + 1.2 + i * 2.2, 2.1, b.z1 + 0.06, 0, 1.0, 1.4, i !== 2);
        box(g, 1.2, 2.2, 0.1, MP.woodDark(), cx + 2.5, 1.1, b.z1 + 0.05);
        poster(g, cx - 3.4, 1.4, b.z1 + 0.06, 0);
        box(g, 2.6, 0.5, 0.06, MP.sign(), cx, 3.4, b.z1 + 0.1);
        addEmitter({ id: 'station_porch', x: cx, y: 2.8, z: b.z1 + 1.2, color: 0xffc070, intensity: 1.8, distance: 9, priority: 1.2 });
        box(g, 0.3, 0.14, 0.3, glow(0xffd090, 1.6), cx, 2.9, b.z1 + 1.2);
        // 建筑细节：门廊檐沟、落水管、挂钟外壳（摆锤见环境细节段）
        stationTrim(g, b.x0, b.z1, b.x1, b.h, cx);
        break;
      }
      case 'committee': {
        const walls = box(g, w, b.h, d, MP.plaster(1, 1), cx, b.h / 2, cz); worldUV(walls, 0.35);
        box(g, w + 0.2, 0.3, d + 0.2, MP.concrete(1, 1), cx, b.h + 0.15, cz);
        // 平顶公共建筑：女儿墙、通风天窗与检修踏步。
        const stripe = MP.color(0x98583e);
        for (const sign of [-1, 1]) {
          box(g, w + 0.1, 0.2, 0.15, MP.concrete(4, 1), cx, b.h + 0.4, cz + sign * (d / 2 - 0.05));
          box(g, 0.16, 0.2, d - 0.3, MP.concrete(1, 3), cx + sign * (w / 2 - 0.06), b.h + 0.4, cz);
          box(g, w + 0.12, 0.1, 0.06, stripe, cx, b.h - 0.18, cz + sign * (d / 2 + 0.034));
          drips.push(new THREE.Vector3(cx + sign * (w / 2 + 0.1), b.h, cz + sign * d * 0.42));
        }
        if (facades===1) {
          for (const side of [-1,1]) {
            const x=cx+side*w*.33;
            box(g,.21,1.54,.2,MP.iron(),x,b.h+.74,cz);
            box(g,.98,.32,.06,MP.color(0x89402e),x+.46,b.h+1.3,cz).userData.pin='left';
          }
        }
        const width = variant % 2 === 0 ? w * 0.55 : w * 0.35;
        box(g, width, 0.58, 1.65, MP.plaster(2, 1), cx - 0.6, b.h + 0.58, cz);
        gable(g, width, 1.65, 0.55, MP.tin(), cx - 0.6, b.h + 0.87, cz, true, 0.12, MP.iron());
        for (let i = -2; i < 3; i++) box(g, width * 0.16, 0.29, 0.045, i === -1 ? glow(0xe1bc78, 0.6) : winOff,
          cx - 0.6 + width * i / 5, b.h + 0.6, cz + 0.84);
        for (const x of [b.x1 - 0.72, b.x1 - 1.2]) {
          cyl(g, 0.14, 0.16, 0.92, 8, MP.rust(), x, b.h + 0.76, cz - 0.9);
          cyl(g, 0.22, 0.22, 0.08, 8, MP.iron(), x, b.h + 1.26, cz - 0.9);
        }
        covers.push({ x0: cx - 2, z0: b.z0 - 1.45, x1: cx + 2, z1: b.z0, h: b.h + .08 });
        // 门廊柱与台阶（正门朝北面向主路——此处朝 -z）
        for (const x of [cx - 1.6, cx - 0.55, cx + 0.55, cx + 1.6]) cyl(g, 0.16, 0.18, b.h - 0.3, 8, MP.color(0xe4dac0), x, (b.h - 0.3) / 2 + 0.15, b.z0 - 0.7);
        box(g, 4.2, 0.3, 1.6, MP.concrete(1, 1), cx, 0.15, b.z0 - 0.7);
        slabs.push({ x0: cx - 2.1, z0: b.z0 - 1.5, x1: cx + 2.1, z1: b.z0 + 0.1, h: 0.3 });
        box(g, 4.0, 0.35, 1.5, MP.plaster(1, 1), cx, b.h - 0.1, b.z0 - 0.7);
        // 学会徽记同款：翻开的书与初升太阳（公开含义：阅读与学习，设定集 §3.4）
        box(g, 2.1, 1.34, 0.13, MP.plaster(), cx, b.h + 0.93, b.z0 + 0.04);
        box(g, 2.2, 0.08, 0.21, stripe, cx, b.h + 1.62, b.z0 + 0.04);
        const emblem = new THREE.Group(); emblem.position.set(cx, b.h + 0.75, b.z0 - 0.04); emblem.rotation.y = Math.PI; g.add(emblem);
        const sun = new THREE.Mesh(new THREE.CircleGeometry(0.42, 16, 0, Math.PI), MP.color(0xA45D48, 0.6)); sun.position.y = 0.05; emblem.add(sun);
        for (let i = 0; i < 7; i++) { const ray = box(emblem, 0.05, 0.28, 0.02, MP.color(0xA45D48), 0, 0, 0); const a = (i / 6 - 0.5) * 2.6; ray.position.set(Math.sin(a) * 0.62, 0.05 + Math.cos(a) * 0.62, 0); ray.rotation.z = -a; }
        box(emblem, 0.5, 0.06, 0.04, MP.color(0x2a1f14), -0.26, -0.05, 0.01).rotation.z = 0.15;
        box(emblem, 0.5, 0.06, 0.04, MP.color(0x2a1f14), 0.26, -0.05, 0.01).rotation.z = -0.15;
        for (let i = 0; i < 4; i++) { addWindow(g, b.x0 + 1 + i * 2, 2.2, b.z0 - 0.06, Math.PI, 0.8, 1.3, i === 1 || i === 3); addWindow(g, b.x0 + 1 + i * 2, 2.2, b.z1 + 0.06, 0, 0.8, 1.3, i === 0); }
        // 旗杆
        cyl(g, 0.05, 0.07, 7, 6, MP.iron(), b.x1 + 0.8, 3.5, b.z0 - 1.2);
        const flag = new THREE.Mesh(new THREE.BoxGeometry(1.6, 0.85, 0.026, 9, 3), MP.color(0xb0563d, 0.9));
        flag.position.set(b.x1 + 1.6, 6.4, b.z0 - 1.2); flag.userData.pin = 'left'; g.add(flag);
        // 告示栏（公开通知：普通的防火、交通与招生启事）
        noticeBoard(g, b.x0 - 1.2, b.z0 - 1.0, 0);
        // 后院：晾衣绳、煤堆
        clothesline(g, b.x0 + 0.5, b.z1 + 2.6, b.x1 - 0.5, b.z1 + 2.2, r);
        box(g, 1.4, 0.5, 1.0, MP.color(0x1a1a1c, 0.95), b.x1 - 1.0, 0.25, b.z1 + 3.8);
        addEmitter({ id: 'committee_porch', x: cx, y: 3.0, z: b.z0 - 1.0, color: 0xffc070, intensity: 1.5, distance: 8, priority: 1 });
        box(g, 0.26, 0.14, 0.26, glow(0xffd090, 1.6), cx, b.h - 0.35, b.z0 - 0.7);
        break;
      }
      case 'shedWall': {
        const wall = box(g, w, b.h, d, MP.plank(1, 1), cx, b.h / 2, cz); worldUV(wall, 0.4);
        if (w > d) {
          // 深挑檐、旧行车轨与天窗以同一坡度搭在屋架上。
          const shedRoof = new THREE.Group(), iron = MP.iron(), yellow = MP.color(0xd3a047);
          const pitch = variant % 2 ? 0.043 : 0.076;
          const roof = new THREE.Group();
          roof.position.set(-16, 3.42, 7.2); roof.rotation.x = pitch; shedRoof.add(roof);
          box(roof, 10.4, 0.085, 7.8, MP.tin(2.2, 1.3), 0, 0, 0);
          for (let i = -3; i <= 3; i++) {
            box(roof, 0.07, 0.075, 7.8, iron, i * 1.71, 0.055, 0);
            box(roof, 0.085, 0.135, 7.75, iron, i * 1.71, -0.085, 0);
          }
          box(roof, 10.45, 0.22, 0.12, MP.rustMap(4, 1), 0, -0.02, 3.91);
          box(roof, 10.43, 0.15, 0.13, iron, 0, 0.03, -3.86);
          // 黄铜排气帽与抬起的夹丝玻璃采光带
          for (const x of [-3.65, -2.55]) {
            cyl(roof, 0.26, 0.29, 0.62, 8, MP.rust(), x, 0.29, -2.45);
            cyl(roof, 0.2, 0.43, 0.2, 8, iron, x, 0.69, -2.45);
          }
          box(roof, 4.5, 0.29, 2.12, iron, 1.34, 0.17, -1.05);
          for (let i = 0; i < 6; i++) {
            const glass = i === 3 || i === 4 ? glow(0xd39d54, 0.42) : MP.color(0x47666d, 0.3, 0.2);
            box(roof, 0.64, 0.05, 1.97, glass, -0.48 + i * 0.73, 0.34, -1.05);
          }
          box(roof, 4.5, 0.04, 0.064, iron, 1.34, 0.37, -1.05);
          for (const x of [-20.6, -16, -11.4]) {
            cyl(statics, 0.08, 0.1, 3.12, 6, iron, x, 1.56, 10.6);
            cyl(statics, 0.13, 0.16, 0.34, 6, MP.concrete(), x, 0.17, 10.6);
            for (const y of [1.1,1.44]) cyl(statics, 0.108, 0.11, 0.16, 6, yellow, x, y, 10.6);
            box(roof, 0.1, 0.84, 0.1, iron, x + 16, -0.38, 3.04).rotation.x = -0.76;
          }
          box(roof, 10, 0.18, 0.21, MP.color(0x955031), 0, -0.25, 3.42);
          box(roof, 1.94, 0.54, 0.08, MP.sign(), 2.3, -0.24, 3.7);
          if(facades) {
            const ducts=facades===1?2:4;
            for(let k=0;k<ducts;k++) {
              const x=-3.4+k*.73;
              cyl(roof,.19,.19,.58,8,MP.iron(),x,.28,1.75);
              cyl(roof,.29,.29,.12,8,MP.rust(),x,.61,1.75);
            }
          }
          const canopy = batch.bake(shedRoof, true);
          root.add(canopy);
          drips.push(new THREE.Vector3(-19.8, 3.01, 11.12), new THREE.Vector3(-11.25, 3.01, 11.12));
          occluders.push(cutaway(canopy,{ x0: -21.2, z0: 3.3, x1: -10.8, z1: 11.1},true));
          // 换班后留下的工具、夹具、齿轮和工作禁入线。薄地坪与室外可通行面齐平。
          worldUV(box(statics, 9.42, 0.06, 7.25, MP.concrete(), -15.69, -0.004, 7.22), 0.38);
          for (const x of [-18.1, -12.85]) {
            box(statics, 1.58, 0.013, 0.09, yellow, x, 0.035, 9.54);
            box(statics, 0.09, 0.013, 1.2, yellow, x + (x < -16 ? -0.745 : 0.745), 0.035, 8.88);
          }
          for (const z of [5.8, 7.25]) {
            box(statics, 0.12, 0.05, 1.36, MP.rust(), -13.1, 0.04, z);
            box(statics, 0.12, 0.05, 1.36, MP.rust(), -17.75, 0.04, z);
          }
          box(g, 2.63, 1.08, 0.06, MP.iron(), -18.6, 1.94, 3.65);
          box(g, 2.66, 0.055, 0.15, MP.woodDark(), -18.6, 2.52, 3.7);
          for (let k = 0; k < 7; k++) {
            const len = 0.42 + (k % 3) * 0.085;
            box(g, 0.08, len, 0.056, k % 2 ? MP.rust() : MP.color(0xaaa591), -19.62 + k * 0.33, 2.28 - len / 2, 3.74);
            box(g, 0.17, 0.08, 0.06, MP.color(0xa7987a), -19.62 + k * 0.33, 2.28, 3.74);
          }
          for (const x of [-15.2, -13.5]) poster(g, x, 1.85, 3.645, 0);
          for (let i = 0; i < 4; i++) box(statics, 0.84, 0.14, 0.48, i % 2 ? MP.color(0x8c442f) : iron, -19.35, 0.97 + i * 0.15, 4.24);
          cyl(statics, 0.29, 0.29, 1.05, 10, MP.rustMap(), -19.86, 0.54, 6.3);
          box(statics, 0.44, 1.05, 0.56, MP.panel(), -20.13, 1.45, 5.4);
          box(statics, 0.05, 0.17, 0.27, glow(0x86c6c0, 0.67), -19.9, 1.61, 5.4);
          animators.push(fan(root, -20.17, 2.22, 7.5, Math.PI / 2));
          box(statics, 0.13, 0.95, 0.95, MP.color(0x667369), -20.3, 2.22, 7.5);
          cyl(statics, 0.44, 0.44, 0.04, 12, MP.color(0x978c72), -20.21, 2.22, 7.5).rotation.z = Math.PI / 2;
          box(statics, 3, 0.9, 0.8, MP.woodDark(), -18.6, 0.45, 4.2);
          box(statics, 0.5, 0.4, 0.4, MP.iron(), -17.6, 1.1, 4.2);
          for (let i = 0; i < 3; i++) { const t = new THREE.Mesh(new THREE.TorusGeometry(0.35, 0.12, 6, 12), MP.color(0x1a1a1a, 0.9)); t.position.set(-12.2, 0.12 + i * 0.22, 4.4); t.rotation.x = Math.PI / 2; statics.add(t); }
          addEmitter({ id: 'shed_lamp', x: -16, y: 2.9, z: 6, color: 0xffab52, intensity: 1.74, distance: 7, flicker: 0.25, priority: 1 });
          animators.push(hangingLamp(root, -16, 3.43, 6, 0.36));
        }
        break;
      }
      case 'lowWall': {
        const wall = box(g, w, b.h, d, MP.brick(1, 1), cx, b.h / 2, cz); worldUV(wall, 0.45);
        // 压顶：每段墙错开 1–5mm —— 相邻墙段的压顶在转角处会重叠，完全共面会互相闪烁
        const k = Math.abs(Math.round(b.x0 * 3 + b.z0 * 5)) % 5;
        if((facades+k)%3===1) {
          for(const s of [-1,1])box(g,.29,.26,.29,MP.concrete(),cx+s*Math.max(0,w-.48)/2,b.h+.12,cz+s*Math.max(0,d-.48)/2);
        }
        const lift = 0.0015 * k, jit = 0.0012 * (k - 2);
        box(g, w + 0.04, 0.1, d + 0.04, MP.concrete(1, 1), cx + jit, b.h + 0.05 + lift, cz + jit);
        break;
      }
      case 'crates': {
        // Fill the footprint with a pallet and aligned, strapped crates.
        // Adjacent cases share seams, never the same volume.
        box(g,w,.16,d,MP.woodDark(),cx,.08,cz);
        const stack=Math.floor(r()*4);
        for(let i=0;i<4;i++){
          const x=cx+(i%2?1:-1)*w/4,z=cz+(i<2?-1:1)*d/4;
          const height=(b.h-.2)/2;
          for(let k=0;k<(i===stack||i===(stack+1)%4?2:1);k++){
            const y=.18+(k+.5)*height;
            box(g,w/2-.04,height-.025,d/2-.04,MP.crate(),x,y,z);
            box(g,.066,height-.016,d/2-.025,MP.iron(),x-.08,y,z);
          }
        }
        break;
      }
      case 'waterTower': {
        // A locked pump housing explains the solid, opaque tower base.
        box(g,w,1.96,d,MP.brick(1,1),cx,.98,cz);
        box(g,w+.06,.14,d+.06,MP.concrete(),cx,2.02,cz);
        box(g,1.15,1.8,.08,MP.iron(),cx,.9,b.z1);

        for (const [x, z] of [[b.x0 + 0.3, b.z0 + 0.3], [b.x1 - 0.3, b.z0 + 0.3], [b.x0 + 0.3, b.z1 - 0.3], [b.x1 - 0.3, b.z1 - 0.3]]) cyl(g, 0.1, 0.14, 5.2, 6, MP.woodDark(), x, 2.6, z);
        for (const y of [1.5, 3.4]) { box(g, w, 0.1, 0.1, MP.woodDark(), cx, y, b.z0 + 0.3); box(g, w, 0.1, 0.1, MP.woodDark(), cx, y, b.z1 - 0.3); }
        const rustic = variant % 2 === 0;
        for (const side of [-1, 1]) {
          for (let i = 0; i < 2; i++) box(g, 0.1, 3.07, 0.08, MP.rust(), cx, 1.38 + i * 2.15, cz + side * 1.19).rotation.z = i ? 0.85 : -0.85;
          box(g, 0.06, 5.36, 0.06, MP.iron(), cx + side * 0.26, 2.68, cz + 1.73);
        }
        for (let k = 1; k <= 15; k++) box(g, 0.54, 0.046, 0.05, MP.rust(), cx, k * 0.34, cz + 1.73);
        if(!rustic) {
          for (let i=0; i<12; i++) {
            const a=i*Math.PI/6;
            cyl(g,.035,.035,1,5,MP.rust(),cx+1.91*Math.cos(a),5.7,cz+1.91*Math.sin(a));
          }
          const rail=new THREE.Mesh(new THREE.TorusGeometry(1.91,.04,4,12),MP.rust());
          rail.rotation.x=Math.PI/2;rail.position.set(cx,6.18,cz);g.add(rail);
        }
        cyl(g, 1.87, 1.87, 0.12, 12, MP.iron(), cx, 5.16, cz);
        const tank = cyl(g, 1.7, 1.7, 2.6, 12, rustic ? MP.plank() : MP.tin(), cx, 6.5, cz); worldUV(tank, 0.4);
        const cap = new THREE.Mesh(new THREE.ConeGeometry(1.9, 1.0, 12), MP.tin(2, 1)); cap.position.set(cx, 8.3, cz); cap.castShadow = true; g.add(cap);
        for (const y of [5.6, 7.4]) { const band = new THREE.Mesh(new THREE.TorusGeometry(1.72, 0.05, 4, 16), MP.iron()); band.rotation.x = Math.PI / 2; band.position.set(cx, y, cz); g.add(band); }
        break;
      }
      case 'tower': {
        box(g,w,.57,d,MP.concrete(),cx,.285,cz);
        box(g,w,.08,d,MP.color(0xdaa04e),cx,.6,cz);

        // 广播塔：桁架 + 喇叭 + 红色航标灯
        for (const [x, z] of [[b.x0, b.z0], [b.x1, b.z0], [b.x0, b.z1], [b.x1, b.z1]]) {
          const leg = cyl(g, 0.05, 0.09, 10, 4, MP.iron(), x + (cx - x) * 0.35, 5, z + (cz - z) * 0.35);
          leg.rotation.set((cz - z) * 0.06, 0, -(cx - x) * 0.06);
        }
        if(facades) {
          box(g,2.22,.12,2.22,MP.iron(),cx,6.3,cz);
          for(let i=0;i<3;i++){
            box(g,.058,2.58,.058,MP.iron(),cx-1+i,7.59,cz-1.02);
            box(g,.49,.19,.07,MP.color(0xd2bf88),cx-1+i,8.18+i*.28,cz-1);
          }
        }
        const mast = variant % 2 ? MP.iron() : MP.rust();
        for (let k = 0; k < 5; k++) {
          const y = 1 + k * 2, r = 0.95 - y * 0.06;
          for (const side of [-1, 1]) {
            // 每段拉杆与逐渐收窄的塔腿齐平。
            const brace = box(g, 0.052, Math.hypot(2, 2 * r), 0.052, mast, cx, y, cz + side * r);
            brace.rotation.set(-side * 0.06, 0, (k % 2 ? 1 : -1) * Math.atan(r));
            box(g, 2 * r - 0.09, 0.064, 0.06, MP.iron(), cx, y + 0.96, cz + side * (r - 0.06));
            box(g, 0.06, 0.06, 2 * r - 0.09, MP.iron(), cx + side * (r - 0.06), y + 0.92, cz);
          }
        }
        box(g, 0.95, 0.12, 0.95, MP.iron(), cx, 10, cz);
        for (const ry of [0, Math.PI / 2, Math.PI, -Math.PI / 2]) {
          const horn = new THREE.Mesh(new THREE.ConeGeometry(0.28, 0.6, 8, 1, true), MP.color(0x8a8070, 0.5, 0.4));
          horn.rotation.set(-Math.PI / 2, 0, 0); const hg = new THREE.Group(); hg.add(horn); horn.position.z = 0.4;
          hg.position.set(cx, 8.2, cz); hg.rotation.y = ry; g.add(hg);
        }
        box(statics, 1.2, 1.4, 0.9, MP.panel(1, 1), cx - 2.4, 0.7, cz - 0.3);
        break;
      }
      case 'kiosk': {
        const k = box(g, w, b.h, d, MP.plank(1, 1), cx, b.h / 2, cz); worldUV(k, 0.4);
        const enamel = variant % 2 ? MP.color(0xa25136) : MP.color(0x4a7369);
        if(variant%2)gable(g, w, d, 0.6, MP.shingle(), cx, b.h, cz, false, 0.25, MP.iron());
        else {
          box(g,w+.51,.14,d+.47,MP.tin(),cx,b.h+.18,cz).rotation.x=.13;
          box(g,1.66,.28,.53,MP.color(0x3e5e68),cx,b.h+.47,cz);
          for(let i=-2;i<=2;i++)box(g,.19,.17,.04,glow(0xffbd73,.69),cx+i*.29,b.h+.47,cz+.27);
        }
        covers.push({x0:cx-1.17,x1:cx+1.17,z0:b.z1,z1:b.z1+.81,h:2.16});
        box(g, 1.75, 0.44, 0.06, MP.sign(), cx, 2.41, b.z1 + 0.31);
        // 旧帆布遮篷由交错色块组成，下摆随阵风微动。
        for (let i = 0; i < 9; i++) {
          const x = cx + (i - 4) * 0.261, shade = i % 2 ? MP.color(0xd1b883) : enamel;
          box(g, 0.26, 0.052, 0.89, shade, x, 2.04, b.z1 + 0.39).rotation.x = 0.27;
          box(g, 0.255, 0.16, 0.05, shade, x, 1.86, b.z1 + 0.81).userData.pin = 'top';
        }
        for (const side of [-1, 1]) {
          box(g, 0.08, 2.16, 0.12, MP.woodDark(), cx + side * 0.98, 1.08, b.z1 + 0.1);
          drips.push(new THREE.Vector3(cx + side * 1.01, 1.78, b.z1 + 0.81));
          poster(g, cx + side * (w / 2 + 0.022), 1.3, cz, side * Math.PI / 2);
        }
        box(g, 2.02, 0.09, 0.55, MP.woodDark(), cx, 0.87, b.z1 + 0.24);
        addWindow(g, cx, 1.3, b.z1 + 0.06, 0, 1.4, 0.6, true);
        // 报纸架
        for (let i = 0; i < 3; i++) box(g, 0.5, 0.02, 0.35, MP.color(0xe0d6bc, 0.95), cx - 0.6 + i * 0.6, 0.95, b.z1 + 0.2);
        addEmitter({ id: 'kiosk', x: cx, y: 1.4, z: b.z1 + 0.6, color: 0xffc070, intensity: 1.0, distance: 5, priority: 0.8 });
        break;
      }
      default: break;
    }
    if (b.h < 1) {
      statics.add(g);
      return;
    }
    const baked = batch.bake(g, true);
    baked.name = `${b.kind}-${b.seed}`;
    root.add(baked);
    const shell=cutaway(baked,b);
    occluders.push(shell);
    for(let i=firstShell;i<occluders.length;i++)occluders[i].group=b;
    for(let i=firstWindow;i<windows.length;i++){
      const pane=windows[i].mesh;
      pane.userData.slice=shell.slice;
      pane.userData.level=pane.getWorldPosition(new THREE.Vector3()).y;
    }
    if(b.kind==='station')station=shell;
    if(b.kind==='tower')tower=shell;
    if(b.kind==='crates'||b.kind==='lowWall')shell.sill=.47;
  }

  // ── 外围栅栏与远景 ──
  for (const [x0, z0, x1, z1] of FENCE_SEGMENTS) {
    const alongX = x1 - x0 > z1 - z0;
    const len = alongX ? x1 - x0 : z1 - z0;
    const n = Math.ceil(len / 1.6);
    for (let i = 0; i <= n; i++) {
      const t = i / n;
      const x = alongX ? x0 + t * len : (x0 + x1) / 2, z = alongX ? (z0 + z1) / 2 : z0 + t * len;
      // 门洞两侧由砖柱收口，栏杆延伸到柱心。
      if((i===0||i===n)&&EXITS.some(e=>{const a=gateFrame(e.id);return Math.abs(Math.hypot(a.x-x,a.z-z)-GATE_HALF)<.01}))continue;
      box(statics, 0.08, 1.2, 0.08, MP.woodDark(), x, 0.6, z);
    }
    // 东西向的横杆略低 3cm：与南北向横杆在转角处十字相交，同高会共面闪烁
    for (const y of [0.45, 0.95]) box(statics, alongX ? len : 0.05, 0.07, alongX ? 0.05 : len, MP.woodDark(), (x0 + x1) / 2, alongX ? y - 0.03 : y, (z0 + z1) / 2);
  }
  // 远处的树与房子剪影（雾中只剩轮廓）
  const treeM = mat('tree', { color: 0x223024, rough: 0.95, rim: 0.25 });
  const trunkM = MP.woodDark();
  for (let i = 0; i < 70; i++) {
    const a = R() * Math.PI * 2, rad = 45 + R() * 10;
    const x = Math.cos(a) * rad, z = Math.sin(a) * rad;
    if (z < -30 && Math.abs(x) < 46) continue; // 北侧是铁路走廊
    if (z > 28 && Math.abs(x) < 42) continue;   // 南侧是镜头方向，不能挡住画面
    const s = 0.8 + R() * 1.1;
    cyl(statics, 0.1 * s, 0.14 * s, 1.2 * s, 5, trunkM, x, 0.6 * s, z);
    // 分层树冠：三层由大到小叠起来的锥体，轮廓才有"松树"的层次；
    // 每层错开一点转角与高度，上下层的底面/侧面都不会共面
    const layers: [number, number, number][] = [[1.25, 1.9, 1.75], [0.95, 1.7, 3.0], [0.62, 1.5, 4.15]];
    layers.forEach(([rr, hh, yy], li) => {
      const cone = new THREE.Mesh(new THREE.ConeGeometry(rr * s, hh * s, 6), treeM);
      cone.position.set(x, yy * s, z); cone.rotation.y = i * 0.7 + li * 0.5;
      cone.castShadow = true; statics.add(cone);
    });
  }
  for (let i = 0; i < 9; i++) {
    const x = -40 + i * 10 + R() * 4, z = 36 + R() * 6;
    const fh = new THREE.Group(); const w = 4 + R() * 3, h = 2.6 + R() * 2;
    box(fh, w, h, 4, MP.color(0x2a2e30, 0.95), x, h / 2, z);
    gable(fh, w, 4, 1.3, MP.color(0x262022, 0.9), x, h, z, true, 0.2, MP.color(0x262022, 0.9));
    statics.add(fh);
    if (R() < 0.7) { const p = new THREE.Mesh(new THREE.PlaneGeometry(0.6, 0.7), winOn); p.position.set(x + (R() - 0.5) * (w - 1), h * 0.55, z - 2.02); p.rotation.y = Math.PI; statics.add(p); }
  }

  // ── 电线杆与电报线（沿主路）──
  const poles: THREE.Vector3[] = [];
  for (let z = -16; z <= 28; z += 7.3) poles.push(new THREE.Vector3(3.3, 6.0, z));
  for (let x = 9; x <= 27; x += 6.5) poles.push(new THREE.Vector3(x, 6.0, -3.3));
  for (const [i, p] of poles.entries()) {
    // 杆、瓷瓶与变压器共用遮挡判定。电报线仍连接相邻两根杆。
    const pole = new THREE.Group();
    if (!(i % 2)) poleGear(pole, p.x, p.z, p.z === -3.3);
    cyl(pole, 0.07, 0.11, 6.2, 6, MP.woodDark(), p.x, 3.1, p.z);
    box(pole, 1.3, 0.08, 0.08, MP.woodDark(), p.x, 5.8, p.z, p.z === -3.3 ? Math.PI / 2 : 0);
    for (const o of [-0.5, 0, 0.5]) box(pole, 0.06, 0.12, 0.06, MP.color(0xcfd8d0, 0.3), p.x + (p.z === -3.3 ? 0 : o), 5.92, p.z + (p.z === -3.3 ? o : 0));
    const upright = batch.bake(pole, true);
    root.add(upright);
    occluders.push(cutaway(upright,{ x0: p.x-.28, z0: p.z-.28, x1: p.x+.28, z1: p.z+.28}));
  }
  const wireMat = new THREE.LineBasicMaterial({ color: 0x0b0f12, transparent: true, opacity: 0.85 });
  const cables: THREE.Vector3[] = [];
  const wire = (a: THREE.Vector3, b: THREE.Vector3, sag: number, off: THREE.Vector3) => {
    const pts: THREE.Vector3[] = [];
    for (let i = 0; i <= 12; i++) { const t = i / 12; pts.push(new THREE.Vector3().lerpVectors(a, b, t).add(off).setY(a.y + (b.y-a.y)*t - Math.sin(t * Math.PI) * sag - 0.1)); }
    for (let i = 1; i < pts.length; i++) cables.push(pts[i - 1], pts[i]);
  };
  for (let i = 0; i < poles.length - 1; i++) {
    const a = poles[i], b = poles[i + 1];
    if (a.distanceTo(b) > 9) continue;
    const across = Math.abs(a.x - b.x) < 0.1 ? new THREE.Vector3(1, 0, 0) : new THREE.Vector3(0, 0, 1);
    for (const o of [-0.5, 0.5]) wire(a, b, 0.55, across.clone().multiplyScalar(o));
  }
  wire(poles[0], new THREE.Vector3(11, 4.08, -13), 0.6, new THREE.Vector3());
  wire(poles[2], poles[7], 0.4, new THREE.Vector3());

  root.add(new THREE.LineSegments(new THREE.BufferGeometry().setFromPoints(cables), wireMat));

  // 一组铸铁路灯共用网格，灯头与真实光源用同一局部坐标。
  {
    const lg = new THREE.Group(), iron = MP.iron();
    box(lg, 0.28, 0.25, 0.28, MP.concrete(), 0, 0.12, 0);
    box(lg, 0.44, 0.06, 0.44, MP.concrete(), 0, 0.01, 0);
    cyl(lg, 0.11, 0.14, 0.32, 8, iron, 0, 0.4, 0);
    box(lg, 0.14, 0.22, 0.1, iron, 0.1, 1.35, 0);
    cyl(lg, 0.05, 0.08, 4.2, 6, iron, 0, 2.2, 0);
    for (const y of [0.6, 3.75, 4.32]) cyl(lg, 0.09, 0.09, 0.075, 8, MP.color(0x89734b), 0, y, 0);
    // 灯罩与铆钉不发光。玻璃缩在铜沿下方，从上方看不到灯芯。
    for (let i = 0; i < 4; i++) {
      const a = Math.PI * i / 2;
      box(lg, .088, .032, .024, iron, .9 + .212*Math.sin(a), 4.156, .212*Math.cos(a), a).rotation.x = -.72;
    }
    cyl(lg, .255, .216, .035, 16, glow(0xffbc61, 1.15), .9, 4, 0);
    box(lg, 0.94, 0.07, 0.07, iron, 0.45, 4.25, 0);
    box(lg, 0.68, 0.045, 0.045, iron, 0.26, 4.02, 0).rotation.z = 0.72;
    cyl(lg, 0.094, 0.39, 0.22, 16, MP.color(0x375e59, 0.53, 0.32), 0.9, 4.15, 0);
    cyl(lg, 0.396, 0.397, 0.042, 16, MP.color(0xc5a775), 0.9, 4.04, 0);
    cyl(lg, 0.19, 0.13, 0.23, 8, glow(0xffdf9a, 1.7), 0.9, 3.93, 0);
    cyl(lg, 0.15, 0.1, 0.05, 8, iron, 0.9, 3.8, 0);
    const prototype = batch.bake(lg, false, true);
    const lamps = new THREE.InstancedMesh(prototype.geometry, prototype.material, LAMPS.length);
    const matrix = new THREE.Matrix4(), source = new THREE.Vector3();
    for (let i = 0; i < LAMPS.length; i++) {
      const l = LAMPS[i];
      // 小臂朝向最近的一条主路，避免灯头架在墙上。
      const yaw = Math.abs(l.x) < Math.abs(l.z) ? (l.x < 0 ? 0 : Math.PI) : (l.z < 0 ? -1 : 1) * Math.PI / 2;
      matrix.makeRotationY(yaw).setPosition(l.x, 0, l.z);
      lamps.setMatrixAt(i, matrix);
      source.set(0.9, 3.79, 0).applyMatrix4(matrix);
      addEmitter({ id: `lamp_${l.id}`, x: source.x, y: source.y, z: source.z, color: 0xffa54d, intensity: 2.6, distance: 10,
        flicker: l.id === 'l7' ? 0.12 : 0.012, priority: 2 });
    }
    lamps.name = 'street-lamps'; lamps.castShadow = lamps.receiveShadow = true;
    root.add(lamps);
  }

  // ── 环境细节（并入 statics，尽量复用已有材质）──
  {
    const dr = rng(4242);
    // 围栏沿线的灌木树篱（远景层次，不占可行走区）
    for (let i = 0; i < 16; i++) {
      const z = -26 + ((i + 0.5) / 16) * 54;
      hedge(statics, -40.45, z, 0.5 + dr() * 0.35, i);
      hedge(statics, 40.45, z, 0.5 + dr() * 0.35, i + 40);
    }
    for (let i = 0; i < 12; i++) hedge(statics, -39 + ((i + 0.5) / 12) * 78, 29.24, 0.5 + dr() * 0.4, i + 80);
    // 装卸巷：双蒸汽管 + 立管 + 阀门站 + 井盖 + 托盘 + 苫布货堆
    pipeRun(statics, -12.75, 1.0, -17.4, -12.75, -7.5);
    pipeRun(statics, -12.75, 1.35, -17.4, -12.75, -7.3);   // 略长一点：两层管的法兰错开，不共面
    pipeUp(statics, -12.75, 0, 1.35, -12);
    manhole(statics, -10.8, -14.2);
    manhole(statics, 1.2, 6.4);
    pallet(statics, -10.2, -17.1, 0.3);
    pallet(statics, -10.5, -15.6, -0.2);   // 两个托盘错开摆放：叠在一起时顶面共面会闪烁
    tarp(statics, -11.7, 1.62, -8.9, 1.5, 1.4, 0.25);
    // 可动道具
    animators.push(windsock(root, -15.2, 5.1, -19.2));              // 站台风向袋
    animators.push(pendulum(root, 15.5, 3.12, -12.82));             // 站房挂钟摆锤
    animators.push(fan(root, -12.94, 3.5, -10.6, Math.PI / 2));     // 仓库通风扇
    animators.push(semaphore(root, -10.6, 3.3, -20.4));             // 信号控制箱旁信号臂
    animators.push(valve(root, -12.75, 1.35, -12, Math.PI / 2));    // 阀门手轮
    animators.push(gauge(root, -12.75, 1.95, -12, Math.PI / 2));    // 压力表
    animators.push(hangingLamp(root, 15.5, 3.0, -11.55, 0.55));     // 站房门廊吊灯
    animators.push(flow(root, -11.4, -17, -11.4, -7, 0.02));        // 装卸巷排水沟流水
  }

  // 特效挂点：蒸汽 / 烟柱（民居烟囱、井盖、渗漏阀）
  steamPts.push({ x: -10.8, y: 0.06, z: -14.2 });  // 井盖冒汽
  steamPts.push({ x: -12.75, y: 1.5, z: -12 });    // 阀门渗漏
  // 特效挂点：电弧（信号控制箱、变压器、车间配电箱、闸门）
  arcPts.push({ x: -10, y: PLATFORM.h + 1.95, z: -21 });        // task_2 信号控制箱
  arcPts.push({ x: 3.3, y: 5.0, z: -1.4 });        // 电线杆变压器
  arcPts.push({ x: -19.86, y: 1.6, z: 5.4 });       // 维修车间配电箱
  // 闸门只在通电或开闸事件发生时放电。
  // ── 任务设施（6 处，外观随用途变化）──
  const consoles = new Map<string, ConsoleHandle>();
  TASKS.forEach((t, i) => {
    const slab = slabs.find(s => s.x0 <= t.x && s.x1 >= t.x && s.z0 <= t.z && s.z1 >= t.z);
    const g = new THREE.Group(); g.position.set(t.x, slab?.h ?? elevation(t.x,t.z), t.z); g.rotation.y = t.rot ?? 0;
    if(i===1||i===4){
      const desk=recordsDesk(g,t.id,batch);
      root.add(g);
      const emitter=addEmitter({id:t.id,x:t.x-.792,y:1.72+g.position.y,z:t.z+.21,color:0xffbb62,intensity:1.31,distance:3.3,priority:1.5});
      consoles.set(t.id,{id:t.id,group:g,...desk,emitter});
      return;
    }
    const body = box(g, 1.25, 1.0, 0.62, MP.panel(1, 1), 0, 0.5, 0); worldUV(body, 0.6);
    box(g, 1.32, 0.08, 0.7, MP.woodDark(), 0, 1.04, 0.02);
    const back = box(g, 1.25, 0.75, 0.2, MP.panel(1, 1), 0, 1.45, -0.22); back.rotation.x = -0.18;
    // 仪表盘：表盘 + 指针（进度）
    const dial = new THREE.Mesh(new THREE.CircleGeometry(0.17, 16), glow(0xe9dbb4, 0.95)); dial.position.set(-0.32, 1.48, -0.1); dial.rotation.x = -0.18; g.add(dial);
    const needle = new THREE.Group(); needle.position.set(-0.32, 1.48, -0.085); needle.rotation.x = -0.18; g.add(needle);
    box(needle, 0.012, 0.15, 0.01, MP.color(0x2a1f14), 0, 0.07, 0);
    // 电报键 / 开关 / 纸带
    box(g, 0.22, 0.06, 0.12, MP.iron(), 0.15, 1.11, 0.12);
    for (let k = 0; k < 4; k++) box(g, 0.05, 0.1, 0.05, MP.color(k % 2 ? 0x8a3a2a : 0x2a2a2a, 0.5), 0.15 + k * 0.1, 1.47, -0.1);
    const paper = box(g, 0.12, 0.004, 0.5, MP.color(0xe8dfc8, 0.95), 0.44, 1.09, 0.1); paper.scale.z = 0.05;
    // 状态灯（黄=待操作，暖白=完成，青=被封锁）
    const lamp = box(g, 0.14, 0.14, 0.14, glow(0xE1B65B, 1.6), 0.45, 1.88, -0.25);
    cyl(g, 0.02, 0.02, 0.35, 4, MP.iron(), 0.45, 1.7, -0.25);
    // 封锁栅栏：两道青色光栏（默认隐藏）
    const lockBars = new THREE.Group(); lockBars.visible = false; g.add(lockBars);
    for (const y of [0.55, 1.05]) box(lockBars, 1.6, 0.04, 0.04, glow(0x78B8B5, 2.2), 0, y, 0.55);
    // 检修台的搪瓷边、工作灯、端子排、抽屉和按压电键。随设施一同合批。
    const brass = MP.color(0xc69955,.44,.38), blue = MP.color(0x34606a,.55,.24);
    box(g,1.36,.095,.61,blue,0,.076,0);
    box(g,1.29,.045,.24,blue,0,1.84,-.21);
    box(g,.82,.045,.035,glow(0x7cf0de,1.17),-.125,1.79,-.092);
    for(const y of [.28,.54,.8]) {
      box(g,.61,.22,.04,blue,-.25,y,.332);
      box(g,.22,.041,.08,brass,-.25,y+.04,.36);
    }
    for(let k=0;k<5;k++) {
      box(g,.24,.023,.05,MP.iron(),.33,.4+.066*k,.33);
      cyl(g,.023,.026,.044,6,brass,-.46+k*.074,1.11,.15);
    }
    for(let k=0;k<6;k++) {
      const a=(k-2.5)*.52;
      box(g,.012,.045,.012,MP.iron(),-.32+.133*Math.sin(a),1.48+.133*Math.cos(a),-.081-.022*Math.cos(a)).rotation.z=-a;
    }
    const keyArm = new THREE.Group();
    keyArm.position.set(.16,1.154,.103); g.add(keyArm);
    box(keyArm,.048,.037,.26,brass,0,0,.067);
    cyl(keyArm,.05,.045,.06,5,MP.woodDark(),0,.042,.174);
    // 机型在轮廓与活动构件上可区分，独立的转轴仅在操作时转动。
    const rotor = new THREE.Group();
    g.add(rotor);
    if(i===0 || i===3) {
      rotor.position.set(-.49,2.04,-.216);
      box(g,.038,.35,.04,brass,-.49,1.91,-.26);
      for(const z of [-.06,.06]) {
        cyl(rotor,.207,.207,.03,10,brass,0,0,z).rotation.x=Math.PI/2;
        for(let k=0;k<3;k++) {
          const a=k*2.094;
          cyl(rotor,.052,.052,.042,6,MP.iron(),Math.sin(a)*.116,Math.cos(a)*.116,z).rotation.x=Math.PI/2;
        }
      }
      cyl(rotor,.17,.17,.093,10,i===0?MP.color(0xe6dab4):MP.rust(),0,0,0).rotation.x=Math.PI/2;
      if(i===3)for(let j=0;j<2;j++) {
        const coil = new THREE.Mesh(new THREE.TorusGeometry(.23,.035,5,10),MP.rust());
        coil.position.set(-.66,.67+j*.086,.03); coil.rotation.y=1.57;g.add(coil);
      }
    } else {
      rotor.position.set(-.38,2.08,-.23);
      cyl(g,.25,.25,.13,12,MP.iron(),-.38,2.08,-.32).rotation.x=Math.PI/2;
      cyl(g,.207,.207,.03,12,glow(i===2?0x8ecdc9:0xedce90,.77),-.38,2.08,-.245).rotation.x=Math.PI/2;
      box(rotor,.031,.17,.025,MP.iron(),0,.075,.024);
      box(rotor,.126,.026,.026,MP.iron(),-.051,0,.024);
    }
    batch.pack(rotor); batch.pack(keyArm);
    // 每处设施的地方特色
    if (i === 2) { cyl(g, 0.08, 0.08, 2.6, 6, MP.iron(), -0.9, 1.3, 0); box(g, 0.5, 0.5, 0.1, MP.color(0x8a3a2a, 0.6), -0.9, 2.5, 0); }     // 信号臂
    if (i === 5) { box(g, 0.5, 0.6, 0.4, MP.panel(1, 1), 0.95, 0.3, 0); }
    batch.pack(g, [needle, paper, lamp, lockBars, rotor, keyArm]);
    root.add(g);
    const em = addEmitter({ id: t.id, x: t.x+.34*Math.sin(g.rotation.y), y: 1.91 + g.position.y, z: t.z+.34*Math.cos(g.rotation.y), color: 0xE1B65B, intensity: 0.9, distance: 4, priority: 1.5 });
    consoles.set(t.id,{id:t.id,group:g,lamp,lockBars,emitter:em,operate(progress,active,time,sending){
      rotor.rotation.z=-progress*Math.PI*(t.id==='task_5'?2:10);
      keyArm.rotation.x=active||sending ? .19+Math.sin(time*17)*.17 : 0;
      needle.rotation.z=1.2-progress*2.4;
      paper.scale.z=.05+progress*.95;
      paper.position.z=.1+progress*.22;
    }});
  });

  // ── 储物柜 ──
  const lockers = new Map<string, LockerHandle>();
  for (const l of LOCKERS) {
    const g = new THREE.Group(); g.position.set(l.x, elevation(l.x,l.z), l.z); g.rotation.y = l.rot ?? 0;
    const body = box(g, 0.72, 2.0, 0.55, MP.panel(1, 1), 0, 1.0, -0.02); worldUV(body, 0.7);
    box(g, 0.76, 0.06, 0.6, MP.iron(), 0, 2.02, -0.02);
    const door = new THREE.Group(); door.position.set(-0.34, 0, 0.27); g.add(door);
    box(door, 0.68, 1.9, 0.04, MP.coal(), 0.34, 1.0, 0);
    for (const y of [1.65, 1.55, 1.45]) box(door, 0.4, 0.025, 0.02, MP.color(0x111418), 0.34, y, 0.025);
    box(door, 0.04, 0.16, 0.05, MP.color(0xb8a060, 0.4, 0.7), 0.6, 1.0, 0.03);
    batch.pack(g, [door]);
    batch.pack(door);
    root.add(g);
    lockers.set(l.id, { id: l.id, door, open: 0 });
  }

  // ── 拘束站（临时登记桩，设定集 §8.4）──
  const posts = new Map<string, PostHandle>();
  const ringGeo = new THREE.RingGeometry(1.1, 1.25, 40);
  for (const p of RESTRAINTS) {
    const g = new THREE.Group(); g.position.set(p.x, 0, p.z);
    box(g, 1.3, 0.12, 1.3, MP.concrete(1, 1), 0, 0.06, 0);
    const pole = box(g, 0.16, 2.1, 0.16, MP.panel(1, 1), 0, 1.15, -0.2); worldUV(pole, 0.6);
    box(g, 0.5, 0.42, 0.3, MP.panel(1, 1), 0, 1.75, -0.2);
    box(g, 0.34, 0.16, 0.02, glow(0x9fd8d4, 1.2), 0, 1.8, -0.04);
    const lamp = box(g, 0.14, 0.14, 0.14, glow(0x3a5a5c, 1), 0, 2.32, -0.2);
    // 地面环：拘束倒计时
    const ring = new THREE.Mesh(ringGeo, new THREE.MeshBasicMaterial({ color: 0x78B8B5, transparent: true, opacity: 0.0, depthWrite: false }));
    ring.rotation.x = -Math.PI / 2; ring.position.y = 0.14; g.add(ring);
    batch.pack(g, [ring, lamp]);
    root.add(g);
    const em = addEmitter({ id: p.id, x: p.x, y: 2.2, z: p.z, color: 0x78B8B5, intensity: 0, distance: 6, priority: 3, on: false });
    posts.set(p.id, { id: p.id, lamp, ring, emitter: em });
  }

  // ── 出口闸门 ──
  const gates = new Map<string, GateHandle>();
  for (const e of EXITS) {
    const axis: 'x' | 'z' = e.id === 'exit_b' ? 'z' : 'x';     // 闸门横跨的方向
    const g = new THREE.Group();
    const {x:gx,z:gz}=gateFrame(e.id);
    g.position.set(gx, 0, gz); if (axis === 'z') g.rotation.y = Math.PI / 2;
    for (const s of [-1, 1]) {
      box(g, 0.4, 3.2, 0.4, MP.brick(1, 1), s * GATE_HALF, 1.6, 0);
      box(g, 0.5, 0.15, 0.5, MP.concrete(1, 1), s * GATE_HALF, 3.27, 0);
    }
    box(g, 5.6, 0.35, 0.3, MP.iron(), 0, 3.5, 0);
    box(g, 2.2, 0.5, 0.05, MP.sign(), 0, 3.5, 0.18);
    const mkLeaf = (s: number) => {
      const leaf = new THREE.Group(); leaf.position.set(s * 2.4, 0, 0); g.add(leaf);
      box(leaf, 2.35, 0.08, 0.06, MP.iron(), -s * 1.18, 2.4, 0);
      box(leaf, 2.35, 0.08, 0.06, MP.iron(), -s * 1.18, 0.35, 0);
      for (let k = 0; k < 9; k++) box(leaf, 0.04, 2.1, 0.04, MP.iron(), -s * (0.12 + k * 0.27), 1.38, 0);
      box(leaf, 0.05, 2.6, 0.05, MP.iron(), -s * 1.18, 1.4, 0).rotation.z = s * 0.9;
      return leaf;
    };
    const leafA = mkLeaf(-1), leafB = mkLeaf(1);
    const lampR = box(g, 0.16, 0.16, 0.16, glow(0xd04535, 1.8), -2.6, 3.5, 0.25);
    const lampG = box(g, 0.16, 0.16, 0.16, glow(0x1e3a24, 1), 2.6, 3.5, 0.25);
    // 闸箱 + 拉杆（玩家在 exit spot 拉闸）
    const lv = new THREE.Group();
    const lx = e.x - gx, lz = e.z - gz;
    const local = new THREE.Vector3(lx, 0, lz).applyAxisAngle(new THREE.Vector3(0, 1, 0), -g.rotation.y);
    lv.position.copy(local).setY(0);
    g.add(lv);
    box(lv, 0.6, 1.2, 0.4, MP.panel(1, 1), 0, 0.6, 0);
    const lever = new THREE.Group(); lever.position.set(0, 1.0, 0.22); lv.add(lever);
    box(lever, 0.05, 0.5, 0.05, MP.iron(), 0, 0.22, 0);
    box(lever, 0.12, 0.08, 0.08, MP.color(0x8a3a2a, 0.5), 0, 0.48, 0);
    lever.rotation.x = -0.9;
    batch.pack(leafA); batch.pack(leafB);
    batch.pack(lever); batch.pack(lv, [lever]);
    batch.pack(g, [leafA, leafB, lv, lampR, lampG]);
    root.add(g);
    const em = addEmitter({ id: e.id, x: gx, y: 3.3, z: gz, color: 0xd04535, intensity: 1.0, distance: 6, priority: 2.5 });
    gates.set(e.id, { id: e.id, leafA, leafB, lampR, lampG, emitter: em, lever, axis });
  }

  // ── 广播塔航标灯 ──
  const beacon = box(root, 0.22, 0.22, 0.22, glow(0xff3a2a, 2.4), 25, 10.2, 23);
  addEmitter({ id: 'beacon', x: 25, y: 10, z: 23, color: 0xff4030, intensity: 0, distance: 8, priority: 0.5 });
  // 车站钟的指针（贴在钟楼南面的钟面上：钟楼中心 z=-16.5+1.2，南面在 +0.9 处）
  const clockHand = new THREE.Group(); clockHand.position.set(15.5, 4.2 + 1.65, -16.5 + 1.2 + 0.92);
  box(clockHand, 0.04, 0.45, 0.02, MP.color(0x1a140e), 0, 0.2, 0);
  const hourHand=new THREE.Group();
  hourHand.position.copy(clockHand.position);hourHand.position.z+=.027;
  box(hourHand,.069,.33,.021,MP.color(0x3e2822),0,.14,0);
  root.add(clockHand,hourHand);
  tower?.attachments.push(beacon);
  station?.attachments.push(clockHand,hourHand);

  // 合并全局静态物
  streets(root, batch);
  const grove=canopy();
  root.add(batch.bake(statics), roadside(), grove.mesh);
  const dispose = () => {
    ao.dispose(); batch.dispose();
    for(const o of occluders)o.material.dispose();
    wireMat.dispose();
    for (const p of posts.values()) (p.ring.material as THREE.Material).dispose();
  };
  for (const o of occluders) if (o.canopy) covers.push(o);
  return { root, emitters, occluders, covers, consoles, gates, lockers, posts, windows, beacon, clockHand, hourHand, animators,
    vfx: { steam: steamPts, arcs: arcPts, drips }, slabs, dispose,
    updateLOD(x,z,radius) {
      batch.updateLOD(x,z,radius);
      grove.updateLOD(x,z,radius);
    } };

  // ── 道具函数（闭包内复用 R）──
  function bench(p: THREE.Object3D, x: number, y: number, z: number, ry: number) {
    const g = new THREE.Group(); g.position.set(x, y, z); g.rotation.y = ry; p.add(g);
    for (const s of [-0.7, 0.7]) box(g, 0.08, 0.45, 0.4, MP.iron(), s, 0.22, 0);
    box(g, 1.7, 0.06, 0.45, MP.woodDark(), 0, 0.46, 0);
    box(g, 1.7, 0.35, 0.05, MP.woodDark(), 0, 0.72, -0.2);
  }
  function luggageCart(p: THREE.Object3D, x: number, y: number, z: number) {
    const g = new THREE.Group(); g.position.set(x, y, z); p.add(g);
    box(g, 1.6, 0.08, 0.9, MP.woodDark(), 0, 0.45, 0);
    for (const sx of [-0.6, 0.6]) for (const sz of [-0.4, 0.4]) cyl(g, 0.16, 0.16, 0.06, 8, MP.iron(), sx, 0.2, sz).rotation.x = Math.PI / 2;
    box(g, 0.6, 0.45, 0.4, MP.color(0x5a3a26), -0.3, 0.72, 0);
    box(g, 0.5, 0.35, 0.35, MP.color(0x3a4a3a), 0.35, 0.67, 0.1);
  }
  function boxcar(p: THREE.Object3D, x: number, z: number, color: number, r: () => number) {
    const g = new THREE.Group(); g.position.set(x, 0, z); p.add(g);
    box(g, 8.4, 0.3, 2.7, MP.iron(), 0, 1.0, 0);
    const bodyM = mat(`car_${color}`, { color, rough: 0.8, rim: 0.4 });
    const body = box(g, 8.2, 2.6, 2.6, bodyM, 0, 2.45, 0);
    void body;
    // 车体加强筋比车体矮 4cm：与车体顶面同高的话会被车顶盖住，但在合并前两者共面
    for (let i = -3; i <= 3; i++) box(g, 0.08, 2.56, 2.64, MP.color(0x1e1a16, 0.7), i * 1.15, 2.43, 0);
    box(g, 8.4, 0.18, 2.8, MP.color(0x2a2a2c, 0.6, 0.3), 0, 3.82, 0);
    box(g, 2.2, 2.2, 0.06, MP.color(0x2a2420), r() < 0.5 ? -1.5 : 1.5, 2.3, 1.32);
    box(g, 1.2, 0.5, 0.02, MP.color(0xd8ccaf, 0.9), 2.5, 3.0, 1.32);
    for (const sx of [-2.9, -2.1, 2.1, 2.9]) for (const sz of [-1.0, 1.0]) cyl(g, 0.42, 0.42, 0.14, 10, MP.iron(), sx, 0.5, sz).rotation.x = Math.PI / 2;
  }
  function flatcar(p: THREE.Object3D, x: number, z: number) {
    const g = new THREE.Group(); g.position.set(x, 0, z); p.add(g);
    box(g, 8, 0.35, 2.6, MP.iron(), 0, 1.0, 0);
    box(g, 2.6, 1.4, 2.0, MP.crate(), -2, 1.9, 0);
    box(g, 1.8, 1.0, 1.6, MP.crate(), 1.2, 1.7, 0.2);
    cyl(g, 0.6, 0.6, 2.2, 10, MP.rust(), 3.0, 1.8, 0).rotation.x = Math.PI / 2;
    for (const sx of [-2.6, 2.6]) for (const sz of [-1.0, 1.0]) cyl(g, 0.42, 0.42, 0.14, 10, MP.iron(), sx, 0.5, sz).rotation.x = Math.PI / 2;
  }
  function planter(p: THREE.Object3D, x: number, z: number) {
    box(p, 0.5, 0.35, 0.35, MP.color(0x8a4a32), x, 0.18, z);
    const bush = new THREE.Mesh(new THREE.IcosahedronGeometry(0.32, 0), mat('leaf', { color: 0x4a6040, rough: 0.9, rim: 0.4 }));
    bush.position.set(x, 0.55, z); bush.castShadow = true; p.add(bush);
  }
  function bicycle(p: THREE.Object3D, x: number, z: number, ry: number) {
    const g = new THREE.Group(); g.position.set(x, 0, z); g.rotation.y = ry; p.add(g);
    const tire = MP.color(0x111111, 0.9);
    for (const s of [-0.5, 0.5]) { const t = new THREE.Mesh(new THREE.TorusGeometry(0.32, 0.03, 4, 14), tire); t.position.set(s, 0.34, 0); g.add(t); }
    box(g, 0.95, 0.04, 0.04, MP.color(0x2e4a3a, 0.5, 0.4), 0, 0.6, 0).rotation.z = 0.15;
    box(g, 0.036, 0.4, 0.036, MP.color(0x2e4a3a, 0.5, 0.4), 0.05, 0.5, 0);   // 比上管细一点：两者交叉处不共面
    box(g, 0.2, 0.04, 0.12, MP.woodDark(), -0.05, 0.75, 0);
    box(g, 0.04, 0.04, 0.4, MP.iron(), 0.45, 0.8, 0);
  }
  function barrel(p: THREE.Object3D, x: number, z: number) {
    if(stairs.some(a=>inside(a,x,z,.43)))return;
    cyl(p, 0.3, 0.3, 0.85, 10, MP.color(0x4a3426, 0.85), x, 0.43, z);
    for (const y of [0.2, 0.65]) { const b = new THREE.Mesh(new THREE.TorusGeometry(0.31, 0.02, 4, 12), MP.iron()); b.rotation.x = Math.PI / 2; b.position.set(x, y, z); p.add(b); }
  }
  function poster(p: THREE.Object3D, x: number, y: number, z: number, ry: number) {
    const m = new THREE.Mesh(new THREE.PlaneGeometry(0.7, 0.875), MP.poster());
    m.position.set(x, y, z); m.rotation.y = ry; m.receiveShadow = true; p.add(m);
  }
  function noticeBoard(p: THREE.Object3D, x: number, z: number, ry: number) {
    const g = new THREE.Group(); g.position.set(x, 0, z); g.rotation.y = ry; p.add(g);
    for (const s of [-0.75, 0.75]) box(g, 0.08, 1.9, 0.08, MP.woodDark(), s, 0.95, 0);
    box(g, 1.7, 1.0, 0.06, MP.woodDark(), 0, 1.45, 0);
    box(g, 1.9, 0.08, 0.3, MP.color(0x2e4a3a, 0.7), 0, 2.0, 0.05);
    for (let i = 0; i < 3; i++) poster(g, -0.5 + i * 0.5, 1.45, 0.035 + i * 0.001, 0);
    g.children.slice(-3).forEach((c, i) => c.scale.setScalar(0.62 - i * 0.04));
  }
  function clothesline(p: THREE.Object3D, x0: number, z0: number, x1: number, z1: number, r: () => number) {
    cyl(p, 0.04, 0.05, 2.0, 5, MP.woodDark(), x0, 1.0, z0);
    cyl(p, 0.04, 0.05, 2.0, 5, MP.woodDark(), x1, 1.0, z1);
    const len = Math.hypot(x1 - x0, z1 - z0), ang = Math.atan2(z1 - z0, x1 - x0);
    const line = box(p, len, 0.015, 0.015, MP.color(0xcfc6b0), (x0 + x1) / 2, 1.88, (z0 + z1) / 2); line.rotation.y = -ang;
    const cols = [0xd8ccaf, 0x77816B, 0xA45D48, 0xe8e4d8, 0x3a4e6a];
    for (let i = 1; i < 6; i++) {
      const t = i / 6, w = 0.35 + r() * 0.3;
      const cloth = box(p, w, 0.5 + r() * 0.3, 0.02, mat(`cloth_${i}`, { color: cols[i % 5], rough: 0.95, rim: 0.4, side: THREE.DoubleSide }), x0 + (x1 - x0) * t, 1.55, z0 + (z1 - z0) * t);
      cloth.rotation.y = -ang; cloth.userData.pin = 'top';
    }
  }
}
