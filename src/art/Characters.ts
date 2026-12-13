/**
 * Characters.ts — 带骨骼层级的程序化角色 + 程序动画
 *
 * 每个角色是一棵枢轴树：root → body(上下起伏) → hips → 腿(大腿/膝/小腿/踝/鞋)
 *                                          → torso → 臂(上臂/肘/前臂/手)、头
 *
 * 服装、头发、设备按骨骼和色板描述，由 CharacterSkin 构造成一件蒙皮网格。
 *
 * 动画全部程序生成：步行/奔跑周期、操作设施、倒地爬行、被扛、拘束、受伤跛行，
 * 外加呼吸、重心转移、视线扫视、眨眼，以及衣摆/围巾/发髻/挎包/药箱的二级运动。
 *
 * 「校长」按设定集 §4.2：身形偏高，旧式长制服，面部简洁覆盖结构；
 * 上身转动略迟于头部；走路与停步过于平稳（无起伏、急停）。
 */
import * as THREE from 'three';
import { CharacterSkin, Kit, type Part } from './CharacterSkin';
import type { Action, CivState } from '../core/GameLogic';

type V3 = [number, number, number];

function rand(a: number, b: number): number { return a + Math.random() * (b - a); }

function lerp(a: number, b: number, rate: number, dt: number): number {
  return a + (b - a) * Math.min(1, rate * dt);
}

function pivot(parent: THREE.Object3D, pos: V3): THREE.Bone {
  const g = new THREE.Bone(); g.position.set(...pos); parent.add(g); return g;
}

export interface Outfit {
  skin: number; hair: number; top: number; topDark: number; pants: number; shoes: number;
  accent: number; kind: 'librarian' | 'telegraph' | 'watchmaker' | 'medic';
}

export const OUTFITS: Outfit[] = [
  { kind: 'librarian',  skin: 0xD9AE88, hair: 0x2A1E14, top: 0x255871, topDark: 0x14203c, pants: 0x2C3650, shoes: 0x1E1A14, accent: 0xe5311a },
  { kind: 'telegraph',  skin: 0xB88462, hair: 0x6E3324, top: 0x809477, topDark: 0x425C54, pants: 0x3E3226, shoes: 0x241A12, accent: 0xE1B65B },
  { kind: 'watchmaker', skin: 0xD4A27A, hair: 0x9A968E, top: 0xC69867, topDark: 0x67473A, pants: 0x4A4032, shoes: 0x2A1E12, accent: 0xA45D48 },
  { kind: 'medic',      skin: 0x9C6A4C, hair: 0x18120E, top: 0xD8DFCE, topDark: 0x678D89, pants: 0x2C2F36, shoes: 0x16181C, accent: 0x78B8B5 },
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
  obj: THREE.Bone;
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

// 两条一秒循环在同一足相采样。缓冲姿势只包含下肢，避免 Mixer 写回时
// 覆盖持纸、受伤、点名和地面支撑校正。关键帧依次是着地、承重、蹬离与收膝。
function gaitClip(name: string, thigh: number[], knee: number[]) {
  const tracks: THREE.NumberKeyframeTrack[] = [];
  for (const [side, shift] of [['L',0],['R',4]] as const) {
    for (const [joint, curve] of [['leg',thigh],['knee',knee]] as const) {
      const times = Array.from({length:9}, (_,i)=>i/8);
      tracks.push(new THREE.NumberKeyframeTrack('.'+joint+side, times,
        times.map((_,i)=>curve[(i+shift)%8]), THREE.InterpolateSmooth));
    }
  }
  return new THREE.AnimationClip(name,1,tracks);
}

const walkCycle = gaitClip('walk',[0,.45,.62,.39,0,-.46,-.62,-.42],[.07,.06,.19,.68,.95,.58,.12,.17]);
const runCycle = gaitClip('run',[0,.66,.9,.53,0,-.71,-.9,-.58],[.15,.1,.39,1.22,1.5,1.05,.29,.34]);

class Stride extends THREE.Object3D {
  legL=0; legR=0; kneeL=0; kneeR=0;
  blend=0;
  private mixer=new THREE.AnimationMixer(this);
  private walk=this.mixer.clipAction(walkCycle).play();
  private run=this.mixer.clipAction(runCycle).play();

  sample(phase:number, running:boolean, dt:number) {
    this.blend += ((running ? 1 : 0)-this.blend)*(1-Math.exp(-12*dt));
    this.walk.setEffectiveWeight(1-this.blend);
    this.run.setEffectiveWeight(this.blend);
    this.walk.time=this.run.time=(phase/(2*Math.PI))%1;
    this.mixer.update(0);
  }

  release() {
    this.mixer.stopAllAction();
    this.mixer.uncacheRoot(this);
  }
}

export class CharacterRig {
  readonly root = new THREE.Group();
  readonly isCustodian: boolean;
  private body: THREE.Bone;
  private hips: THREE.Bone;
  private torso: THREE.Bone;
  // 下面这些枢轴在 buildCivilian / buildCustodian 里创建，TS 看不进私有方法
  private head!: THREE.Bone;
  private legL!: THREE.Bone; private legR!: THREE.Bone;
  private kneeL!: THREE.Bone; private kneeR!: THREE.Bone;
  private armL!: THREE.Bone; private armR!: THREE.Bone;
  private elbowL!: THREE.Bone; private elbowR!: THREE.Bone;
  private folder?: THREE.Bone;
  private reading=0;
  private handing=0;
  private toward=0;
  private readonly covers: THREE.Bone[] = [];
  private visor?: THREE.Bone;
  private readonly trade: Outfit['kind'] | null;
  private alert = 0;
  private scanGesture = 0;
  private lockGesture = 0;
  private deployed = 0;
  private readonly parts: Part[] = [];
  private readonly skin: CharacterSkin;
  private readonly waist: number;
  readonly height: number;

  private readonly sways: Sway[] = [];
  private eyes: THREE.Object3D | null = null;
  private readonly pose: Pose = { ...REST };
  private readonly seed = rand(0, 100);

  private readonly stride = new Stride();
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
    this.trade = this.isCustodian ? null : OUTFITS[outfitIndex % 4].kind;
    const S = this.isCustodian ? 1.16 : 1.0;      // 整体比例
    // 趴下和转弯都围绕髋部，避免绕脚底旋转时整个人陷进地面。
    this.waist = this.isCustodian ? 1.07 : 0.915;
    this.body = pivot(this.root, [0, this.waist, 0]);
    this.hips = pivot(this.body, [0, 0, 0]);
    this.torso = pivot(this.hips, [0, 0.02, 0]);
    if (this.isCustodian) this.buildCustodian(S);
    else this.buildCivilian(OUTFITS[outfitIndex % 4]);
    this.skin = new CharacterSkin(this.root, this.parts);
    this.height = this.skin.height;
    this.setDocument(false);
    this.parts.length = 0;
  }

  // ── 建模 ────────────────────────────────────────────────────────────

  private addSway(obj: THREE.Bone, o: {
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
    const skin = { color: o.skin, rough: 0.75 };
    const hair = { color: o.hair, rough: 0.85 };
    const top = { color: o.top, rough: 0.86 };
    const topD = { color: o.topDark, rough: 0.86 };
    const pants = { color: o.pants, rough: 0.9 };
    const dark = { color: o.shoes, rough: 0.6 };   // 鞋 / 腰带 / 眼睛 / 镜框共用一个深色
    const acc = { color: o.accent, light: isLib ? .66 : 0, rough: 0.6, metal: isTel ? 0.6 : 0 };
    const book = isLib ? { color: 0x6a2e28, rough: 0.8 } : null;
    const paper = isLib || isTel ? { color: 0xE8DFC8, rough: 0.9 } : null;
    const leather = isLib ? { color: 0x713a24, rough: .74 } : isWatch ? { color: 0x5a3e26, rough: 0.7 }
      : isMed ? { color: 0x3a2a22, rough: 0.7 } : null;
    const steel = isWatch ? { color: 0x2a2e33, rough: 0.25, metal: 0.8 } : null;
    const brass = { color: 0xdbad62, rough: 0.43, metal: 0.36 };
    // 俯视下主要读肩宽、衣帽截面和肩线以下的亮色块。
    const width = isWatch ? 1.17 : isLib ? 0.96 : isMed ? 1.07 : 1;
    this.torso.scale.set(width, isWatch ? 0.94 : isMed ? 1.04 : 1, isWatch ? 1.15 : 1.04);
    const buckle = isTel ? acc : topD;

    // ── 腿：大腿 / 膝 / 小腿 / 脚踝 / 鞋（鞋头与鞋跟分开）──
    const mkLeg = (side: number): [THREE.Bone, THREE.Bone] => {
      const leg = pivot(this.hips, [side * 0.11, 0, 0]);
      const lk = new Kit(leg, this.parts);
      lk.taper(pants, 0.17, 0.15, 0.44, 0.2, 0.17, 0, -0.22, 0);          // 大腿：上粗下细
      lk.box(pants, 0.158, 0.045, 0.182, 0, -0.405, 0.004);              // 膝上裤褶
      lk.box(topD, 0.012, 0.42, 0.014, side * 0.083, -0.22, 0.02);       // 外侧裤缝
      lk.box(pants, 0.11, 0.14, 0.014, -side * 0.016, -0.26, 0.088);     // 斜插袋
      const knee = pivot(leg, [0, -0.44, 0]);
      const kk = new Kit(knee, this.parts);
      kk.taper(pants, 0.15, 0.13, 0.36, 0.17, 0.15, 0, -0.18, 0);         // 小腿
      kk.box(pants, 0.15, 0.035, 0.165, 0, -0.352, 0);                   // 裤脚卷边
      kk.box(dark, 0.13, 0.05, 0.14, 0, -0.39, 0);                       // 脚踝
      kk.taper(dark,.158,.173,.105,.168,.222,0,-.365,.004,0,0,0,.2);
      kk.taper({color:0x624333,rough:.67},.164,.161,.025,.181,.184,0,-.327,0,0,0,0,.17);
      kk.box(dark, 0.14, 0.07, 0.11, 0, -0.428, -0.05);                  // 鞋跟
      kk.slope(dark, 0.136, 0.065, 0.17, 0, -0.43, 0.075, 0.03);        // 鞋头：前端下压（比鞋跟窄 2mm，侧面不共面）
      kk.box(dark, 0.15, 0.02, 0.28, 0, -0.462, 0.025);                  // 鞋底
      return [leg, knee];
    };
    [this.legL, this.kneeL] = mkLeg(-1);
    [this.legR, this.kneeR] = mkLeg(1);

    // ── 骨盆 + 腰带 ──
    const hk = new Kit(this.hips, this.parts);
    hk.taper(pants, 0.35, 0.37, 0.17, 0.21, 0.225, 0, 0, 0);
    hk.box(dark, 0.375, 0.045, 0.235, 0, 0.085, 0);
    hk.box(buckle, 0.06, 0.05, 0.02, 0, 0.085, 0.12);

    // ── 躯干：腰收、胸腔略宽、肩线 ──
    const tk = new Kit(this.torso, this.parts);
    tk.taper(top, 0.37, 0.36, 0.2, 0.21, 0.2, 0, 0.18, 0);
    tk.taper(top, 0.47, 0.38, 0.31, 0.255, 0.215, 0, 0.43, 0, 0, 0, 0, 0.14);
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
    const mkArm = (side: number): [THREE.Bone, THREE.Bone] => {
      const arm = pivot(this.torso, [side * 0.26, 0.56, 0]);
      const ak = new Kit(arm, this.parts);
      ak.taper(top, 0.13, 0.16, 0.1, 0.15, 0.19, 0, 0.006, 0, 0, 0, -side * 0.17, 0.18);
      if (isMed) ak.taper(acc, 0.151, 0.14, 0.085, 0.158, 0.148, 0, -0.095, 0, 0, 0, 0, 0.12);
      ak.taper(top, 0.13, 0.115, 0.3, 0.145, 0.13, 0, -0.15, 0);
      ak.box(topD, 0.014, 0.26, 0.012, side * 0.062, -0.14, 0.055);     // 上臂外侧缝
      const elbow = pivot(arm, [0, -0.31, 0]);
      const ek = new Kit(elbow, this.parts);
      if (isWatch) {
        ek.taper(skin, 0.115, 0.095, 0.25, 0.125, 0.105, 0, -0.125, 0);  // 钟表匠卷着袖子
        if (side < 0) {
          ek.box(leather!, 0.113, 0.052, 0.119, 0, -0.217, 0);
          ek.box(brass, 0.068, 0.075, 0.025, 0, -0.219, 0.058);
        }
        ek.box(top, 0.128, 0.05, 0.138, 0, -0.012, 0);                   // 卷起的袖口
      } else {
        ek.taper(top, 0.115, 0.095, 0.25, 0.125, 0.105, 0, -0.125, 0);
        ek.box(topD, 0.118, 0.035, 0.128, 0, -0.255, 0);                 // 袖口
      }
      ek.box(skin, 0.085, 0.1, 0.05, 0, -0.33, 0.008);                   // 手掌
      ek.box(skin, 0.08, 0.06, 0.04, 0, -0.4, 0.014);                    // 并拢四指
      ek.box(skin, 0.026, 0.055, 0.032, -side * 0.05, -0.335, 0.028);    // 拇指朝内
      return [arm, elbow];
    };
    [this.armL, this.elbowL] = mkArm(-1);
    [this.armR, this.elbowR] = mkArm(1);

    // 临运单随左手，封条与纸页共用手臂的蒙皮。
    this.folder=pivot(this.elbowL,[-.02,-.385,.054]);
    new Kit(this.folder,this.parts)
      .box({color:0xffe3a2,rough:.8,light:.52},.346,.25,.035,0,-.066,0)
      .box({color:0xfffae1,rough:.87,light:.58},.321,.015,.043,0,.051,0)
      .box({color:0xac4025,rough:.6},.043,.244,.041,.069,-.066,0)
      .box({color:0xfff6cc,rough:.85},.116,.045,.04,-.064,-.089,0);

    // ── 头：颈 / 下颌（略窄）/ 颅 / 鼻梁 / 耳 / 嘴 ──
    this.head = pivot(this.torso, [0, 0.6, 0.018]);
    this.head.scale.set(1.07 / width, 0.91, 1.08);
    const hd = new Kit(this.head, this.parts);
    hd.box(skin, 0.1, 0.09, 0.1, 0, 0.025, 0);
    hd.taper(skin, 0.25, 0.175, 0.102, 0.25, 0.2, 0, 0.115, 0, 0, 0, 0, 0.18);
    hd.taper(skin, 0.25, 0.25, 0.20, 0.25, 0.25, 0, 0.26, 0, 0, 0, 0, 0.16);
    hd.box(skin, 0.035, 0.065, 0.04, 0, 0.2, 0.135);
    hd.box(skin, 0.025, 0.06, 0.05, 0.135, 0.21, -0.005);
    hd.box(skin, 0.025, 0.06, 0.05, -0.135, 0.21, -0.005);
    hd.box(dark, 0.055, 0.012, 0.012, 0, 0.135, 0.112);
    // 眉毛与发色保持一致
    hd.box(hair, 0.06, 0.014, 0.012, 0.062, 0.278, 0.127);
    hd.box(hair, 0.06, 0.014, 0.012, -0.062, 0.278, 0.127);
    // 眼睛单独一个枢轴：眨眼时整体压扁，不会把眼缝挪到下巴上
    const eyePivot = pivot(this.head, [0, 0.235, 0]);
    const ek = new Kit(eyePivot, this.parts);
    ek.box(dark, 0.05, 0.024, 0.012, 0.062, 0, 0.127);
    ek.box(dark, 0.05, 0.024, 0.012, -0.062, 0, 0.127);
    this.eyes = eyePivot;

    // ── 发型（按角色区分体积）──
    if (isLib) {
      hd.taper(hair, 0.205, 0.303, 0.112, 0.24, 0.31, 0, 0.382, -0.014, 0, 0, 0.04, 0.2);                  // 发顶
      hd.box(hair, 0.275, 0.2, 0.07, 0, 0.27, -0.115);                   // 后脑
      hd.slope(hair, 0.26, 0.07, 0.05, 0, 0.345, 0.125, 0.045);          // 刘海
      hd.box(hair, 0.03, 0.13, 0.16, 0.135, 0.28, -0.02);                // 鬓角
      hd.box(hair, 0.03, 0.13, 0.16, -0.135, 0.28, -0.02);
      const bun = this.addSway(pivot(this.head, [0, 0.3, -0.15]), { k: 90, c: 9, back: 0.05, gait: 0.05, idle: 0.006 });
      new Kit(bun.obj, this.parts)
        .taper(hair,.172,.195,.122,.166,.191,0,.043,-.072,.05,0,-.14,.29)
        .taper(hair,.094,.173,.061,.079,.166,.012,.128,-.076,0,0,-.14,.32)
        .taper(hair,.195,.122,.052,.191,.109,-.007,-.041,-.073,0,0,-.14,.3)
        .box({color:0xd98c43,rough:.5,light:.14},.054,.044,.047,.141,.141,-.042,0,.18,.24)                       // 发髻
        .box(brass, 0.28, 0.023, 0.036, 0, 0.117, -0.066, 0, -0.2, 0.2); // 发簪
      // Combed locks define the edge of the bun from the overhead camera.
      for(const side of [-1,1]){
        hd.taper({color:0x402725,rough:.76},.077,.056,.126,.248,.237,side*.097,.359,-.012,.07,side*.18,side*.34,.22);
        hd.box(brass,.017,.024,.017,side*.14,.173,.019);
      }
      hd.taper(hair,.085,.218,.041,.11,.22,0,.443,-.023,0,0,.05,.29);
      hd.box({color:0x875039,rough:.75},.012,.013,.166,-.045,.445,-.035,0,-.1,.1);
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
      hd.taper(topD, 0.36, 0.305, 0.105, 0.354, 0.30, -0.01, 0.433, 0.012, -0.1, 0, 0.07, 0.193);
      hd.box(brass, 0.28, 0.018, 0.024, 0, 0.391, 0.157);           // 制服帽顶
      hd.box(dark, 0.305, 0.035, 0.295, 0, 0.375, 0);                    // 帽箍
      hd.slope(topD, 0.28, 0.025, 0.13, 0, 0.355, 0.185, 0.02);         // 帽檐
      hd.box(acc, 0.055, 0.05, 0.015, 0, 0.41, 0.152);                   // 帽徽
      hd.box(dark, 0.031, 0.168, 0.061, -0.148, 0.292, -0.015);
      hd.taper(dark, 0.066, 0.066, 0.125, 0.125, 0.125, -0.158, 0.215, 0, 0, 0, 0, 0.22);
      hd.box(brass, 0.012, 0.068, 0.068, -0.193, 0.215, 0, 0.785);
    } else if (isWatch) {
      hd.box(hair, 0.04, 0.11, 0.2, 0.128, 0.25, -0.03);                 // 秃顶：只剩两鬓
      hd.box(hair, 0.04, 0.11, 0.2, -0.128, 0.25, -0.03);
      hd.box(hair, 0.262, 0.12, 0.05, 0, 0.25, -0.118);                // 后脑残发（比颅骨宽 6mm，侧面不共面）
      hd.box(hair, 0.09, 0.03, 0.06, 0, 0.365, -0.06);                  // 头顶残发
      hd.box(dark, 0.27, 0.022, 0.27, 0, 0.245, -0.005);                // 头带（比颅骨略深，正面不与脸共面）
      hd.box(steel!, 0.085, 0.085, 0.03, 0.062, 0.24, 0.145);           // 放大镜框
      hd.box(steel!, 0.03, 0.03, 0.07, 0.125, 0.245, 0.11);             // 镜臂
    } else {
      hd.taper(hair, 0.215, 0.292, 0.108, 0.21, 0.29, 0, 0.383, -0.005, 0.04, 0, -0.08, 0.18);
      hd.box(hair, 0.27, 0.19, 0.065, 0, 0.27, -0.115);                 // 后脑（比颅顶高 5mm，顶面不共面）
      hd.slope(hair, 0.13, 0.06, 0.05, -0.065, 0.35, 0.125, 0.04);      // 侧分刘海
      hd.box(hair, 0.03, 0.11, 0.13, 0.133, 0.28, -0.02);
      hd.box(hair, 0.03, 0.11, 0.13, -0.133, 0.28, -0.02);
    }

    // ── 职业辨识物（设定集 §4.1）──
    if (isLib) {
      // 围巾斜结与翻卷的亮边。从高机位能读出两层织物。
      tk.taper({color:0xae201b,rough:.86},.42,.52,.091,.35,.39,0,.584,.009,0,0,.12,.23)
        .taper(acc,.16,.125,.134,.14,.102,-.142,.601,.162,-.22,.26,.52,.23)
        .taper({color:0xff6140,rough:.79,light:.23},.32,.38,.028,.31,.348,0,.659,.01,0,0,-.068,.22);
      // 图书馆员：长围巾（围脖 + 两节可摆动的垂尾，末端分叉）+ 夹着的书 + 开衫下摆
      tk.taper(top, 0.29, 0.673, 0.163, 0.24, 0.388, 0, 0.54, 0, 0, 0, 0, 0.145);
      tk.taper(acc, 0.31, 0.424, 0.106, 0.275, 0.36, 0, 0.603, 0.005, 0, 0, -0.068, 0.21);
      tk.box(acc, 0.13, 0.06, 0.05, 0.075, 0.565, 0.125);
      const t1 = this.addSway(pivot(this.torso, [0.13, 0.57, -0.16]), { k: 55, c: 6, back: 0.59, gait: 0.1, idle: 0.03, wind: 2.1 });
      new Kit(t1.obj, this.parts).box(acc, 0.17, 0.38, 0.045, 0, -0.185, -0.025);
      const t2 = this.addSway(pivot(t1.obj, [0, -0.36, 0]), { k: 38, c: 5, back: 0.25, gait: 0.14, idle: 0.04, wind: 2.6, parent: t1, chain: 0.6 });
      new Kit(t2.obj, this.parts)
        .box(acc, 0.15, 0.32, 0.04, 0, -0.16, -0.025)
        .box(acc, 0.05, 0.09, 0.028, -0.04, -0.33, -0.025)                   // 末端分叉
        .box(acc, 0.05, 0.09, 0.028, 0.04, -0.33, -0.025);
      const hem = this.addSway(pivot(this.hips, [0, 0.06, 0]), { k: 70, c: 9, back: 0.06, gait: 0.06, idle: 0.012 });
      new Kit(hem.obj, this.parts)
        .box(top, 0.4, 0.18, 0.03, 0, -0.09, -0.115)                     // 开衫下摆：前面敞开
        .box(top, 0.03, 0.176, 0.24, -0.2, -0.09, 0)                   // 侧片比后片矮 2mm：转角处顶面不共面
        .box(top, 0.03, 0.176, 0.24, 0.2, -0.09, 0)
        .box(top, 0.14, 0.18, 0.03, -0.13, -0.09, 0.115)
        .box(top, 0.14, 0.18, 0.03, 0.13, -0.09, 0.115);
      for(const side of [-1,1]){
        const facing={color:0x4c8090,rough:.84};
        tk.taper(facing,.196,.073,.115,.321,.262,side*.176,.549,0,0,0,-side*.19,.25);
        tk.box(topD,.028,.168,.013,side*.158,.43,-.134,.08,0,-side*.35);
      }
      // The brass clasp and single repaired seam have the same silhouette
      // in the station shot and in the playable street.
      const seam={color:0xd7925a,rough:.8};
      tk.box(leather!, .056,.676,.022,0,.322,.134,0,0,-.62)
        .box(leather!,.056,.676,.022,0,.322,-.136,0,0,-.62)
        .box(brass,.072,.05,.03,-.085,.207,.135,0,0,-.62)
        .box(acc,.103,.245,.027,.115,.46,.153,-.04,0,.12);
      for(let i=0;i<4;i++)tk.box(brass,.023,.023,.024,0,.17+.093*i,.128);
      const satchel=this.addSway(pivot(this.hips,[-.193,.09,-.135]),{k:72,c:8,back:.28,gait:.075,idle:.015});
      new Kit(satchel.obj,this.parts)
        .taper(leather!,.266,.285,.237,.109,.13,0,-.116,0,0,0,.045,.1)
        .box({color:0x994a24,rough:.76},.268,.118,.034,0,-.066,-.065)
        .box(brass,.063,.048,.023,0,-.123,-.094)
        .box(dark,.026,.014,.024,0,-.123,-.096);
      for(let i=0;i<5;i++)new Kit(t2.obj,this.parts).box(seam,.016,.02,.008,-.058+i*.028,-.253+i*.004,-.047);
      new Kit(t1.obj,this.parts).box({color:0x9e221c,rough:.86},.025,.366,.018,.063,-.187,-.045);
      new Kit(t2.obj,this.parts).box({color:0x922a1f,rough:.85},.149,.031,.048,0,-.207,-.025);
      for(let i=0;i<7;i++)new Kit(t2.obj,this.parts).box(acc,.011,.052+(i%3)*.015,.019,-.058+i*.019,-.379,-.025);
      for(const elbow of [this.elbowL,this.elbowR]){
        const cuff=new Kit(elbow,this.parts);
        cuff.box(seam,.121,.011,.129,0,-.238,0);
        for(let i=0;i<4;i++)cuff.box(skin,.016,.054-i*.004,.039,-.029+i*.019,-.414,.018);
      }
      // 旧纸书贴着前臂内侧，书脊从袖口露出。
      const bk = new Kit(this.elbowL, this.parts);
      bk.box(book!, 0.014, 0.274, 0.203, 0.096, -0.178, 0.028);              // 封面
      bk.box(book!, 0.014, 0.274, 0.203, 0.042, -0.178, 0.028);              // 封底
      bk.box(book!, 0.063, 0.27, 0.016, 0.069, -0.178, -0.071);          // 书脊（比封面窄 4mm、矮 4mm，侧面与顶面都不共面）
      bk.box(paper!, 0.04, 0.261, 0.189, 0.069, -0.178, 0.03);          // 书页（比封面浅 2mm）
      bk.box(acc, 0.012, 0.054, 0.02, 0.069, -0.292, 0.125);                // 书签带
    } else if (isTel) {
      hd.taper(top,.32,.382,.05,.31,.368,-.014,.492,.008,-.1,0,.07,.21);
      for(const side of [-1,1])
        hd.taper(brass,.083,.083,.118,.133,.133,side*.151,.215,0,0,0,0,.24);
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
      new Kit(bag.obj, this.parts)
        .box(topD, 0.15, 0.19, 0.09, 0, -0.15, 0)
        .box(topD, 0.16, 0.09, 0.1, 0, -0.09, 0.005)
        .box(acc, 0.035, 0.035, 0.02, 0, -0.125, 0.055)
        .box(paper!, 0.1, 0.06, 0.02, 0, -0.04, -0.012); // 露出的电报纸
    } else if (isWatch) {
      // 黄铜怀表与弧形短链，嵌在围裙的胸片上。
      tk.box(brass,.097,.097,.024,-.058,.403,.156,0,0,.785)
        .box({color:0xe8dfc8,rough:.69},.074,.074,.02,-.058,.403,.169,0,0,.785)
        .box(dark,.011,.045,.01,-.048,.417,.181,0,0,-.5);
      for(let i=0;i<6;i++)
        tk.box(brass,.026,.018,.022,.012+i*.023,.409-.048*Math.sin(i*.63),.155,0,0,.5);
      // 钟表匠：衬衫领 + 背心 + 皮围裙（胸片 / 颈带 / 可摆动的下摆）+ 腰后工具包 + 放大镜
      tk.box(top, 0.09, 0.05, 0.03, 0.05, 0.6, 0.1, 0, 0, -0.45);
      tk.box(top, 0.09, 0.05, 0.03, -0.05, 0.6, 0.1, 0, 0, 0.45);
      tk.box(topD, 0.14, 0.36, 0.03, -0.125, 0.36, 0.112);
      tk.box(topD, 0.14, 0.36, 0.03, 0.125, 0.36, 0.112);
      tk.box(topD, 0.43, 0.38, 0.03, 0, 0.36, -0.118);
      for (const side of [-1, 1]) {
        tk.box(acc, 0.061, 0.52, 0.027, side * 0.007, 0.36, -0.143 + side * 0.004, 0, 0, side * 0.62);
        tk.box(brass, 0.066, 0.065, 0.018, side * 0.115, 0.51, -0.156);
      }
      tk.box(acc, 0.25, 0.24, 0.028, 0, 0.4, 0.132);
      tk.box(leather!, 0.03, 0.2, 0.02, -0.1, 0.52, 0.13, 0, 0, 0.25);
      tk.box(leather!, 0.03, 0.2, 0.02, 0.1, 0.52, 0.13, 0, 0, -0.25);
      hk.box(leather!, 0.4, 0.035, 0.25, 0, 0.085, 0);                   // 围裙腰带（皮；比带扣浅 5mm，正面不共面）
      const apron = this.addSway(pivot(this.hips, [0, 0.07, 0.12]), { k: 65, c: 8, back: 0.07, gait: 0.07, idle: 0.012 });
      new Kit(apron.obj, this.parts)
        .taper(acc, 0.3, 0.36, 0.36, 0.03, 0.03, 0, -0.18, 0)
        .box(leather!, 0.11, 0.09, 0.02, 0.07, -0.14, 0.022)             // 围裙口袋
        .box(steel!, 0.02, 0.06, 0.02, 0.05, -0.09, 0.03); // 插着的镊子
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
      tk.taper(acc, 0.265, 0.361, 0.078, 0.224, 0.276, 0, 0.603, 0, 0, 0, 0, 0.14);
      tk.box(acc, 0.2, 0.03, 0.03, 0, 0.588, 0.07);                     // 听诊器：颈后横管（略高于肩板，顶面不共面）
      tk.box(acc, 0.03, 0.22, 0.03, -0.075, 0.47, 0.145);
      tk.box(acc, 0.03, 0.22, 0.03, 0.075, 0.47, 0.145);
      tk.box(acc, 0.07, 0.07, 0.035, 0, 0.33, 0.155);                   // 听诊头
      const skirt = this.addSway(pivot(this.hips, [0, 0.08, 0]), { k: 55, c: 8, back: 0.08, gait: 0.06, idle: 0.012 });
      new Kit(skirt.obj, this.parts)
        .taper(top, 0.4, 0.46, 0.44, 0.235, 0.28, 0, -0.22, 0)          // 白大褂下摆
        .box(topD, 0.1, 0.09, 0.02, -0.14, -0.3, 0.14)                   // 口袋
        .box(topD, 0.1, 0.09, 0.02, 0.14, -0.3, 0.14);
      const med = this.addSway(pivot(this.elbowR, [0.01, -0.4, 0.02]), { k: 45, c: 5, back: 0.1, gait: 0.22, idle: 0.02 });
      for(const side of [-1,1]) {
        new Kit(med.obj,this.parts)
          .box(acc,.029,.16,.116,.081*side,-.143,0)
          .box(brass,.034,.037,.026,.081*side,-.095,.059);
        tk.taper(top,.185,.087,.134,.331,.29,side*.166,.55,0,0,0,-side*.26,.23);
      }
      new Kit(med.obj, this.parts)
        .box(leather!, 0.24, 0.16, 0.1, 0, -0.14, 0)
        .box(leather!, 0.25, 0.03, 0.11, 0, -0.055, 0)
        .box(leather!, 0.026, 0.06, 0.026, -0.07, -0.03, 0)              // 提手（比箱体细 2mm，不共面）
        .box(leather!, 0.026, 0.06, 0.026, 0.07, -0.03, 0)
        .box(leather!, 0.17, 0.03, 0.03, 0, 0.005, 0)
        .box(acc, 0.077, 0.077, 0.02, 0, -0.145, 0.055, 0, 0, Math.PI / 4)
        .box(top, 0.025, 0.055, 0.018, 0, -0.145, 0.06);
    }
  }

  private buildCustodian(S: number): void {
    const suit = { color: 0x262c33, rough: 0.7 };
    const coat = { color: 0x27353d, rough: 0.78 };
    const plate = { color: 0x59646d, rough: 0.35, metal: 0.65 };
    const trim = { color: 0xbc9661, rough: 0.4, metal: 0.6 };
    const light = { color: 0x76b9b5, rough: 0.48, light: 0.44 };
    const eye = { color: 0xb6ded8, rough: 0.4, light: 0.66 };

    // ── 腿：长、直、细，膝盖与脚踝是金属关节 ──
    const mkLeg = (side: number): [THREE.Bone, THREE.Bone] => {
      const leg = pivot(this.hips, [side * 0.13 * S, 0, 0]);
      const lk = new Kit(leg, this.parts);
      lk.taper(suit, 0.16, 0.14, 0.48, 0.19, 0.165, 0, -0.24, 0);
      lk.box(plate, 0.014, 0.44, 0.014, side * 0.077, -0.23, 0.02);     // 外侧硬质压线
      const knee = pivot(leg, [0, -0.48, 0]);
      const kk = new Kit(knee, this.parts);
      kk.box(plate, 0.175, 0.11, 0.2, 0, 0, 0.012);                      // 膝关节
      kk.box(plate, 0.1, 0.06, 0.05, 0, 0, 0.11);                        // 膝盖护片
      kk.taper(suit, 0.14, 0.125, 0.44, 0.165, 0.15, 0, -0.24, 0);
      kk.box(plate, 0.165, 0.07, 0.19, 0, -0.45, 0);                     // 踝关节
      kk.box(plate, 0.16, 0.09, 0.3, 0, -0.52, 0.045);                   // 靴（比膝关节窄 5mm，侧面不共面）
      kk.box(suit, 0.17, 0.03, 0.32, 0, -0.575, 0.05);                   // 靴底
      return [leg, knee];
    };
    [this.legL, this.kneeL] = mkLeg(-1);
    [this.legR, this.kneeR] = mkLeg(1);

    // ── 骨盆 + 腰带 ──
    const hk = new Kit(this.hips, this.parts);
    hk.taper(suit, 0.36, 0.4, 0.2, 0.24, 0.26, 0, 0.02, 0);
    hk.box(plate, 0.42, 0.06, 0.27, 0, 0.11, 0);
    hk.box(trim, 0.08, 0.07, 0.03, 0, 0.11, 0.14);

    // ── 长外套下摆：三节链式，越往下越沉（甩尾滞后）──
    const t1 = this.addSway(pivot(this.hips, [0, 0.05, -0.01]), { k: 60, c: 9, back: 0.07, gait: 0.05, idle: 0.005 });
    new Kit(t1.obj, this.parts).taper(coat, 0.44, 0.5, 0.22, 0.26, 0.3, 0, -0.11, 0);
    const t2 = this.addSway(pivot(t1.obj, [0, -0.22, 0]), { k: 42, c: 7, back: 0.06, gait: 0.06, idle: 0.006, parent: t1, chain: 0.5 });
    new Kit(t2.obj, this.parts).taper(coat, 0.5, 0.56, 0.2, 0.3, 0.33, 0, -0.1, 0);
    const t3 = this.addSway(pivot(t2.obj, [0, -0.2, 0]), { k: 30, c: 5, back: 0.05, gait: 0.07, idle: 0.008, parent: t2, chain: 0.6 });
    new Kit(t3.obj, this.parts)
      .taper(coat, 0.19, 0.22, 0.2, 0.33, 0.35, -0.125, -0.1, 0)        // 后摆左片
      .taper(coat, 0.19, 0.22, 0.2, 0.33, 0.35, 0.125, -0.1, 0); // 后摆右片（中间开衩）

    // ── 躯干：收腰制服 + 肩 + 门襟扣条 + 肩章 / 领章 + 胸前身份编号冷光灯 ──
    const tk = new Kit(this.torso, this.parts);
    tk.taper(suit, 0.5, 0.4, 0.62, 0.28, 0.24, 0, 0.33, 0);
    tk.taper(coat, 0.63, 0.50, 0.18, 0.34, 0.3, 0, 0.67, 0, 0, 0, 0, 0.12);
    tk.taper(plate, 0.356, 0.41, 0.095, 0.26, 0.32, 0, 0.786, 0, 0, 0, 0, 0.18);
    // 章纹向后延续，背对镜头仍能读出设备状态。两片铰接护盖从肩胛向外打开。
    tk.box(plate, 0.165, 0.39, 0.082, 0, 0.53, -0.15);
    tk.box(light, 0.073, 0.225, 0.016, 0, 0.535, -0.2);
    for (const side of [-1, 1]) {
      tk.taper({color:0x4d9291,rough:.46,light:.24},.16,.241,.076,.284,.327,.301*side,.727,-.011,0,0,-.26*side,.17);
      tk.box(light,.152,.016,.209,.317*side,.762,-.015,0,0,-.26*side);
      const cover = pivot(this.torso, [0.257 * side, 0.729, -0.184]);
      this.covers.push(cover);
      new Kit(cover, this.parts)
        .taper(coat, 0.213, 0.148, 0.395, 0.145, 0.097, 0, -0.178, 0, 0, 0, 0, 0.12)
        .box(trim, 0.218, 0.029, 0.145, 0, -0.017, 0)
        .box(light,.143,.033,.129,0,-.344,0)
        .box(light, 0.021, 0.287, 0.107, -side * 0.082, -0.193, 0);
    }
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
    tk.box(light, 0.12, 0.025, 0.02, -0.13, 0.52, 0.148);        // 身份编号冷光灯（比前襟靠前 3mm，不共面）
    tk.box(plate, 0.014, 0.5, 0.014, 0.236, 0.35, 0.128);               // 右侧缝压线
    tk.box(plate, 0.014, 0.5, 0.014, -0.236, 0.35, 0.128);              // 左侧缝压线
    tk.box(plate, 0.014, 0.44, 0.014, 0.2, 0.34, -0.128);               // 背面侧缝
    tk.box(plate, 0.014, 0.44, 0.014, -0.2, 0.34, -0.128);

    // ── 手臂：长、细、直，金属手 ──
    const mkArm = (side: number): [THREE.Bone, THREE.Bone] => {
      const arm = pivot(this.torso, [side * 0.31, 0.66, 0]);
      const ak = new Kit(arm, this.parts);
      // 肩甲向两侧压低，三层搭接，侧边嵌站钟同款黄铜刻度。
      for (let k=0;k<3;k++) {
        ak.taper(k===0 ? plate : coat,.175,.232,.093,.243,.265,
          side*(.035-.008*k),.037-.068*k,0,0,0,-side*.31,.2);
        ak.box(k===0 ? light : trim,.034,.029,.179,side*(.145-.008*k),-.03-.068*k,0,0,0,-side*.31);
      }
      ak.box(coat, 0.16, 0.08, 0.18, 0, 0, 0);
      ak.taper(coat, 0.14, 0.12, 0.42, 0.16, 0.14, 0, -0.21, 0);
      ak.box(trim, 0.125, 0.03, 0.145, 0, -0.3, 0);                     // 臂章
      ak.box(plate, 0.014, 0.36, 0.012, side * 0.068, -0.2, 0.06);      // 上臂外侧压线
      const elbow = pivot(arm, [0, -0.42, 0]);
      const ek = new Kit(elbow, this.parts);
      ek.box(plate, 0.14, 0.07, 0.16, 0, 0, 0);                         // 肘关节
      ek.taper(suit, 0.12, 0.105, 0.34, 0.135, 0.12, 0, -0.2, 0);
      ek.box(plate, 0.13, 0.05, 0.14, 0, -0.38, 0);                     // 腕环
      ek.box(plate, 0.12, 0.15, 0.11, 0, -0.47, 0.01);                  // 手掌
      ek.box(plate, 0.11, 0.1, 0.05, 0, -0.585, 0.03);                  // 并拢四指
      ek.box(plate, 0.035, 0.1, 0.035, -side * 0.065, -0.5, 0.04);      // 拇指
      return [arm, elbow];
    };
    [this.armL, this.elbowL] = mkArm(-1);
    [this.armR, this.elbowR] = mkArm(1);

    // ── 头：窄长头壳 + 简洁覆盖结构（面板 + 呼吸阀格栅 + 两条发光眼缝）+ 制服帽 ──
    this.head = pivot(this.torso, [0, 0.8, 0]);
    const hd = new Kit(this.head, this.parts);
    hd.box(plate, 0.11, 0.12, 0.11, 0, 0.04, 0);                        // 颈
    hd.taper(plate, 0.287, 0.218, 0.32, 0.27, 0.23, 0, 0.27, 0, 0, 0, 0, 0.21);          // 头壳
    hd.box(plate, 0.03, 0.1, 0.1, 0.145, 0.27, -0.01);                  // 耳侧圆盘
    hd.box(plate, 0.03, 0.1, 0.1, -0.145, 0.27, -0.01);
    hd.box(plate, 0.2, 0.05, 0.2, 0, 0.445, -0.02);                     // 后脑棱
    hd.box(light, 0.24, 0.13, 0.03, 0, 0.29, 0.14);              // 面部覆盖面板
    // 下护盖平时遮住灯板下半部。追击时下一节滑入下颌罩，露出完整灯板。
    this.visor = pivot(this.head, [0, 0.259, 0.17]);
    new Kit(this.visor, this.parts).taper(plate, 0.25, 0.21, 0.069, 0.048, 0.046, 0, 0, 0, 0, 0, 0, 0.14);
    hd.box(plate, 0.26, 0.1, 0.07, 0, 0.165, 0.115);                    // 下颌护板
    hd.box(plate, 0.11, 0.08, 0.06, 0, 0.19, 0.155);                    // 呼吸阀
    hd.box(coat, 0.09, 0.012, 0.02, 0, 0.205, 0.19);                    // 格栅条
    hd.box(coat, 0.09, 0.012, 0.02, 0, 0.178, 0.19);
    hd.taper(coat,.454,.37,.114,.396,.334,0,.577,.016,-.114,0,0,.19);
    hd.taper(plate,.447,.464,.027,.393,.405,0,.638,.01,-.114,0,0,.19);
    hd.box(trim,.112,.016,.112,0,.657,.015,-.114,.785);
    for(const s of [-1,1]){
      hd.box(trim,.124,.023,.036,s*.099,.535,.201,0,0,s*.27);
      hd.taper(coat,.077,.053,.19,.168,.125,s*.152,.267,-.025,.14,0,0,.22);
      hd.box(light,.018,.079,.028,s*.188,.278,.004);
    }
    hd.taper(coat, 0.408, 0.321, 0.104, 0.37, 0.314, 0, 0.502, 0.018, -0.114, 0, 0, 0.17);              // 帽顶
    hd.taper(trim, 0.333, 0.325, 0.024, 0.326, 0.312, 0, 0.436, 0, 0, 0, 0, 0.16);                        // 帽箍
    hd.slope(coat, 0.33, 0.03, 0.2, 0, 0.425, 0.2, 0.03);               // 帽檐
    hd.box(trim, 0.069, 0.069, 0.02, 0, 0.503, 0.198, 0, 0, 0.785);                      // 帽徽
    const eyePivot = pivot(this.head, [0, 0.31, 0]);
    const ek = new Kit(eyePivot, this.parts);
    ek.box(eye, 0.07, 0.024, 0.02, 0.06, 0, 0.157);
    ek.box(eye, 0.07, 0.024, 0.02, -0.06, 0, 0.157);
  }

  // ── 行为 ────────────────────────────────────────────────────────────

  /** 结合腿长和鞋跟/前掌的投影估算支撑高度。 */
  private footDrop(leg: THREE.Bone, knee: THREE.Bone) {
    const pitch = leg.rotation.x + knee.rotation.x;
    const tilt = Math.sin(pitch);
    const toe = this.isCustodian ? 0.21 : 0.165;
    const heel = this.isCustodian ? 0.11 : 0.115;
    return -knee.position.y * Math.cos(leg.rotation.x)
      + (this.isCustodian ? 0.59 : 0.472) * Math.cos(pitch)
      + tilt * (tilt > 0 ? toe : -heel);
  }

  /** 受击动作始终可读。亮度和抖动由两个独立的无障碍开关控制。 */
  flashHurt() { this.hurtFlash = 1; }

  /** 只接收已触发的对局事件，动作不参与命中判定。 */
  signal(event: 'scan' | 'lock') {
    if (event === 'scan') this.scanGesture = 1;
    else this.lockGesture = 1;
  }

  /** 由可见目标或操作状态驱动，下帧经阻尼展开护盖。 */
  setFaceAlert(level: number) { this.alert = Math.min(1, Math.max(0, level)); }

  /**
   * 每帧摆姿势
   * @param speed 实际移动速度（世界单位/秒）
   * @param yaw   目标朝向
   */
  setDocument(held:boolean){
    this.folder?.scale.setScalar(held?1:.001);
  }
  paperPoint(out:THREE.Vector3){
    return (this.folder??this.elbowL).getWorldPosition(out);
  }
  exchange(yaw:number){
    this.handing=.78;
    this.toward=yaw;
  }
  readSlip(){this.reading=1.45}

  update(dt: number, speed: number, yaw: number, action: Action, state: CivState,
         distance = 0, flashes = true, shake = true, cornerLook = 0): void {
    // 首帧 dt 可能为零，避开位移除以零后将整棵骨架污染为 NaN。
    if (!Number.isFinite(speed)) speed = 0;
    this.handing=Math.max(0,this.handing-dt);
    this.reading=Math.max(0,this.reading-dt);
    if(speed>.5||state!=='healthy'&&state!=='injured'||action!=='idle'&&action!=='walk')this.reading=0;
    if(this.handing&&speed<.5)yaw=this.toward;
    if (this.time === 0) this.headYaw = this.torsoYaw = this.yawPrev = yaw;
    this.time += dt;
    const t = this.time;
    const cust = this.isCustodian;

    // 朝向：校长头先转，上身后转（设定集 §4.2）
    const dYaw = Math.atan2(Math.sin(yaw - this.headYaw), Math.cos(yaw - this.headYaw));
    this.headYaw += dYaw * Math.min(1, dt * (cust ? 16 : 12));
    const dT = Math.atan2(Math.sin(this.headYaw - this.torsoYaw), Math.cos(this.headYaw - this.torsoYaw));
    this.torsoYaw += dT * Math.min(1, dt * (cust ? 4.2 : 12));
    this.root.rotation.y = this.torsoYaw;
    const turnRate = (this.torsoYaw - this.yawPrev) / Math.max(dt, 1e-3);
    this.yawPrev = this.torsoYaw;

    // 步态相位
    // 巡逻速度 3.57，追击速度 4.2。只在进入监护状态时展开，扛人时收回。
    this.scanGesture = Math.max(0, this.scanGesture - dt / 1.24);
    this.lockGesture = Math.max(0, this.lockGesture - dt / 0.93);
    const watch = cust && (action === 'swing' || (action !== 'carry' && (this.alert >= 0.55 || this.scanGesture > 0)));
    const run = cust ? watch && speed > 3.8 : speed > 4.3;
    if (cust) {
      this.deployed = lerp(this.deployed, watch ? 1 : 0, watch ? 7 : 4, dt);
      if (this.visor) this.visor.position.y = 0.259 - this.deployed * 0.069;
      for (const cover of this.covers) {
        const side = Math.sign(cover.position.x);
        cover.rotation.z = side * this.deployed * 1.13;
        cover.rotation.x = this.deployed * 0.32;
      }
    }
    const moving = speed > 0.25;
    this.phase += dt * (cust ? speed * 2.0 : speed * (run ? 2.6 : 2.9));
    const ph = this.phase;
    const stride = this.stride;
    if (moving || stride.blend > .001) stride.sample(ph, moving && run, dt);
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
    const lookW = watch ? 0 : moving ? (run ? 0 : 0.45) : 1;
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
      p.legL = 0.12 + c * 0.1; p.legR = 0.12 - c * 0.1; p.kneeL = 0.4; p.kneeR = 0.3;
      p.armLX = -2.6 + c * 0.35; p.armRX = -2.6 - c * 0.35; p.elbL = -0.9; p.elbR = -0.9; p.armLZ = 0.3; p.armRZ = -0.3;
      p.torsoRY = c * 0.12; p.hipsRY = -c * 0.1;
    } else if (state === 'carried' || action === 'struggle') {
      // 被扛在肩上：身体折叠、四肢下垂；挣扎不是匀速正弦——两股频率叠加 + 间歇性爆发
      const burst = Math.max(0, Math.sin(t * 1.7 + this.seed)) ** 2;
      const s = (Math.sin(t * 9.3) * 0.6 + Math.sin(t * 14.9 + 1.3) * 0.4) * (0.35 + 0.65 * burst);
      p.bodyY = -0.35; p.torsoRX = 1.35; p.headRX = 0.6 - burst * 0.25;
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
    } else if (action === 'vault') {
      p.torsoRX=.65; p.armLX=-1.35;p.armRX=-.9;p.legL=-1.55;p.legR=-.9;
      p.kneeL=1.9;p.kneeR=1.45;p.hipsRZ=-.22;p.headRX=-.38;
    } else if (action === 'send' || action === 'work' || action === 'lever') {
      // 操作设施：前倾，双手在台面上敲击 / 拉闸
      const tap = action !== 'lever' ? Math.sin(t * 13) * 0.12 : Math.sin(t * 2.4) * 0.35;
      const shift = Math.sin(t * 0.8 + this.seed) * 0.03;
      p.torsoRX = 0.28; p.headRX = 0.35;
      p.armLX = -1.05 + tap; p.armRX = -1.05 - tap; p.elbL = -0.75; p.elbR = -0.75; p.armLZ = 0.15; p.armRZ = -0.15;
      p.kneeL = 0.12; p.kneeR = 0.12;
      p.hipsRZ = shift; p.torsoRZ = -shift;
    } else if (action === 'rescue' || action === 'heal') {
      // 蹲下施救
      const k = Math.sin(t * 6) * 0.1;
      p.bodyY = -0.34; p.torsoRX = 0.45; p.headRX = 0.35;
      p.legL = -1.31; p.legR = -0.05; p.kneeL = 1.96; p.kneeR = 1.69;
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
      p.kneeL = 1.67; p.kneeR = 1.67; p.legL = -0.77; p.legR = -0.77;
    } else if (action === 'carry') {
      const sw = Math.sin(ph) * amp;
      p.torsoRX = 0.12;
      p.armRX = -2.2; p.elbR = -1.9; p.armRZ = -0.25;                   // 右臂扶住肩上的人
      p.armLX = sw * 0.5;
      p.legL = sw * 0.48; p.legR = -sw * 0.48;
      p.kneeL = Math.max(0, -Math.cos(ph)) * 0.9 * amp; p.kneeR = Math.max(0, Math.cos(ph)) * 0.9 * amp;
    } else if (moving) {
      // 步行 / 奔跑
      const sw = Math.sin(ph);
      const w = stride.blend;
      const scale = amp * (cust ? .74-.085*w : 1);
      const right = injured ? .55 : 1;
      p.legL = stride.legL*scale; p.legR = stride.legR*scale*right;
      p.kneeL = Math.max(0,stride.kneeL)*amp;
      p.kneeR = Math.max(0,stride.kneeR)*amp*right;
      const swing = sw * amp * (cust ? .18+.26*w : .5+.6*w);
      p.armLX = -swing; p.armRX = swing;
      if (cust) {
        p.armLX += .26*w; p.armRX += .26*w;
        p.armLZ = .35*w; p.armRZ = -.35*w;
      }
      const bend = -.35 - (cust ? .15 : .95)*w;
      p.elbL = bend + sw*.23*w; p.elbR = bend - sw*.23*w;
      p.torsoRX = cust ? .02+.5*w : .08+.24*w;
      p.headRX = (cust ? -.43 : -.12)*w;
      p.bodyY = cust ? 0 : (Math.abs(Math.cos(ph))-.5)*.045*(1+w)*amp;
      p.hipsRY = -sw * (.08+.06*w) * amp * (cust ? .2 : 1);
      p.hipsRZ = -Math.cos(ph) * .045 * amp * (cust ? .2 : 1);
      p.torsoRY = sw * (.13+.07*w) * amp * (cust ? .15 : 1);
      p.torsoRZ = Math.cos(ph) * .03 * amp * (cust ? .2 : 1);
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

    // 职业动作只占用空闲手臂，设施、救援、受伤等姿势优先。
    let leftYaw = 0;
    if (state === 'healthy' && (action === 'idle' || action === 'walk' || action === 'run')) {
      const gesture = Math.max(0, Math.sin(t * 0.89 + this.seed)) ** 5;
      if (this.trade === 'librarian') {
        p.armLX = -0.32 + p.armLX * 0.2;
        p.elbL = -1.47 - 0.25 * gesture;
        p.armLZ = 0.11;
        leftYaw = 0.46;
      } else if (this.trade === 'telegraph' && !moving) {
        // 侧耳按住左侧接收器。
        p.armLX -= 1.32 * gesture; p.elbL -= 2.30 * gesture;
        p.armLZ = 0.19 * gesture; p.headRZ += 0.22 * gesture; leftYaw = 0.57 * gesture;
      } else if (this.trade === 'watchmaker' && !moving) {
        p.armLX -= 0.46 * gesture; p.elbL -= 1.91 * gesture;
        p.headRX += 0.43 * gesture; leftYaw = 0.59 * gesture;
      } else if (this.trade === 'medic') {
        p.armRZ = -0.18; p.elbR = -0.15;
        p.armRX = p.armRX * 0.34 - gesture * 0.17;
        p.torsoRZ -= 0.035;
      } else if (cust && this.scanGesture) {
        // 点名时护盖展开，抬起左臂扫过前方。
        const reach = Math.sin(this.scanGesture * Math.PI);
        p.armLX -= 1.7 * reach; p.elbL = -0.23;
        p.armLZ = 0.2; leftYaw = Math.sin(2 * Math.PI * this.scanGesture) * 0.71;
        p.torsoRY += leftYaw * 0.25;
      } else if (cust && this.lockGesture) {
        const press = Math.sin(this.lockGesture * Math.PI);
        p.armRX -= 1.39 * press; p.elbR -= 0.43 * press;
        p.torsoRX += 0.17 * press;
      }
    }

    if(!cust&&(state==='healthy'||state==='injured')){
      if(action==='send'){
        const tap=Math.sin(t*24);
        p.armLX=-.68; p.elbL=-1.5; leftYaw=.44;
        p.armRX=-.94; p.elbR=-.77+.16*tap;
        p.torsoRX=.18; p.headRX=.22+.04*tap;
      }else if(this.handing&&(action==='walk'||action==='idle'||action==='run')){
        const reach=Math.sin(Math.PI*this.handing/.78);
        p.armLX=-.56-.96*reach; p.elbL=-1+.86*reach;
        leftYaw=.33; p.torsoRY=-.24*reach; p.headRX=.21;
      }else if(this.reading){
        p.armLX=-.78; p.elbL=-1.38; leftYaw=.42;
        p.armRX=-.8; p.elbR=-1.25;
        p.headRX=.36; p.headRZ=.1*Math.sin(t*4);
      }
    }

    // 受击：除抖动外再给一个短促的后仰 / 缩身
    const hurt = this.hurtFlash;
    if (hurt > 0) {
      p.torsoRX -= 0.32 * hurt; p.headRX -= 0.22 * hurt; p.bodyY -= 0.04 * hurt;
      p.armLZ += 0.4 * hurt; p.armRZ -= 0.4 * hurt; p.kneeL += 0.3 * hurt; p.kneeR += 0.3 * hurt;
    }

    if (moving && (action === 'walk' || action === 'run')) {
      p.torsoRY += .28*cornerLook;
      p.headRZ -= .09*cornerLook;
    }
    // 奔跑时随转向侧倾
    this.lean = lerp(this.lean, cust ? 0 : Math.max(-0.25, Math.min(0.25, -turnRate * 0.05)) * amp, 6, dt);

    const k = cust ? 14 : 12;
    const kLeg = cust ? 22 : 18;                 // 校长四肢更"机械"：停步几乎瞬间到位（急停）
    this.body.position.y = lerp(this.body.position.y, this.waist + p.bodyY, k, dt);
    this.body.rotation.x = lerp(this.body.rotation.x, p.bodyRX, 8, dt);
    this.body.rotation.z = lerp(this.body.rotation.z, p.bodyRZ + this.lean, 8, dt);
    this.hips.rotation.y = lerp(this.hips.rotation.y, p.hipsRY, 14, dt);
    this.hips.rotation.z = lerp(this.hips.rotation.z, p.hipsRZ, 14, dt);
    this.torso.rotation.x = lerp(this.torso.rotation.x, p.torsoRX, k, dt);
    this.torso.rotation.y = lerp(this.torso.rotation.y, p.torsoRY, 14, dt);
    this.torso.rotation.z = lerp(this.torso.rotation.z, p.torsoRZ, k, dt);
    this.head.rotation.x = lerp(this.head.rotation.x, p.headRX + this.lookPitch * lookW, k, dt);
    this.head.rotation.z = lerp(this.head.rotation.z, p.headRZ, k, dt);
    this.head.rotation.y = lerp(this.head.rotation.y, Math.max(-0.95, Math.min(0.95, dT + this.lookYaw * lookW + .72*cornerLook)), 20, dt);
    this.legL.rotation.x = lerp(this.legL.rotation.x, p.legL, kLeg, dt);
    this.legR.rotation.x = lerp(this.legR.rotation.x, p.legR, kLeg, dt);
    this.kneeL.rotation.x = lerp(this.kneeL.rotation.x, p.kneeL, kLeg, dt);
    this.kneeR.rotation.x = lerp(this.kneeR.rotation.x, p.kneeR, kLeg, dt);
    this.armL.rotation.y = lerp(this.armL.rotation.y, leftYaw, 14, dt);
    this.armL.rotation.x = lerp(this.armL.rotation.x, p.armLX, action === 'swing' ? 30 : 14, dt);
    this.armR.rotation.x = lerp(this.armR.rotation.x, p.armRX, action === 'swing' ? 30 : 14, dt);
    this.armL.rotation.z = lerp(this.armL.rotation.z, -p.armLZ, 12, dt);
    this.armR.rotation.z = lerp(this.armR.rotation.z, -p.armRZ, 12, dt);
    this.elbowL.rotation.x = lerp(this.elbowL.rotation.x, p.elbL, 14, dt);
    this.elbowR.rotation.x = lerp(this.elbowR.rotation.x, p.elbR, 14, dt);

    // 步行时以两脚中位置更低的一只贴地，冲刺允许短暂腾空。
    if (moving && (action === 'walk' || action === 'run' || action === 'carry')) {
      const support = Math.max(this.footDrop(this.legL, this.kneeL), this.footDrop(this.legR, this.kneeR));
      const flight = run && !cust ? Math.min(0.082, Math.max(0, this.body.position.y - support)) : 0;
      this.body.position.y = support + flight;
    }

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

    if (this.hurtFlash > 0) this.hurtFlash = Math.max(0, this.hurtFlash - dt / 0.25);
    this.skin.update(distance, flashes ? this.hurtFlash : 0);
    const jitter = shake && dt > 0 ? this.hurtFlash * 0.035 : 0;
    this.body.position.x = jitter ? (Math.random() - 0.5) * jitter : 0;
    this.body.position.z = jitter ? (Math.random() - 0.5) * jitter : 0;
  }

  markLocal() { this.skin.markLocal(this.root); }
  dispose() { this.stride.release(); this.skin.dispose(); }
}
