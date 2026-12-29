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
import { shoulder, fitPortrait, uniformHeight } from './Proportions';
import { dye, equipped } from './Costumes';
import {gauntlet,greaves,greatcoat,helmet,tails} from './Prefect';
import { chignon, signalLead } from './Salon';
import { hairKnot } from './Coiffure';
import { tailor, boots, sleeve, pennant } from './Atelier';
import { gaitFrame, type Gait } from '../core/Gait';
import { accents, clockFace, longCoat, railwayColours, silhouetteSleeve, stationMantle } from './NightTailor';
import { medicineBag, satchel as travelBag, shutter, toolRoll } from './HandProps';
import { breeches, fieldBoots, castCut, coatTails, fittings, jacket, sleeves } from './DressForms';
import { FootPlant, type FloorSample } from './FootPlant';
import { Tailoring } from './Drape';
import { Grip } from './Grip';
import { castFace } from './CastFace';
import { portrait, eyeHeight } from './Portrait';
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
  { kind: 'librarian',  skin: 0xffc4a0, hair: 0x302032, top: 0x235980, topDark: 0x14203c, pants: 0x2C3650, shoes: 0x1E1A14, accent: 0xd92e27 },
  { kind: 'telegraph',  skin: 0xe9a379, hair: 0x8e3826, top: 0x397367, topDark: 0x213548, pants: 0x3E3226, shoes: 0x241A12, accent: 0xE1B65B },
  { kind: 'watchmaker', skin: 0xe5a579, hair: 0x9A968E, top: 0xC69867, topDark: 0x67473A, pants: 0x4A4032, shoes: 0x2A1E12, accent: 0x96432c },
  { kind: 'medic',      skin: 0xb77955, hair: 0x201c31, top: 0xD8DFCE, topDark: 0x678D89, pants: 0x2C2F36, shoes: 0x16181C, accent: 0x2f9893 },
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
  private listening=false;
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
  private readonly footing?: FootPlant;
  private readonly tailoring?:Tailoring;
  private readonly hands:Grip[]=[];
  private held=false;
  private scarf?:Sway;
  private pack?:Sway;
  private readonly waist: number;
  readonly height: number;

  private readonly sways: Sway[] = [];
  private train?:Sway;
  private readonly boot=new THREE.Vector3();
  private readonly calf=new THREE.Vector3();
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

  constructor(kind: 'civilian' | 'custodian', outfitIndex = 0, style = equipped(outfitIndex),private readonly source:'story'|'voxel'='story',
              private readonly tailored=source==='story') {
    this.isCustodian = kind === 'custodian';
    this.trade = this.isCustodian ? null : OUTFITS[outfitIndex % 4].kind;
    const S = this.isCustodian ? 1.16 : 1.0;      // 整体比例
    // 趴下和转弯都围绕髋部，避免绕脚底旋转时整个人陷进地面。
    this.waist = this.isCustodian ? 1.07 : 0.915;
    this.body = pivot(this.root, [0, this.waist, 0]);
    this.hips = pivot(this.body, [0, 0, 0]);
    this.torso = pivot(this.hips, [0, 0.02, 0]);
    if (this.isCustodian) this.buildCustodian(S);
    else this.buildCivilian(dye(OUTFITS[outfitIndex % 4],style),style);
    if(this.source==='story')this.footing=new FootPlant(this.hips,this.body,this.kneeL,this.kneeR,this.isCustodian);
    if(this.tailored)this.tailoring=new Tailoring(this.hips,this.parts,
      [this.elbowL,this.elbowR,this.kneeL,this.kneeR],this.isCustodian);
    this.skin = new CharacterSkin(this.root, this.parts, this.footing?.heels,this.tailored,this.tailoring);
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

  private buildCivilian(o: Outfit,style:number): void {
    const story=this.source==='story';
    if(story)o=railwayColours(o,style);
    const cut=story&&style===0?castCut[o.kind]:null;
    const isLib = o.kind === 'librarian', isTel = o.kind === 'telegraph';
    const isWatch = o.kind === 'watchmaker', isMed = o.kind === 'medic';
    const index=isLib?0:isTel?1:isWatch?2:3;

    const skin = { color: o.skin, rough: 0.75 };

    const top = { color: o.top, rough: 0.86 };
    const topD = { color: o.topDark, rough: 0.86 };
    const pants = { color: o.pants, rough: 0.9 };
    const dark = { color: o.shoes, rough: 0.6 };
    const acc = { color: o.accent, light: isLib ? .22 : 0, rough: 0.6, metal: isTel ? 0.6 : 0 };
    const book = isLib ? { color: 0x6a2e28, rough: 0.8 } : null;
    const paper = isLib || isTel ? { color: 0xE8DFC8, rough: 0.9 } : null;
    const leather = isLib ? { color: 0x713a24, rough: .74 } : isWatch ? { color: 0x5a3e26, rough: 0.7 }
      : isMed ? { color: 0x3a2a22, rough: 0.7 } : null;
    const steel = isWatch ? { color: 0x2a2e33, rough: 0.25, metal: 0.8 } : null;
    const brass = { color: 0xdbad62, rough: 0.43, metal: 0.36 };
    // 俯视下主要读肩宽、衣帽截面和肩线以下的亮色块。
    const width = this.tailored ? [.825,.875,1.028,.963][index] : story ? isWatch?1.135:isMed?1.055:isTel?.875:.825 : isWatch ? 1.07 : isLib ? .85 : isMed ? .99 : .88;
    if(story)this.torso.scale.set(width,isWatch?.886:isMed?1.093:isTel?.965:1,isWatch?1.28:isMed?1.11:1.02);
    else this.torso.scale.set(width, isWatch ? 0.94 : isMed ? 1.04 : 1, isWatch ? 1.15 : 1.04);
    if(cut==='mara')this.torso.position.y=.111;
    if(this.tailored){
      this.torso.scale.set(width,[1,.978,1.076,1.074][index],isWatch?1.16:1.047);
      if(cut==='mara')this.torso.position.y=.087;
    }

    // ── 腿：大腿 / 膝 / 小腿 / 脚踝 / 鞋（鞋头与鞋跟分开）──
    const mkLeg = (side: number): [THREE.Bone, THREE.Bone] => {
      const leg = pivot(this.hips, [side * (this.tailored?[.114,.129,.139,.14][index]:cut==='lin'?.117:cut==='mara'?.139:.101), 0, 0]);
      const lk = new Kit(leg, this.parts);
      if(cut){
        const knee=pivot(leg,[0,-.44,0]);
        if(cut==='lin')knee.scale.x=.84;
        if(cut==='mara')knee.scale.set(.684,1,.903);
        if(this.tailored&&isMed)knee.scale.x=.86;
        const kk=new Kit(knee,this.parts);
        breeches(lk,kk,o,side);
        fieldBoots(kk,o,side);
        return [leg,knee];
      }
      lk.cutCloth(pants,[[-.443,.074,.082],[-.404,.08,.089],[-.396,.078,.086],[-.378,.083,.09],[-.349,.079,.093],[-.16,.086,.093],[-.101,.081,.089],[-.044,.075,.087],[0,.072,.083]]);
      lk.line(topD,.0035,[side*.093,-.105,.007],[side*.088,-.27,.01],[side*.078,-.37,.011]);
      lk.line(topD,.003,[side*.081,-.185,.053],[side*.066,-.223,.078],[side*.017,-.25,.1]);
      const knee = pivot(leg, [0, -0.44, 0]);
      const kk = new Kit(knee, this.parts);
      kk.cutCloth(pants,[[-.37,.068,.08],[-.31,.066,.073],[-.29,.072,.078],[-.277,.066,.074],[-.14,.084,.088,-.012],[-.046,.076,.081],[0,.074,.083]]);
      boots(kk,o,side);
      kk.orb(pants,0,0,0,.077,.068,.085,0,true);
      return [leg, knee];
    };
    [this.legL, this.kneeL] = mkLeg(-1);
    [this.legR, this.kneeR] = mkLeg(1);

    // ── 骨盆 + 腰带 ──
    const hk = new Kit(this.hips, this.parts);
    hk.cutCloth(pants,[[-.097,.1,.066],[-.06,.185,.096],[.021,.197,.113],[.089,.173,.104]]);
    const tk = new Kit(this.torso, this.parts);
    // ── 手臂：肩头 / 上臂 / 肘 / 前臂 / 袖口 / 掌 + 并拢四指 + 拇指 ──
    const mkArm = (side: number): [THREE.Bone, THREE.Bone] => {
      const arm = pivot(this.torso, cut==='lin'?[side*.28,.541,0]:[side*.239,.524,0]);
      if(cut==='lin')arm.scale.set(.85,.946,.92);
      if(cut==='mara'){
        arm.position.set(side*.195,.502,0);
        arm.scale.set(.94,1.072,.97);
      }
      if(this.tailored){
        arm.position.x=side*shoulder(index)/width;
        if(isWatch||isMed){
          arm.position.y+=.023;
          arm.scale.set(.96,isWatch?.967:.943,.97);
        }else if(isTel){
          arm.position.y+=.023;
          arm.scale.y=1.047;
        }else{
          arm.position.y-=.021;
          arm.scale.y=.966;
        }
      }
      const ak = new Kit(arm, this.parts);
      if(cut){
        const elbow=pivot(arm,[0,-.31,0]);
        if(cut==='mara')elbow.scale.set(.87,this.tailored?1.002:1.051,.879);
        sleeves(ak,new Kit(elbow,this.parts),side,cut,o,this.tailored);
        return [arm,elbow];
      }
      ak.cutCloth(top,[[-.317,.061,.064],[-.274,.063,.068],[-.253,.068,.072],[-.243,.063,.066],[-.182,.069,.069],[-.061,.078,.084],[-.025,.084,.097],[.022,.081,.091],[.054,.057,.074],[.066,.019,.039],[.068,0,0]],.014,-.009*side);

      ak.line(topD,.003,[side*.061,-.265,.024],[side*.066,-.139,.035],[side*.079,-.034,.042]);
      const elbow = pivot(arm, [0, -0.31, 0]);
      const ek = new Kit(elbow, this.parts);
      if (isWatch) {
        ek.cutCloth(skin,[[-.302,.035,.03],[-.285,.039,.035],[-.23,.045,.046],[-.113,.057,.059],[0,.06,.061]]);
        ek.cutCloth(top,[[-.043,.06,.067],[-.037,.072,.073],[-.011,.074,.075],[.007,.066,.066]]);
        ek.cutCloth(leather!,[[-.238,.05,.052],[-.222,.054,.057],[-.188,.054,.057]]);
      } else {
        ek.cutCloth(top,[[-.278,.049,.055],[-.238,.052,.058],[-.212,.048,.057],[-.196,.057,.064],[-.175,.054,.062],[-.072,.062,.064],[0,.062,.066]]);
        ek.cutCloth(topD,[[-.28,.053,.059],[-.252,.055,.061],[-.244,.054,.058]]);
      }
      sleeve(ak,ek,o,side,style,this.tailored);
      if(story)silhouetteSleeve(ak,o,side);
      ek.orb(top,0,0,0,.063,.052,.067,0,true);
      return [arm, elbow];
    };
    [this.armL, this.elbowL] = mkArm(-1);
    [this.armR, this.elbowR] = mkArm(1);

    // 临运单随左手，封条与纸页共用手臂的蒙皮。
    if(this.tailored){
      this.hands.push(new Grip(this.elbowL,this.parts,o.skin,-1,isLib),
        new Grip(this.elbowR,this.parts,o.skin,1,isMed));
    }
    this.folder=pivot(this.elbowL,[-.02,-.385,.054]);
    new Kit(this.folder,this.parts)
      .box({color:0xffe3a2,rough:.8,light:.52},.346,.25,.035,0,-.066,0)
      .box({color:0xfffae1,rough:.87,light:.58},.321,.015,.043,0,.051,0)
      .box({color:0xac4025,rough:.6},.043,.244,.041,.069,-.066,0)
      .box({color:0xfff6cc,rough:.85},.116,.045,.04,-.064,-.089,0);

    // ── 头：颈 / 下颌（略窄）/ 颅 / 鼻梁 / 耳 / 嘴 ──
    this.head = pivot(this.torso, [0, 0.6, 0.018]);
    this.head.scale.set(1.01 / width, .895, 1.035);
    if(story){
      const size=isWatch?.824:isMed?.764:cut==='lin'?.717:cut==='mara'?.639:.79;
      this.head.scale.set(size/width,(size+.026)/this.torso.scale.y,(size+.033)/this.torso.scale.z);
      this.head.position.y=isWatch?.637:cut==='lin'?.649:cut==='mara'?.642:.622;
    }
    const hd = new Kit(this.head, this.parts);
    if(this.tailored)fitPortrait(this.head,this.torso,index,this.waist);
    const eyePivot = pivot(this.head, [0, eyeHeight, 0]);
    if(this.source==='voxel')portrait(hd,new Kit(eyePivot,this.parts),o);
    else castFace(hd,eyePivot,o,index,this.tailored);
    this.eyes = eyePivot;
    if(isLib){
      const bun = this.addSway(pivot(this.head, cut||this.tailored?[-.014,.326,-.128]:[0,.3,-.15]), { k: 90, c: 9, back: 0.05, gait: 0.05, idle: 0.006 });
      if(story)chignon(new Kit(bun.obj,this.parts));
      else hairKnot(new Kit(bun.obj,this.parts),o);
    }

    const coat=this.addSway(pivot(this.hips,[0,cut==='mara'?.188:.085,0]),{k:82,c:9,back:story?.38:.18,gait:.13,idle:.003});
    if(story&&!isTel&&!isWatch)this.train=coat;
    const hem=new Kit(coat.obj,this.parts,[this.legL,this.legR]);
    if(cut){
      jacket(tk,cut,o,this.tailored);
      coatTails(hem,cut,o,this.tailored);
      fittings(tk,cut,this.tailored);
    }else{
      tailor(tk,hk,hem,o,style,story);
      if(story)longCoat(hem,o,style);
    }
    if(story)accents(tk,hd,o,style,this.tailored);
    if(story&&isTel)signalLead(tk,this.head);

    if (isLib) {
      const t1 = this.addSway(pivot(this.torso, cut?[.118,.592,-.218]:[0.13, 0.57, -0.16]), { k: 55, c: 6, back: 0.59, gait: 0.1, idle: 0.03, wind: 2.1 });
      pennant(new Kit(t1.obj,this.parts),o,false);
      const t2 = this.addSway(pivot(t1.obj, [0, -0.36, 0]), { k: 38, c: 5, back: 0.25, gait: 0.14, idle: 0.04, wind: 2.6, parent: t1, chain: 0.6 });
      pennant(new Kit(t2.obj,this.parts),o,true);
      const satchel=this.addSway(pivot(this.hips,story?[-.176,.068,-.168]:[-.193,.09,-.135]),{k:72,c:8,back:.28,gait:.075,idle:.015});
      if(this.tailored){this.scarf=t1;this.pack=satchel;}
      if(story)travelBag(new Kit(satchel.obj,this.parts),true);
      else new Kit(satchel.obj,this.parts)
        .taper(leather!,.266,.285,.237,.109,.13,0,-.116,0,0,0,.045,.1)
        .box({color:0x994a24,rough:.76},.268,.118,.034,0,-.066,-.065)
        .box(brass,.063,.048,.023,0,-.123,-.094)
        .box(dark,.026,.014,.024,0,-.123,-.096);
      // 旧纸书贴着前臂内侧，书脊从袖口露出。
      const bk = new Kit(this.elbowL, this.parts);
      bk.box(book!, 0.014, 0.274, 0.203, 0.096, -0.178, 0.028);              // 封面
      bk.box(book!, 0.014, 0.274, 0.203, 0.042, -0.178, 0.028);              // 封底
      bk.box(book!, 0.063, 0.27, 0.016, 0.069, -0.178, -0.071);          // 书脊（比封面窄 4mm、矮 4mm，侧面与顶面都不共面）
      bk.box(paper!, 0.04, 0.261, 0.189, 0.069, -0.178, 0.03);          // 书页（比封面浅 2mm）
      bk.box(acc, 0.012, 0.054, 0.02, 0.069, -0.292, 0.125);                // 书签带
      for(const y of [-.29,-.267,-.085,-.066])bk.box(brass,.067,.005,.019,.069,y,-.071);
    } else if (isTel) {
      const bag = this.addSway(pivot(this.hips,cut==='mara'?[-.17,.205,.113]:story?[-.196,.071,.092]:[0.215, 0.07, 0.02]), { k: 60, c: 6, back: 0.08, gait: 0.16, idle: 0.015 });
      if(cut==='mara')bag.obj.scale.set(.695,.975,.92);
      if(story)travelBag(new Kit(bag.obj,this.parts),false);
      else new Kit(bag.obj, this.parts)
        .box(topD, 0.15, 0.19, 0.09, 0, -0.15, 0)
        .box(topD, 0.16, 0.09, 0.1, 0, -0.09, 0.005)
        .box(acc, 0.035, 0.035, 0.02, 0, -0.125, 0.055)
        .box(paper!, 0.1, 0.06, 0.02, 0, -0.04, -0.012); // 露出的电报纸
    } else if (isWatch&&story){
      const roll=this.addSway(pivot(this.hips,[-.136,.047,-.146]),{k:84,c:9,back:.14,gait:.04});
      toolRoll(new Kit(roll.obj,this.parts));
    } else if (isWatch) {
      hk.box(leather!, 0.17, 0.13, 0.08, -0.1, -0.05, -0.14);            // 腰后工具包
      hk.box(leather!, 0.18, 0.045, 0.09, -0.1, 0.0, -0.14);
      hk.box(steel!, 0.025, 0.07, 0.025, -0.14, 0.04, -0.14);            // 工具柄
      hk.box(steel!, 0.025, 0.06, 0.025, -0.07, 0.035, -0.14);
    } else {
      const med = this.addSway(pivot(this.elbowR, [0.01, -0.4, 0.02]), { k: 45, c: 5, back: 0.1, gait: 0.22, idle: 0.02 });
      if(story){
        medicineBag(new Kit(med.obj,this.parts));
        return;
      }
      for(const side of [-1,1]) {
        new Kit(med.obj,this.parts)
          .box(acc,.029,.16,.116,.081*side,-.143,0)
          .box(brass,.034,.037,.026,.081*side,-.095,.059);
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

    // ── 腿：长、直、细，膝盖与脚踝是金属关节 ──
    const mkLeg = (side: number): [THREE.Bone, THREE.Bone] => {
      const leg = pivot(this.hips, [side * 0.13 * S, 0, 0]);
      const lk = new Kit(leg, this.parts);
      const knee = pivot(leg, [0, -0.48, 0]);
      greaves(lk,new Kit(knee,this.parts),side);
      return [leg, knee];
    };
    [this.legL, this.kneeL] = mkLeg(-1);
    [this.legR, this.kneeR] = mkLeg(1);

    // ── 骨盆 + 腰带 ──
    const hk = new Kit(this.hips, this.parts);
    hk.taper(suit, 0.36, 0.4, 0.2, 0.24, 0.26, 0, 0.02, 0);
    if(this.source==='voxel'){
      hk.box(plate, 0.42, 0.06, 0.27, 0, 0.11, 0);
      hk.box(trim, 0.08, 0.07, 0.03, 0, 0.11, 0.14);
    }

    // ── 长外套下摆：三节链式，越往下越沉（甩尾滞后）──
    const t1 = this.addSway(pivot(this.hips, [0, 0.05, -0.01]), { k: 60, c: 9, back: 0.07, gait: 0.05, idle: 0.005 });
    if(this.source==='story'){
      this.train=t1;
      coatTails(new Kit(t1.obj,this.parts,[this.legL,this.legR]),'guard',undefined,this.tailored);
    }
    else tails(new Kit(t1.obj,this.parts),0);
    const t2 = this.addSway(pivot(t1.obj, [0, -0.22, 0]), { k: 42, c: 7, back: 0.06, gait: 0.06, idle: 0.006, parent: t1, chain: 0.5 });
    if(this.source==='voxel')tails(new Kit(t2.obj,this.parts),1);
    const t3 = this.addSway(pivot(t2.obj, [0, -0.2, 0]), { k: 30, c: 5, back: 0.05, gait: 0.07, idle: 0.008, parent: t2, chain: 0.6 });
    if(this.source==='voxel')tails(new Kit(t3.obj,this.parts),2);

    // ── 躯干：收腰制服 + 肩 + 门襟扣条 + 肩章 / 领章 + 胸前身份编号冷光灯 ──
    const tk = new Kit(this.torso, this.parts);
    if(this.source==='story'){
      jacket(tk,'guard');
      fittings(tk,'guard',this.tailored);
      stationMantle(tk);
    }else greatcoat(tk);
    // 章纹向后延续，背对镜头仍能读出设备状态。两片铰接护盖从肩胛向外打开。
    tk.box(plate, 0.165, 0.39, 0.082, 0, 0.53, -0.15);
    tk.box(light, 0.073, 0.225, 0.016, 0, 0.535, -0.2);
    for (const side of [-1, 1]) {
      if(this.source==='voxel'){
        tk.taper({color:0x4d9291,rough:.46,light:.24},.16,.241,.076,.284,.327,.301*side,.727,-.011,0,0,-.26*side,.17);
        tk.box(light,.152,.016,.209,.317*side,.762,-.015,0,0,-.26*side);
      }
      const cover = pivot(this.torso, [0.257 * side, 0.729, -0.184]);
      this.covers.push(cover);
      if(this.source==='story')shutter(new Kit(cover,this.parts),side);
      else new Kit(cover, this.parts)
        .taper(coat, 0.213, 0.148, 0.395, 0.145, 0.097, 0, -0.178, 0, 0, 0, 0, 0.12)
        .box(trim, 0.218, 0.029, 0.145, 0, -0.017, 0)
        .box(light,.143,.033,.129,0,-.344,0)
        .box(light, 0.021, 0.287, 0.107, -side * 0.082, -0.193, 0);
    }

    // ── 手臂：长、细、直，金属手 ──
    const mkArm = (side: number): [THREE.Bone, THREE.Bone] => {
      const arm = pivot(this.torso, [side * (this.tailored?shoulder(4):.31), 0.66, 0]);
      if(this.tailored)arm.scale.set(.92,.963,.94);
      const ak = new Kit(arm, this.parts);
      const elbow = pivot(arm, [0, -0.42, 0]);
      const ek=new Kit(elbow,this.parts);
      if(this.source==='story')sleeves(ak,ek,side,'guard');
      gauntlet(ak,ek,side,this.source==='story');
      return [arm, elbow];
    };
    [this.armL, this.elbowL] = mkArm(-1);
    [this.armR, this.elbowR] = mkArm(1);

    // ── 头：窄长头壳 + 简洁覆盖结构（面板 + 呼吸阀格栅 + 两条发光眼缝）+ 制服帽 ──
    this.head = pivot(this.torso, [0, 0.8, 0]);
    const hd = new Kit(this.head, this.parts);
    if(this.tailored)this.head.scale.setScalar((uniformHeight.guard-this.waist-.82)/.627);
    this.visor = pivot(this.head, [0, 0.259, 0.17]);
    const face=new Kit(this.visor,this.parts);
    helmet(hd,face,this.source==='story');
    if(this.source==='story'){
      this.visor.position.set(0,.244,.201);
      clockFace(hd,face,this.tailored);
    }
  }

  // ── 行为 ────────────────────────────────────────────────────────────

  // The coat pivots in hip space. Find the tangent behind the calf and
  // heel in that same space. Collision is a lower bound on the spring's
  // angle, so the tail can still drift away and settle after a landing.
  private clearHem(thigh:THREE.Bone,shin:THREE.Bone) {
    const guard=this.isCustodian;
    const knee=this.calf.copy(shin.position).applyQuaternion(thigh.quaternion);
    const heel=this.boot.set(0,guard?-.51:-.41,-.082)
      .applyQuaternion(shin.quaternion).applyQuaternion(thigh.quaternion).add(knee);
    const room=guard?.417:this.trade==='medic'?.236:.287;
    const cuff=Math.atan2(-heel.z-room,Math.max(.24,.07-heel.y));
    const bend=Math.atan2(-knee.z-room*.55,Math.max(.21,.085-knee.y));
    return Math.max(0,Math.min(.98,Math.max(cuff,bend)+.055));
  }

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
    this.held=held;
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
  listen(held:boolean){this.listening=held}

  update(dt: number, speed: number, yaw: number, action: Action, state: CivState,
         distance = 0, flashes = true, shake = true, cornerLook = 0,
         gait?: Gait, floor?: FloorSample): void {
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
      if(this.visor){
        if(this.source==='story'){
          const scan=1-this.scanGesture/1.24;
          this.visor.rotation.z=-Math.PI*(this.scanGesture>0?scan*2:0)-this.deployed*.78;
        }else this.visor.position.y = 0.259 - this.deployed * 0.069;
      }
      for (const cover of this.covers) {
        const side = Math.sign(cover.position.x);
        cover.rotation.z = side * this.deployed * 1.13;
        cover.rotation.x = this.deployed * 0.32;
      }
    }
    const moving = speed > 0.25;
    this.phase += dt * (cust ? speed * 2.0 : speed * (run ? 2.6 : 2.9));
    const walking = moving && (action==='walk'||action==='run'||action==='carry');
    const planted = walking && this.footing ? gait : undefined;
    if(planted)this.phase=gaitFrame(planted)*Math.PI/4;
    else this.footing?.release(dt);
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
      this.lookYaw = cust ? Math.round(rand(-2, 2)) * 0.22 : rand(-.29, .29);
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
        p.kneeL = Math.max(0, sway) * 0.1; p.kneeR = Math.max(0, -sway) * 0.1;
        if(!injured){
          const sign=this.trade==='medic'||this.trade==='telegraph'?-1:1;
          p.hipsRY+=.12*sign; p.torsoRY-=.18*sign;
          p.legL-=.085*sign; p.legR+=.085*sign;
          p.armLZ+=.049;p.armRZ-=.05;
          p.elbL-=.092+.05*br;p.elbR-=.15-.035*br;
          p.headRZ+=.032*sign;p.torsoRZ+=.023*sign;
        }
      }
    }

    // 职业动作只占用空闲手臂，设施、救援、受伤等姿势优先。
    let leftYaw = 0;
    if (state === 'healthy' && (action === 'idle' || action === 'walk' || action === 'run')) {
      const gesture = this.listening?0:Math.max(0, Math.sin(t * 0.89 + this.seed)) ** 5;
      if (this.trade === 'librarian') {
        p.armLX = -0.32 + p.armLX * 0.2;
        p.elbL = -1.47 - 0.25 * gesture;
        p.armLZ = 0.114;
        leftYaw = 0.46;
      } else if (this.trade === 'telegraph' && !moving) {
        // 侧耳按住左侧接收器。
        p.armLX -= 1.32 * gesture; p.elbL -= 2.30 * gesture;
        p.armLZ = .072+.119 * gesture; p.headRZ += 0.22 * gesture;
        leftYaw = (this.source==='story'?.255:.57) * gesture;
      } else if (this.trade === 'watchmaker' && !moving) {
        p.armLX -= 0.46 * gesture; p.elbL -= 1.91 * gesture;
        p.headRX += 0.43 * gesture; leftYaw = 0.59 * gesture;
      } else if (this.trade === 'medic') {
        p.armRZ = -0.19; p.elbR = -0.15;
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
      if(this.listening&&this.trade==='telegraph'&&action==='idle'){
        p.armLX=-1.30; p.elbL=-2.46; p.armLZ=.084; leftYaw=.18;
        p.headRZ=.138;p.headRX=.083+.032*Math.sin(t*4.5);p.torsoRY=.045;
        p.armRX=-.43;p.elbR=-1.06;
      }else if(action==='send'){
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
    // A guarded stoop, a runner's high elbows or the medic's counterweight
    // stay recognizable at playing distance, without moving any hitbox.
    if(this.source==='story'&&state==='healthy'&&(action==='idle'||action==='walk'||action==='run')){
      if(this.trade==='watchmaker'){
        p.torsoRX+=.14;p.headRX-=.096;p.armLZ+=.081;p.armRZ-=.081;
      }else if(this.trade==='medic'){
        p.torsoRZ+=.034;p.armRZ-=.123;p.headRZ-=.02;
      }else if(this.trade==='telegraph'){
        p.armLZ+=.093;p.armRZ-=.086;p.elbL-=.068;p.headRZ+=.032;
      }else if(this.trade==='librarian'){
        p.headRZ-=.036;p.armLZ+=.036;p.armRZ-=.077;
      }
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
    if(planted){
      this.footing!.solve(planted,floor);
    } else if (walking) {
      const support = Math.max(this.footDrop(this.legL, this.kneeL), this.footDrop(this.legR, this.kneeR));
      const flight = run && !cust ? Math.min(0.082, Math.max(0, this.body.position.y - support)) : 0;
      this.body.position.y = support + flight;
    }

    // 二级运动：衣摆 / 围巾 / 发髻 / 挎包 / 药箱用各自的弹簧滞后跟随
    const drive = Math.min(1, speed / 4.5);
    const sdt = Math.min(dt, 0.05);              // 卡顿时不让弹簧发散
    for (const s of this.sways) {
      const hem=!this.tailored&&this.train===s;
      const clearance=hem?Math.max(this.clearHem(this.legL,this.kneeL),this.clearHem(this.legR,this.kneeR)):0;
      const target = Math.max(hem?clearance:-Infinity,drive * s.back + Math.sin(ph * 2 + s.ph) * s.gait * amp + Math.sin(t * s.wind + s.ph) * s.idle);
      s.v += ((target - s.a) * s.k - s.v * s.c) * sdt;
      s.a += s.v * sdt;
      if(hem&&s.a<clearance){s.a=clearance;s.v=Math.max(0,s.v);}
      if(this.scarf&&(s===this.scarf||s.parent===this.scarf)){
        // The scarf hangs outside the cape and streams to the right of the book bag.
        s.a=Math.max(s===this.scarf?.075:0,s.a);
        s.obj.rotation.z=.095+.14*drive-.032*Math.max(-3,Math.min(3,turnRate));
      }
      if(s===this.pack){
        s.a=Math.max(.09,this.clearHem(this.legL,this.kneeL)*.81,s.a);
        s.obj.rotation.z=-.13-.12*drive;
      }
      const ang = s.a + (s.parent ? s.parent.a * s.chain : 0);
      if (s.axis === 'z') s.obj.rotation.z = ang; else s.obj.rotation.x = ang;
    }

    this.tailoring?.update(dt,drive,turnRate);
    for(let i=0;i<this.hands.length;i++)
      this.hands[i].pose(dt,drive,action==='work'||action==='send'||action==='rescue',i===0&&this.held);
    if (this.hurtFlash > 0) this.hurtFlash = Math.max(0, this.hurtFlash - dt / 0.25);
    this.skin.aim(this.lookYaw*lookW*.38,-this.lookPitch*lookW*.58);
    this.skin.update(distance, flashes ? this.hurtFlash : 0);
    const jitter = shake && dt > 0 ? this.hurtFlash * 0.035 : 0;
    this.body.position.x = jitter ? (Math.random() - 0.5) * jitter : 0;
    this.body.position.z = jitter ? (Math.random() - 0.5) * jitter : 0;
  }

  get surface() { return this.skin.surface; }
  dispose() { this.stride.release(); this.skin.dispose(); }
}
