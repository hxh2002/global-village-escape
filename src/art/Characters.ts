/**
 * Characters.ts — 带骨骼层级的程序化角色 + 程序动画
 *
 * 每个角色是一棵枢轴树：root → body(上下起伏) → hips → 腿(大腿/膝/小腿/鞋)
 *                                          → torso → 臂(上臂/肘/前臂/手)、头
 * 动画全部程序生成：步行/奔跑周期、操作设施、倒地爬行、被扛、拘束、受伤跛行。
 *
 * 「校长」按设定集 §4.2：身形偏高，旧式长制服，面部简洁覆盖结构；
 * 上身转动略迟于头部；走路与停步过于平稳（无起伏、急停）。
 */
import * as THREE from 'three';
import { mat, glow } from './Mat';
import type { Action, CivState } from '../core/GameLogic';

type V3 = [number, number, number];

function bx(w: number, h: number, d: number, m: THREE.Material, pos: V3 = [0, 0, 0], rot?: V3): THREE.Mesh {
  const mesh = new THREE.Mesh(new THREE.BoxGeometry(w, h, d), m);
  mesh.position.set(...pos);
  if (rot) mesh.rotation.set(...rot);
  mesh.castShadow = true; mesh.receiveShadow = true;
  return mesh;
}
/** 上宽下窄（或反之）的梯形块，做外套下摆、躯干收腰 */
function taper(wTop: number, wBot: number, h: number, dTop: number, dBot: number, m: THREE.Material, pos: V3 = [0, 0, 0]): THREE.Mesh {
  const g = new THREE.BoxGeometry(1, h, 1);
  const p = g.attributes.position;
  for (let i = 0; i < p.count; i++) {
    const top = p.getY(i) > 0;
    p.setX(i, p.getX(i) * (top ? wTop : wBot));
    p.setZ(i, p.getZ(i) * (top ? dTop : dBot));
  }
  g.computeVertexNormals();
  const mesh = new THREE.Mesh(g, m);
  mesh.position.set(...pos); mesh.castShadow = true; mesh.receiveShadow = true;
  return mesh;
}
function pivot(parent: THREE.Object3D, pos: V3): THREE.Group {
  const g = new THREE.Group(); g.position.set(...pos); parent.add(g); return g;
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

export class CharacterRig {
  readonly root = new THREE.Group();
  readonly isCustodian: boolean;
  private body: THREE.Group;
  private hips: THREE.Group;
  private torso: THREE.Group;
  private head: THREE.Group;
  private legL: THREE.Group; private legR: THREE.Group;
  private kneeL: THREE.Group; private kneeR: THREE.Group;
  private armL: THREE.Group; private armR: THREE.Group;
  private elbowL: THREE.Group; private elbowR: THREE.Group;
  private coatTail: THREE.Object3D | null = null;
  private faceMat: THREE.MeshBasicMaterial | null = null;
  private eyeMats: THREE.MeshBasicMaterial[] = [];
  readonly height: number;

  private phase = Math.random() * 10;
  private headYaw = 0;
  private torsoYaw = 0;
  private yawPrev = 0;
  private hurtFlash = 0;
  private lean = 0;
  /** 外部设定：被扛起时朝向/位置由渲染器处理，这里只摆姿势 */
  time = 0;

  constructor(kind: 'civilian' | 'custodian', outfitIndex = 0) {
    this.isCustodian = kind === 'custodian';
    const S = this.isCustodian ? 1.16 : 1.0;      // 整体比例
    this.height = 1.85 * S;
    this.body = pivot(this.root, [0, 0, 0]);
    this.hips = pivot(this.body, [0, 0.92 * S, 0]);
    this.torso = pivot(this.hips, [0, 0.02, 0]);

    if (this.isCustodian) {
      const suit = mat('cust_suit', { color: 0x262c33, rough: 0.7, rim: 0.75, rimColor: 0x7fb6c0 });
      const coat = mat('cust_coat', { color: 0x1f252b, rough: 0.78, rim: 0.8, rimColor: 0x7fb6c0 });
      const plate = mat('cust_plate', { color: 0x59646d, rough: 0.35, metal: 0.65, rim: 0.9, rimColor: 0x9fd2d6 });
      const trim = mat('cust_trim', { color: 0x8a7a55, rough: 0.4, metal: 0.6, rim: 0.5 });
      this.faceMat = new THREE.MeshBasicMaterial({ color: new THREE.Color(0x78B8B5).multiplyScalar(1.6) });
      this.faceMat.toneMapped = false;

      // 腿：长、直、细，膝盖处金属关节
      const mkLeg = (side: number) => {
        const leg = pivot(this.hips, [side * 0.13 * S, 0, 0]);
        leg.add(bx(0.17, 0.48, 0.2, suit, [0, -0.24, 0]));
        const knee = pivot(leg, [0, -0.48, 0]);
        knee.add(bx(0.19, 0.1, 0.22, plate, [0, 0, 0.01]));
        knee.add(bx(0.15, 0.44, 0.18, suit, [0, -0.24, 0]));
        knee.add(bx(0.18, 0.1, 0.32, plate, [0, -0.5, 0.05]));
        return [leg, knee] as const;
      };
      [this.legL, this.kneeL] = mkLeg(-1);
      [this.legR, this.kneeR] = mkLeg(1);

      // 躯干：收腰制服 + 长外套
      this.torso.add(taper(0.5, 0.4, 0.62, 0.28, 0.24, suit, [0, 0.33, 0]));
      this.torso.add(bx(0.06, 0.5, 0.04, trim, [0, 0.36, 0.14]));            // 门襟扣条
      for (let i = 0; i < 4; i++) this.torso.add(bx(0.05, 0.05, 0.03, trim, [0.06, 0.18 + i * 0.12, 0.15]));
      this.torso.add(taper(0.56, 0.5, 0.16, 0.32, 0.3, coat, [0, 0.67, 0]));    // 肩
      this.torso.add(bx(0.18, 0.1, 0.06, plate, [0, 0.78, 0.12]));               // 领章
      const tail = taper(0.46, 0.62, 0.62, 0.26, 0.34, coat, [0, -0.28, -0.02]);
      this.hips.add(tail); this.coatTail = tail;                                   // 外套下摆
      // 胸前一条细冷光（身份编号灯）
      this.torso.add(new THREE.Mesh(new THREE.BoxGeometry(0.12, 0.025, 0.02), this.faceMat).translateY(0.52).translateZ(0.145).translateX(-0.13));

      // 手臂：长，略微外张
      const mkArm = (side: number) => {
        const arm = pivot(this.torso, [side * 0.31, 0.66, 0]);
        arm.add(bx(0.14, 0.42, 0.16, coat, [0, -0.2, 0]));
        const elbow = pivot(arm, [0, -0.42, 0]);
        elbow.add(bx(0.12, 0.38, 0.14, suit, [0, -0.18, 0]));
        elbow.add(bx(0.13, 0.16, 0.12, plate, [0, -0.43, 0.01]));                // 手：金属
        elbow.add(bx(0.03, 0.12, 0.03, plate, [side * -0.04, -0.55, 0.04]));      // 指
        return [arm, elbow] as const;
      };
      [this.armL, this.elbowL] = mkArm(-1);
      [this.armR, this.elbowR] = mkArm(1);

      // 头：窄长，帽檐 + 面罩
      this.head = pivot(this.torso, [0, 0.8, 0]);
      this.head.add(bx(0.11, 0.12, 0.11, plate, [0, 0.04, 0]));                  // 颈
      this.head.add(bx(0.28, 0.32, 0.27, plate, [0, 0.27, 0]));
      this.head.add(bx(0.24, 0.13, 0.03, this.faceMat, [0, 0.29, 0.14]));        // 面部覆盖板
      for (const sd of [-1, 1]) {
        const em = new THREE.MeshBasicMaterial({ color: new THREE.Color(0xd8fffb).multiplyScalar(2.2) });
        em.toneMapped = false; this.eyeMats.push(em);
        this.head.add(bx(0.06, 0.025, 0.02, em, [sd * 0.06, 0.31, 0.157]));
      }
      // 制服帽：帽顶 + 帽檐
      this.head.add(bx(0.32, 0.1, 0.31, coat, [0, 0.47, 0]));
      this.head.add(bx(0.33, 0.03, 0.4, coat, [0, 0.42, 0.06]));
      this.head.add(bx(0.08, 0.05, 0.02, trim, [0, 0.47, 0.16]));                // 帽徽
    } else {
      const o = OUTFITS[outfitIndex % 4];
      const skin = mat(`skin_${o.skin}`, { color: o.skin, rough: 0.75, rim: 0.85 });
      const hair = mat(`hair_${o.hair}`, { color: o.hair, rough: 0.85, rim: 0.7 });
      const top = mat(`top_${o.top}`, { color: o.top, rough: 0.85, rim: 0.85 });
      const topD = mat(`topd_${o.topDark}`, { color: o.topDark, rough: 0.85, rim: 0.7 });
      const pants = mat(`pants_${o.pants}`, { color: o.pants, rough: 0.9, rim: 0.7 });
      const shoes = mat(`shoes_${o.shoes}`, { color: o.shoes, rough: 0.6, rim: 0.5 });
      const acc = mat(`acc_${o.accent}`, { color: o.accent, rough: 0.6, metal: o.kind === 'telegraph' ? 0.6 : 0, rim: 0.7 });

      const mkLeg = (side: number) => {
        const leg = pivot(this.hips, [side * 0.11, 0, 0]);
        leg.add(bx(0.16, 0.44, 0.19, pants, [0, -0.22, 0]));
        const knee = pivot(leg, [0, -0.44, 0]);
        knee.add(bx(0.14, 0.38, 0.17, pants, [0, -0.19, 0]));
        knee.add(bx(0.15, 0.1, 0.26, shoes, [0, -0.42, 0.04]));
        return [leg, knee] as const;
      };
      [this.legL, this.kneeL] = mkLeg(-1);
      [this.legR, this.kneeR] = mkLeg(1);

      this.hips.add(bx(0.38, 0.16, 0.22, pants, [0, 0.02, 0]));
      this.torso.add(taper(0.42, 0.36, 0.52, 0.24, 0.21, top, [0, 0.33, 0]));
      this.torso.add(bx(0.4, 0.06, 0.23, shoes, [0, 0.09, 0]));                     // 腰带

      // 手臂
      const mkArm = (side: number) => {
        const arm = pivot(this.torso, [side * 0.26, 0.56, 0]);
        arm.add(bx(0.12, 0.32, 0.14, top, [0, -0.15, 0]));
        const elbow = pivot(arm, [0, -0.31, 0]);
        elbow.add(bx(0.11, 0.28, 0.12, o.kind === 'watchmaker' ? skin : top, [0, -0.13, 0]));
        elbow.add(bx(0.1, 0.11, 0.1, skin, [0, -0.32, 0.01]));
        return [arm, elbow] as const;
      };
      [this.armL, this.elbowL] = mkArm(-1);
      [this.armR, this.elbowR] = mkArm(1);

      this.head = pivot(this.torso, [0, 0.6, 0]);
      this.head.add(bx(0.1, 0.08, 0.1, skin, [0, 0.03, 0]));
      this.head.add(bx(0.26, 0.28, 0.25, skin, [0, 0.21, 0]));
      this.head.add(bx(0.28, 0.1, 0.27, hair, [0, 0.38, -0.01]));
      this.head.add(bx(0.27, 0.18, 0.06, hair, [0, 0.27, -0.12]));
      // 眼睛：两条深色细缝（小屏上表现视线方向）
      for (const sd of [-1, 1]) this.head.add(bx(0.05, 0.022, 0.01, shoes, [sd * 0.06, 0.24, 0.127]));

      // ── 职业辨识物（设定集 §4.1）──
      if (o.kind === 'librarian') {
        this.torso.add(bx(0.09, 0.4, 0.05, acc, [0.07, 0.36, 0.13], [0, 0, 0.08]));     // 长围巾
        this.torso.add(bx(0.44, 0.09, 0.26, acc, [0, 0.58, 0]));                         // 围巾领
        this.head.add(bx(0.2, 0.035, 0.02, shoes, [0, 0.245, 0.135]));                     // 眼镜
        this.elbowL.add(bx(0.05, 0.22, 0.17, mat('book', { color: 0x6a2e28, rough: 0.8, rim: 0.5 }), [-0.07, -0.22, 0.04])); // 夹着的书
        this.head.add(bx(0.16, 0.12, 0.12, hair, [0, 0.3, -0.18]));                        // 发髻
      } else if (o.kind === 'telegraph') {
        for (const sd of [-1, 1]) this.torso.add(bx(0.12, 0.04, 0.16, acc, [sd * 0.2, 0.6, 0]));  // 肩章
        this.torso.add(bx(0.06, 0.06, 0.02, acc, [-0.12, 0.46, 0.125]));                   // 徽章
        this.head.add(bx(0.3, 0.07, 0.29, topD, [0, 0.43, 0]));                             // 制服帽
        this.head.add(bx(0.3, 0.025, 0.14, topD, [0, 0.4, 0.15]));
        this.torso.add(bx(0.08, 0.3, 0.06, topD, [0.1, 0.3, 0.13], [0, 0, -0.6]));          // 斜挎带
        this.hips.add(bx(0.16, 0.16, 0.08, topD, [0.2, -0.06, 0.04]));                     // 电报夹
      } else if (o.kind === 'watchmaker') {
        this.torso.add(taper(0.36, 0.4, 0.62, 0.04, 0.04, acc, [0, 0.22, 0.12]));            // 皮围裙
        this.hips.add(bx(0.14, 0.14, 0.1, mat('leather', { color: 0x5a3e26, rough: 0.7, rim: 0.5 }), [-0.22, -0.04, 0.05])); // 工具包
        this.head.add(bx(0.07, 0.07, 0.04, mat('loupe', { color: 0x222222, rough: 0.2, metal: 0.8, rim: 0.4 }), [0.07, 0.25, 0.14])); // 放大镜
        this.head.add(bx(0.3, 0.05, 0.3, hair, [0, 0.42, 0]));
      } else {
        this.torso.add(taper(0.44, 0.46, 0.8, 0.26, 0.27, top, [0, 0.2, 0]));               // 白大褂下摆
        for (const sd of [-1, 1]) this.torso.add(bx(0.08, 0.24, 0.04, topD, [sd * 0.08, 0.44, 0.13], [0, 0, sd * -0.25])); // 翻领
        this.torso.add(bx(0.03, 0.2, 0.03, acc, [-0.07, 0.44, 0.15]));                      // 听诊器
        this.torso.add(bx(0.03, 0.2, 0.03, acc, [0.07, 0.44, 0.15]));
        this.torso.add(bx(0.06, 0.06, 0.03, acc, [0, 0.32, 0.155]));
        this.elbowR.add(bx(0.24, 0.17, 0.1, mat('medbag', { color: 0x3a2a22, rough: 0.7, rim: 0.5 }), [0.02, -0.42, 0.02])); // 药箱
        this.elbowR.add(bx(0.06, 0.06, 0.02, glow(0xd04040, 1), [0.02, -0.4, 0.075]));
      }
    }
    this.root.traverse(o => { if ((o as THREE.Mesh).isMesh) { o.castShadow = true; } });
  }

  /** 被监护者击中 → 短暂闪白（受闪烁设置影响，在渲染器层面决定是否调用） */
  flashHurt() { this.hurtFlash = 1; }

  setFaceAlert(level: number) {
    if (!this.faceMat) return;
    const c = new THREE.Color(0x78B8B5).lerp(new THREE.Color(0xd8e8e0), level * 0.5).multiplyScalar(1.4 + level * 1.4);
    this.faceMat.color.copy(c);
  }

  /**
   * 每帧摆姿势
   * @param speed 实际移动速度（世界单位/秒）
   * @param yaw   目标朝向
   */
  update(dt: number, speed: number, yaw: number, action: Action, state: CivState) {
    this.time += dt;
    const t = this.time;
    const lerp = (a: number, b: number, k: number) => a + (b - a) * Math.min(1, k * dt);
    const cust = this.isCustodian;

    // 朝向：校长头先转，上身后转（设定集 §4.2）
    const dYaw = Math.atan2(Math.sin(yaw - this.headYaw), Math.cos(yaw - this.headYaw));
    this.headYaw += dYaw * Math.min(1, dt * (cust ? 16 : 12));
    const dT = Math.atan2(Math.sin(this.headYaw - this.torsoYaw), Math.cos(this.headYaw - this.torsoYaw));
    this.torsoYaw += dT * Math.min(1, dt * (cust ? 4.2 : 12));
    this.root.rotation.y = this.torsoYaw;
    this.head.rotation.y = lerp(this.head.rotation.y, Math.max(-0.9, Math.min(0.9, this.headYaw - this.torsoYaw)), 20);
    const turnRate = (this.torsoYaw - this.yawPrev) / Math.max(dt, 1e-3);
    this.yawPrev = this.torsoYaw;

    // 步态相位
    const run = speed > 4.3;
    const moving = speed > 0.25;
    this.phase += dt * (cust ? speed * 2.0 : speed * (run ? 2.6 : 2.9));
    const ph = this.phase;
    const amp = moving ? Math.min(1, speed / (cust ? 3.6 : 3.4)) : 0;

    // 默认姿态归零（逐渐）
    const target = {
      bodyY: 0, bodyRX: 0, bodyRZ: 0, torsoRX: 0, torsoRZ: 0, headRX: 0,
      legL: 0, legR: 0, kneeL: 0, kneeR: 0,
      armLX: 0, armRX: 0, armLZ: 0.06, armRZ: -0.06, elbL: -0.15, elbR: -0.15,
    };

    if (state === 'down' || action === 'crawl') {
      // 倒地：趴着、手肘撑地向前挪
      const c = Math.sin(ph * 1.4) * (moving ? 1 : 0.15);
      Object.assign(target, {
        bodyY: -0.72, bodyRX: 1.42, torsoRX: -0.1, headRX: -0.9,
        legL: 0.1 + c * 0.2, legR: 0.1 - c * 0.2, kneeL: 0.4, kneeR: 0.3,
        armLX: -2.6 + c * 0.35, armRX: -2.6 - c * 0.35, elbL: -0.9, elbR: -0.9, armLZ: 0.3, armRZ: -0.3,
      });
    } else if (state === 'carried') {
      // 被扛在肩上：身体折叠、四肢下垂并挣扎
      const s = Math.sin(t * 9) * 0.25;
      Object.assign(target, {
        bodyRX: 0, torsoRX: 1.35, headRX: 0.6,
        legL: -0.2 + s, legR: -0.1 - s, kneeL: 0.6, kneeR: 0.4,
        armLX: -0.3 - s, armRX: -0.4 + s, elbL: -0.3, elbR: -0.3,
      });
    } else if (state === 'restrained') {
      // 拘束：跪坐在登记桩前，双手被固定在身后
      const breath = Math.sin(t * 1.6) * 0.03;
      Object.assign(target, {
        bodyY: -0.42, torsoRX: 0.32 + breath, headRX: 0.45,
        legL: -1.35, legR: -1.35, kneeL: 2.3, kneeR: 2.3,
        armLX: 0.55, armRX: 0.55, armLZ: 0.25, armRZ: -0.25, elbL: -0.9, elbR: -0.9,
      });
    } else if (action === 'work' || action === 'lever') {
      // 操作设施：前倾，双手在台面上敲击 / 拉闸
      const tap = action === 'work' ? Math.sin(t * 13) * 0.12 : Math.sin(t * 2.4) * 0.35;
      Object.assign(target, {
        torsoRX: 0.28, headRX: 0.35,
        armLX: -1.05 + tap, armRX: -1.05 - tap, elbL: -0.75, elbR: -0.75, armLZ: 0.15, armRZ: -0.15,
        kneeL: 0.12, kneeR: 0.12,
      });
    } else if (action === 'rescue' || action === 'heal') {
      // 蹲下施救
      const k = Math.sin(t * 6) * 0.1;
      Object.assign(target, {
        bodyY: -0.34, torsoRX: 0.45, headRX: 0.35,
        legL: -1.2, legR: -0.4, kneeL: 1.9, kneeR: 1.1,
        armLX: -1.0 + k, armRX: -1.15 - k, elbL: -0.5, elbR: -0.6,
      });
    } else if (action === 'swing') {
      // 出手：右臂高举后下劈（风起时间极短）
      Object.assign(target, {
        torsoRX: 0.18, torsoRZ: -0.12, armRX: -2.7, elbR: -0.3, armRZ: -0.2, armLX: 0.3, legL: 0.35, legR: -0.25, kneeR: 0.3,
      });
    } else if (action === 'wipe') {
      Object.assign(target, {
        torsoRX: 0.35, headRX: 0.25, armRX: -0.9, elbR: -0.2, armLX: 0.1,
      });
    } else if (action === 'pickup' || action === 'place' || action === 'search') {
      Object.assign(target, { bodyY: -0.2, torsoRX: 0.7, headRX: 0.2, armLX: -1.3, armRX: -1.3, elbL: -0.3, elbR: -0.3, kneeL: 0.6, kneeR: 0.6, legL: -0.4, legR: -0.4 });
    } else if (action === 'carry') {
      const sw = Math.sin(ph) * amp;
      Object.assign(target, {
        torsoRX: 0.12, armLX: -2.2, elbL: -1.9, armLZ: 0.25,     // 左臂扶住肩上的人
        armRX: -sw * 0.5, legL: sw * 0.65, legR: -sw * 0.65,
        kneeL: Math.max(0, -Math.sin(ph)) * 0.9 * amp, kneeR: Math.max(0, Math.sin(ph)) * 0.9 * amp,
      });
    } else if (moving) {
      // 步行 / 奔跑
      const sw = Math.sin(ph);
      const legAmp = cust ? 0.55 : run ? 0.95 : 0.62;
      const armAmp = cust ? 0.18 : run ? 1.1 : 0.5;          // 校长几乎不摆臂
      const injured = state === 'injured';
      Object.assign(target, {
        legL: sw * legAmp * amp, legR: -sw * legAmp * amp,
        kneeL: Math.max(0, -Math.sin(ph + 0.6)) * (run ? 1.5 : 0.9) * amp,
        kneeR: Math.max(0, Math.sin(ph + 0.6)) * (run ? 1.5 : 0.9) * amp,
        armLX: -sw * armAmp * amp, armRX: sw * armAmp * amp,
        elbL: run ? -1.3 : -0.35, elbR: run ? -1.3 : -0.35,
        torsoRX: cust ? 0.02 : run ? 0.32 : 0.08,
        // 平民有上下起伏；校长完全平稳
        bodyY: cust ? 0 : -Math.abs(Math.cos(ph)) * (run ? 0.07 : 0.04),
        bodyRZ: injured ? Math.sin(ph) * 0.07 : 0,
      });
      if (injured) { target.armRX = -0.6; target.elbR = -1.6; target.armRZ = -0.3; } // 捂着伤处
    } else {
      // 待机：呼吸、看四周；受伤时弯腰
      const br = Math.sin(t * (cust ? 0.7 : 1.7));
      target.torsoRX = (state === 'injured' ? 0.28 : 0.0) + br * 0.015;
      target.headRX = state === 'injured' ? 0.2 : 0;
      if (!cust) this.head.rotation.y += Math.sin(t * 0.5 + this.phase) * 0.004;
    }

    // 奔跑时随转向侧倾
    this.lean = lerp(this.lean, cust ? 0 : Math.max(-0.25, Math.min(0.25, -turnRate * 0.05)) * amp, 6);

    const k = cust ? 14 : 12;
    this.body.position.y = lerp(this.body.position.y, target.bodyY, k);
    this.body.rotation.x = lerp(this.body.rotation.x, target.bodyRX, 8);
    this.body.rotation.z = lerp(this.body.rotation.z, target.bodyRZ + this.lean, 8);
    this.torso.rotation.x = lerp(this.torso.rotation.x, target.torsoRX, k);
    this.torso.rotation.z = lerp(this.torso.rotation.z, target.torsoRZ, k);
    this.head.rotation.x = lerp(this.head.rotation.x, target.headRX, k);
    this.legL.rotation.x = lerp(this.legL.rotation.x, target.legL, 18);
    this.legR.rotation.x = lerp(this.legR.rotation.x, target.legR, 18);
    this.kneeL.rotation.x = lerp(this.kneeL.rotation.x, target.kneeL, 18);
    this.kneeR.rotation.x = lerp(this.kneeR.rotation.x, target.kneeR, 18);
    this.armL.rotation.x = lerp(this.armL.rotation.x, target.armLX, action === 'swing' ? 30 : 14);
    this.armR.rotation.x = lerp(this.armR.rotation.x, target.armRX, action === 'swing' ? 30 : 14);
    this.armL.rotation.z = lerp(this.armL.rotation.z, target.armLZ, 12);
    this.armR.rotation.z = lerp(this.armR.rotation.z, target.armRZ, 12);
    this.elbowL.rotation.x = lerp(this.elbowL.rotation.x, target.elbL, 14);
    this.elbowR.rotation.x = lerp(this.elbowR.rotation.x, target.elbR, 14);
    if (this.coatTail) this.coatTail.rotation.x = lerp(this.coatTail.rotation.x, -Math.abs(Math.sin(ph)) * 0.12 * amp - (moving ? 0.1 : 0), 6);

    // 受击闪白：所有网格 emissive 临时抬高
    if (this.hurtFlash > 0) {
      this.hurtFlash = Math.max(0, this.hurtFlash - dt * 4);
      this.root.position.x += (Math.random() - 0.5) * 0.04 * this.hurtFlash;
    }
    for (const m of this.eyeMats) m.color.setScalar(1.6 + Math.sin(t * 2.1) * 0.4).multiply(new THREE.Color(0xd8fffb));
  }

  dispose() {
    this.root.traverse(o => { if ((o as THREE.Mesh).isMesh) (o as THREE.Mesh).geometry.dispose(); });
    this.faceMat?.dispose(); this.eyeMats.forEach(m => m.dispose());
  }
}
