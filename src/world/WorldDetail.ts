/**
 * WorldDetail.ts — 场景细节与可动道具
 *
 * 约定：
 *  - 静态细节函数把网格加进"之后会被 bake() 的组"里，并且**只复用该组已有的材质**
 *    （bake 按材质合并，每多一种材质就多一个 draw call）。
 *  - 可动道具函数把网格加进 root（不参与 bake），并返回一个 animator(t, dt)。
 *  - 所有几何都在世界坐标里预先摆好，网格自身保持单位变换。
 */
import * as THREE from 'three';
import { mergeGeometries } from 'three/examples/jsm/utils/BufferGeometryUtils.js';
import { MP, mat, SharedUniforms } from '../art/Mat';

export type Animator = (t: number, dt: number) => void;

// ── 几何小工具 ──────────────────────────────────────────────────────
function boxG(w: number, h: number, d: number, x: number, y: number, z: number, ry = 0, rx = 0, rz = 0): THREE.BufferGeometry {
  const g = new THREE.BoxGeometry(w, h, d);
  if (rz) g.rotateZ(rz);
  if (ry) g.rotateY(ry);
  if (rx) g.rotateX(rx);
  g.translate(x, y, z);
  return g;
}
function cylG(rt: number, rb: number, h: number, seg: number, x: number, y: number, z: number, rx = 0, rz = 0, ry = 0): THREE.BufferGeometry {
  const g = new THREE.CylinderGeometry(rt, rb, h, seg);
  if (rz) g.rotateZ(rz);
  if (ry) g.rotateY(ry);
  if (rx) g.rotateX(rx);
  g.translate(x, y, z);
  return g;
}
function add(p: THREE.Object3D, geos: THREE.BufferGeometry[], m: THREE.Material, cast = true): THREE.Mesh {
  let g = geos[0];
  if (geos.length > 1) {
    const merged = mergeGeometries(geos);
    if (merged) { g = merged; for (const x of geos) x.dispose(); }
  }
  const mesh = new THREE.Mesh(g, m);
  mesh.castShadow = cast; mesh.receiveShadow = cast;
  p.add(mesh);
  return mesh;
}

// ── 建筑细节（零新增材质）───────────────────────────────────────────
/** 民居：檐板、落水管、门台阶、信箱门牌 —— 全部复用该建筑已有的材质 */
export function houseTrim(g: THREE.Object3D, x0: number, z0: number, x1: number, z1: number, h: number, doorX: number): void {
  const w = x1 - x0, d = z1 - z0, cx = (x0 + x1) / 2, cz = (z0 + z1) / 2;
  const wood = MP.woodDark(), conc = MP.concrete(1, 1), frame = MP.color(0x3a2c20);
  // 檐板：屋顶与墙之间的一圈深色木板，屋顶才"坐"得住。顶面比墙顶低 5mm，避免与墙顶共面
  add(g, [
    boxG(w + 0.44, 0.12, 0.07, cx, h - 0.065, z1 + 0.19), boxG(w + 0.44, 0.12, 0.07, cx, h - 0.065, z0 - 0.19),
    // 东西两块比南北两块短 7cm：四角不相交（相交处顶面共面会闪烁）
    boxG(0.07, 0.12, d + 0.30, x1 + 0.19, h - 0.065, cz), boxG(0.07, 0.12, d + 0.30, x0 - 0.19, h - 0.065, cz),
  ], wood);
  // 陶土落水管 + 管箍 + 出水口
  add(g, [
    cylG(0.055, 0.055, h - 0.3, 6, x1 + 0.1, (h - 0.3) / 2 + 0.15, z1 + 0.1),
    boxG(0.16, 0.08, 0.16, x1 + 0.1, h - 0.4, z1 + 0.1), boxG(0.16, 0.08, 0.16, x1 + 0.1, 0.7, z1 + 0.1),
    boxG(0.22, 0.07, 0.22, x1 + 0.12, 0.05, z1 + 0.2),
  ], conc);
  // 门台阶
  add(g, [boxG(1.35, 0.12, 0.5, doorX, 0.06, z1 + 0.3)], conc);
  // 信箱 + 门牌
  add(g, [
    boxG(0.26, 0.2, 0.1, doorX + 0.95, 1.2, z1 + 0.06), boxG(0.3, 0.04, 0.14, doorX + 0.95, 1.32, z1 + 0.07),
    boxG(0.22, 0.12, 0.03, doorX - 0.75, 1.75, z1 + 0.04),
  ], frame);
}

/** 仓库：壁柱、墙顶压条、通风百叶。winXs 是南立面高窗的中心 x，壁柱会避开它们 */
export function warehouseTrim(g: THREE.Object3D, x0: number, z0: number, x1: number, z1: number, h: number, winXs: number[] = []): void {
  const w = x1 - x0, cx = (x0 + x1) / 2, cz = (z0 + z1) / 2;
  // 壁柱：把大面墙分段，小屏上才读得出体量。
  // 两个约束：① 避开高窗（否则壁柱会挡在窗前，且与窗框正面共面 → 闪烁）；
  //          ② 顶端低于墙顶压条（压条正面与壁柱正面在同一平面上，重叠处会闪烁）
  const n = Math.max(2, Math.round(w / 3.2));
  const ph = h - 0.32;
  const pil: THREE.BufferGeometry[] = [];
  for (let i = 0; i <= n; i++) {
    const x = x0 + (i / n) * w;
    if (winXs.some(wx => Math.abs(wx - x) < 0.9)) continue;
    pil.push(boxG(0.32, ph, 0.12, x, ph / 2, z1 + 0.05));
    pil.push(boxG(0.32, ph, 0.12, x, ph / 2, z0 - 0.05));
  }
  if (pil.length) add(g, pil, MP.brick(1, 1));
  // 墙顶铁皮压条
  add(g, [boxG(w + 0.06, 0.1, 0.06, cx, h - 0.55, z1 + 0.04), boxG(w + 0.06, 0.1, 0.06, cx, h - 0.55, z0 - 0.04)], MP.iron());
  // 通风百叶
  const lv: THREE.BufferGeometry[] = [];
  for (let k = 0; k < 4; k++) {
    lv.push(boxG(0.9, 0.05, 0.09, cx - 1.6, 3.0 + k * 0.12, z1 + 0.07));
    lv.push(boxG(0.9, 0.05, 0.09, cx + 1.6, 3.0 + k * 0.12, z0 - 0.07));
  }
  add(g, lv, MP.tin(1, 1));
  void cz;
}

/** 站房：门廊檐沟 + 落水管 + 挂钟外壳（摆锤由 pendulum() 提供） */
export function stationTrim(g: THREE.Object3D, x0: number, z1: number, x1: number, h: number, clockX: number): void {
  // 横向檐沟由雨棚铜边替代，遮挡人物时一起退隐。
  add(g, [
    cylG(0.05, 0.05, 2.9, 6, x0 + 0.25, 1.45, z1 + 2.0), cylG(0.05, 0.05, 2.9, 6, x1 - 0.25, 1.45, z1 + 2.0),
  ], MP.iron());
  // 挂钟：外壳 + 表盘（摆锤是另一个可动对象）
  add(g, [boxG(0.56, 0.9, 0.14, clockX, 3.25, z1 + 0.09)], MP.woodDark());
  add(g, [cylG(0.2, 0.2, 0.02, 12, clockX, 3.42, z1 + 0.17, Math.PI / 2)], MP.color(0xd8ccaf));
  void h;
}

// ── 全局静态细节（statics 组：每种新材质只多 1 个 draw call）────────
/** 灌木 / 树篱：贴着围栏与墙角，不占可行走区域 */
export function hedge(p: THREE.Object3D, x: number, z: number, r: number, seed: number): void {
  const g = new THREE.IcosahedronGeometry(r, 0);
  g.rotateY(seed * 1.7); g.scale(1, 0.8 + (seed % 3) * 0.12, 1);
  g.translate(x, r * 0.62, z);
  add(p, [g], MP.leaves(1, 1));
}
/** 蒸汽管道：水平管 + 法兰 */
export function pipeRun(p: THREE.Object3D, x0: number, y: number, z0: number, x1: number, z1: number, radius = 0.13): void {
  const len = Math.hypot(x1 - x0, z1 - z0), ang = Math.atan2(z1 - z0, x1 - x0);
  const geos = [cylG(radius, radius, len, 8, 0, 0, 0, 0, Math.PI / 2)];
  for (const t of [-0.45, 0, 0.45]) geos.push(cylG(radius * 1.45, radius * 1.45, 0.06, 8, t * len, 0, 0, 0, Math.PI / 2));
  const g = mergeGeometries(geos)!;
  for (const x of geos) x.dispose();
  g.rotateY(-ang);
  g.translate((x0 + x1) / 2, y, (z0 + z1) / 2);
  add(p, [g], MP.rustMap(1, 2));
}
/** 竖直管道（阀门站的立管） */
export function pipeUp(p: THREE.Object3D, x: number, y0: number, y1: number, z: number, radius = 0.11): void {
  add(p, [
    cylG(radius, radius, y1 - y0, 8, x, (y0 + y1) / 2, z),
    cylG(radius * 1.5, radius * 1.5, 0.07, 8, x, y0 + 0.12, z), cylG(radius * 1.5, radius * 1.5, 0.07, 8, x, y1 - 0.12, z),
  ], MP.rustMap(1, 2));
}
/** 井盖 */
export function manhole(p: THREE.Object3D, x: number, z: number): void {
  add(p, [cylG(0.42, 0.42, 0.03, 12, x, 0.03, z), cylG(0.3, 0.3, 0.035, 12, x, 0.032, z)], MP.iron(), false);
}
/** 托盘 */
export function pallet(p: THREE.Object3D, x: number, z: number, ry: number): void {
  const geos: THREE.BufferGeometry[] = [];
  // 三根垫木沿 x 方向、彼此在 z 上错开（若在 x 上错开，三根会叠在一起、顶面共面闪烁）
  for (const o of [-0.42, 0, 0.42]) geos.push(boxG(1.1, 0.08, 0.12, 0, 0.04, o));
  for (const o of [-0.45, -0.15, 0.15, 0.45]) geos.push(boxG(0.16, 0.03, 1.0, o, 0.095, 0));
  const g = mergeGeometries(geos)!;
  for (const q of geos) q.dispose();
  g.rotateY(ry); g.translate(x, 0, z);
  add(p, [g], MP.woodDark());
}
/** 遮雨布（帆布）：盖在货堆上，带风摆 */
export function tarp(p: THREE.Object3D, x: number, y: number, z: number, w: number, d: number, ry: number): void {
  const g = boxG(w, 0.06, d, 0, 0, 0);
  g.rotateY(ry); g.translate(x, y, z);
  add(p, [g], mat('tarp', { map: 'fabric', color: 0x6f7a62, rough: 0.95, rim: 0.35, sway: { amp: 0.03, freq: 1.3, by: 'uvx', worldPhase: true }, side: THREE.DoubleSide }));
}
/** 电线杆上的变压器与瓷瓶 */
export function poleGear(p: THREE.Object3D, x: number, z: number, alongX: boolean): void {
  const off = (o: number): [number, number] => (alongX ? [0, o] : [o, 0]);
  const [bx, bz] = off(0.32);
  add(p, [
    boxG(0.5, 0.7, 0.42, x + bx, 4.9, z + bz),
    boxG(0.56, 0.06, 0.48, x + bx, 5.28, z + bz),
    cylG(0.05, 0.05, 0.3, 6, x + bx, 5.45, z + bz),
  ], MP.panel(1, 1));
  const ins: THREE.BufferGeometry[] = [];
  for (const o of [-0.5, 0, 0.5]) { const [ix, iz] = off(o); ins.push(cylG(0.05, 0.07, 0.16, 6, x + ix, 5.98, z + iz)); }
  add(p, ins, MP.color(0xcfd8d0, 0.3));
}

// ── 可动道具（加进 root，返回 animator）────────────────────────────
/** 风向袋：随风转向、垂落 */
export function windsock(parent: THREE.Object3D, x: number, y: number, z: number): Animator {
  const pivot = new THREE.Group(); pivot.position.set(x, y, z); parent.add(pivot);
  const g = new THREE.CylinderGeometry(0.1, 0.28, 1.3, 8, 1, true);
  g.rotateZ(-Math.PI / 2); g.translate(0.65, 0, 0);
  const sock = new THREE.Mesh(g, mat('windsock', { map: 'fabric', color: 0xc86a4a, rough: 0.95, rim: 0.3, side: THREE.DoubleSide }));
  sock.castShadow = true;
  pivot.add(sock);
  const base = Math.random() * 6.28;
  return (t) => {
    const gust = 0.5 + 0.5 * Math.sin(t * 0.37) * Math.sin(t * 0.11 + 1.3);
    pivot.rotation.y = base + Math.sin(t * 0.23) * 0.6 + Math.sin(t * 0.9) * 0.1;
    sock.rotation.z = -0.75 + 0.6 * gust + Math.sin(t * 2.3) * 0.06;
  };
}

/** 钟摆 */
export function pendulum(parent: THREE.Object3D, x: number, y: number, z: number): Animator {
  const arm = new THREE.Group(); arm.position.set(x, y, z); parent.add(arm);
  const bob = new THREE.CylinderGeometry(0.09, 0.09, 0.03, 10);
  bob.rotateX(Math.PI / 2); bob.translate(0, -0.5, 0);
  add(arm, [boxG(0.03, 0.5, 0.02, 0, -0.25, 0), bob], MP.color(0xb8a060, 0.4, 0.7));
  const ph = Math.random() * 6.28;
  return (t) => { arm.rotation.z = Math.sin(t * 3.1 + ph) * 0.32; };
}

/** 排风扇：叶片转速随"电压"起伏 */
export function fan(parent: THREE.Object3D, x: number, y: number, z: number, ry: number): Animator {
  const pivot = new THREE.Group(); pivot.position.set(x, y, z); pivot.rotation.y = ry; parent.add(pivot);
  const geos: THREE.BufferGeometry[] = [];
  // 四片叶子的厚度略有差别：同厚的话它们在轮毂处共面重叠，会闪烁
  for (let i = 0; i < 4; i++) { const b = boxG(0.1, 0.36, 0.02 - i * 0.003, 0, 0.2, 0); b.rotateZ(i * Math.PI / 2); geos.push(b); }
  geos.push(cylG(0.06, 0.06, 0.06, 8, 0, 0, 0, Math.PI / 2));
  const blades = add(pivot, geos, MP.iron());
  const sp = 5 + Math.random() * 3;
  return (t, dt) => { blades.rotation.z += dt * sp * (0.55 + 0.45 * Math.sin(t * 0.7)); };
}

/** 信号臂：每隔几秒抬起 / 落下 */
export function semaphore(parent: THREE.Object3D, x: number, y: number, z: number): Animator {
  const pivot = new THREE.Group(); pivot.position.set(x, y, z); parent.add(pivot);
  const arm = new THREE.Group(); pivot.add(arm);
  add(arm, [boxG(0.95, 0.13, 0.03, 0.45, 0, 0), boxG(0.16, 0.22, 0.035, 0.86, 0, 0)], MP.color(0x8a3a2a, 0.6));
  let tgt = 0, cur = 0, next = 3 + Math.random() * 5;
  return (t, dt) => {
    if (t > next) { tgt = tgt > -0.4 ? -0.95 : 0; next = t + 4 + Math.random() * 7; }
    cur += (tgt - cur) * Math.min(1, dt * 5);
    arm.rotation.z = cur;
  };
}

/** 阀门手轮：缓慢来回拧 */
export function valve(parent: THREE.Object3D, x: number, y: number, z: number, ry: number): Animator {
  const pivot = new THREE.Group(); pivot.position.set(x, y, z); pivot.rotation.y = ry; parent.add(pivot);
  const geos: THREE.BufferGeometry[] = [new THREE.TorusGeometry(0.2, 0.03, 5, 14)];
  // 三根辐条厚度略有差别：同厚的话在轮毂处共面重叠，会闪烁
  for (let i = 0; i < 3; i++) { const s = boxG(0.4, 0.035, 0.03 - i * 0.004, 0, 0, 0); s.rotateZ(i * Math.PI / 3); geos.push(s); }
  const wheel = add(pivot, geos, MP.rust());
  return (t) => { wheel.rotation.z = Math.sin(t * 0.6) * 0.5 + Math.sin(t * 2.1) * 0.05; };
}

/** 压力表指针：随管道压力抖动 */
export function gauge(parent: THREE.Object3D, x: number, y: number, z: number, ry: number): Animator {
  const pivot = new THREE.Group(); pivot.position.set(x, y, z); pivot.rotation.y = ry; parent.add(pivot);
  const needle = add(pivot, [boxG(0.02, 0.14, 0.012, 0, 0.06, 0)], MP.color(0x8a3a2a, 0.6), false);
  const ph = Math.random() * 6.28;
  return (t) => { needle.rotation.z = -0.6 + Math.sin(t * 0.9 + ph) * 0.35 + Math.sin(t * 13 + ph) * 0.05; };
}

/** 吊灯：被阵风吹得微微摇晃 */
export function hangingLamp(parent: THREE.Object3D, x: number, y: number, z: number, len = 0.5): Animator {
  const pivot = new THREE.Group(); pivot.position.set(x, y, z); parent.add(pivot);
  const shade = new THREE.ConeGeometry(0.2, 0.14, 8, 1, true);
  shade.translate(0, -len - 0.05, 0);
  const bulb = new THREE.SphereGeometry(0.06, 6, 4);
  bulb.translate(0, -len - 0.1, 0);
  add(pivot, [boxG(0.015, len, 0.015, 0, -len / 2, 0), shade], MP.color(0x2d3a34, 0.5, 0.4));
  const lamp = new THREE.Mesh(bulb, mat('hangBulb', { color: 0xffe0a8, emissive: 0xffc070, emissiveIntensity: 2.2, rough: 0.4, rim: 0 }));
  pivot.add(lamp);
  const ph = Math.random() * 6.28;
  return (t) => {
    const gust = 0.5 + 0.5 * Math.sin(t * 0.37) * Math.sin(t * 0.11 + 1.3);
    pivot.rotation.z = Math.sin(t * 1.9 + ph) * (0.04 + 0.12 * gust);
    pivot.rotation.x = Math.sin(t * 1.5 + ph * 2) * (0.03 + 0.08 * gust);
  };
}

/** 排水沟里的流水：着色器驱动（与时间共享 uniform），返回空 animator 以便统一登记 */
export function flow(parent: THREE.Object3D, x0: number, z0: number, x1: number, z1: number, y: number): Animator {
  const len = Math.hypot(x1 - x0, z1 - z0), ang = Math.atan2(z1 - z0, x1 - x0);
  const geo = new THREE.PlaneGeometry(len, 0.5);
  geo.rotateX(-Math.PI / 2);
  const m = new THREE.ShaderMaterial({
    uniforms: { uTime: SharedUniforms.uTime },
    vertexShader: `varying vec2 vUv; void main(){ vUv = uv; gl_Position = projectionMatrix * modelViewMatrix * vec4(position, 1.0); }`,
    fragmentShader: `
      uniform float uTime; varying vec2 vUv;
      float h(float n){ return fract(sin(n) * 43758.5453); }
      float glint(float x, float lane){
        float s = fract(x * 0.5 - uTime * (0.5 + h(lane) * 0.9) + h(lane * 3.7));
        float pulse = smoothstep(0.63, 0.9, s) * (1.0 - smoothstep(0.9, 1.0, s));
        return pulse * (0.35 + 0.65 * h(lane + 9.0));
      }
      void main(){
        float x = vUv.x * 26.0;
        float lane = floor(x);
        float streak = mix(glint(x, lane), glint(x, lane + 1.0), smoothstep(0.0, 1.0, fract(x)));
        vec2 border = min(vUv, 1.0 - vUv);
        float edge = smoothstep(0.0, 0.06, border.x) * smoothstep(0.0, 0.3, border.y);
        gl_FragColor = vec4(vec3(0.45, 0.56, 0.62) * (0.3 + streak), (0.16 + streak * 0.5) * edge);
      }`,
    transparent: true, depthWrite: false,
  });
  const mesh = new THREE.Mesh(geo, m);
  mesh.position.set((x0 + x1) / 2, y, (z0 + z1) / 2);
  mesh.rotation.y = -ang;
  mesh.renderOrder = 1;
  parent.add(mesh);
  return () => { /* 着色器驱动 */ };
}
