/**
 * CharacterModels.ts v2 — 大幅升级的程序化角色建模
 * 参考技术：cinderwatch instanced part system + toon/rim lighting
 * - 更多几何细节：分段躯干、斜肩、腰带、鞋跟
 * - 每个角色独立辨识轮廓（帽/围巾/工具包/听诊器）
 * - 监护者「校长」：更高、更宽、机械感骨架分割、双眼点光
 */
import * as THREE from 'three';
import { M } from '../style/materials';

// ── 低多边形基元 ───────────────────────────────────────────────────

function box(w: number, h: number, d: number, mat: THREE.Material): THREE.Mesh {
  const m = new THREE.Mesh(new THREE.BoxGeometry(w, h, d, 1, 1, 1), mat);
  m.castShadow = true; m.receiveShadow = true; return m;
}
function wedge(w: number, h: number, d: number, mat: THREE.Material): THREE.Mesh {
  // 楔形 = 变形后的 box
  const geo = new THREE.BoxGeometry(w, h, d);
  const pos = geo.attributes.position;
  for (let i = 0; i < pos.count; i++) {
    const y = pos.getY(i);
    if (y > 0) pos.setX(i, pos.getX(i) * 0.6);
  }
  geo.computeVertexNormals();
  const m = new THREE.Mesh(geo, mat);
  m.castShadow = true; return m;
}
function cyl(rt: number, rb: number, h: number, seg: number, mat: THREE.Material): THREE.Mesh {
  const m = new THREE.Mesh(new THREE.CylinderGeometry(rt, rb, h, seg, 1), mat);
  m.castShadow = true; return m;
}
function octa(r: number, mat: THREE.Material): THREE.Mesh {
  const m = new THREE.Mesh(new THREE.OctahedronGeometry(r, 0), mat);
  m.castShadow = true; return m;
}
// ── 共用人体部件工厂 ──────────────────────────────────────────────

function makeHumanBase(c: {
  skin: number; shirt: number; pants: number; shoes: number; hair: number;
}, g: THREE.Group) {
  const sk = M.civilianBody(c.skin),
        sh = M.civilianBody(c.shirt),
        pa = M.civilianBody(c.pants),
        so = M.civilianBody(c.shoes),
        ha = M.civilianBody(c.hair);

  // 躯干分两段增加层次感
  const torsoU = box(0.44, 0.30, 0.27, sh);  // 上躯干
  const torsoL = box(0.42, 0.24, 0.26, sh);  // 下躯干/腰
  g.add(torsoU); torsoU.position.set(0, 1.30, 0);
  g.add(torsoL); torsoL.position.set(0, 1.02, 0);

  // 腰带
  const belt = box(0.46, 0.07, 0.28, M.civilianBody(c.shoes));
  g.add(belt); belt.position.set(0, 0.885, 0);

  // 髋/臀
  const hip = box(0.44, 0.20, 0.26, pa);
  g.add(hip); hip.position.set(0, 0.78, 0);

  // 腿（大腿+小腿分段）
  for (const side of [-1, 1]) {
    const thigh = box(0.18, 0.28, 0.22, pa);
    const shin  = box(0.16, 0.26, 0.20, pa);
    const shoe  = box(0.18, 0.11, 0.28, so);
    thigh.position.set(side * 0.13, 0.57, 0);
    shin.position.set(side * 0.12, 0.30, 0);
    shoe.position.set(side * 0.12, 0.09, 0.02);
    g.add(thigh, shin, shoe);
  }

  // 颈
  const neck = cyl(0.08, 0.09, 0.14, 4, sk);
  g.add(neck); neck.position.set(0, 1.53, 0);

  // 头（6面略扁）
  const head = box(0.32, 0.30, 0.28, sk);
  g.add(head); head.position.set(0, 1.75, 0);

  // 耳朵
  for (const side of [-1, 1]) {
    const ear = box(0.04, 0.09, 0.09, sk);
    g.add(ear); ear.position.set(side * 0.17, 1.76, 0);
  }

  // 头发
  const hairTop = box(0.34, 0.11, 0.30, ha);
  g.add(hairTop); hairTop.position.set(0, 1.93, 0);

  // 手臂（斜肩楔 + 大臂 + 小臂 + 手）
  for (const side of [-1, 1]) {
    const shoulder = wedge(0.14, 0.12, 0.20, sh);
    shoulder.position.set(side * 0.29, 1.42, 0);
    shoulder.rotation.z = side * 0.3;
    const upper = box(0.14, 0.26, 0.19, sh);
    upper.position.set(side * 0.31, 1.22, 0);
    const lower = box(0.12, 0.22, 0.17, sk);
    lower.position.set(side * 0.31, 0.97, 0);
    const hand = octa(0.09, sk);
    hand.position.set(side * 0.31, 0.80, 0);
    g.add(shoulder, upper, lower, hand);
  }
}

// ── 四名平民 ──────────────────────────────────────────────────────

/** 林秋 — 图书管理员：米白衬衫、深蓝裤、深棕发、蓝色细长围巾 */
export function buildLinQiu(): THREE.Group {
  const g = new THREE.Group(); g.name = 'civ_linqiu';
  makeHumanBase({ skin: 0xD4A882, shirt: 0xECE0C8, pants: 0x2A3550, shoes: 0x1A1810, hair: 0x2A1E0E }, g);
  // 围巾（胸前长条）
  const scarf = box(0.10, 0.44, 0.06, M.civilianBody(0x3A4E6A));
  scarf.position.set(0.05, 1.18, 0.14); g.add(scarf);
  // 眼镜（两个小方块+横梁）
  for (const side of [-1, 1]) {
    const lens = box(0.09, 0.07, 0.03, M.civilianBody(0x1A1810));
    lens.position.set(side * 0.07, 1.78, 0.145); g.add(lens);
  }
  const bridge = box(0.03, 0.02, 0.03, M.civilianBody(0x1A1810));
  bridge.position.set(0, 1.78, 0.145); g.add(bridge);
  g.traverse(o => { if (o instanceof THREE.Mesh) o.castShadow = true; });
  return g;
}

/** 玛拉·戴维斯 — 电报员：橄榄绿制服、棕裤、红棕卷发、黄铜徽章 */
export function buildMara(): THREE.Group {
  const g = new THREE.Group(); g.name = 'civ_mara';
  makeHumanBase({ skin: 0xC8946A, shirt: 0x77816B, pants: 0x4A3828, shoes: 0x2E2018, hair: 0x7A3828 }, g);
  // 卷发（后脑球体）
  const curl = box(0.30, 0.22, 0.24, M.civilianBody(0x7A3828));
  curl.position.set(0, 1.84, -0.09); g.add(curl);
  // 肩章
  for (const side of [-1, 1]) {
    const ep = box(0.12, 0.05, 0.16, M.civilianBody(0xE1B65B));
    ep.position.set(side * 0.26, 1.46, 0); g.add(ep);
  }
  // 徽章
  const badge = box(0.07, 0.07, 0.03, M.civilianBody(0xE1B65B));
  badge.position.set(-0.14, 1.32, 0.14); g.add(badge);
  g.traverse(o => { if (o instanceof THREE.Mesh) o.castShadow = true; });
  return g;
}

/** 陈守时 — 修表匠：棕色工装、灰发、工具腰包 */
export function buildChenShoushi(): THREE.Group {
  const g = new THREE.Group(); g.name = 'civ_chen';
  makeHumanBase({ skin: 0xD8A87A, shirt: 0x7A6848, pants: 0x4E4232, shoes: 0x2A1E10, hair: 0x8A8880 }, g);
  // 工装围裙（胸前大方块）
  const apron = box(0.38, 0.52, 0.05, M.civilianBody(0xA45D48));
  apron.position.set(0, 1.14, 0.15); g.add(apron);
  // 工具腰包（腰右侧小方块组）
  const bag = box(0.14, 0.14, 0.10, M.civilianBody(0x6A5030));
  bag.position.set(0.28, 0.84, 0.08); g.add(bag);
  const pocket = box(0.09, 0.09, 0.05, M.civilianBody(0x4A3820));
  pocket.position.set(0.28, 0.72, 0.12); g.add(pocket);
  // 袖子卷起（浅色衬里）
  for (const side of [-1, 1]) {
    const cuff = box(0.15, 0.06, 0.18, M.civilianBody(0xC8A878));
    cuff.position.set(side * 0.31, 0.88, 0); g.add(cuff);
  }
  g.traverse(o => { if (o instanceof THREE.Mesh) o.castShadow = true; });
  return g;
}

/** 伊莱亚斯·科斯塔 — 医务员：白大褂、深裤、深发、听诊器 */
export function buildElias(): THREE.Group {
  const g = new THREE.Group(); g.name = 'civ_elias';
  makeHumanBase({ skin: 0xC28260, shirt: 0xECE8DC, pants: 0x2E3038, shoes: 0x1A1C20, hair: 0x1A1210 }, g);
  // 白大褂领（V领片）
  const lapelL = box(0.09, 0.26, 0.05, M.civilianBody(0xDDD8CC));
  const lapelR = box(0.09, 0.26, 0.05, M.civilianBody(0xDDD8CC));
  lapelL.position.set(-0.09, 1.30, 0.14); lapelL.rotation.z = 0.2;
  lapelR.position.set( 0.09, 1.30, 0.14); lapelR.rotation.z = -0.2;
  g.add(lapelL, lapelR);
  // 听诊器（冷青U形）
  const tubeL = box(0.04, 0.22, 0.04, M.civilianBody(0x78B8B5));
  const tubeR = box(0.04, 0.22, 0.04, M.civilianBody(0x78B8B5));
  const chest = box(0.10, 0.04, 0.04, M.civilianBody(0x78B8B5));
  tubeL.position.set(-0.09, 1.38, 0.14);
  tubeR.position.set( 0.09, 1.38, 0.14);
  chest.position.set(0, 1.17, 0.14);
  g.add(tubeL, tubeR, chest);
  // 听诊器发光小点
  const light = new THREE.PointLight(0x78B8B5, 0.4, 1.0);
  light.position.set(0, 1.17, 0.18); g.add(light);
  g.traverse(o => { if (o instanceof THREE.Mesh) o.castShadow = true; });
  return g;
}

// ── 监护者「校长」v2 — 更高/更宽/机械骨架分割 ─────────────────────

export function buildCustodian(): THREE.Group {
  const g = new THREE.Group(); g.name = 'custodian_principal';
  const suit  = M.custodianSuit();
  const plate = M.custodianPlate();
  const eye   = M.custodianEye();

  // 腿部（6段，机械关节感）
  for (const side of [-1, 1]) {
    const thighU  = box(0.20, 0.22, 0.24, plate); thighU.position.set(side*0.16, 0.76, 0);
    const thighL  = box(0.18, 0.18, 0.22, suit);  thighL.position.set(side*0.15, 0.56, 0);
    const knee    = box(0.22, 0.09, 0.26, plate);  knee.position.set(side*0.15, 0.46, 0);
    const shin    = box(0.17, 0.22, 0.22, suit);   shin.position.set(side*0.14, 0.30, 0);
    const ankle   = box(0.19, 0.07, 0.24, plate);  ankle.position.set(side*0.14, 0.17, 0);
    const foot    = box(0.19, 0.14, 0.34, plate);  foot.position.set(side*0.14, 0.07, 0.04);
    g.add(thighU, thighL, knee, shin, ankle, foot);
  }

  // 腰ユニット
  const waist = box(0.52, 0.18, 0.30, plate); waist.position.set(0, 0.94, 0); g.add(waist);

  // 躯干（三段）
  const bodyL = box(0.52, 0.22, 0.32, suit);  bodyL.position.set(0, 1.14, 0); g.add(bodyL);
  const bodyM = box(0.54, 0.22, 0.32, plate); bodyM.position.set(0, 1.36, 0); g.add(bodyM);
  const bodyU = box(0.52, 0.18, 0.30, suit);  bodyU.position.set(0, 1.56, 0); g.add(bodyU);

  // 胸甲板
  const chest = box(0.44, 0.38, 0.07, plate); chest.position.set(0, 1.36, 0.17); g.add(chest);
  // 胸甲发光线
  const chestLine = box(0.36, 0.03, 0.04, eye); chestLine.position.set(0, 1.42, 0.21); g.add(chestLine);

  // 肩装甲（宽）
  for (const side of [-1, 1]) {
    const shoulderPlate = box(0.22, 0.14, 0.30, plate);
    shoulderPlate.position.set(side * 0.38, 1.60, 0); g.add(shoulderPlate);
    const pauldron = box(0.18, 0.18, 0.26, suit);
    pauldron.position.set(side * 0.37, 1.44, 0); g.add(pauldron);
    const armPlate = box(0.17, 0.26, 0.22, plate);
    armPlate.position.set(side * 0.37, 1.24, 0); g.add(armPlate);
    const forearm = box(0.15, 0.22, 0.20, suit);
    forearm.position.set(side * 0.37, 1.00, 0); g.add(forearm);
    const hand = box(0.16, 0.16, 0.16, plate);
    hand.position.set(side * 0.37, 0.84, 0); g.add(hand);
  }

  // 颈（方形）
  const neck = box(0.18, 0.16, 0.18, plate); neck.position.set(0, 1.73, 0); g.add(neck);

  // 头（宽扁，机械感）
  const headBase = box(0.44, 0.34, 0.38, plate); headBase.position.set(0, 1.97, 0); g.add(headBase);

  // 面部覆盖板（冷青发光面）
  const facePanel = box(0.36, 0.20, 0.05, eye); facePanel.position.set(0, 2.00, 0.21); g.add(facePanel);

  // 双眼矩形凹槽
  for (const side of [-1, 1]) {
    const eyeSlot = box(0.10, 0.07, 0.04, eye);
    eyeSlot.position.set(side * 0.10, 2.02, 0.23); g.add(eyeSlot);
    // 点光（呼吸效果在LightingSystem中处理）
    const pt = new THREE.PointLight(0x78B8B5, 1.0, 2.2, 2);
    pt.name = 'custodian_eye_light';
    pt.position.set(side * 0.10, 2.02, 0.28); g.add(pt);
  }

  // 帽/顶部天线
  const hat = box(0.46, 0.08, 0.40, plate); hat.position.set(0, 2.18, 0); g.add(hat);
  const antenna = box(0.04, 0.22, 0.04, eye); antenna.position.set(0.14, 2.32, 0); g.add(antenna);

  g.traverse(o => { if (o instanceof THREE.Mesh) o.castShadow = true; });
  return g;
}
