/**
 * CharacterModels.ts — 程序化角色几何体生成
 * 低多边形风格：头身比 1:5，明确色块分区，flatShading
 * 四名平民（林秋/玛拉/陈守时/伊莱亚斯）+ 监护者「校长」
 */
import * as THREE from 'three';
import { M } from '../style/materials';

// ── 通用低多边形人体构件 ──────────────────────────────────────────

function box(w: number, h: number, d: number, mat: THREE.Material): THREE.Mesh {
  const geo = new THREE.BoxGeometry(w, h, d, 1, 1, 1);
  return new THREE.Mesh(geo, mat);
}

function octa(r: number, mat: THREE.Material): THREE.Mesh {
  const geo = new THREE.OctahedronGeometry(r, 0); // 0 = 超低多边形
  return new THREE.Mesh(geo, mat);
}

/** 低多边形柱体（腿/臂用） */
function cyl(rt: number, rb: number, h: number, seg: number, mat: THREE.Material): THREE.Mesh {
  const geo = new THREE.CylinderGeometry(rt, rb, h, seg, 1);
  const m = new THREE.Mesh(geo, mat);
  m.geometry.computeVertexNormals();
  return m;
}

/** 把子mesh附加到parent并设置localPos */
function attach(parent: THREE.Group, child: THREE.Object3D, x: number, y: number, z: number) {
  child.position.set(x, y, z);
  child.castShadow = true;
  parent.add(child);
}

// ── 平民基础骨架 ─────────────────────────────────────────────────

interface CivilianColors {
  skin:    number; // 肤色
  shirt:   number; // 上衣
  pants:   number; // 裤子
  hair:    number; // 发色
  detail?: number; // 配件（帽子/围巾等）
}

export function buildCivilian(colors: CivilianColors): THREE.Group {
  const root = new THREE.Group();
  root.name = 'civilian';

  const skinMat  = M.civilianBody(colors.skin);
  const shirtMat = M.civilianBody(colors.shirt);
  const pantsMat = M.civilianBody(colors.pants);
  const hairMat  = M.civilianBody(colors.hair);

  // 头（6面体）
  const head = box(0.32, 0.32, 0.30, skinMat);
  attach(root, head, 0, 1.70, 0);

  // 头发（顶部压扁octa）
  const hair = box(0.34, 0.12, 0.32, hairMat);
  attach(root, hair, 0, 1.90, 0);

  // 躯干
  const torso = box(0.42, 0.52, 0.26, shirtMat);
  attach(root, torso, 0, 1.22, 0);

  // 腰/臀
  const hip = box(0.44, 0.22, 0.26, pantsMat);
  attach(root, hip, 0, 0.87, 0);

  // 左腿
  const lLeg = box(0.17, 0.44, 0.22, pantsMat);
  attach(root, lLeg, -0.13, 0.54, 0);

  // 右腿
  const rLeg = box(0.17, 0.44, 0.22, pantsMat);
  attach(root, rLeg,  0.13, 0.54, 0);

  // 左小腿/鞋
  const lFoot = box(0.16, 0.14, 0.26, hairMat); // 鞋用发色中性深色
  attach(root, lFoot, -0.13, 0.25, 0.02);

  // 右小腿/鞋
  const rFoot = box(0.16, 0.14, 0.26, hairMat);
  attach(root, rFoot,  0.13, 0.25, 0.02);

  // 左臂
  const lArm = box(0.14, 0.42, 0.20, shirtMat);
  attach(root, lArm, -0.30, 1.18, 0);

  // 右臂
  const rArm = box(0.14, 0.42, 0.20, shirtMat);
  attach(root, rArm,  0.30, 1.18, 0);

  // 左手
  const lHand = octa(0.08, skinMat);
  attach(root, lHand, -0.30, 0.90, 0);

  // 右手
  const rHand = octa(0.08, skinMat);
  attach(root, rHand,  0.30, 0.90, 0);

  // 配件（帽/围巾）
  if (colors.detail !== undefined) {
    const detailMat = M.civilianBody(colors.detail);
    const cap = box(0.36, 0.09, 0.34, detailMat);
    attach(root, cap, 0, 2.00, 0.01);
  }

  root.traverse(o => { if (o instanceof THREE.Mesh) o.castShadow = true; });
  return root;
}

// ── 四名平民预设 ─────────────────────────────────────────────────

/** 林秋 — 图书管理员，米白衬衫+深蓝裤，深棕发 */
export function buildLinQiu(): THREE.Group {
  const g = buildCivilian({
    skin:   0xD4A882,
    shirt:  0xE8DFC8,
    pants:  0x2A3550,
    hair:   0x2A1E0E,
    detail: 0x3A4E6A, // 深蓝围巾
  });
  g.name = 'civilian_linqiu';
  return g;
}

/** 玛拉·戴维斯 — 电报员，橄榄绿制服，红棕发 */
export function buildMara(): THREE.Group {
  const g = buildCivilian({
    skin:   0xC8956C,
    shirt:  0x77816B,
    pants:  0x4A3828,
    hair:   0x7A3828,
    detail: 0xE1B65B, // 警示黄徽章
  });
  g.name = 'civilian_mara';
  return g;
}

/** 陈守时 — 修表匠，棕色工装，灰发 */
export function buildChenShoushi(): THREE.Group {
  const g = buildCivilian({
    skin:   0xD8A87A,
    shirt:  0x7A6848,
    pants:  0x4E4232,
    hair:   0x8A8880,
    detail: 0xA45D48, // 铁锈红工装围裙
  });
  g.name = 'civilian_chenshoushi';
  return g;
}

/** 伊莱亚斯·科斯塔 — 医务员，白大褂+深裤，深发 */
export function buildElias(): THREE.Group {
  const g = buildCivilian({
    skin:   0xC28260,
    shirt:  0xE8E4D8,
    pants:  0x2E3038,
    hair:   0x1A1210,
    detail: 0x78B8B5, // 冷青听诊器/医疗标志
  });
  g.name = 'civilian_elias';
  return g;
}

// ── 监护者「校长」 ────────────────────────────────────────────────

export function buildCustodian(): THREE.Group {
  const root = new THREE.Group();
  root.name = 'custodian_principal';

  const suitMat  = M.custodianSuit();
  const plateMat = M.custodianPlate();
  const eyeMat   = M.custodianEye();

  // 头部：扁平六面，面部覆盖板
  const headBase = box(0.38, 0.36, 0.34, plateMat);
  attach(root, headBase, 0, 1.92, 0);

  // 面部覆盖板（冷青发光）
  const facePanel = box(0.30, 0.18, 0.04, eyeMat);
  attach(root, facePanel, 0, 1.94, 0.18);

  // 颈部
  const neck = cyl(0.09, 0.11, 0.14, 4, plateMat);
  attach(root, neck, 0, 1.70, 0);

  // 肩部装甲（比平民宽）
  const lShoulder = box(0.20, 0.14, 0.26, plateMat);
  attach(root, lShoulder, -0.36, 1.52, 0);
  const rShoulder = box(0.20, 0.14, 0.26, plateMat);
  attach(root, rShoulder,  0.36, 1.52, 0);

  // 躯干
  const torso = box(0.50, 0.58, 0.30, suitMat);
  attach(root, torso, 0, 1.24, 0);

  // 胸部装甲板
  const chestPlate = box(0.42, 0.44, 0.06, plateMat);
  attach(root, chestPlate, 0, 1.28, 0.16);

  // 腰
  const hip = box(0.48, 0.22, 0.28, suitMat);
  attach(root, hip, 0, 0.88, 0);

  // 左腿（比平民长、偏细）
  const lLeg = box(0.18, 0.52, 0.24, suitMat);
  attach(root, lLeg, -0.15, 0.52, 0);
  const rLeg = box(0.18, 0.52, 0.24, suitMat);
  attach(root, rLeg,  0.15, 0.52, 0);

  // 腿部护甲
  const lLegPlate = box(0.17, 0.30, 0.06, plateMat);
  attach(root, lLegPlate, -0.15, 0.56, 0.14);
  const rLegPlate = box(0.17, 0.30, 0.06, plateMat);
  attach(root, rLegPlate,  0.15, 0.56, 0.14);

  // 足
  const lFoot = box(0.17, 0.16, 0.30, plateMat);
  attach(root, lFoot, -0.15, 0.22, 0.03);
  const rFoot = box(0.17, 0.16, 0.30, plateMat);
  attach(root, rFoot,  0.15, 0.22, 0.03);

  // 左臂
  const lArm = box(0.16, 0.48, 0.22, suitMat);
  attach(root, lArm, -0.36, 1.20, 0);
  const rArm = box(0.16, 0.48, 0.22, suitMat);
  attach(root, rArm,  0.36, 1.20, 0);

  // 手部（方块感）
  const lHand = box(0.14, 0.14, 0.14, plateMat);
  attach(root, lHand, -0.36, 0.88, 0);
  const rHand = box(0.14, 0.14, 0.14, plateMat);
  attach(root, rHand,  0.36, 0.88, 0);

  // 点光：眼部冷青辉光（用 PointLight 而非贴图）
  const eyeGlow = new THREE.PointLight(0x78B8B5, 1.2, 1.8, 2);
  eyeGlow.position.set(0, 1.94, 0.22);
  root.add(eyeGlow);

  root.traverse(o => { if (o instanceof THREE.Mesh) o.castShadow = true; });
  return root;
}
