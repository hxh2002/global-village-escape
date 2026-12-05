/**
 * Map_Village.ts — 第七示范村·转运站地图
 * 程序化生成第一张对局地图（60×60世界单位）
 * 包含：民居、站台、仓库、围墙、路灯、任务台、出口标记
 */
import * as THREE from 'three';
import {
  buildSimpleHouse, buildPlatform, buildShelf, buildCrateStack,
  buildLocker, buildConsole, buildStreetLamp, buildLowWall,
  buildRailSection, buildBroadcastTower,
} from '../art/SceneObjects';
import { M } from '../style/materials';

export interface MapObject {
  group: THREE.Group;
  type: 'task_console' | 'exit' | 'hide' | 'obstacle' | 'deco';
  id?: string;
}

/** 把一组物件添加到场景并收集可交互对象列表 */
export function buildVillageMap(scene: THREE.Scene): MapObject[] {
  const objects: MapObject[] = [];

  // ── 地面底层 ──────────────────────────────────────────────────
  const groundGeo = new THREE.PlaneGeometry(80, 80, 1, 1);
  const ground = new THREE.Mesh(groundGeo, M.groundDirt());
  ground.rotation.x = -Math.PI / 2;
  ground.receiveShadow = true;
  scene.add(ground);

  // 主道路（南北向）
  const road = new THREE.Mesh(new THREE.PlaneGeometry(5, 60), M.roadGravel());
  road.rotation.x = -Math.PI / 2;
  road.position.set(0, 0.01, 0);
  road.receiveShadow = true;
  scene.add(road);

  // 东西横路
  const crossRoad = new THREE.Mesh(new THREE.PlaneGeometry(50, 4), M.roadGravel());
  crossRoad.rotation.x = -Math.PI / 2;
  crossRoad.position.set(0, 0.01, -8);
  crossRoad.receiveShadow = true;
  scene.add(crossRoad);

  // 草地区块
  for (const [x, z, w, d] of [
    [-18, 10, 20, 12], [14, 10, 18, 12],
    [-22, -15, 14, 10], [16, -18, 16, 8],
  ] as [number, number, number, number][]) {
    const patch = new THREE.Mesh(new THREE.PlaneGeometry(w, d), M.groundGrass());
    patch.rotation.x = -Math.PI / 2;
    patch.position.set(x, 0.005, z);
    patch.receiveShadow = true;
    scene.add(patch);
  }

  // ── 铁路站台区（北端）────────────────────────────────────────
  const platform = buildPlatform(20, 3.5);
  platform.position.set(0, 0, -22);
  scene.add(platform);
  objects.push({ group: platform, type: 'deco' });

  // 铁轨
  const rails = buildRailSection(24);
  rails.position.set(0, 0, -22);
  scene.add(rails);

  // ── 民居区（西侧）──────────────────────────────────────────
  const housePositions: [number, number, number, number][] = [
    [-14, 0, 5, 4.5],
    [-22, 0, 4, 5],
    [-16, 0, 4, 4],
    [-10, 0, 5, 5],
  ];
  for (const [x, _y, w, d] of housePositions) {
    const house = buildSimpleHouse(w, d);
    house.position.set(x, 0, 8);
    scene.add(house);
    objects.push({ group: house, type: 'obstacle' });
  }
  // 东侧民居
  for (const [x, z] of [[14, 6], [20, 10], [16, 14]]) {
    const house = buildSimpleHouse(4 + Math.random(), 4 + Math.random());
    house.position.set(x, 0, z);
    scene.add(house);
    objects.push({ group: house, type: 'obstacle' });
  }

  // ── 广播塔（地标）─────────────────────────────────────────
  const tower = buildBroadcastTower();
  tower.position.set(18, 0, -18);
  scene.add(tower);
  objects.push({ group: tower, type: 'deco' });

  // ── 旧仓库（核心任务区）──────────────────────────────────
  // 仓库外墙
  const whOuter = new THREE.Mesh(new THREE.BoxGeometry(16, 5, 10), M.wallBrick());
  whOuter.position.set(-6, 2.5, -8);
  whOuter.castShadow = true;
  whOuter.receiveShadow = true;
  scene.add(whOuter);

  // 仓库屋顶（铁皮）
  const whRoof = new THREE.Mesh(new THREE.BoxGeometry(16.4, 0.15, 10.4), M.roofTin());
  whRoof.position.set(-6, 5.07, -8);
  scene.add(whRoof);

  // ── 任务交互台（6处，完成4处即开出口）──────────────────────
  const consolePoses: [number, number, number, number][] = [
    [-2,  0, -18, 0],     // 站台调度台
    [-10, 0, -12, 0],     // 仓库内部A
    [-4,  0, -6,  1.57],  // 仓库内部B
    [8,   0, -16, 0],     // 电报所
    [4,   0,  2,  3.14],  // 街角设备间
    [-18, 0, -4,  0],     // 西侧操控台
  ];
  consolePoses.forEach(([x, _y, z, ry], i) => {
    const c = buildConsole();
    c.position.set(x, 0, z);
    c.rotation.y = ry;
    scene.add(c);
    objects.push({ group: c, type: 'task_console', id: `task_${i}` });
  });

  // ── 储物柜（藏匿点）─────────────────────────────────────
  const lockerSpots: [number, number][] = [
    [-8, -5], [-12, -10], [3, -20], [12, 2], [-20, 2],
  ];
  for (const [x, z] of lockerSpots) {
    const l = buildLocker();
    l.position.set(x, 0, z);
    scene.add(l);
    objects.push({ group: l, type: 'hide' });
  }

  // ── 货架/箱子（遮挡/推倒）─────────────────────────────────
  const shelfSpots: [number, number, number][] = [
    [-8, 0, -9], [-5, 0, -6], [-10, 0, -6],
    [6, 0, -5], [9, 0, 2],
  ];
  for (const [x, _y, z] of shelfSpots) {
    const s = buildShelf();
    s.position.set(x, 0, z);
    s.rotation.y = (Math.random() - 0.5) * 1.0;
    scene.add(s);
    objects.push({ group: s, type: 'obstacle' });
  }
  for (const [x, _y, z] of [[-7, 0, -4], [5, 0, -18], [-2, 0, -4]] as [number, number, number][]) {
    const count = ([1, 2, 3] as (1 | 2 | 3)[])[Math.floor(Math.random() * 3)];
    const c = buildCrateStack(count);
    c.position.set(x, 0, z);
    scene.add(c);
    objects.push({ group: c, type: 'obstacle' });
  }

  // ── 围墙（可翻越矮墙，限制路线）────────────────────────────
  const walls: [number, number, number, number][] = [
    [-20, 0,   4,   0],      // 西院墙
    [2,   0,  -18,  0],      // 站台隔离墙
    [10,  0,   4,   1.57],   // 东侧院墙
    [-6,  0,   4,   1.57],   // 仓库前墙
    [0,   0,  -28,  0],      // 北端边界
  ];
  for (const [x, _y, z, ry] of walls) {
    const w = buildLowWall();
    w.position.set(x, 0, z);
    w.rotation.y = ry;
    scene.add(w);
    objects.push({ group: w, type: 'obstacle' });
  }

  // ── 路灯 ─────────────────────────────────────────────────
  const lampSpots: [number, number][] = [
    [-2.5, -6], [2.5, -6],
    [-2.5, 2],  [2.5, 2],
    [-2.5, -16],[2.5, -16],
    [10, -8], [-14, 0],
  ];
  for (const [x, z] of lampSpots) {
    const lamp = buildStreetLamp();
    lamp.position.set(x, 0, z);
    scene.add(lamp);
    objects.push({ group: lamp, type: 'deco' });
  }

  // ── 出口标记（激活前 dim，激活后发光绿色）────────────────
  for (const [x, z, id] of [[-2, -28, 'exit_a'], [14, -4, 'exit_b']] as [number, number, string][]) {
    const geo = new THREE.PlaneGeometry(2.5, 0.08);
    const mat = new THREE.MeshBasicMaterial({ color: 0x1A3A1A, transparent: true, opacity: 0.5 });
    const marker = new THREE.Mesh(geo, mat);
    marker.rotation.x = -Math.PI / 2;
    marker.position.set(x, 0.02, z);
    marker.name = id;
    scene.add(marker);

    const exitGrp = new THREE.Group();
    exitGrp.name = id;
    exitGrp.add(marker);
    // 出口灯（激活前关）
    const light = new THREE.PointLight(0x7AC47A, 0, 4, 2);
    light.name = `${id}_light`;
    light.position.set(x, 1.5, z);
    scene.add(light);

    objects.push({ group: exitGrp, type: 'exit', id });
  }

  return objects;
}

/** 激活出口（点亮绿色灯光，更改地面标记颜色） */
export function activateExit(scene: THREE.Scene, exitId: string) {
  scene.traverse(obj => {
    if (obj.name === `${exitId}_light` && obj instanceof THREE.PointLight) {
      obj.intensity = 1.6;
    }
    if (obj.name === exitId && obj instanceof THREE.Mesh) {
      (obj.material as THREE.MeshBasicMaterial).color.set(0x2A6A2A);
      (obj.material as THREE.MeshBasicMaterial).opacity = 0.9;
    }
  });
}
