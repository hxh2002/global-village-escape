/**
 * SceneObjects.ts v2 — 大幅升级的场景物件库
 * 参考 cinderwatch 的 Soup 几何构建器思路：细节分层、程序化纹理色
 * 新增：屋顶天窗/烟囱、门框、窗台、仓库桁架、锈迹点材质、地面砖缝
 */
import * as THREE from 'three';
import { M } from '../style/materials';

function box(w: number, h: number, d: number, mat: THREE.Material): THREE.Mesh {
  const m = new THREE.Mesh(new THREE.BoxGeometry(w, h, d), mat);
  m.castShadow = true; m.receiveShadow = true; return m;
}
function cyl(rt: number, rb: number, h: number, seg: number, mat: THREE.Material): THREE.Mesh {
  const m = new THREE.Mesh(new THREE.CylinderGeometry(rt, rb, h, seg), mat);
  m.castShadow = true; return m;
}
// ── 建筑 ──────────────────────────────────────────────────────────

/** 单层砖墙平房（含门框+窗台+烟囱） */
export function buildSimpleHouse(w = 4, d = 5, h = 2.8, roofH = 1.4): THREE.Group {
  const g = new THREE.Group();

  // 主墙体（Plaster + Brick 双层）
  const outer = box(w, h, d, M.wallPlaster()); outer.position.y = h / 2; g.add(outer);
  const brickStrip = box(w + 0.02, 0.5, d + 0.02, M.wallBrick());
  brickStrip.position.y = 0.25; g.add(brickStrip); // 底层砖裙

  // 山墙屋顶（棱柱）
  const roofGeo = new THREE.CylinderGeometry(0, Math.sqrt(w * w + d * d) / 2, roofH, 4, 1);
  roofGeo.rotateY(Math.PI / 4);
  const roof = new THREE.Mesh(roofGeo, M.roofTile()); roof.castShadow = true;
  roof.position.y = h + roofH / 2; g.add(roof);

  // 屋顶压条
  const ridge = box(w * 0.9, 0.08, 0.14, M.roofTin());
  ridge.position.y = h + roofH - 0.04; g.add(ridge);

  // 烟囱
  const chimney = box(0.3, 0.9, 0.3, M.wallBrick());
  chimney.position.set(w * 0.3, h + roofH * 0.6, d * 0.2); g.add(chimney);
  const chimneyTop = box(0.36, 0.08, 0.36, M.steelDark());
  chimneyTop.position.set(w * 0.3, h + roofH * 0.6 + 0.5, d * 0.2); g.add(chimneyTop);

  // 门框
  const doorFrame = box(0.86, 1.72, 0.08, M.wallBrick());
  doorFrame.position.set(0, 0.86, d / 2 + 0.04); g.add(doorFrame);
  const door = box(0.72, 1.60, 0.06, M.steelDark());
  door.position.set(0, 0.80, d / 2 + 0.06); g.add(door);
  // 门把手
  const handle = box(0.04, 0.04, 0.06, M.lampWarm());
  handle.position.set(0.24, 0.84, d / 2 + 0.10); g.add(handle);

  // 窗台（两侧）
  for (const xOff of [-w * 0.28, w * 0.28]) {
    const sill  = box(0.60, 0.06, 0.14, M.wallBrick());
    sill.position.set(xOff, h * 0.55 - 0.26, d / 2 + 0.07); g.add(sill);
    const win   = box(0.52, 0.52, 0.05, M.steelCyan());
    win.position.set(xOff, h * 0.55, d / 2 + 0.04); g.add(win);
    // 窗十字
    const hBar = box(0.52, 0.03, 0.04, M.wallBrick());
    hBar.position.set(xOff, h * 0.55, d / 2 + 0.06); g.add(hBar);
    const vBar = box(0.03, 0.52, 0.04, M.wallBrick());
    vBar.position.set(xOff, h * 0.55, d / 2 + 0.06); g.add(vBar);
  }

  return g;
}

/** 转运站站台（带遮雨棚+加强桁架） */
export function buildPlatform(len = 18, w = 3): THREE.Group {
  const g = new THREE.Group();

  // 站台本体（两层：混凝土边 + 板面）
  const base   = box(len + 0.2, 0.5, w + 0.2, M.wallBrick());
  const surface = box(len, 0.12, w, M.roadGravel());
  base.position.y = 0.25; surface.position.y = 0.56; g.add(base, surface);

  // 黄色安全线
  const line = box(len - 0.2, 0.01, 0.08, M.lampWarm());
  line.position.set(0, 0.63, w / 2 - 0.2); g.add(line);

  // 棚柱（加宽+底座）
  const cols = Math.floor(len / 4);
  for (let i = 0; i <= cols; i++) {
    const px = -len / 2 + i * (len / cols);
    const base2 = box(0.20, 0.18, 0.20, M.wallBrick());
    base2.position.set(px, 0.65, -w / 2 + 0.1); g.add(base2);
    const col = box(0.10, 2.4, 0.10, M.steelCyan());
    col.position.set(px, 1.86, -w / 2 + 0.1); g.add(col);
  }

  // 棚顶 + 桁架
  const canopy = box(len + 0.4, 0.10, w, M.roofTin());
  canopy.position.y = 3.1; g.add(canopy);
  for (let i = 0; i < cols; i++) {
    const px = -len / 2 + (i + 0.5) * (len / cols);
    const truss = box(len / cols - 0.05, 0.14, 0.08, M.steelDark());
    truss.position.set(px, 3.0, -w / 2 + 0.1); g.add(truss);
  }

  // 站牌
  const sign = box(1.0, 0.36, 0.06, M.steelCyan());
  sign.position.set(0, 2.6, -w / 2 + 0.12); g.add(sign);
  const signText = box(0.88, 0.24, 0.04, M.taskGlow());
  signText.position.set(0, 2.6, -w / 2 + 0.15); g.add(signText);

  return g;
}

/** 木质货架（3层，细节铆钉感） */
export function buildShelf(): THREE.Group {
  const g = new THREE.Group(); g.name = 'shelf_pushable';
  for (const x of [-0.46, 0.46]) {
    const side = box(0.07, 1.82, 1.02, M.crateWood());
    side.position.set(x, 0.91, 0); g.add(side);
  }
  for (const y of [0.18, 0.74, 1.30]) {
    const shelf = box(0.88, 0.07, 0.98, M.crateWood());
    shelf.position.y = y; g.add(shelf);
  }
  const back = box(0.98, 1.82, 0.05, M.crateWood());
  back.position.set(0, 0.91, -0.49); g.add(back);
  // 铆钉感（corner dots）
  for (const [x, y, z] of [[-0.44, 1.5, 0.48], [0.44, 1.5, 0.48], [-0.44, 0.1, 0.48], [0.44, 0.1, 0.48]] as [number,number,number][]) {
    const dot = box(0.04, 0.04, 0.03, M.steelDark());
    dot.position.set(x, y, z); g.add(dot);
  }
  return g;
}

/** 金属储物柜（藏匿点，锈迹材质感） */
export function buildLocker(): THREE.Group {
  const g = new THREE.Group(); g.name = 'locker_hide';
  const body = box(0.62, 1.92, 0.52, M.steelCyan());
  body.position.y = 0.96; g.add(body);
  // 铆钉边框
  const topRim = box(0.64, 0.05, 0.54, M.steelDark());
  topRim.position.y = 1.90; g.add(topRim);
  const botRim = box(0.64, 0.05, 0.54, M.steelDark());
  botRim.position.y = 0.03; g.add(botRim);
  // 门缝
  const seam = box(0.015, 1.88, 0.015, M.steelDark());
  seam.position.set(0, 0.95, 0.265); g.add(seam);
  // 通风槽（3条）
  for (const y of [1.6, 1.4, 1.2]) {
    const slot = box(0.42, 0.03, 0.03, M.steelDark());
    slot.position.set(0, y, 0.27); g.add(slot);
  }
  // 把手
  const handle = box(0.05, 0.14, 0.07, M.lampWarm());
  handle.position.set(0.20, 1.0, 0.28); g.add(handle);
  return g;
}

/** 电报/调度台（任务交互物，更多仪表细节） */
export function buildConsole(): THREE.Group {
  const g = new THREE.Group(); g.name = 'task_console';

  // 台身
  const body = box(1.22, 0.92, 0.58, M.taskConsole());
  body.position.y = 0.46; g.add(body);
  // 台面斜板
  const top = box(1.18, 0.09, 0.56, M.steelCyan());
  top.position.set(0, 0.925, 0); top.rotation.x = -0.12; g.add(top);
  // 侧面装饰线
  for (const x of [-0.58, 0.58]) {
    const side = box(0.04, 0.88, 0.56, M.steelDark());
    side.position.set(x, 0.46, 0); g.add(side);
  }

  // 仪表盘面
  const panel = box(0.94, 0.52, 0.05, M.steelDark());
  panel.position.set(0, 1.08, -0.24); panel.rotation.x = -0.32; g.add(panel);
  const screen = box(0.72, 0.36, 0.04, M.taskGlow());
  screen.position.set(0, 1.10, -0.22); screen.rotation.x = -0.32; g.add(screen);

  // 仪表盘小灯（3个点）
  for (let i = 0; i < 3; i++) {
    const dot = box(0.05, 0.05, 0.04, i === 0 ? M.lampWarm() : M.steelDark());
    dot.position.set(-0.14 + i * 0.14, 0.88, 0.25); g.add(dot);
  }
  // 旋钮
  for (const x of [-0.38, -0.22, 0.22, 0.38]) {
    const knob = cyl(0.035, 0.030, 0.06, 6, M.steelCyan());
    knob.position.set(x, 0.90, 0.26); g.add(knob);
  }
  // 电报键
  const key = box(0.10, 0.06, 0.08, M.wallBrick());
  key.position.set(0, 0.90, 0.26); g.add(key);

  // 底脚
  for (const [x, z] of [[-0.52, -0.25], [0.52, -0.25], [-0.52, 0.25], [0.52, 0.25]] as [number,number][]) {
    const leg = box(0.07, 0.09, 0.07, M.steelDark());
    leg.position.set(x, 0.045, z); g.add(leg);
  }

  // 任务状态点光
  const glow = new THREE.PointLight(0xE8D87A, 0, 1.4, 2);
  glow.name = 'task_light'; glow.position.set(0, 1.4, -0.25); g.add(glow);
  return g;
}

/** 路灯（带灯臂细节+灯罩） */
export function buildStreetLamp(): THREE.Group {
  const g = new THREE.Group();
  // 底座
  const base = box(0.24, 0.16, 0.24, M.wallBrick());
  base.position.y = 0.08; g.add(base);
  // 灯柱（渐细）
  const poleBot = cyl(0.055, 0.065, 2.0, 5, M.steelCyan());
  poleBot.position.y = 1.0; g.add(poleBot);
  const poleTop = cyl(0.040, 0.055, 1.6, 5, M.steelCyan());
  poleTop.position.y = 2.8; g.add(poleTop);
  // 灯臂
  const arm = box(0.72, 0.065, 0.065, M.steelCyan());
  arm.position.set(0.36, 3.65, 0); g.add(arm);
  // 灯罩（扁圆）
  const shade = cyl(0.14, 0.18, 0.12, 6, M.roofTin());
  shade.position.set(0.72, 3.60, 0); g.add(shade);
  // 灯头
  const head = box(0.20, 0.10, 0.20, M.lampWarm());
  head.position.set(0.72, 3.56, 0); g.add(head);
  // 实际光源
  const light = new THREE.PointLight(0xFFCB7A, 1.6, 8.0, 1.6);
  light.name = 'street_light'; light.castShadow = true;
  light.shadow.mapSize.set(256, 256); light.shadow.bias = -0.001;
  light.position.set(0.72, 3.5, 0); g.add(light);
  return g;
}

/** 围墙段（可翻越矮墙，砖缝细节） */
export function buildLowWall(len = 4, h = 1.1): THREE.Group {
  const g = new THREE.Group(); g.name = 'wall_climbable';
  const wall = box(len, h, 0.30, M.wallBrick());
  wall.position.y = h / 2; g.add(wall);
  // 压顶条
  const cap = box(len + 0.06, 0.12, 0.38, M.wallPlaster());
  cap.position.y = h + 0.06; g.add(cap);
  // 砖缝纵向线（视觉细节）
  const rows = 3;
  for (let r = 0; r < rows; r++) {
    const mortar = box(len, 0.02, 0.32, M.steelDark());
    mortar.position.set(0, 0.28 + r * 0.28, 0.01); g.add(mortar);
  }
  return g;
}

/** 铁路轨道段 */
export function buildRailSection(len = 10): THREE.Group {
  const g = new THREE.Group();
  const count = Math.floor(len / 0.68);
  for (let i = 0; i < count; i++) {
    const sleeper = box(1.52, 0.14, 0.28, M.sleeperWood());
    sleeper.position.set(-len / 2 + i * 0.68, 0.07, 0);
    sleeper.receiveShadow = true; g.add(sleeper);
  }
  for (const z of [-0.54, 0.54]) {
    const rail = box(len, 0.10, 0.075, M.railMetal());
    rail.position.set(0, 0.19, z); g.add(rail);
    // 枕木螺栓
    for (let i = 0; i < count; i += 2) {
      const bolt = box(0.05, 0.08, 0.05, M.steelDark());
      bolt.position.set(-len / 2 + i * 0.68, 0.19, z); g.add(bolt);
    }
  }
  return g;
}

/** 广播塔（三角桁架结构） */
export function buildBroadcastTower(): THREE.Group {
  const g = new THREE.Group();
  // 四主柱
  for (const [x, z] of [[-0.18, -0.18], [0.18, -0.18], [-0.18, 0.18], [0.18, 0.18]] as [number,number][]) {
    const col = cyl(0.04, 0.07, 9, 4, M.steelCyan());
    col.position.set(x, 4.5, z); g.add(col);
  }
  // 横担（4层）
  for (const y of [1.5, 3.5, 6.0, 8.0]) {
    for (const rot of [0, Math.PI / 2]) {
      const bar = box(0.42, 0.06, 0.06, M.steelCyan());
      bar.position.y = y; bar.rotation.y = rot; g.add(bar);
    }
  }
  // 斜撑
  for (const y of [1.5, 3.5, 6.0]) {
    const diag = box(0.52, 0.04, 0.04, M.steelDark());
    diag.position.set(0, y + 0.8, 0); diag.rotation.z = 0.7; g.add(diag);
  }
  // 天线
  const ant = cyl(0.015, 0.025, 1.6, 4, M.steelDark());
  ant.position.y = 9.8; g.add(ant);
  // 警示灯
  const beacon = new THREE.PointLight(0xE03030, 0.8, 5, 2);
  beacon.name = 'tower_beacon'; beacon.position.y = 10.6; g.add(beacon);
  const beaconMesh = box(0.10, 0.10, 0.10, M.lampWarm());
  beaconMesh.position.y = 10.6; g.add(beaconMesh);
  return g;
}

/** 木箱堆（1-3层） */
export function buildCrateStack(count: 1 | 2 | 3 = 2): THREE.Group {
  const g = new THREE.Group();
  for (let i = 0; i < count; i++) {
    const w = 0.68 + (i % 2) * 0.12;
    const crate = box(w, 0.65, 0.65, M.crateWood());
    crate.rotation.y = (i - 1) * 0.18;
    crate.position.set((i % 2) * 0.08, i * 0.65 + 0.325, 0); g.add(crate);
    // 板条线
    const slat = box(w + 0.01, 0.04, 0.67, M.steelDark());
    slat.position.set((i % 2) * 0.08, i * 0.65 + 0.33, 0); g.add(slat);
  }
  return g;
}
