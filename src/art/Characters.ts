/**
 * Characters.ts — 带骨骼层级的程序化角色 + 程序动画
 *
 * 每个角色是一棵枢轴树：root → body(上下起伏) → hips → 腿(大腿/膝/小腿/踝/鞋)
 *                                          → torso → 臂(上臂/肘/前臂/手)、头
 *
 * 建模只用方块 / 梯形块 / 斜顶块（保持低模平直面的像素化观感），细节靠小部件堆叠：
 * 同一枢轴下同材质的块面用 mergeGeometries 合并成一块，把每个 rig 的 draw call
 * 压在 30 个左右（不同枢轴必须分开，因为它们要各自转动）。
 *
 * 动画全部程序生成：步行/奔跑周期、操作设施、倒地爬行、被扛、拘束、受伤跛行，
 * 外加呼吸、重心转移、视线扫视、眨眼，以及衣摆/围巾/发髻/挎包/药箱的二级运动。
 *
 * 「校长」按设定集 §4.2：身形偏高，旧式长制服，面部简洁覆盖结构；
 * 上身转动略迟于头部；走路与停步过于平稳（无起伏、急停）。
 */
import * as THREE from 'three';
import { mergeGeometries } from 'three/examples/jsm/utils/BufferGeometryUtils.js';
import { matInstance, type MatOpts } from './Mat';
import type { Action, CivState } from '../core/GameLogic';

type V3 = [number, number, number];

function rand(a: number, b: number): number { return a + Math.random() * (b - a); }

function pivot(parent: THREE.Object3D, pos: V3): THREE.Group {
  const g = new THREE.Group(); g.position.set(...pos); parent.add(g); return g;
}

/**
 * 建模小工具：往一个枢轴里堆块面，done() 时按材质合并。
 * 这样"加细节"只增加三角形，不增加 draw call。
 */
class Kit {
  private readonly bins = new Map<THREE.Material, THREE.BufferGeometry[]>();
  constructor(private readonly parent: THREE.Object3D, private readonly out: THREE.Mesh[]) {}

  /** 方块：w/h/d 尺寸，(x,y,z) 中心，可选欧拉旋转（与 mesh.rotation.set 同序） */
  box(m: THREE.Material, w: number, h: number, d: number, x: number, y: number, z: number, rx = 0, ry = 0, rz = 0): this {
    return this.push(m, new THREE.BoxGeometry(w, h, d), x, y, z, rx, ry, rz);
  }

  /** 梯形块：顶/底宽与顶/底深不同（收腰、外套下摆、鞋头） */
  taper(m: THREE.Material, wTop: number, wBot: number, h: number, dTop: number, dBot: number, x: number, y: number, z: number, rx = 0, ry = 0, rz = 0): this {
    const g = new THREE.BoxGeometry(1, h, 1);
    const p = g.attributes.position as THREE.BufferAttribute;
    for (let i = 0; i < p.count; i++) {
      const top = p.getY(i) > 0;
      p.setX(i, p.getX(i) * (top ? wTop : wBot));
      p.setZ(i, p.getZ(i) * (top ? dTop : dBot));
    }
    g.computeVertexNormals();
    return this.push(m, g, x, y, z, rx, ry, rz);
  }

  /** 斜顶块：顶面朝 +z 端 / -z 端下压（刘海、帽檐、鞋头、翻领） */
  slope(m: THREE.Material, w: number, h: number, d: number, x: number, y: number, z: number, dropFront: number, dropBack = 0, rx = 0, ry = 0, rz = 0): this {
    const g = new THREE.BoxGeometry(w, h, d);
    const p = g.attributes.position as THREE.BufferAttribute;
    for (let i = 0; i < p.count; i++) {
      if (p.getY(i) <= 0) continue;
      p.setY(i, p.getY(i) - (p.getZ(i) > 0 ? dropFront : dropBack));
    }
    g.computeVertexNormals();
    return this.push(m, g, x, y, z, rx, ry, rz);
  }

  private push(m: THREE.Material, g: THREE.BufferGeometry, x: number, y: number, z: number, rx: number, ry: number, rz: number): this {
    // 先绕自身中心转再平移；按 Z→Y→X 的顺序应用才与 mesh.rotation.set(rx,ry,rz) 等价
    if (rz) g.rotateZ(rz);
    if (ry) g.rotateY(ry);
    if (rx) g.rotateX(rx);
    g.translate(x, y, z);
    let list = this.bins.get(m);
    if (!list) this.bins.set(m, (list = []));
    list.push(g);
    return this;
  }

  /** 合并并挂到枢轴上，返回生成的网格 */
  done(): THREE.Mesh[] {
    const made: THREE.Mesh[] = [];
    for (const [m, list] of this.bins) {
      let geo = list[0];
      if (list.length > 1) {
        const merged = mergeGeometries(list);
        if (merged) { geo = merged; for (const g of list) g.dispose(); }
      }
      const mesh = new THREE.Mesh(geo, m);
      mesh.castShadow = true; mesh.receiveShadow = true;
      this.parent.add(mesh);
      this.out.push(mesh);
      made.push(mesh);
    }
    this.bins.clear();
    return made;
  }
}

export interface Outfit {
  skin: number; hair: number; top: number; topDark: number; pants: number; shoes: number;
  accent: number; kind: 'librarian' | 'telegraph' | 'watchmaker' | 'medic';
}

export const OUTFITS: Outfit[] = [
  { kind: 'librarian',  skin: 0xD9AE88, hair: 0x2A1E14, top: 0xE6DAC0, topDark: 0x8C7F66, pants: 0x2C3650, shoes: 0x1E1A14, accent: 0x3A5A7A },
  { kind: 'telegraph',  skin: 0xB88462, hair: 0x6E3324, top: 0x6F7A62, topDark: 0x4A5242, pants: 0x3E3226, shoes: 0x241A12, accent: 0xE1B65B },
  { kind: 'watchmaker', skin: 0xD4A27A, hair: 0x9A968E, top: 0x7A6A50, topDark: 0x55493A, pants: 0x4A4032, shoes: 0x2A1E12, accent: 0xA45D48 },
  { kind: 'medic',      skin: 0x9C6A4C, hair: 0x18120E, top: 0xE8E4D8, topDark: 0xA8A498, pants: 0x2C2F36, shoes: 0x16181C, accent: 0x78B8B5 },
];

/** 一帧的目标姿势（复用同一个对象，避免逐帧垃圾） */
interface Pose {
  bodyY: number; bodyRX: number; bodyRZ: number;
  hipsRY: number; hipsRZ: number;
  torsoRX: number; torsoRY: number; torsoRZ: number;
  headRX: number; headRZ: number;
  legL: number; legR: number; kneeL: number; kneeR: number;
  armLX: number; armRX: number; armLZ: number; armRZ: number;
  elbL: number; elbR: number;
}
/** 校长面罩高亮时的色标（预分配：setFaceAlert 每帧都会被渲染层调用） */
const FACE_HOT = new THREE.Color(0xd8e8e0);
const REST: Readonly<Pose> = {
  bodyY: 0, bodyRX: 0, bodyRZ: 0, hipsRY: 0, hipsRZ: 0,
  torsoRX: 0, torsoRY: 0, torsoRZ: 0, headRX: 0, headRZ: 0,
  legL: 0, legR: 0, kneeL: 0, kneeR: 0,
  armLX: 0, armRX: 0, armLZ: 0.06, armRZ: -0.06, elbL: -0.15, elbR: -0.15,
};
function resetPose(p: Pose): void {
  p.bodyY = 0; p.bodyRX = 0; p.bodyRZ = 0; p.hipsRY = 0; p.hipsRZ = 0;
  p.torsoRX = 0; p.torsoRY = 0; p.torsoRZ = 0; p.headRX = 0; p.headRZ = 0;
  p.legL = 0; p.legR = 0; p.kneeL = 0; p.kneeR = 0;
  p.armLX = 0; p.armRX = 0; p.armLZ = 0.06; p.armRZ = -0.06; p.elbL = -0.15; p.elbR = -0.15;
}

/** 二级运动部件：挂一个弹簧，让它滞后于身体的速度与步态 */
interface Sway {
  obj: THREE.Object3D;
  axis: 'x' | 'z';
  k: number; c: number;     // 刚度 / 阻尼：越小越"沉"，跟随越慢
  back: number;             // 前进时被拖向后的弧度
  gait: number;             // 步态带来的摆幅
  idle: number;             // 静止时风带来的微摆
  wind: number;             // 风摆频率
  chain: number;            // 继承父级摆角的比例（链式下摆的"甩尾"）
  parent: Sway | null;
  ph: number;               // 相位：避免所有部件同步摆动
  a: number; v: number;     // 当前角度 / 角速度
}

export class CharacterRig {
  readonly root = new THREE.Group();
  readonly isCustodian: boolean;
  private body: THREE.Group;
  private hips: THREE.Group;
  private torso: THREE.Group;
  // 下面这些枢轴在 buildCivilian / buildCustodian 里创建，TS 看不进私有方法
  private head!: THREE.Group;
  private legL!: THREE.Group; private legR!: THREE.Group;
  private kneeL!: THREE.Group; private kneeR!: THREE.Group;
  private armL!: THREE.Group; private armR!: THREE.Group;
  private elbowL!: THREE.Group; private elbowR!: THREE.Group;
  private faceMat: THREE.MeshBasicMaterial | null = null;
  private eyeMats: THREE.MeshBasicMaterial[] = [];
  readonly height: number;

  /** 自己创建的网格 / 材质实例：dispose() 只释放这些（root 上还挂着渲染层的影子圆片） */
  private readonly meshes: THREE.Mesh[] = [];
  private readonly mats: THREE.MeshStandardMaterial[] = [];
  private readonly sways: Sway[] = [];
  private eyes: THREE.Object3D | null = null;
  private readonly pose: Pose = { ...REST };
  private readonly seed = rand(0, 100);
  private readonly eyeBase = new THREE.Color(0xd8fffb);
  private flashApplied = 0;

  private phase = Math.random() * 10;
  private headYaw = 0;
  private torsoYaw = 0;
  private yawPrev = 0;
  private hurtFlash = 0;
  private lean = 0;
  private lookT = rand(0.5, 2.5);
  private lookYaw = 0;
  private lookPitch = 0;
  private blinkT = rand(1, 4);
  private blinkA = 0;
  /** 外部设定：被扛起时朝向/位置由渲染器处理，这里只摆姿势 */
  time = 0;

  constructor(kind: 'civilian' | 'custodian', outfitIndex = 0) {
    this.isCustodian = kind === 'custodian';
    const S = this.isCustodian ? 1.16 : 1.0;      // 整体比例
    this.height = 1.85 * S;
    this.body = pivot(this.root, [0, 0, 0]);
    this.hips = pivot(this.body, [0, 0.92 * S, 0]);
    this.torso = pivot(this.hips, [0, 0.02, 0]);
    if (this.isCustodian) this.buildCustodian(S);
    else this.buildCivilian(OUTFITS[outfitIndex % 4]);
  }

  // ── 建模 ────────────────────────────────────────────────────────────

  /** 角色材质必须用独立实例：受击闪白只影响自己，不污染共享缓存 */
  private mk(o: MatOpts): THREE.MeshStandardMaterial {
    const m = matInstance(o);
    this.mats.push(m);
    return m;
  }

  private addSway(obj: THREE.Object3D, o: {
    k: number; c: number; back: number; gait: number; idle?: number; wind?: number;
    axis?: 'x' | 'z'; chain?: number; parent?: Sway | null;
  }): Sway {
    const s: Sway = {
      obj, axis: o.axis ?? 'x', k: o.k, c: o.c, back: o.back, gait: o.gait,
      idle: o.idle ?? 0.008, wind: o.wind ?? rand(0.9, 1.6),
      chain: o.chain ?? 0, parent: o.parent ?? null,
      ph: rand(0, 6.28), a: 0, v: 0,
    };
    this.sways.push(s);
    return s;
  }

  private buildCivilian(o: Outfit): void {
    const isLib = o.kind === 'librarian', isTel = o.kind === 'telegraph';
    const isWatch = o.kind === 'watchmaker', isMed = o.kind === 'medic';
    const skin = this.mk({ color: o.skin, rough: 0.75, rim: 0.85 });
    const hair = this.mk({ color: o.hair, rough: 0.85, rim: 0.7 });
    const top = this.mk({ color: o.top, rough: 0.86, rim: 0.85 });
    const topD = this.mk({ color: o.topDark, rough: 0.86, rim: 0.7 });
    const pants = this.mk({ color: o.pants, rough: 0.9, rim: 0.7 });
    const dark = this.mk({ color: o.shoes, rough: 0.6, rim: 0.5 });   // 鞋 / 腰带 / 眼睛 / 镜框共用一个深色
    const acc = this.mk({ color: o.accent, rough: 0.6, metal: isTel ? 0.6 : 0, rim: 0.7 });
    // 职业专属材质按需创建，把每个 rig 的材质实例控制在 8–9 个
    const book = isLib ? this.mk({ color: 0x6a2e28, rough: 0.8, rim: 0.5 }) : null;
    const paper = isLib || isTel ? this.mk({ color: 0xE8DFC8, rough: 0.9, rim: 0.4 }) : null;
    const leather = isWatch ? this.mk({ color: 0x5a3e26, rough: 0.7, rim: 0.5 })
      : isMed ? this.mk({ color: 0x3a2a22, rough: 0.7, rim: 0.5 }) : null;
    const steel = isWatch ? this.mk({ color: 0x2a2e33, rough: 0.25, metal: 0.8, rim: 0.5 }) : null;
    const red = isMed ? this.mk({ color: 0xc04040, rough: 0.6, rim: 0.5 }) : null;
    const buckle = isTel ? acc : topD;

    // ── 腿：大腿 / 膝 / 小腿 / 脚踝 / 鞋（鞋头与鞋跟分开）──
    const mkLeg = (side: number): [THREE.Group, THREE.Group] => {
      const leg = pivot(this.hips, [side * 0.11, 0, 0]);
      const lk = new Kit(leg, this.meshes);
      lk.taper(pants, 0.17, 0.15, 0.44, 0.2, 0.17, 0, -0.22, 0);          // 大腿：上粗下细
      lk.box(pants, 0.158, 0.045, 0.182, 0, -0.405, 0.004);              // 膝上裤褶
      lk.box(topD, 0.012, 0.42, 0.014, side * 0.083, -0.22, 0.02);       // 外侧裤缝
      lk.box(topD, 0.13, 0.14, 0.014, -side * 0.028, -0.26, 0.088);      // 斜插袋
      lk.done();
      const knee = pivot(leg, [0, -0.44, 0]);
      const kk = new Kit(knee, this.meshes);
      kk.taper(pants, 0.15, 0.13, 0.36, 0.17, 0.15, 0, -0.18, 0);         // 小腿
      kk.box(pants, 0.15, 0.035, 0.165, 0, -0.352, 0);                   // 裤脚卷边
      kk.box(dark, 0.13, 0.05, 0.14, 0, -0.39, 0);                       // 脚踝
      kk.box(dark, 0.14, 0.07, 0.11, 0, -0.428, -0.05);                  // 鞋跟
      kk.slope(dark, 0.136, 0.065, 0.17, 0, -0.43, 0.075, 0.03);        // 鞋头：前端下压（比鞋跟窄 2mm，侧面不共面）
      kk.box(dark, 0.15, 0.02, 0.28, 0, -0.462, 0.025);                  // 鞋底
      kk.done();
      return [leg, knee];
    };
    [this.legL, this.kneeL] = mkLeg(-1);
    [this.legR, this.kneeR] = mkLeg(1);

    // ── 骨盆 + 腰带 ──
    const hk = new Kit(this.hips, this.meshes);
    hk.taper(pants, 0.35, 0.37, 0.17, 0.21, 0.225, 0, 0, 0);
    hk.box(dark, 0.375, 0.045, 0.235, 0, 0.085, 0);
    hk.box(buckle, 0.06, 0.05, 0.02, 0, 0.085, 0.12);

    // ── 躯干：腰收、胸腔略宽、肩线 ──
    const tk = new Kit(this.torso, this.meshes);
    tk.taper(top, 0.37, 0.36, 0.2, 0.21, 0.2, 0, 0.18, 0);
    tk.taper(top, 0.45, 0.38, 0.3, 0.25, 0.215, 0, 0.43, 0);
    tk.box(top, 0.47, 0.05, 0.24, 0, 0.575, 0);
    tk.box(topD, 0.11, 0.014, 0.012, -0.1, 0.25, 0.108, 0, 0, 0.35);    // 腰侧褶皱暗示
    tk.box(topD, 0.09, 0.014, 0.012, 0.11, 0.31, 0.112, 0, 0, -0.3);
    // 衣料缝线与肩线：把纯色上衣读成"有版型的衣服"，并让俯视下的肩宽更清晰
    tk.box(topD, 0.42, 0.014, 0.014, 0, 0.5, 0.114);                    // 前胸分割线
    tk.box(topD, 0.014, 0.28, 0.014, 0.158, 0.34, 0.104);               // 右侧缝
    tk.box(topD, 0.014, 0.28, 0.014, -0.158, 0.34, 0.104);              // 左侧缝
    tk.box(topD, 0.014, 0.22, 0.014, 0.15, 0.32, -0.1);                 // 背缝
    tk.box(topD, 0.014, 0.22, 0.014, -0.15, 0.32, -0.1);
    tk.box(topD, 0.5, 0.02, 0.276, 0, 0.586, 0);                        // 肩线压条（比斜挎带浅 2mm，正面不共面）

    // ── 手臂：肩头 / 上臂 / 肘 / 前臂 / 袖口 / 掌 + 并拢四指 + 拇指 ──
    const mkArm = (side: number): [THREE.Group, THREE.Group] => {
      const arm = pivot(this.torso, [side * 0.26, 0.56, 0]);
      const ak = new Kit(arm, this.meshes);
      ak.box(top, 0.145, 0.07, 0.165, 0, 0, 0);
      ak.taper(top, 0.13, 0.115, 0.3, 0.145, 0.13, 0, -0.15, 0);
      ak.box(topD, 0.014, 0.26, 0.012, side * 0.062, -0.14, 0.055);     // 上臂外侧缝
      ak.done();
      const elbow = pivot(arm, [0, -0.31, 0]);
      const ek = new Kit(elbow, this.meshes);
      if (isWatch) {
        ek.taper(skin, 0.115, 0.095, 0.25, 0.125, 0.105, 0, -0.125, 0);  // 钟表匠卷着袖子
        ek.box(top, 0.128, 0.05, 0.138, 0, -0.012, 0);                   // 卷起的袖口
      } else {
        ek.taper(top, 0.115, 0.095, 0.25, 0.125, 0.105, 0, -0.125, 0);
        ek.box(topD, 0.118, 0.035, 0.128, 0, -0.255, 0);                 // 袖口
      }
      ek.box(skin, 0.085, 0.1, 0.05, 0, -0.33, 0.008);                   // 手掌
      ek.box(skin, 0.08, 0.06, 0.04, 0, -0.4, 0.014);                    // 并拢四指
      ek.box(skin, 0.026, 0.055, 0.032, -side * 0.05, -0.335, 0.028);    // 拇指朝内
      ek.done();
      return [arm, elbow];
    };
    [this.armL, this.elbowL] = mkArm(-1);
    [this.armR, this.elbowR] = mkArm(1);

    // ── 头：颈 / 下颌（略窄）/ 颅 / 鼻梁 / 耳 / 嘴 ──
    this.head = pivot(this.torso, [0, 0.6, 0]);
    const hd = new Kit(this.head, this.meshes);
    hd.box(skin, 0.1, 0.09, 0.1, 0, 0.025, 0);
    hd.taper(skin, 0.25, 0.2, 0.1, 0.25, 0.21, 0, 0.115, 0);
    hd.box(skin, 0.25, 0.2, 0.25, 0, 0.26, 0);
    hd.box(skin, 0.035, 0.065, 0.04, 0, 0.2, 0.135);
    hd.box(skin, 0.025, 0.06, 0.05, 0.135, 0.21, -0.005);
    hd.box(skin, 0.025, 0.06, 0.05, -0.135, 0.21, -0.005);
    hd.box(dark, 0.055, 0.012, 0.012, 0, 0.135, 0.112);
    // 眉毛用发色：合并进头发材质，不额外占 draw call
    hd.box(hair, 0.06, 0.014, 0.012, 0.062, 0.278, 0.127);
    hd.box(hair, 0.06, 0.014, 0.012, -0.062, 0.278, 0.127);
    // 眼睛单独一个枢轴：眨眼时整体压扁，不会把眼缝挪到下巴上
    const eyePivot = pivot(this.head, [0, 0.235, 0]);
    const ek = new Kit(eyePivot, this.meshes);
    ek.box(dark, 0.05, 0.024, 0.012, 0.062, 0, 0.127);
    ek.box(dark, 0.05, 0.024, 0.012, -0.062, 0, 0.127);
    ek.done();
    this.eyes = eyePivot;

    // ── 发型（按角色区分体积）──
    if (isLib) {
      hd.box(hair, 0.27, 0.08, 0.27, 0, 0.385, -0.005);                  // 发顶
      hd.box(hair, 0.275, 0.2, 0.07, 0, 0.27, -0.115);                   // 后脑
      hd.slope(hair, 0.26, 0.07, 0.05, 0, 0.345, 0.125, 0.045);          // 刘海
      hd.box(hair, 0.03, 0.13, 0.16, 0.135, 0.28, -0.02);                // 鬓角
      hd.box(hair, 0.03, 0.13, 0.16, -0.135, 0.28, -0.02);
      const bun = this.addSway(pivot(this.head, [0, 0.3, -0.15]), { k: 90, c: 9, back: 0.05, gait: 0.05, idle: 0.006 });
      new Kit(bun.obj, this.meshes)
        .box(hair, 0.15, 0.13, 0.12, 0, 0, -0.05)                       // 发髻
        .box(acc, 0.02, 0.02, 0.16, 0, 0.03, -0.06)                      // 发簪
        .done();
      // 眼镜：两圈镜框 + 鼻梁架 + 镜腿
      for (const sd of [-1, 1]) {
        hd.box(dark, 0.075, 0.012, 0.012, sd * 0.062, 0.262, 0.137);
        hd.box(dark, 0.075, 0.012, 0.012, sd * 0.062, 0.212, 0.137);
        hd.box(dark, 0.012, 0.05, 0.01, sd * 0.0255, 0.237, 0.137);       // 竖框比横框薄 2mm：转角处正面不共面
        hd.box(dark, 0.012, 0.05, 0.01, sd * 0.0985, 0.237, 0.137);
        hd.box(dark, 0.012, 0.012, 0.11, sd * 0.1, 0.24, 0.085);
      }
      hd.box(dark, 0.03, 0.012, 0.012, 0, 0.24, 0.137);
    } else if (isTel) {
      hd.box(hair, 0.262, 0.07, 0.265, 0, 0.375, -0.005);
      hd.box(hair, 0.27, 0.16, 0.06, 0, 0.25, -0.115);
      hd.box(hair, 0.03, 0.1, 0.12, 0.133, 0.26, -0.03);
      hd.box(hair, 0.03, 0.1, 0.12, -0.133, 0.26, -0.03);
      hd.taper(topD, 0.3, 0.31, 0.09, 0.29, 0.3, 0, 0.43, 0);           // 制服帽顶
      hd.box(dark, 0.305, 0.035, 0.295, 0, 0.375, 0);                    // 帽箍
      hd.slope(topD, 0.28, 0.025, 0.13, 0, 0.355, 0.185, 0.02);         // 帽檐
      hd.box(acc, 0.055, 0.05, 0.015, 0, 0.41, 0.152);                   // 帽徽
    } else if (isWatch) {
      hd.box(hair, 0.04, 0.11, 0.2, 0.128, 0.25, -0.03);                 // 秃顶：只剩两鬓
      hd.box(hair, 0.04, 0.11, 0.2, -0.128, 0.25, -0.03);
      hd.box(hair, 0.262, 0.12, 0.05, 0, 0.25, -0.118);                // 后脑残发（比颅骨宽 6mm，侧面不共面）
      hd.box(hair, 0.09, 0.03, 0.06, 0, 0.365, -0.06);                  // 头顶残发
      hd.box(dark, 0.27, 0.022, 0.27, 0, 0.245, -0.005);                // 头带（比颅骨略深，正面不与脸共面）
      hd.box(steel!, 0.085, 0.085, 0.03, 0.062, 0.24, 0.145);           // 放大镜框
      hd.box(steel!, 0.03, 0.03, 0.07, 0.125, 0.245, 0.11);             // 镜臂
    } else {
      hd.box(hair, 0.265, 0.075, 0.265, 0, 0.385, -0.005);
      hd.box(hair, 0.27, 0.19, 0.065, 0, 0.27, -0.115);                 // 后脑（比颅顶高 5mm，顶面不共面）
      hd.slope(hair, 0.13, 0.06, 0.05, -0.065, 0.35, 0.125, 0.04);      // 侧分刘海
      hd.box(hair, 0.03, 0.11, 0.13, 0.133, 0.28, -0.02);
      hd.box(hair, 0.03, 0.11, 0.13, -0.133, 0.28, -0.02);
    }

    // ── 职业辨识物（设定集 §4.1）──
    if (isLib) {
      // 图书馆员：长围巾（围脖 + 两节可摆动的垂尾，末端分叉）+ 夹着的书 + 开衫下摆
      tk.box(acc, 0.3, 0.085, 0.25, 0, 0.6, 0.005);
      tk.box(acc, 0.13, 0.06, 0.05, 0.075, 0.565, 0.125);
      const t1 = this.addSway(pivot(this.torso, [0.08, 0.57, 0.14]), { k: 55, c: 6, back: 0.12, gait: 0.1, idle: 0.03, wind: 2.1 });
      new Kit(t1.obj, this.meshes).box(acc, 0.09, 0.24, 0.035, 0, -0.12, 0).done();
      const t2 = this.addSway(pivot(t1.obj, [0, -0.24, 0]), { k: 38, c: 5, back: 0.1, gait: 0.14, idle: 0.04, wind: 2.6, parent: t1, chain: 0.6 });
      new Kit(t2.obj, this.meshes)
        .box(acc, 0.08, 0.2, 0.03, 0, -0.1, 0)
        .box(acc, 0.03, 0.06, 0.028, -0.022, -0.22, 0)                   // 末端分叉
        .box(acc, 0.03, 0.06, 0.028, 0.022, -0.22, 0)
        .done();
      const hem = this.addSway(pivot(this.hips, [0, 0.06, 0]), { k: 70, c: 9, back: 0.06, gait: 0.06, idle: 0.012 });
      new Kit(hem.obj, this.meshes)
        .box(top, 0.4, 0.18, 0.03, 0, -0.09, -0.115)                     // 开衫下摆：前面敞开
        .box(top, 0.03, 0.176, 0.24, -0.2, -0.09, 0)                   // 侧片比后片矮 2mm：转角处顶面不共面
        .box(top, 0.03, 0.176, 0.24, 0.2, -0.09, 0)
        .box(top, 0.14, 0.18, 0.03, -0.13, -0.09, 0.115)
        .box(top, 0.14, 0.18, 0.03, 0.13, -0.09, 0.115)
        .done();
      const bk = new Kit(this.elbowL, this.meshes);
      bk.box(book!, 0.014, 0.23, 0.17, 0.058, -0.19, 0.02);              // 封面
      bk.box(book!, 0.014, 0.23, 0.17, 0.008, -0.19, 0.02);              // 封底
      bk.box(book!, 0.056, 0.226, 0.016, 0.033, -0.19, -0.062);          // 书脊（比封面窄 4mm、矮 4mm，侧面与顶面都不共面）
      bk.box(paper!, 0.04, 0.215, 0.156, 0.033, -0.185, 0.025);          // 书页（比封面浅 2mm）
      bk.box(acc, 0.012, 0.05, 0.02, 0.033, -0.29, 0.11);                // 书签带
      bk.done();
    } else if (isTel) {
      // 电报员：制服翻领 + 双排铜扣 + 肩章 + 斜挎带 + 电报夹
      tk.box(topD, 0.09, 0.05, 0.03, 0.055, 0.6, 0.108, 0, 0, -0.5);     // 翻领比肩板略靠前：正面不共面
      tk.box(topD, 0.09, 0.05, 0.03, -0.055, 0.6, 0.108, 0, 0, 0.5);
      tk.box(topD, 0.035, 0.42, 0.02, 0, 0.35, 0.118);
      for (let i = 0; i < 4; i++) tk.box(acc, 0.03, 0.03, 0.02, 0.03, 0.2 + i * 0.1, 0.125);
      tk.box(acc, 0.13, 0.03, 0.15, 0.21, 0.6, 0);
      tk.box(acc, 0.13, 0.03, 0.15, -0.21, 0.6, 0);
      tk.box(topD, 0.055, 0.5, 0.03, 0.03, 0.34, 0.13, 0, 0, 0.72);     // 斜挎带：从左肩到右胯
      tk.box(topD, 0.055, 0.5, 0.03, 0.03, 0.34, -0.13, 0, 0, 0.72);
      tk.box(acc, 0.06, 0.06, 0.02, -0.12, 0.47, 0.128);                 // 胸徽
      const bag = this.addSway(pivot(this.hips, [0.215, 0.07, 0.02]), { k: 60, c: 6, back: 0.08, gait: 0.16, idle: 0.015 });
      new Kit(bag.obj, this.meshes)
        .box(topD, 0.15, 0.19, 0.09, 0, -0.15, 0)
        .box(topD, 0.16, 0.09, 0.1, 0, -0.09, 0.005)
        .box(acc, 0.035, 0.035, 0.02, 0, -0.125, 0.055)
        .box(paper!, 0.1, 0.06, 0.02, 0, -0.04, -0.012)                  // 露出的电报纸
        .done();
    } else if (isWatch) {
      // 钟表匠：衬衫领 + 背心 + 皮围裙（胸片 / 颈带 / 可摆动的下摆）+ 腰后工具包 + 放大镜
      tk.box(top, 0.09, 0.05, 0.03, 0.05, 0.6, 0.1, 0, 0, -0.45);
      tk.box(top, 0.09, 0.05, 0.03, -0.05, 0.6, 0.1, 0, 0, 0.45);
      tk.box(topD, 0.14, 0.36, 0.03, -0.125, 0.36, 0.112);
      tk.box(topD, 0.14, 0.36, 0.03, 0.125, 0.36, 0.112);
      tk.box(topD, 0.43, 0.38, 0.03, 0, 0.36, -0.118);
      tk.box(acc, 0.25, 0.24, 0.028, 0, 0.4, 0.132);
      tk.box(leather!, 0.03, 0.2, 0.02, -0.1, 0.52, 0.13, 0, 0, 0.25);
      tk.box(leather!, 0.03, 0.2, 0.02, 0.1, 0.52, 0.13, 0, 0, -0.25);
      hk.box(leather!, 0.4, 0.035, 0.25, 0, 0.085, 0);                   // 围裙腰带（皮；比带扣浅 5mm，正面不共面）
      const apron = this.addSway(pivot(this.hips, [0, 0.07, 0.12]), { k: 65, c: 8, back: 0.07, gait: 0.07, idle: 0.012 });
      new Kit(apron.obj, this.meshes)
        .taper(acc, 0.3, 0.36, 0.36, 0.03, 0.03, 0, -0.18, 0)
        .box(leather!, 0.11, 0.09, 0.02, 0.07, -0.14, 0.022)             // 围裙口袋
        .box(steel!, 0.02, 0.06, 0.02, 0.05, -0.09, 0.03)                // 插着的镊子
        .done();
      hk.box(leather!, 0.17, 0.13, 0.08, -0.1, -0.05, -0.14);            // 腰后工具包
      hk.box(leather!, 0.18, 0.045, 0.09, -0.1, 0.0, -0.14);
      hk.box(steel!, 0.025, 0.07, 0.025, -0.14, 0.04, -0.14);            // 工具柄
      hk.box(steel!, 0.025, 0.06, 0.025, -0.07, 0.035, -0.14);
    } else {
      // 医护：白大褂（翻领 / 门襟 / 纽扣 / 胸袋）+ 听诊器 + 长下摆 + 药箱
      tk.box(topD, 0.1, 0.26, 0.03, -0.075, 0.47, 0.13, 0, 0, -0.25);
      tk.box(topD, 0.1, 0.26, 0.028, 0.075, 0.47, 0.13, 0, 0, 0.25);     // 左襟比右襟薄 2mm：两襟在胸前交叠处不共面
      tk.box(topD, 0.03, 0.4, 0.02, 0, 0.3, 0.125);
      for (let i = 0; i < 3; i++) tk.box(topD, 0.03, 0.03, 0.02, 0.035, 0.2 + i * 0.12, 0.13);
      tk.box(topD, 0.1, 0.08, 0.02, 0.13, 0.43, 0.128);
      tk.box(acc, 0.2, 0.03, 0.03, 0, 0.588, 0.07);                     // 听诊器：颈后横管（略高于肩板，顶面不共面）
      tk.box(acc, 0.03, 0.22, 0.03, -0.075, 0.47, 0.145);
      tk.box(acc, 0.03, 0.22, 0.03, 0.075, 0.47, 0.145);
      tk.box(acc, 0.07, 0.07, 0.035, 0, 0.33, 0.155);                   // 听诊头
      const skirt = this.addSway(pivot(this.hips, [0, 0.08, 0]), { k: 55, c: 8, back: 0.08, gait: 0.06, idle: 0.012 });
      new Kit(skirt.obj, this.meshes)
        .taper(top, 0.4, 0.46, 0.44, 0.235, 0.28, 0, -0.22, 0)          // 白大褂下摆
        .box(topD, 0.1, 0.09, 0.02, -0.14, -0.3, 0.14)                   // 口袋
        .box(topD, 0.1, 0.09, 0.02, 0.14, -0.3, 0.14)
        .done();
      const med = this.addSway(pivot(this.elbowR, [0.01, -0.4, 0.02]), { k: 45, c: 5, back: 0.1, gait: 0.22, idle: 0.02 });
      new Kit(med.obj, this.meshes)
        .box(leather!, 0.24, 0.16, 0.1, 0, -0.14, 0)
        .box(leather!, 0.25, 0.03, 0.11, 0, -0.055, 0)
        .box(leather!, 0.026, 0.06, 0.026, -0.07, -0.03, 0)              // 提手（比箱体细 2mm，不共面）
        .box(leather!, 0.026, 0.06, 0.026, 0.07, -0.03, 0)
        .box(leather!, 0.17, 0.03, 0.03, 0, 0.005, 0)
        .box(red!, 0.07, 0.022, 0.02, 0, -0.14, 0.055)                   // 红十字：横条
        .box(red!, 0.022, 0.07, 0.018, 0, -0.14, 0.055)                 // 红十字：竖条（比横条薄 2mm，中心不共面）
        .done();
    }
    hd.done(); tk.done(); hk.done();
  }

  private buildCustodian(S: number): void {
    const suit = this.mk({ color: 0x262c33, rough: 0.7, rim: 0.75, rimColor: 0x7fb6c0 });
    const coat = this.mk({ color: 0x1f252b, rough: 0.78, rim: 0.8, rimColor: 0x7fb6c0 });
    const plate = this.mk({ color: 0x59646d, rough: 0.35, metal: 0.65, rim: 0.9, rimColor: 0x9fd2d6 });
    const trim = this.mk({ color: 0x8a7a55, rough: 0.4, metal: 0.6, rim: 0.5 });
    this.faceMat = new THREE.MeshBasicMaterial({ color: new THREE.Color(0x78B8B5).multiplyScalar(1.6) });
    this.faceMat.toneMapped = false;
    const eyeMat = new THREE.MeshBasicMaterial({ color: new THREE.Color(0xd8fffb).multiplyScalar(2.2) });
    eyeMat.toneMapped = false;
    this.eyeMats.push(eyeMat);

    // ── 腿：长、直、细，膝盖与脚踝是金属关节 ──
    const mkLeg = (side: number): [THREE.Group, THREE.Group] => {
      const leg = pivot(this.hips, [side * 0.13 * S, 0, 0]);
      const lk = new Kit(leg, this.meshes);
      lk.taper(suit, 0.16, 0.14, 0.48, 0.19, 0.165, 0, -0.24, 0);
      lk.box(plate, 0.014, 0.44, 0.014, side * 0.077, -0.23, 0.02);     // 外侧硬质压线
      lk.done();
      const knee = pivot(leg, [0, -0.48, 0]);
      const kk = new Kit(knee, this.meshes);
      kk.box(plate, 0.175, 0.11, 0.2, 0, 0, 0.012);                      // 膝关节
      kk.box(plate, 0.1, 0.06, 0.05, 0, 0, 0.11);                        // 膝盖护片
      kk.taper(suit, 0.14, 0.125, 0.44, 0.165, 0.15, 0, -0.24, 0);
      kk.box(plate, 0.165, 0.07, 0.19, 0, -0.45, 0);                     // 踝关节
      kk.box(plate, 0.16, 0.09, 0.3, 0, -0.52, 0.045);                   // 靴（比膝关节窄 5mm，侧面不共面）
      kk.box(suit, 0.17, 0.03, 0.32, 0, -0.575, 0.05);                   // 靴底
      kk.done();
      return [leg, knee];
    };
    [this.legL, this.kneeL] = mkLeg(-1);
    [this.legR, this.kneeR] = mkLeg(1);

    // ── 骨盆 + 腰带 ──
    const hk = new Kit(this.hips, this.meshes);
    hk.taper(suit, 0.36, 0.4, 0.2, 0.24, 0.26, 0, 0.02, 0);
    hk.box(plate, 0.42, 0.06, 0.27, 0, 0.11, 0);
    hk.box(trim, 0.08, 0.07, 0.03, 0, 0.11, 0.14);
    hk.done();

    // ── 长外套下摆：三节链式，越往下越沉（甩尾滞后）──
    const t1 = this.addSway(pivot(this.hips, [0, 0.05, -0.01]), { k: 60, c: 9, back: 0.07, gait: 0.05, idle: 0.005 });
    new Kit(t1.obj, this.meshes).taper(coat, 0.44, 0.5, 0.22, 0.26, 0.3, 0, -0.11, 0).done();
    const t2 = this.addSway(pivot(t1.obj, [0, -0.22, 0]), { k: 42, c: 7, back: 0.06, gait: 0.06, idle: 0.006, parent: t1, chain: 0.5 });
    new Kit(t2.obj, this.meshes).taper(coat, 0.5, 0.56, 0.2, 0.3, 0.33, 0, -0.1, 0).done();
    const t3 = this.addSway(pivot(t2.obj, [0, -0.2, 0]), { k: 30, c: 5, back: 0.05, gait: 0.07, idle: 0.008, parent: t2, chain: 0.6 });
    new Kit(t3.obj, this.meshes)
      .taper(coat, 0.19, 0.22, 0.2, 0.33, 0.35, -0.125, -0.1, 0)        // 后摆左片
      .taper(coat, 0.19, 0.22, 0.2, 0.33, 0.35, 0.125, -0.1, 0)         // 后摆右片（中间开衩）
      .done();

    // ── 躯干：收腰制服 + 肩 + 门襟扣条 + 肩章 / 领章 + 胸前身份编号冷光灯 ──
    const tk = new Kit(this.torso, this.meshes);
    tk.taper(suit, 0.5, 0.4, 0.62, 0.28, 0.24, 0, 0.33, 0);
    tk.taper(coat, 0.56, 0.5, 0.16, 0.32, 0.3, 0, 0.67, 0);
    tk.box(trim, 0.06, 0.5, 0.04, 0, 0.36, 0.14);                       // 门襟扣条
    for (let i = 0; i < 4; i++) tk.box(trim, 0.05, 0.05, 0.03, 0.06, 0.18 + i * 0.12, 0.15);
    tk.box(coat, 0.12, 0.36, 0.03, 0.16, 0.5, 0.14, 0, 0, 0.2);         // 外套前襟
    tk.box(coat, 0.12, 0.36, 0.03, -0.16, 0.5, 0.14, 0, 0, -0.2);
    tk.box(coat, 0.2, 0.05, 0.02, 0, 0.2, -0.135);                      // 后腰装饰
    tk.box(plate, 0.18, 0.1, 0.06, 0, 0.78, 0.12);                      // 领章
    tk.box(trim, 0.05, 0.02, 0.02, 0.04, 0.79, 0.155);
    tk.box(trim, 0.05, 0.02, 0.02, -0.04, 0.79, 0.155);
    tk.box(trim, 0.13, 0.03, 0.17, 0.25, 0.755, 0);                     // 肩章
    tk.box(trim, 0.13, 0.03, 0.17, -0.25, 0.755, 0);
    tk.box(plate, 0.045, 0.02, 0.045, 0.27, 0.775, 0);
    tk.box(plate, 0.045, 0.02, 0.045, -0.27, 0.775, 0);
    tk.box(this.faceMat, 0.12, 0.025, 0.02, -0.13, 0.52, 0.148);        // 身份编号冷光灯（比前襟靠前 3mm，不共面）
    tk.box(plate, 0.014, 0.5, 0.014, 0.236, 0.35, 0.128);               // 右侧缝压线
    tk.box(plate, 0.014, 0.5, 0.014, -0.236, 0.35, 0.128);              // 左侧缝压线
    tk.box(plate, 0.014, 0.44, 0.014, 0.2, 0.34, -0.128);               // 背面侧缝
    tk.box(plate, 0.014, 0.44, 0.014, -0.2, 0.34, -0.128);
    tk.done();

    // ── 手臂：长、细、直，金属手 ──
    const mkArm = (side: number): [THREE.Group, THREE.Group] => {
      const arm = pivot(this.torso, [side * 0.31, 0.66, 0]);
      const ak = new Kit(arm, this.meshes);
      ak.box(coat, 0.16, 0.08, 0.18, 0, 0, 0);
      ak.taper(coat, 0.14, 0.12, 0.42, 0.16, 0.14, 0, -0.21, 0);
      ak.box(trim, 0.125, 0.03, 0.145, 0, -0.3, 0);                     // 臂章
      ak.box(plate, 0.014, 0.36, 0.012, side * 0.068, -0.2, 0.06);      // 上臂外侧压线
      ak.done();
      const elbow = pivot(arm, [0, -0.42, 0]);
      const ek = new Kit(elbow, this.meshes);
      ek.box(plate, 0.14, 0.07, 0.16, 0, 0, 0);                         // 肘关节
      ek.taper(suit, 0.12, 0.105, 0.34, 0.135, 0.12, 0, -0.2, 0);
      ek.box(plate, 0.13, 0.05, 0.14, 0, -0.38, 0);                     // 腕环
      ek.box(plate, 0.12, 0.15, 0.11, 0, -0.47, 0.01);                  // 手掌
      ek.box(plate, 0.11, 0.1, 0.05, 0, -0.585, 0.03);                  // 并拢四指
      ek.box(plate, 0.035, 0.1, 0.035, -side * 0.065, -0.5, 0.04);      // 拇指
      ek.done();
      return [arm, elbow];
    };
    [this.armL, this.elbowL] = mkArm(-1);
    [this.armR, this.elbowR] = mkArm(1);

    // ── 头：窄长头壳 + 简洁覆盖结构（面板 + 呼吸阀格栅 + 两条发光眼缝）+ 制服帽 ──
    this.head = pivot(this.torso, [0, 0.8, 0]);
    const hd = new Kit(this.head, this.meshes);
    hd.box(plate, 0.11, 0.12, 0.11, 0, 0.04, 0);                        // 颈
    hd.taper(plate, 0.28, 0.24, 0.32, 0.27, 0.23, 0, 0.27, 0);          // 头壳
    hd.box(plate, 0.03, 0.1, 0.1, 0.145, 0.27, -0.01);                  // 耳侧圆盘
    hd.box(plate, 0.03, 0.1, 0.1, -0.145, 0.27, -0.01);
    hd.box(plate, 0.2, 0.05, 0.2, 0, 0.445, -0.02);                     // 后脑棱
    hd.box(this.faceMat, 0.24, 0.13, 0.03, 0, 0.29, 0.14);              // 面部覆盖面板
    hd.box(plate, 0.26, 0.1, 0.07, 0, 0.165, 0.115);                    // 下颌护板
    hd.box(plate, 0.11, 0.08, 0.06, 0, 0.19, 0.155);                    // 呼吸阀
    hd.box(coat, 0.09, 0.012, 0.02, 0, 0.205, 0.19);                    // 格栅条
    hd.box(coat, 0.09, 0.012, 0.02, 0, 0.178, 0.19);
    hd.taper(coat, 0.3, 0.33, 0.1, 0.29, 0.32, 0, 0.5, 0);              // 帽顶
    hd.box(coat, 0.32, 0.035, 0.31, 0, 0.44, 0);                        // 帽箍
    hd.slope(coat, 0.33, 0.03, 0.2, 0, 0.425, 0.2, 0.03);               // 帽檐
    hd.box(trim, 0.08, 0.05, 0.02, 0, 0.5, 0.165);                      // 帽徽
    hd.done();
    const eyePivot = pivot(this.head, [0, 0.31, 0]);
    const ek = new Kit(eyePivot, this.meshes);
    ek.box(eyeMat, 0.07, 0.024, 0.02, 0.06, 0, 0.157);
    ek.box(eyeMat, 0.07, 0.024, 0.02, -0.06, 0, 0.157);
    ek.done();
    this.eyes = eyePivot;
  }

  // ── 行为 ────────────────────────────────────────────────────────────

  /** 被监护者击中 → 短暂闪白（受闪烁设置影响，在渲染器层面决定是否调用） */
  flashHurt() { this.hurtFlash = 1; }

  setFaceAlert(level: number) {
    if (!this.faceMat) return;
    // 预分配两个色标，避免每帧 new Color（渲染层每帧都会调用）
    this.faceMat.color.setHex(0x78B8B5).lerp(FACE_HOT, level * 0.5).multiplyScalar(1.4 + level * 1.4);
  }

  /**
   * 每帧摆姿势
   * @param speed 实际移动速度（世界单位/秒）
   * @param yaw   目标朝向
   */
  update(dt: number, speed: number, yaw: number, action: Action, state: CivState): void {
    this.time += dt;
    const t = this.time;
    const cust = this.isCustodian;
    const lerp = (a: number, b: number, rate: number) => a + (b - a) * Math.min(1, rate * dt);

    // 朝向：校长头先转，上身后转（设定集 §4.2）
    const dYaw = Math.atan2(Math.sin(yaw - this.headYaw), Math.cos(yaw - this.headYaw));
    this.headYaw += dYaw * Math.min(1, dt * (cust ? 16 : 12));
    const dT = Math.atan2(Math.sin(this.headYaw - this.torsoYaw), Math.cos(this.headYaw - this.torsoYaw));
    this.torsoYaw += dT * Math.min(1, dt * (cust ? 4.2 : 12));
    this.root.rotation.y = this.torsoYaw;
    const turnRate = (this.torsoYaw - this.yawPrev) / Math.max(dt, 1e-3);
    this.yawPrev = this.torsoYaw;

    // 步态相位
    const run = speed > 4.3;
    const moving = speed > 0.25;
    this.phase += dt * (cust ? speed * 2.0 : speed * (run ? 2.6 : 2.9));
    const ph = this.phase;
    const amp = moving ? Math.min(1, speed / (cust ? 3.6 : 3.4)) : 0;

    const p = this.pose;
    resetPose(p);
    // 视线：每隔几秒换一次注视方向（阶跃目标 + 快速跟随，读起来像眼球转动）；
    // 校长是机械式的固定档位，扫描更有"非人"感
    this.lookT -= dt;
    if (this.lookT <= 0) {
      this.lookT = rand(1.4, 4.2);
      this.lookYaw = cust ? Math.round(rand(-2, 2)) * 0.22 : rand(-0.5, 0.5);
      this.lookPitch = rand(-0.1, 0.16);
    }
    const lookW = moving ? (run ? 0 : 0.45) : 1;
    // 眨眼：眼睛细缝周期性压扁（倒地 / 被扛时基本闭着）
    this.blinkT -= dt;
    if (this.blinkT <= 0) { this.blinkT = rand(2.2, 6.5) * (cust ? 2.2 : 1); this.blinkA = 1; }
    if (this.blinkA > 0) this.blinkA = Math.max(0, this.blinkA - dt / 0.14);
    if (this.eyes) {
      const open = state === 'down' || state === 'carried' ? 0.3 : 1;
      this.eyes.scale.y = open * (1 - 0.85 * Math.sin(Math.PI * this.blinkA));
    }

    const injured = state === 'injured';
    if (state === 'down' || action === 'crawl') {
      // 倒地：趴着、手肘撑地向前挪；头间歇性抬起
      const c = Math.sin(ph * 1.4) * (moving ? 1 : 0.15);
      const lift = Math.max(0, Math.sin(t * 0.9 + this.seed)) * 0.2;
      p.bodyY = -0.72; p.bodyRX = 1.42; p.torsoRX = -0.1; p.headRX = -0.9 + lift;
      p.legL = 0.1 + c * 0.2; p.legR = 0.1 - c * 0.2; p.kneeL = 0.4; p.kneeR = 0.3;
      p.armLX = -2.6 + c * 0.35; p.armRX = -2.6 - c * 0.35; p.elbL = -0.9; p.elbR = -0.9; p.armLZ = 0.3; p.armRZ = -0.3;
      p.torsoRY = c * 0.12; p.hipsRY = -c * 0.1;
    } else if (state === 'carried' || action === 'struggle') {
      // 被扛在肩上：身体折叠、四肢下垂；挣扎不是匀速正弦——两股频率叠加 + 间歇性爆发
      const burst = Math.max(0, Math.sin(t * 1.7 + this.seed)) ** 2;
      const s = (Math.sin(t * 9.3) * 0.6 + Math.sin(t * 14.9 + 1.3) * 0.4) * (0.35 + 0.65 * burst);
      p.torsoRX = 1.35; p.headRX = 0.6 - burst * 0.25;
      p.legL = -0.2 + s * 0.9; p.legR = -0.1 - s * 0.9; p.kneeL = 0.6 + s * 0.5; p.kneeR = 0.4 - s * 0.5;
      p.armLX = -0.3 - s; p.armRX = -0.4 + s; p.elbL = -0.3 - burst * 0.4; p.elbR = -0.3 - burst * 0.4;
      p.torsoRY = s * 0.15;
    } else if (state === 'restrained') {
      // 拘束：跪坐在登记桩前，双手被固定在身后；呼吸 + 间歇性挣一下
      const breath = Math.sin(t * 1.6) * 0.03;
      const tug = Math.max(0, Math.sin(t * 0.9 + this.seed)) ** 3;
      const j = Math.sin(t * 11) * 0.08 * tug;
      p.bodyY = -0.42 + j * 0.3; p.torsoRX = 0.32 + breath - tug * 0.12; p.headRX = 0.45 - tug * 0.3;
      p.legL = -1.35; p.legR = -1.35; p.kneeL = 2.3; p.kneeR = 2.3;
      p.armLX = 0.55 + j; p.armRX = 0.55 - j; p.armLZ = 0.25; p.armRZ = -0.25; p.elbL = -0.9; p.elbR = -0.9;
      p.torsoRY = j * 0.6;
    } else if (action === 'work' || action === 'lever') {
      // 操作设施：前倾，双手在台面上敲击 / 拉闸
      const tap = action === 'work' ? Math.sin(t * 13) * 0.12 : Math.sin(t * 2.4) * 0.35;
      const shift = Math.sin(t * 0.8 + this.seed) * 0.03;
      p.torsoRX = 0.28; p.headRX = 0.35;
      p.armLX = -1.05 + tap; p.armRX = -1.05 - tap; p.elbL = -0.75; p.elbR = -0.75; p.armLZ = 0.15; p.armRZ = -0.15;
      p.kneeL = 0.12; p.kneeR = 0.12;
      p.hipsRZ = shift; p.torsoRZ = -shift;
    } else if (action === 'rescue' || action === 'heal') {
      // 蹲下施救
      const k = Math.sin(t * 6) * 0.1;
      p.bodyY = -0.34; p.torsoRX = 0.45; p.headRX = 0.35;
      p.legL = -1.2; p.legR = -0.4; p.kneeL = 1.9; p.kneeR = 1.1;
      p.armLX = -1.0 + k; p.armRX = -1.15 - k; p.elbL = -0.5; p.elbR = -0.6;
    } else if (action === 'swing') {
      // 出手：右臂高举后下劈（风起时间极短）
      p.torsoRX = 0.18; p.torsoRZ = -0.12; p.torsoRY = -0.25;
      p.armRX = -2.7; p.elbR = -0.3; p.armRZ = -0.2; p.armLX = 0.3;
      p.legL = 0.35; p.legR = -0.25; p.kneeR = 0.3;
    } else if (action === 'wipe') {
      p.torsoRX = 0.35; p.headRX = 0.25; p.armRX = -0.9; p.elbR = -0.2; p.armLX = 0.1;
    } else if (action === 'pickup' || action === 'place' || action === 'search') {
      p.bodyY = -0.2; p.torsoRX = 0.7; p.headRX = 0.2;
      p.armLX = -1.3; p.armRX = -1.3; p.elbL = -0.3; p.elbR = -0.3;
      p.kneeL = 0.6; p.kneeR = 0.6; p.legL = -0.4; p.legR = -0.4;
    } else if (action === 'carry') {
      const sw = Math.sin(ph) * amp;
      p.torsoRX = 0.12;
      p.armLX = -2.2; p.elbL = -1.9; p.armLZ = 0.25;                     // 左臂扶住肩上的人
      p.armRX = -sw * 0.5;
      p.legL = sw * 0.65; p.legR = -sw * 0.65;
      p.kneeL = Math.max(0, -Math.cos(ph)) * 0.9 * amp; p.kneeR = Math.max(0, Math.cos(ph)) * 0.9 * amp;
    } else if (moving) {
      // 步行 / 奔跑
      const sw = Math.sin(ph);
      const legAmp = cust ? 0.55 : run ? 0.95 : 0.62;
      const armAmp = cust ? (run ? 0.55 : 0.18) : run ? 1.1 : 0.5;
      const lA = 1, rA = injured ? 0.55 : 1;
      p.legL = sw * legAmp * amp * lA; p.legR = -sw * legAmp * amp * rA;
      const kneeK = (run ? 1.5 : 0.95) * amp;
      p.kneeL = (Math.max(0, -Math.cos(ph)) * kneeK + Math.max(0, -sw) * 0.08 * amp) * lA;
      p.kneeR = (Math.max(0, Math.cos(ph)) * kneeK + Math.max(0, sw) * 0.08 * amp) * rA;
      p.armLX = -sw * armAmp * amp; p.armRX = sw * armAmp * amp;
      p.elbL = run ? -1.3 + sw * 0.25 : -0.35; p.elbR = run ? -1.3 - sw * 0.25 : -0.35;
      // §4.2：校长追逐时大幅前倾（威胁形态）；巡逻时几乎直立（平稳非人感）
      const custChase = cust && run;
      p.torsoRX = custChase ? 0.52 : cust ? 0.02 : run ? 0.32 : 0.08;
      p.headRX = custChase ? -0.18 : (run && !cust ? -0.12 : 0);
      p.bodyY = cust ? 0 : (Math.abs(Math.cos(ph)) - 0.5) * (run ? 0.09 : 0.045) * amp;
      // 校长追逐：双臂向后展开（非人类的机械扑冲），形成三角形轮廓
      if (custChase) {
        p.armLX = -sw * 0.55 * amp - 0.25; p.armRX = sw * 0.55 * amp - 0.25;
        p.armLZ = 0.35; p.armRZ = -0.35;
        p.elbL = -0.5 + sw * 0.2; p.elbR = -0.5 - sw * 0.2;
        p.bodyY = -0.08;  // 重心下压
      }
      p.hipsRY = -sw * (run ? 0.14 : 0.08) * amp * (cust ? 0.2 : 1);
      p.hipsRZ = -Math.cos(ph) * 0.045 * amp * (cust ? 0.2 : 1);
      p.torsoRY = sw * (run ? 0.2 : 0.13) * amp * (cust ? 0.15 : 1);
      p.torsoRZ = Math.cos(ph) * 0.03 * amp * (cust ? 0.2 : 1);
      if (injured) {
        p.bodyRZ = -0.06 + sw * 0.05;
        p.bodyY -= Math.max(0, -sw) * 0.05 * amp;
        p.torsoRX += 0.22; p.headRX += 0.15;
        p.armRX = -0.6; p.elbR = -1.6; p.armRZ = -0.3;
      }
    } else {
      // 待机：呼吸（胸腔起伏带动肩）、重心缓慢左右转移、偶发抬头低头
      const br = Math.sin(t * (cust ? 0.7 : 1.7));
      p.torsoRX = (injured ? 0.28 : 0) + br * (cust ? 0.008 : 0.018);
      p.headRX = injured ? 0.2 : 0;
      p.armLZ = 0.06 + br * 0.012; p.armRZ = -0.06 - br * 0.012;
      if (!cust) {
        const sway = Math.sin(t * 0.37 + this.seed);
        p.hipsRZ = sway * 0.04; p.torsoRZ = -sway * 0.03; p.bodyRZ = -sway * 0.015;
        p.headRZ = -sway * 0.02;                                          // 头跟着重心微微歪
        p.bodyY = -Math.abs(sway) * 0.006;
        p.kneeL = Math.max(0, sway) * 0.1; p.kneeR = Math.max(0, -sway) * 0.1;   // 悬空的那条腿略屈
      }
    }

    // 受击：除抖动外再给一个短促的后仰 / 缩身
    const hurt = this.hurtFlash;
    if (hurt > 0) {
      p.torsoRX -= 0.32 * hurt; p.headRX -= 0.22 * hurt; p.bodyY -= 0.04 * hurt;
      p.armLZ += 0.4 * hurt; p.armRZ -= 0.4 * hurt; p.kneeL += 0.3 * hurt; p.kneeR += 0.3 * hurt;
    }

    // 奔跑时随转向侧倾
    this.lean = lerp(this.lean, cust ? 0 : Math.max(-0.25, Math.min(0.25, -turnRate * 0.05)) * amp, 6);

    const k = cust ? 14 : 12;
    const kLeg = cust ? 22 : 18;                 // 校长四肢更"机械"：停步几乎瞬间到位（急停）
    this.body.position.y = lerp(this.body.position.y, p.bodyY, k);
    this.body.rotation.x = lerp(this.body.rotation.x, p.bodyRX, 8);
    this.body.rotation.z = lerp(this.body.rotation.z, p.bodyRZ + this.lean, 8);
    this.hips.rotation.y = lerp(this.hips.rotation.y, p.hipsRY, 14);
    this.hips.rotation.z = lerp(this.hips.rotation.z, p.hipsRZ, 14);
    this.torso.rotation.x = lerp(this.torso.rotation.x, p.torsoRX, k);
    this.torso.rotation.y = lerp(this.torso.rotation.y, p.torsoRY, 14);
    this.torso.rotation.z = lerp(this.torso.rotation.z, p.torsoRZ, k);
    this.head.rotation.x = lerp(this.head.rotation.x, p.headRX + this.lookPitch * lookW, k);
    this.head.rotation.z = lerp(this.head.rotation.z, p.headRZ, k);
    this.head.rotation.y = lerp(this.head.rotation.y, Math.max(-0.95, Math.min(0.95, this.headYaw - this.torsoYaw + this.lookYaw * lookW)), 20);
    this.legL.rotation.x = lerp(this.legL.rotation.x, p.legL, kLeg);
    this.legR.rotation.x = lerp(this.legR.rotation.x, p.legR, kLeg);
    this.kneeL.rotation.x = lerp(this.kneeL.rotation.x, p.kneeL, kLeg);
    this.kneeR.rotation.x = lerp(this.kneeR.rotation.x, p.kneeR, kLeg);
    this.armL.rotation.x = lerp(this.armL.rotation.x, p.armLX, action === 'swing' ? 30 : 14);
    this.armR.rotation.x = lerp(this.armR.rotation.x, p.armRX, action === 'swing' ? 30 : 14);
    this.armL.rotation.z = lerp(this.armL.rotation.z, p.armLZ, 12);
    this.armR.rotation.z = lerp(this.armR.rotation.z, p.armRZ, 12);
    this.elbowL.rotation.x = lerp(this.elbowL.rotation.x, p.elbL, 14);
    this.elbowR.rotation.x = lerp(this.elbowR.rotation.x, p.elbR, 14);

    // 二级运动：衣摆 / 围巾 / 发髻 / 挎包 / 药箱用各自的弹簧滞后跟随
    const drive = Math.min(1, speed / 4.5);
    const sdt = Math.min(dt, 0.05);              // 卡顿时不让弹簧发散
    for (const s of this.sways) {
      const target = drive * s.back + Math.sin(ph * 2 + s.ph) * s.gait * amp + Math.sin(t * s.wind + s.ph) * s.idle;
      s.v += ((target - s.a) * s.k - s.v * s.c) * sdt;
      s.a += s.v * sdt;
      const ang = s.a + (s.parent ? s.parent.a * s.chain : 0);
      if (s.axis === 'z') s.obj.rotation.z = ang; else s.obj.rotation.x = ang;
    }

    // 受击闪白：自己材质实例的 emissive 临时抬高（约 0.25 秒衰减）+ 抖动
    if (this.hurtFlash > 0) this.hurtFlash = Math.max(0, this.hurtFlash - dt / 0.25);
    const f = this.hurtFlash;
    if (f !== this.flashApplied) {
      this.flashApplied = f;
      for (const m of this.mats) m.emissive.setRGB(f * 0.85, f * 0.92, f);
    }
    // 抖动放在 body 上：root 的位置由渲染层每帧重设
    this.body.position.x = f > 0 ? (Math.random() - 0.5) * 0.05 * f : 0;
    this.body.position.z = f > 0 ? (Math.random() - 0.5) * 0.05 * f : 0;
    for (const m of this.eyeMats) m.color.copy(this.eyeBase).multiplyScalar(1.6 + Math.sin(t * 2.1) * 0.4);
  }

  dispose() {
    for (const m of this.meshes) m.geometry.dispose();
    for (const m of this.mats) m.dispose();
    this.faceMat?.dispose();
    for (const m of this.eyeMats) m.dispose();
    this.meshes.length = 0; this.mats.length = 0; this.sways.length = 0;
    this.eyes = null;
  }
}
