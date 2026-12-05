/**
 * SceneObjects.ts — 程序化场景物件几何体
 * 第七示范村·转运站：民居、仓库、站台、电报所、围墙、路灯、货架
 * 全部 flatShading 低多边形，统一用材质库
 */
import * as THREE from 'three';
import { M } from '../style/materials';

function box(w: number, h: number, d: number, mat: THREE.Material, castShadow = true, receiveShadow = true): THREE.Mesh {
  const m = new THREE.Mesh(new THREE.BoxGeometry(w, h, d), mat);
  m.castShadow = castShadow;
  m.receiveShadow = receiveShadow;
  return m;
}

// ── 建筑构件 ──────────────────────────────────────────────────────

/** 单层砖墙平房（民居/小铺） */
export function buildSimpleHouse(w = 4, d = 5, h = 2.8, roofH = 1.4): THREE.Group {
  const g = new THREE.Group();

  // 主体
  const walls = box(w, h, d, M.wallPlaster());
  walls.position.y = h / 2;
  g.add(walls);

  // 山墙屋顶（棱柱 → 用拉伸三角）
  const roofGeo = new THREE.CylinderGeometry(0, Math.sqrt(w * w + d * d) / 2, roofH, 4, 1);
  roofGeo.rotateY(Math.PI / 4);
  const roof = new THREE.Mesh(roofGeo, M.roofTile());
  roof.position.y = h + roofH / 2;
  roof.castShadow = true;
  g.add(roof);

  // 门洞（深色方块遮住，视觉占位）
  const door = box(0.8, 1.6, 0.05, M.steelDark());
  door.position.set(0, 0.8, d / 2 + 0.01);
  g.add(door);

  return g;
}

/** 转运站站台（长条水泥台+遮雨棚） */
export function buildPlatform(len = 18, w = 3): THREE.Group {
  const g = new THREE.Group();

  // 站台本体
  const platform = box(len, 0.4, w, M.roadGravel());
  platform.position.y = 0.2;
  g.add(platform);

  // 棚柱（每4m一根）
  const cols = Math.floor(len / 4);
  for (let i = 0; i <= cols; i++) {
    const col = box(0.12, 2.6, 0.12, M.steelCyan());
    col.position.set(-len / 2 + i * (len / cols), 1.5, -w / 2 + 0.1);
    g.add(col);
  }

  // 棚顶
  const canopy = box(len + 0.2, 0.08, w * 0.9, M.roofTin());
  canopy.position.y = 2.84;
  g.add(canopy);

  return g;
}

/** 木质货架（2×1×1.8，可推倒） */
export function buildShelf(): THREE.Group {
  const g = new THREE.Group();
  g.name = 'shelf_pushable';

  // 侧板
  for (const x of [-0.46, 0.46]) {
    const side = box(0.06, 1.8, 1.0, M.crateWood());
    side.position.set(x, 0.9, 0);
    g.add(side);
  }
  // 层板
  for (const y of [0.3, 0.9, 1.5]) {
    const shelf = box(0.86, 0.06, 0.95, M.crateWood());
    shelf.position.set(0, y, 0);
    g.add(shelf);
  }
  // 背板
  const back = box(0.98, 1.8, 0.04, M.crateWood());
  back.position.set(0, 0.9, -0.48);
  g.add(back);

  return g;
}

/** 木箱堆（1-3层随机堆叠感） */
export function buildCrateStack(count: 1 | 2 | 3 = 2): THREE.Group {
  const g = new THREE.Group();
  for (let i = 0; i < count; i++) {
    const crate = box(0.7 + Math.random() * 0.2, 0.65, 0.65 + Math.random() * 0.15, M.crateWood());
    crate.rotation.y = (Math.random() - 0.5) * 0.25;
    crate.position.set((Math.random() - 0.5) * 0.15, i * 0.65 + 0.325, (Math.random() - 0.5) * 0.1);
    g.add(crate);
  }
  return g;
}

/** 金属储物柜（藏匿用） */
export function buildLocker(): THREE.Group {
  const g = new THREE.Group();
  g.name = 'locker_hide';

  const body = box(0.6, 1.9, 0.5, M.steelCyan());
  body.position.y = 0.95;
  g.add(body);

  // 门缝暗线
  const seam = box(0.02, 1.85, 0.03, M.steelDark());
  seam.position.set(0, 0.925, 0.26);
  g.add(seam);

  // 把手
  const handle = box(0.04, 0.12, 0.06, M.lampWarm());
  handle.position.set(0.18, 1.0, 0.27);
  g.add(handle);

  return g;
}

/** 电报/调度台（任务交互物） */
export function buildConsole(): THREE.Group {
  const g = new THREE.Group();
  g.name = 'task_console';

  // 台面
  const desk = box(1.2, 0.08, 0.6, M.steelCyan());
  desk.position.y = 0.9;
  g.add(desk);

  // 台身
  const body = box(1.1, 0.88, 0.55, M.taskConsole());
  body.position.y = 0.44;
  g.add(body);

  // 屏幕/仪表盘（发光面）
  const screen = box(0.8, 0.44, 0.04, M.taskGlow());
  screen.position.set(0, 1.08, -0.26);
  screen.rotation.x = -0.3;
  g.add(screen);

  // 底脚
  for (const [x, z] of [[-0.5, -0.24], [0.5, -0.24], [-0.5, 0.24], [0.5, 0.24]] as [number, number][]) {
    const leg = box(0.06, 0.08, 0.06, M.steelDark());
    leg.position.set(x, 0.04, z);
    g.add(leg);
  }

  // 任务状态点光（待激活时 dim，激活时亮）
  const glow = new THREE.PointLight(0xE8D87A, 0, 1.2, 2);
  glow.name = 'task_light';
  glow.position.set(0, 1.3, -0.3);
  g.add(glow);

  return g;
}

/** 路灯（温暖街道感） */
export function buildStreetLamp(): THREE.Group {
  const g = new THREE.Group();

  // 灯柱
  const pole = box(0.08, 3.5, 0.08, M.steelCyan());
  pole.position.y = 1.75;
  g.add(pole);

  // 灯臂
  const arm = box(0.7, 0.07, 0.07, M.steelCyan());
  arm.position.set(0.35, 3.5, 0);
  g.add(arm);

  // 灯头
  const head = box(0.22, 0.14, 0.22, M.lampWarm());
  head.position.set(0.7, 3.46, 0);
  g.add(head);

  // 实际光源
  const light = new THREE.PointLight(0xFFCB7A, 1.4, 7, 1.5);
  light.name = 'street_light';
  light.position.set(0.7, 3.4, 0);
  light.castShadow = true;
  light.shadow.mapSize.set(256, 256);
  g.add(light);

  return g;
}

/** 围墙段（可翻越的低矮砖墙） */
export function buildLowWall(len = 4, h = 1.1): THREE.Group {
  const g = new THREE.Group();
  g.name = 'wall_climbable';

  const wall = box(len, h, 0.28, M.wallBrick());
  wall.position.y = h / 2;
  g.add(wall);

  // 压顶砖
  const cap = box(len + 0.04, 0.1, 0.34, M.wallBrick());
  cap.position.y = h + 0.05;
  g.add(cap);

  return g;
}

/** 铁路轨道段（可见遮挡/环境） */
export function buildRailSection(len = 10): THREE.Group {
  const g = new THREE.Group();

  // 枕木
  const sleeperCount = Math.floor(len / 0.7);
  for (let i = 0; i < sleeperCount; i++) {
    const sleeper = box(1.5, 0.12, 0.26, M.sleeperWood());
    sleeper.position.set(-len / 2 + i * 0.7, 0.06, 0);
    sleeper.receiveShadow = true;
    g.add(sleeper);
  }

  // 两条钢轨
  for (const z of [-0.52, 0.52]) {
    const rail = box(len, 0.1, 0.07, M.railMetal());
    rail.position.set(0, 0.17, z);
    g.add(rail);
  }

  return g;
}

/** 广播塔（环境标志物） */
export function buildBroadcastTower(): THREE.Group {
  const g = new THREE.Group();

  // 主柱
  const trunk = box(0.3, 8, 0.3, M.steelCyan());
  trunk.position.y = 4;
  g.add(trunk);

  // 横担（三层）
  for (const y of [3, 5.5, 7.5]) {
    const bar = box(2.4, 0.1, 0.1, M.steelCyan());
    bar.position.y = y;
    g.add(bar);
  }

  // 天线顶
  const antenna = box(0.06, 1.5, 0.06, M.steelDark());
  antenna.position.y = 8.75;
  g.add(antenna);

  // 警示红灯（闪烁动画在场景层处理）
  const beacon = new THREE.PointLight(0xE03030, 0.8, 4, 2);
  beacon.name = 'tower_beacon';
  beacon.position.y = 9.5;
  g.add(beacon);

  return g;
}
