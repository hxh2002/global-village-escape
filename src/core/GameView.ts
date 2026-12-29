import { Survey } from '../cinema/Survey';
import { PebbleGuide } from '../art/PebbleGuide';
import { stonePosition } from './Stones';
/**
 * GameView.ts — 渲染层（只读 MatchState，不改变对局）
 *
 *  - 固定倾斜正交相机（设定集 §10.1：约 55° 俯角），竖屏/横屏自动调整视野
 *  - 月光和路灯按需投影+ 半球光 + 下照灯池（按与镜头焦点的距离/优先级分配）
 *  - Poly Haven CC0 夜景 HDRI 作环境反射（积水、湿石板、金属）
 *  - 按实际相机射线剖开遮挡人物的建筑，保留可读的墙脚和投影
 *  - 事件 → 特效 / 音效 / 镜头震动
 */
import * as THREE from 'three';
import {advanceCut,obstructs,type Subject} from '../world/Cutaway';
import {observer,viewRange} from './Sight';
import { RGBELoader } from 'three/examples/jsm/loaders/RGBELoader.js';
import { visibleThreat } from './Pursuit';
import { FrameMeter } from './FrameMeter';
import { elevation, rooms, stairs, inside } from '../world/Levels';
import { PLATFORM, RAIL_Z, hasLineOfSight } from '../world/MapData';
import type { MatchState, GameEvent, Unit, Input } from './GameLogic';
import { buildWorld, type World, type Emitter } from '../world/WorldBuilder';
import { CharacterRig } from '../art/Characters';
import { PostFX } from '../art/PostFX';
import { Steam } from '../art/Steam';
import { Waymarks } from '../art/Waymarks';
import { Receipt } from '../art/Receipt';
import { Afterglow } from '../art/Afterglow';
import { WindowLight, blobTexture } from '../art/FX';
import { Clues } from '../world/Clues';
import { Rain, Lightning } from '../art/Weather';
import { ParticleSystem } from '../art/Particles';
import { Vision } from '../art/Vision';
import { SharedUniforms, disposeMats } from '../art/Mat';
import { disposeTextures } from '../art/Textures';
import type { AudioEngine } from '../audio/AudioEngine';
import type { Settings } from './Settings';

const ELEV = 55 * Math.PI / 180;
export const CAM_YAW = -0.38;                 // 略微偏转，露出建筑侧面
const CAM_DIST = 50;
const POOL = 7;
const SIGHT = new THREE.Vector3(Math.sin(CAM_YAW) * Math.cos(ELEV), Math.sin(ELEV), Math.cos(CAM_YAW) * Math.cos(ELEV));
const TOUR = [[-4, 2], [-12, -10], [6, -14], [12, 6], [-14, 8], [2, 20]];

interface UnitView {
  rig: CharacterRig;
  ring: THREE.Mesh | null;
  alert: THREE.Sprite;        // 透墙提示（队友倒地 / 被点名）
  shadow: THREE.Mesh;
  fade: number;
  /** 当前脚底高度：站上站台 / 门廊 / 装卸台时抬高（平滑过渡） */
  y: number;
}

export class GameView {
  private readonly meter?: FrameMeter;
  readonly renderer: THREE.WebGLRenderer;
  readonly scene = new THREE.Scene();
  private readonly trajectory=new PebbleGuide();
  private stones = new THREE.InstancedMesh(new THREE.DodecahedronGeometry(.19),
    new THREE.MeshStandardMaterial({color:0xabb8c3,roughness:.7,flatShading:true}),256);
  readonly camera: THREE.OrthographicCamera;
  private post: PostFX;
  private world: World;
  private clues: Clues;
  private rain: Rain;
  private lightning = new Lightning();
  private particles: ParticleSystem;
  private readonly target = new THREE.Vector3();
  private readonly key = new THREE.SpotLight(0xffbc72, 0, 10, 1.12, .46, 2);
  private keySource: Emitter | null = null;
  private lightChanged = true;
  private shadowTick = 0;
  private lastCasters = -1;
  private environment?: THREE.WebGLRenderTarget;
  private reflectionState: 'idle' | 'loading' | 'ready' | 'failed' = 'idle';
  private moon: THREE.DirectionalLight;
  private hemi: THREE.HemisphereLight;
  private pool: THREE.SpotLight[] = [];
  /** 月光阴影相机的两条世界轴（方向恒定），用于把阴影目标对齐到纹素网格 */
  private readonly lightX = new THREE.Vector3();
  private readonly lightY = new THREE.Vector3();
  /** 下照灯池的槽位状态：当前灯 / 目标灯 / 淡入淡出系数（换灯时先淡出再淡入，避免光照跳变） */
  private readonly slotEm: (Emitter | null)[] = new Array(POOL).fill(null);
  private readonly slotTarget: (Emitter | null)[] = new Array(POOL).fill(null);
  private readonly slotK = new Float32Array(POOL);
  private readonly slotWant: Emitter[] = [];
  private readonly scored: { e: Emitter; s: number }[] = [];
  private readonly scorePool: { e: Emitter; s: number }[] = [];
  private units = new Map<string, UnitView>();
  private focus = new THREE.Vector3(0, 0, 10);
  private focusVel = new THREE.Vector3();
  private shake = 0;
  private time = 0;
  private viewH = 22;
  private mode: 'attract' | 'play' = 'attract';
  private attractT = 0;
  private settings: Settings | null = null;
  private audio: AudioEngine | null = null;
  private flashCd = 0;
  private lockerAnim = new Map<string, number>();
  private emitterLevel = new Map<Emitter, number>();
  private readonly watch: Subject[] = [];
  private readonly sight=new THREE.Vector3();
  private resetCut=true;
  private readonly vision = new Vision();   // 有限视野遮罩
  private readonly plume = new Steam(true);
  private readonly marks:Waymarks;
  private readonly receipt = new Receipt();
  private afterglow: Afterglow;
  private winLight: WindowLight;           // 窗光地面光斑
  private lantern: THREE.PointLight;       // 提灯（常驻场景，强度 0 时不发光）
  private lanternK = 0;
  private disposed = false;
  private readonly reduced=matchMedia('(prefers-reduced-motion: reduce)');

  constructor(canvas: HTMLCanvasElement) {
    this.renderer = new THREE.WebGLRenderer({ canvas, antialias: false, powerPreference: 'high-performance', stencil: false });
    if (new URLSearchParams(location.search).get('perf') === '1') this.meter = new FrameMeter(this.renderer);
    // 按设备像素比渲染（上限 2）：高分屏上不再被浏览器拉伸成一片糊
    this.renderer.setPixelRatio(Math.min(window.devicePixelRatio || 1, 2));
    this.renderer.shadowMap.enabled = true;
    this.renderer.shadowMap.type = THREE.PCFSoftShadowMap;
    this.renderer.toneMapping = THREE.NoToneMapping;   // 色调映射在 PostFX 里做
    this.renderer.setClearColor(0x070e0c, 1);

    this.camera = new THREE.OrthographicCamera(-10, 10, 10, -10, 1, 140);
    this.scene.background = new THREE.Color(0x070e0c);


    // ── 光照 ──
    this.hemi = new THREE.HemisphereLight(0x467be7, 0xb56a58, 0.58);
    this.scene.add(this.hemi);
    this.moon = new THREE.DirectionalLight(0x6ac7ff, 1.83);
    this.moon.castShadow = true;
    this.moon.shadow.autoUpdate = this.key.shadow.autoUpdate = false;
    this.key.shadow.camera.near = .18;
    this.key.shadow.bias = -.00065;
    this.key.shadow.normalBias = .024;
    this.key.position.set(0,4,0);
    this.scene.add(this.key, this.key.target);
    this.moon.shadow.mapSize.set(2048, 2048);
    const sc = this.moon.shadow.camera;
    sc.left = -26; sc.right = 26; sc.top = 26; sc.bottom = -26; sc.near = 1; sc.far = 90;
    this.moon.shadow.bias = -0.0006; this.moon.shadow.normalBias = 0.03;
    this.scene.add(this.moon, this.moon.target);
    // 阴影相机的朝向由 lookAt(目标) 决定，而月光方向恒定为 目标 + (-16, 30, -10)，
    // 所以它的两条世界轴只需算一次，之后就能把阴影目标对齐到纹素网格
    const lz = new THREE.Vector3(-16, 30, -10).normalize();
    this.lightX.crossVectors(new THREE.Vector3(0, 1, 0), lz).normalize();
    this.lightY.crossVectors(lz, this.lightX);
    for (let i = 0; i < POOL; i++) {
      const l = new THREE.SpotLight(0xf0a840,0,10,1.12,.46,2);
      l.position.set(0, -50, 0);
      this.pool.push(l); this.scene.add(l,l.target);
    }
    // 提灯：常驻场景（不用时强度为 0），避免运行中增减光源让全部材质重编译
    this.lantern = new THREE.PointLight(0xffc27a, 0, 7.5, 1.7);
    this.lantern.position.set(0, -50, 0);
    this.scene.add(this.lantern);

    // ── 世界 ──
    const facades = Number(new URLSearchParams(location.search).get('facades'));
    this.world = buildWorld(facades===1 || facades===2 ? facades : 0);
    this.scene.add(this.world.root);
    this.stones.material.userData.own=true;
    this.stones.frustumCulled=false;
    this.scene.add(this.stones,this.trajectory);
    this.post = new PostFX(this.renderer);
    const floor = this.groundY.bind(this);
    this.marks=new Waymarks(floor);this.scene.add(this.marks);
    this.clues=new Clues(floor);
    this.scene.add(this.clues);
    this.rain = new Rain(floor, this.post.lamps, this.world.covers, this.post.cones);
    this.post.setShelter(this.rain.shelter);
    this.afterglow = new Afterglow(this.world);
    this.plume.position.set(-5.1,1.25,RAIL_Z-1.9);
    this.plume.rotation.x=-.4;
    this.plume.scale.setScalar(.86);
    this.scene.add(this.afterglow,this.plume,this.receipt);
    this.winLight = new WindowLight(this.world.windows.map(w => w.mesh));
    this.particles = new ParticleSystem(this.world.vfx, floor);
    this.scene.add(this.rain.mesh, this.winLight.mesh, this.particles.mesh);
    this.resize();
  }

  private loadReflections() {
    // ── CC0 HDRI（Poly Haven · Moonless Golf · Greg Zaal）──
    this.reflectionState = 'loading';
    // Defer both RGBE decoding and the off-screen PMREM draws until the first
    // village frame has been submitted. A slow/missing HDR must not block play.
    new RGBELoader().load(`${import.meta.env.BASE_URL}assets/hdri/moonless_golf_1k.hdr`, (hdr) => {
      if (this.disposed || this.settings?.quality !== 'high') {
        hdr.dispose();
        this.reflectionState = 'idle';
        return;
      }
      const pmrem = new THREE.PMREMGenerator(this.renderer);
      try {
        hdr.mapping = THREE.EquirectangularReflectionMapping;
        this.environment = pmrem.fromEquirectangular(hdr);
        this.scene.environment = this.environment.texture;
        this.scene.environmentIntensity = .28;
        this.reflectionState = 'ready';
      } catch (error) {
        this.reflectionState = 'failed';
        console.warn('环境反射预过滤失败，保留屏幕空间反射', error);
      } finally {
        hdr.dispose();
        pmrem.dispose();
      }
    }, undefined, () => { this.reflectionState = 'failed'; });
  }

  // ── 外部接口 ──────────────────────────────────────────────────────
  async precompile(st: MatchState) {
    this.syncUnits(0, st);
    this.updateCamera(0, st);
    await this.renderer.compileAsync(this.scene, this.camera);
  }

  readonly survey=new Survey();
  setMode(m: 'attract' | 'play') { this.survey.choose();this.resetCut=true; this.mode = m; this.attractT = 0; if (m === 'play') this.vision.reset(); }

  /** 新对局：清掉旧角色（本地身份可能变了），镜头直接跳到新焦点 */
  newMatch(st: MatchState) {
    this.resetCut=true;
    for (const v of this.units.values()) {
      this.scene.remove(v.rig.root, v.alert); if (v.ring) this.scene.remove(v.ring);
      v.shadow.geometry.dispose(); (v.shadow.material as THREE.Material).dispose(); v.rig.dispose(); v.ring?.geometry.dispose(); (v.ring?.material as THREE.Material | undefined)?.dispose(); v.alert.material.dispose();
    }
    this.units.clear();
    this.particles.clear();
    this.receipt.visible=false;
    this.lockerAnim.clear();
    this.lightChanged = true;
    this.slotEm.fill(null); this.slotK.fill(0);
    this.focusVel.set(0,0,0);
    if (this.mode === 'attract') this.focus.set(TOUR[0][0],0,TOUR[0][1]);
    const me = st.units.find(u => u.isLocal);
    if (me && this.mode === 'play') { this.focus.set(me.x, elevation(me.x,me.z), me.z); this.focusVel.set(0, 0, 0); }
    this.post.state.flash = this.post.state.staticI = this.post.state.desat = 0;
    this.shake = this.lanternK = 0;
  }
  setAudio(a: AudioEngine | null) { this.audio = a; }

  applySettings(s: Settings) {
    this.settings = s;
    this.post.configure(s);
    this.particles.configure(s.quality, s.particles, s.flashes);
    this.applyDetail(s);
    this.rain.mesh.visible=s.particles;
    if (!s.flashes) this.post.state.flash = 0;
    if (!s.shake) this.shake = 0;
    SharedUniforms.uCloud.value = s.lights ? 1 : 0;
    SharedUniforms.uRain.value = s.particles ? 1 : 0;
    SharedUniforms.uWet.value = s.quality === 'low' ? .4 : 1;
    this.moon.castShadow = s.quality !== 'low';
    this.key.castShadow = s.quality !== 'low' && s.lights;
    this.scene.environment = s.quality === 'high' ? this.environment?.texture ?? null : null;
    this.lightChanged = true;
    const ms = s.quality === 'high' ? 2048 : 1024;
    if (this.moon.shadow.mapSize.x !== ms) { this.moon.shadow.mapSize.set(ms, ms); this.moon.shadow.map?.dispose(); this.moon.shadow.map = null; }
  }

  private applyDetail(s: Settings) {
    const quality = this.post.strained ? 'low' : s.quality;
    this.rain.configure(quality);
    this.afterglow.setDetail(quality === 'low');
    SharedUniforms.uOil.value = !s.palette ? 0 : quality === 'high' ? 3 : quality === 'medium' ? 2 : 1;
  }

  resize() {
    const c = this.renderer.domElement;
    const w = c.clientWidth || window.innerWidth, h = c.clientHeight || window.innerHeight;
    this.renderer.setSize(w, h, false);
    const aspect = w / Math.max(1, h);
    // 常用竖屏横向 11.5 单位，横屏纵向 13.5 单位
    this.viewH = aspect < 1 ? Math.min(30, 11.5 / aspect) : 13.5;
    if (this.mode === 'attract') this.viewH *= 1.25;
    this.camera.left = -this.viewH * aspect / 2; this.camera.right = this.viewH * aspect / 2;
    this.camera.top = this.viewH / 2; this.camera.bottom = -this.viewH / 2;
    this.camera.updateProjectionMatrix();
    this.post.resize();
  }

  /** 屏幕方向输入 → 世界方向（相机有偏航角） */
  static orientInput(input: Input) {
    const { mx, mz } = input;
    const c = Math.cos(CAM_YAW), s = Math.sin(CAM_YAW);
    input.mx=c * mx + s * mz; input.mz=-s * mx + c * mz;
  }

  // ── 每帧 ──────────────────────────────────────────────────────────
  frame(dt: number, st: MatchState, events: GameEvent[], elapsed = dt * 1000) {
    const previous=this.post.strained;
    if (dt > 0) this.post.adaptSize(elapsed);
    if(previous!==this.post.strained&&this.settings)
      this.applyDetail(this.settings);
    this.time += dt;
    this.flashCd = Math.max(0, this.flashCd - dt);
    SharedUniforms.uTime.value = this.time;
    if (this.audio) {
      const x = this.focus.x, z = this.focus.z;
      this.audio.setRoom(x > PLATFORM.x0 && x < PLATFORM.x1 && z > PLATFORM.z0 && z < PLATFORM.z1
        ? 'platform' : rooms.some(r=>inside(r,x,z)&&z<r.z1-r.balcony) || (x > -21 && x < -11 && z > 3 && z < 11) || (x > 11 && x < 20 && z > -13 && z < -11)
          ? 'interior' : x > -13 && x < -9 && z > -15 && z < -6 ? 'alley' : 'street');
    }
    for (const e of events) this.onEvent(e, st);
    this.syncUnits(dt, st);
    this.syncStones(st);
    this.receipt.update(dt,st,this.units);
    this.marks.sync(st,this.settings?.flashes&&!this.reduced.matches?this.time:0);
    this.plume.visible=!!this.settings?.particles && this.focus.z < -4;
    if(this.plume.visible)this.plume.update(this.settings?.flashes?this.time:0,!st.inquiry?.outage);
    this.syncProps(dt, st);
    this.clues.sync(st.inquiry?.finds,this.time);
    this.updateCamera(dt, st);
    this.world.updateLOD(this.focus.x, this.focus.z, Math.hypot(this.camera.right, this.camera.top / .8) + 5);
    this.updateOcclusion(dt, st);
    this.updateLights(dt, st);
    this.rain.update(dt, this.particles);
    this.particles.update(dt);
    // 环境可动道具：风向袋、钟摆、排风扇、信号臂、阀门、吊灯、排水沟…
    const anims = this.world.animators;
    if (anims) for (let i = 0; i < anims.length; i++) anims[i](this.time, dt);
    const play = this.mode === 'play';
    const bolt = this.lightning.update(dt, this.settings?.flashes ?? true);
    if (bolt.strike) this.audio?.thunder((play ? .72 : .35) * (bolt.far ? .48 : 1));
    this.hemi.intensity = .58 + bolt.near * .85 + bolt.distant * .23;
    this.moon.intensity = 1.83 + bolt.near * 1.65;
    this.post.state.distant = bolt.distant;

    // 后处理状态
    const P = this.post.state;
    const me = st.units.find(u => u.isLocal);
    // 有限视野：以"观察者"为圆心做视线遮罩（自己被转运/离场后改为跟随仍在行动的队友）
    const obs=observer(st.units);
    const visionOn = play && !!obs && (this.settings?.vision ?? true);
    if(visionOn&&obs)this.vision.update(dt,obs.x,obs.z,viewRange[obs.role]);
    const vr = this.vision.rect;
    this.post.setVision(visionOn ? this.vision.texture : null, vr.minX, vr.minZ, vr.sizeX, vr.sizeZ);
    // 动态光影：窗光地面光斑 + 提灯（云影由 SharedUniforms.uCloud 在材质里算）
    this.winLight.update(dt, this.settings?.flashes ? this.time : 0, this.settings?.lights ? SharedUniforms.uPower.value : 0);
    this.afterglow.update(!!this.settings?.lights, !!this.settings?.flashes, !!st.inquiry?.outage);
    this.updateLantern(dt, obs);
    this.post.subject.set(obs?.x??100,obs?.z??100);
    const threat = this.mode === 'play' ? st.threat : 0;
    P.staticI += ((threat > 0.25 ? (threat - 0.25) / 0.75 : 0) - P.staticI) * Math.min(1, dt * 4);
    P.flash = Math.max(0, P.flash - dt * 3.2);
    const downed = me && (me.state === 'down' || me.state === 'carried' || me.state === 'restrained');
    P.desat += ((downed ? 0.7 : 0) - P.desat) * Math.min(1, dt * 3);
    P.vignette = 0.75 + threat * 0.5 + (downed ? 0.4 : 0);
    P.saturation = 1.12 - threat * 0.16;
    this.meter?.begin();
    const tracked=play&&obs&&!obs.hidden?this.units.get(obs.id)?.rig:undefined;
    this.post.render(this.scene, this.camera, dt, tracked?.root.visible?tracked.surface:undefined);
    this.meter?.end();
    if (this.settings?.quality === 'high' && this.reflectionState === 'idle') this.loadReflections();
  }

  // ── 单位 ──────────────────────────────────────────────────────────
  private mkUnit(u: Unit): UnitView {
    const rig = new CharacterRig(u.role, u.charIndex);
    this.scene.add(rig.root);
    const blobMesh = new THREE.Mesh(new THREE.PlaneGeometry(1.3, 1.3), new THREE.MeshBasicMaterial({ map: blobTexture(), color: 0x000000, transparent: true, opacity: 0.5, depthWrite: false }));
    blobMesh.rotation.x = -Math.PI / 2; blobMesh.position.y = 0.03;
    rig.root.add(blobMesh);
    let ring: THREE.Mesh | null = null;
    if (u.isLocal) {
      const g = new THREE.RingGeometry(0.574, 0.601, 36, 1, .35, Math.PI * 2 - .7); g.rotateX(-Math.PI / 2);
      const col = u.isLocal ? 0xf0e2b8 : 0x8fb0a8;
      const m = new THREE.MeshBasicMaterial({ color: new THREE.Color(col).multiplyScalar(0.8), transparent: true, opacity: u.isLocal ? 0.85 : 0.35, depthWrite: false });
      m.toneMapped = false;
      ring = new THREE.Mesh(g, m); ring.position.y = 0.05;
      this.scene.add(ring);
    }
    const alert = new THREE.Sprite(new THREE.SpriteMaterial({ map: blobTexture(), color: 0xe1b65b, transparent: true, depthTest: false, depthWrite: false, blending: THREE.AdditiveBlending }));
    alert.material.toneMapped = false;
    alert.scale.setScalar(0.9); alert.renderOrder = 20; alert.visible = false;
    this.scene.add(alert);
    return { rig, ring, alert, shadow: blobMesh, fade: 1, y: 0 };
  }

  /** 地面高度：站台、门廊、装卸台不在碰撞数据里，角色走上去时要把脚抬到台面上，否则会陷进台子里 */
  private readonly contactHeight=(x:number,z:number)=>this.groundY(x,z);

  private groundY(x: number, z: number): number {
    let h = elevation(x,z);
    for (const s of this.world.slabs ?? []) {
      if (x > s.x0 && x < s.x1 && z > s.z0 && z < s.z1 && s.h > h) h = s.h;
    }
    return h;
  }

  private stoneMatrix=new THREE.Matrix4();
  private stoneColor=new THREE.Color();
  private syncStones(st:MatchState){
    const me=st.units.find(u=>u.isLocal);
    const mesh=this.stones;
    mesh.visible=me?.role==='civilian'&&this.mode==='play';
    if(!me||!mesh.visible){this.trajectory.visible=false;return}
    this.trajectory.sync(st.stones,st.time,this.settings?.showHints??true);
    let i=0;
    const add=(x:number,y:number,z:number,tone:number)=>{
      mesh.setMatrixAt(i,this.stoneMatrix.makeScale(1.12,.68,.9).setPosition(x,y+.1,z));
      mesh.setColorAt(i++,this.stoneColor.setHex(tone));
    };
    const {ground,nearby,flight}=st.stones;
    for(const p of ground){
      if((p.x-me.x)**2+(p.z-me.z)**2>225)continue;
      add(p.x,this.groundY(p.x,p.z),p.z,p===nearby?0x57ffbd:0xffffff);
    }
    if(flight){
      const p=stonePosition(flight,st.time);
      add(p.x,p.y,p.z,0xffec9f);
    }
    mesh.count=i;
    mesh.instanceMatrix.needsUpdate=true;
    if(mesh.instanceColor)mesh.instanceColor.needsUpdate=true;
  }

  private syncUnits(dt: number, st: MatchState) {
    const me = st.units.find(u => u.isLocal);
    const cust = st.units.find(u => u.role === 'custodian');
    for (const u of st.units) {
      let v = this.units.get(u.id);
      if (!v) { v = this.mkUnit(u); this.units.set(u.id, v); }
      const gone = u.state === 'removed' || u.state === 'escaped' || u.hidden;
      const seen = this.mode === 'attract' || u.visible;
      const target = gone || !seen ? 0 : 1;
      v.fade += (target - v.fade) * Math.min(1, dt * (target ? 10 : 5));
      // 淡入淡出用缩放实现（角色材质是共享的，不能逐个改透明度）：出现/消失不再"啪"地跳一下
      v.rig.root.visible = !!target && v.fade > 0.03;
      v.shadow.visible = u.state !== 'carried';
      v.rig.root.scale.setScalar((0.6 + 0.4 * v.fade) * (u.isLocal ? 1.23 : 1.045));
      if (v.ring) {
        v.ring.visible = v.rig.root.visible && u.state !== 'carried';
        (v.ring.material as THREE.MeshBasicMaterial).opacity = (u.isLocal ? 0.85 : 0.35) * v.fade;
      }

      // 位置
      let y = 0;
      let x = u.x, z = u.z;
      if (u.state === 'carried' && cust) {
        const r = cust.rot + Math.PI / 2;
        x = cust.x + Math.sin(r) * 0.28; z = cust.z + Math.cos(r) * 0.28;
        y = this.groundY(cust.x, cust.z) + 1.35;
      } else y = this.groundY(x, z);
      v.y += (y - v.y) * Math.min(1, dt * 14);      // 上下台面时平滑过渡，不跳变
      if (dt === 0) v.y = y;
      v.rig.root.position.set(x, v.y+4*u.vault*(1-u.vault)*1.2, z);
      if (u.role === 'custodian') {
        const pursuing = st.units.some(c => c.role === 'civilian' && c.visible && !c.hidden &&
          (c.state === 'healthy' || c.state === 'injured') && Math.hypot(c.x - x, c.z - z) < 9);
        v.rig.setFaceAlert(u.action === 'swing' || pursuing ? 1 : 0);
      }
      v.rig.setDocument(st.inquiry?.holder===u.id);
      v.rig.update(dt, u.state === 'carried' ? 0 : u.speedNow,
        u.state === 'carried' && cust ? cust.rot + Math.PI / 2 : u.rot, u.action, u.state,
        (!u.isLocal&&(this.post.strained||this.settings?.quality==='low'))?12:Math.hypot(x-this.focus.x,z-this.focus.z),
        this.settings?.flashes, this.settings?.shake, u.cornerLook, u.gait, this.contactHeight);
      if (v.ring) {
        const ramp=stairs.find(s=>inside(s,x,z));
        const slope=ramp ? ramp.sign*ramp.room.level/(ramp.z1-ramp.z0) : 0;
        v.ring.position.set(x,y+(ramp ? .14 : .082),z);
        v.ring.rotation.set(Math.atan(slope),u.rot-Math.PI/2,0);
      }

      // 透墙提示：本地平民看倒地/拘束的队友；本地监护者看被点名者
      let alert = false, col = 0xe1b65b;
      if (this.mode === 'play' && me && u !== me) {
        if (me.role === 'civilian' && u.role === 'civilian' && (u.state === 'down' || u.state === 'restrained')) { alert = true; col = u.state === 'restrained' ? 0x78b8b5 : 0xe1b65b; }
        if (me.role === 'custodian' && u.revealed > 0) { alert = true; col = 0x78b8b5; }
      }
      v.alert.visible = alert&&v.rig.root.visible;
      if (alert) {
        v.alert.position.set(u.x, y+2.6 + (this.settings?.flashes ? Math.sin(this.time * 4) * .12 : 0), u.z);
        v.alert.material.color.setHex(col).multiplyScalar(1.8);
        v.alert.scale.setScalar(0.8 + (this.settings?.flashes ? Math.sin(this.time * 6) * .12 : 0));
      }
    }
  }

  // ── 场景道具状态 ──────────────────────────────────────────────────
  private syncProps(dt: number, st: MatchState) {
    const t = this.settings?.flashes ? this.time : 0;
    for (const task of st.tasks) {
      const h = this.world.consoles.get(task.id);
      if (!h) continue;
      h.rotor.rotation.z = -task.progress*Math.PI*(task.id==='task_5'?2:10);
      const sending=task.id==='task_0' && st.units.some(u=>u.action==='send');
      h.keyArm.rotation.x = task.workers||sending ? .19 + Math.sin(this.time*17)*.17 : 0;
      h.needle.rotation.z = 1.2 - task.progress * 2.4;
      h.paper.scale.z = 0.05 + task.progress * 0.95;
      h.paper.position.z = 0.1 + task.progress * 0.22;
      const locked = task.lockedFor > 0;
      h.lockBars.visible = locked;
      const lampMat = h.lamp.material as THREE.MeshBasicMaterial;
      let col: number, inten: number;
      if(st.inquiry?.outage){col=0x403321;inten=.45}
      else if(sending){col=0xffa142;inten=2.2}
      else if (task.done) { col = 0xfff0d0; inten = 1.6; }
      else if (locked) { col = 0x78b8b5; inten = 1.8 + Math.sin(t * 8) * 0.4; }
      else if (task.workers > 0 || task.progress > 0) { col = 0xe1b65b; inten = 1.2 + Math.sin(t * 6) * 0.6; }
      else { col = 0xe1b65b; inten = 0.9; }
      if (!lampMat.userData.own) { h.lamp.material = lampMat.clone(); (h.lamp.material as THREE.MeshBasicMaterial).userData.own = true; }
      (h.lamp.material as THREE.MeshBasicMaterial).color.setHex(col).multiplyScalar(inten);
      // 琥珀灯泡提示操作，机箱下缘的电源灯把冷光投在台面。
      h.emitter.color.setHex(task.done ? 0x98dedc : locked ? 0x48b2d2 : 0x59d4cb);
      h.emitter.intensity = task.done ? .72 : locked ? 1.25 : 1.12;
    }
    for (const e of st.exits) {
      const h = this.world.gates.get(e.id);
      if (!h) continue;
      const open = e.open ? 1 : 0;
      const cur = h.leafA.rotation.y;
      const tgt = open * 1.45;
      h.leafA.rotation.y = cur + (tgt - cur) * Math.min(1, dt * 1.2);
      h.leafB.rotation.y = -h.leafA.rotation.y;
      h.lever.rotation.x = -0.9 + e.progress * 1.8;
      const r = h.lampR.material as THREE.MeshBasicMaterial, g = h.lampG.material as THREE.MeshBasicMaterial;
      if (!r.userData.own) { h.lampR.material = r.clone(); h.lampG.material = g.clone(); (h.lampR.material as THREE.Material).userData.own = true; }
      const blink = this.settings?.flashes && e.powered && !e.open ? (.78 + .22 * Math.sin(t * 3)) : 1;
      (h.lampR.material as THREE.MeshBasicMaterial).color.setHex(e.open ? 0x301010 : e.powered ? 0xe1b65b : 0xd04535).multiplyScalar(e.open ? 1 : 1.8 * blink);
      (h.lampG.material as THREE.MeshBasicMaterial).color.setHex(e.open ? 0x7ac47a : 0x1e3a24).multiplyScalar(e.open ? 2.4 : 1);
      h.emitter.color.setHex(e.open ? 0x7ac47a : e.powered ? 0xe1b65b : 0xd04535);
      h.emitter.intensity = e.open ? 2.2 : e.powered ? 1.6 * blink : 0.8;
      h.emitter.priority = e.powered ? 4 : 2;
    }
    for (const p of st.posts) {
      const h = this.world.posts.get(p.id);
      if (!h) continue;
      const occ = st.units.find(u => u.id === p.occupant);
      const k = occ ? Math.max(0, occ.restraintLeft / occ.restraintMax) : 0;
      const lamp = h.lamp.material as THREE.MeshBasicMaterial;
      if (!lamp.userData.own) {
        h.lamp.material=lamp.clone();
        h.lamp.material.userData.own=true;
      }
      (h.lamp.material as THREE.MeshBasicMaterial).color.setHex(occ ? (k<.3 ? 0xdf6945 : 0x75dcd2) : 0x274447);
      const rm = h.ring.material as THREE.MeshBasicMaterial;
      h.ring.visible = !!occ;
      rm.opacity = occ ? 0.75 : 0;
      rm.color.setHex(k < 0.3 ? 0xd06050 : 0x78b8b5).multiplyScalar(1.6);
      h.ring.scale.setScalar(0.35 + k * 0.65);
      h.emitter.on = !!occ;
      h.emitter.intensity = occ ? 1.6 + Math.sin(t * (k < 0.3 ? 10 : 3)) * 0.5 : 0;
    }
    for (const [id, l] of this.world.lockers) {
      const a = this.lockerAnim.get(id) ?? 0;
      if (a > 0) this.lockerAnim.set(id, Math.max(0, a - dt));
      const tgt = a > 0 ? -1.6 : 0;
      l.door.rotation.y += (tgt - l.door.rotation.y) * Math.min(1, dt * 10);
    }
    // 航标灯 / 钟
    const beaconOn = !this.settings?.flashes || Math.sin(t * 2.2) > .2;
    (this.world.beacon.material as THREE.MeshBasicMaterial).color.setHex(beaconOn ? 0xff3a2a : 0x301010).multiplyScalar(beaconOn ? 2.4 : 1);
    const b = this.world.emitters.find(e => e.id === 'beacon');
    if (b) b.intensity = beaconOn ? 1.6 : 0;
    const minutes=52+st.time/60;
    this.world.clockHand.rotation.z=-Math.PI*minutes/30;
    this.world.hourHand.rotation.z=-Math.PI*(9+minutes/60)/6;
  }

  // ── 镜头 ──────────────────────────────────────────────────────────
  private updateCamera(dt: number, st: MatchState) {
    if (this.mode==='attract'&&this.survey.open) {
      const canvas=this.renderer.domElement;
      const aspect=Math.max(.01,canvas.clientWidth/Math.max(1,canvas.clientHeight));
      this.viewH=this.survey.render(this.camera,this.focus,aspect,dt,this.reduced.matches||!this.settings?.shake);
    } else this.follow(dt,st);
    this.moonShadow();
  }

  private follow(dt:number,st: MatchState) {
    const canvas=this.renderer.domElement;
    const aspect=Math.max(.1,canvas.clientWidth/Math.max(1,canvas.clientHeight));
    let shotHeight=0;
    const target = this.target;
    if (this.mode === 'attract') {
      this.attractT += dt;
      // 缓慢漂移：在站台、仓库巷、村委会之间巡游
      const path = TOUR;
      const seg = Math.max(0, this.attractT) / 14;
      const fi = Math.floor(seg);
      const i = ((fi % path.length) + path.length) % path.length;
      const f = seg - fi;
      const a = path[i], b2 = path[(i + 1) % path.length];
      const s = f * f * (3 - 2 * f);
      target.set(a[0] + (b2[0] - a[0]) * s, 0, a[1] + (b2[1] - a[1]) * s);
    } else {
      const me=observer(st.units);
      const cust=st.units.find(u=>u.role==='custodian');
      let fx=me?.x??0, fz=me?.z??0;
      if (me && me.state === 'carried' && cust) { fx = cust.x; fz = cust.z; }
      // 前瞻：朝移动方向多看一点
      const steady=this.reduced.matches||!this.settings?.shake;
      const pursuing=me&&!steady?visibleThreat(me,cust):null;
      const look=me&&!steady&&me.state!=='escaped'&&me.state!=='removed'?
        Math.min(1,me.speedNow/4)*(pursuing?.74:1.2):0;
      target.set(fx+Math.sin(me?.rot??0)*look,elevation(fx,fz),fz+Math.cos(me?.rot??0)*look);
      if(pursuing){
        const pull=Math.min(.26,1.09/Math.max(1,Math.hypot(pursuing.x-fx,pursuing.z-fz)));
        target.x+=(pursuing.x-fx)*pull;
        target.z+=(pursuing.z-fz)*pull;
      }else if(!steady&&me?.isLocal&&this.settings?.showHints){
        // An arc can outgrow the opening shot before the first step. Bias
        // towards the extremal bounce, without pulling away from a pursuer.
        const arc=st.stones.preview??st.stones.flight;
        if(arc){
          let dx=0,dz=0;
          for(const p of arc.path){
            const x=p.x-fx,z=p.z-fz;
            if(x*x+z*z>dx*dx+dz*dz){dx=x;dz=z}
          }
          target.x=fx+dx*.29;target.z=fz+dz*.29;
          const w=Math.abs(dx*Math.cos(CAM_YAW)-dz*Math.sin(CAM_YAW));
          const h=Math.abs(dz*Math.cos(CAM_YAW)+dx*Math.sin(CAM_YAW))*Math.sin(ELEV);
          shotHeight=Math.min(32,Math.max(1.64*w/aspect,1.69*h)+.85);
        }
      }
    }
    // 临界阻尼跟随
    const k = this.mode === 'attract' ? 1.5 : 9;
    // Exact critically damped step. Deceleration is consistent at 20–120 Hz.
    const decay=Math.exp(-k*dt);
    const delta=target.sub(this.focus);
    this.focus.addScaledVector(delta,1-(1+k*dt)*decay).addScaledVector(this.focusVel,dt*decay);
    this.focusVel.multiplyScalar((1-k*dt)*decay).addScaledVector(delta,k*k*dt*decay);

    this.shake = Math.max(0, this.shake - dt * 2.5);
    const sh = !this.reduced.matches && (this.settings?.shake ?? true) ? this.shake * this.shake * 0.35 : 0;
    this.camera.position.copy(this.focus).addScaledVector(SIGHT, CAM_DIST);
    this.camera.position.x += (Math.random() - .5) * sh;
    this.camera.position.y += (Math.random() - .5) * sh;
    this.camera.lookAt(this.focus.x, this.focus.y+0.6, this.focus.z);
    // 横竖屏切换后视野
    const sending=st.inquiry&&this.settings?.shake&&st.units.some(u=>u.isLocal&&u.action==='send');
    // Compose the entrance closer to the librarian. The street opens up
    // on the first steps; keep the original sight radius during pursuit.
    const entry=st.inquiry&&!this.reduced.matches&&this.settings?.shake?THREE.MathUtils.smoothstep(st.time,0,3.5):1;
    const wide=THREE.MathUtils.smoothstep(st.threat,.14,.6);
    const framing=this.reduced.matches||!this.settings?.shake?1:
      THREE.MathUtils.lerp(sending?.85:THREE.MathUtils.lerp(.62,.877,entry),1.04,wide);
    const baseline=aspect<1?Math.min(30,(st.inquiry?10.7:11.5)/aspect):13.5;
    const want=Math.max(shotHeight,(this.mode==='attract'?1.25:st.inquiry?framing:1)*baseline);
    if (Math.abs(want-this.viewH)>.01) {
      if(st.time===0)this.viewH=want;
      else this.viewH+=(want-this.viewH)*(1-Math.exp(-dt*(shotHeight?6:2)));
      this.camera.left = -this.viewH * aspect / 2; this.camera.right = this.viewH * aspect / 2;
      this.camera.top = this.viewH / 2; this.camera.bottom = -this.viewH / 2;
      this.camera.updateProjectionMatrix();
    }
  }

  private moonShadow() {
    // 月光阴影跟随：目标点按阴影贴图的纹素对齐，否则镜头一动阴影边缘就会"爬行"闪烁
    const texel = 52 / this.moon.shadow.mapSize.x;
    const X = this.lightX, Y = this.lightY;
    const a = this.focus.x * X.x + this.focus.z * X.z;
    const b = this.focus.x * Y.x + this.focus.z * Y.z;
    const da = Math.round(a / texel) * texel - a;
    const db = Math.round(b / texel) * texel - b;
    const det = X.x * Y.z - X.z * Y.x;
    const sx = this.focus.x + (Y.z * da - X.z * db) / det;
    const sz = this.focus.z + (X.x * db - Y.x * da) / det;
    this.moon.position.set(sx - 16, 30, sz - 10);
    this.moon.target.position.set(sx, 0, sz);
  }

  // ── 下照灯池 ──────────────────────────────────────────────────────
  private updateLights(dt: number, st: MatchState) {
    const fx = this.focus.x, fz = this.focus.z;
    const t = this.time;
    // 打分缓冲复用：逐帧不产生临时对象
    const scored = this.scored;
    scored.length = 0;
    SharedUniforms.uPower.value=st.inquiry?.outage ? .24 : 1;
    this.emitterLevel.clear();
    for (const e of this.world.emitters) {
      let lvl = e.on && this.settings?.lights !== false ? (st.inquiry?.outage ? .18 : 1) : 0;
      if(e.id==='beacon'&&!this.world.beacon.visible)lvl=0;
      if (this.settings?.flashes && e.flicker > 0) {
        // 接触不良的灯：抖动量做平滑过渡，避免亮度在两帧之间硬跳
        const n = Math.sin(t * 23.1 + e.x) * Math.sin(t * 7.7 + e.z * 3.1);
        const hit = Math.min(1, Math.max(0, (n - 0.5) / 0.12));
        lvl *= 1 - e.flicker * (hit * 0.9 + (1 - hit) * Math.abs(n) * 0.25);
      }
      this.emitterLevel.set(e, lvl);
      if (lvl * e.intensity <= 0.01) continue;
      const d = Math.hypot(e.x - fx, e.z - fz);
      if (d > 26) continue;
      const it = this.scorePool[scored.length] ?? (this.scorePool[scored.length] = { e, s: 0 });
      it.e = e; it.s = e.priority * 2 + e.intensity - d;
      scored.push(it);
    }
    scored.sort((a, b) => b.s - a.s);

    // 槽位稳定化：已经在池里的灯尽量留在原槽（不因排序抖动而跳位）；
    // 需要换灯时先淡出旧灯再淡入新灯，避免整片光照突然跳变
    const want = this.slotWant;
    want.length = 0;
    for (let i = 0; i < Math.min(POOL, scored.length); i++) want.push(scored[i].e);
    for (let i = 0; i < POOL; i++) {
      const cur = this.slotEm[i];
      this.slotTarget[i] = cur !== null && want.indexOf(cur) >= 0 ? cur : null;
    }
    for (let w = 0; w < want.length; w++) {
      const e = want[w];
      if (this.slotTarget.indexOf(e) >= 0) continue;      // 已有槽位
      let best = -1, bestK = 2;
      for (let i = 0; i < POOL; i++) {
        if (this.slotTarget[i] !== null) continue;
        if (this.slotEm[i] === null) { best = i; break; }
        if (this.slotK[i] < bestK) { bestK = this.slotK[i]; best = i; }
      }
      if (best >= 0) this.slotTarget[best] = e;
    }
    for (let i = 0; i < POOL; i++) {
      const l = this.pool[i];
      if (this.lightChanged) {
        this.slotEm[i] = this.slotTarget[i];
        this.slotK[i] = this.slotEm[i] ? 1 : 0;
      }
      if (this.slotEm[i] !== this.slotTarget[i]) {
        this.slotK[i] = Math.max(0, this.slotK[i] - dt * 6);      // 淡出
        if (this.slotK[i] <= 0.001) this.slotEm[i] = this.slotTarget[i];
      } else if (this.slotEm[i] !== null) {
        this.slotK[i] = Math.min(1, this.slotK[i] + dt * 4.5);    // 淡入
      }
      const e = this.slotEm[i];
      if (!e || this.slotK[i] <= 0.001) { l.intensity = 0; continue; }
      const lvl = this.emitterLevel.get(e) ?? 1;
      // A fixture has one aperture for direct light, shadows, mist and rain.
      // Signalling lamps wash a wider area than a spun-metal street shade.
      const street=e.id.startsWith('lamp_');
      const covered=street||e.id.includes('lamp')||e.id.endsWith('_porch');
      l.position.set(e.x,e.y,e.z);
      l.target.position.set(e.x,e.y-1,e.z);
      l.angle=street?this.key.angle:covered?1.07:1.32;
      l.penumbra=street?this.key.penumbra:covered?.41:.52;
      l.color.copy(e.color);
      l.distance = e.distance * 1.15;
      const power = street ? 15 : e.y > 2.6 ? 10 : 4.5;
      l.intensity = e.intensity * lvl * power * this.slotK[i];
    }
    // Keep a single downlight for the closest street fixture. Redistribute
    // its flux between ambient spill and shadowed direct light.
    let closest:Emitter|null=null, best=Infinity;
    for (const e of this.slotEm) {
      if (!e?.id.startsWith('lamp_')) continue;
      const d = Math.hypot(e.x-fx,e.z-fz) - (e === this.keySource ? 1.5 : 0);
      if (d < best) { best=d; closest=e; }
    }
    for (let i=0; i<this.post.lamps.length; i++) {
      const em=scored[i]?.e;
      const lamp=this.post.lamps[i];
      lamp.w=0;
      if (!em) continue;
      const slot=this.slotEm.indexOf(em);
      if (slot<0) continue;
      const l=this.pool[slot];
      lamp.set(l.position.x,l.position.y,l.position.z,Math.min(1.5,l.intensity/10));
      this.post.colors[i].copy(l.color);
      this.post.cones[i].set(Math.cos(l.angle),Math.cos(l.angle*(1-l.penumbra)));
    }
    const key=this.key;
    key.intensity=0;
    if (closest && key.castShadow) {
      const bulb=this.pool[this.slotEm.indexOf(closest)];
      key.position.copy(bulb.position);
      key.target.position.copy(bulb.target.position);
      key.color.copy(bulb.color);
      key.intensity=bulb.intensity*.73;
      bulb.intensity*=.27;
    }
    // Quantize caster movement to 8 cm. Small motions only refresh a nearby
    // shadow at the configured cadence. Never move a cached shadow's matrix.
    let casters=0;
    for(const u of st.units) if(this.units.get(u.id)?.rig.root.visible)
      casters=(casters*31+Math.round(u.x*12)*977+Math.round(u.z*12)+Math.round(u.rot*5))|0;
    for(const g of this.world.gates.values()) casters=casters*7+Math.round(g.leafA.rotation.y*10);
    this.shadowTick-=dt;
    const moved=casters!==this.lastCasters && this.shadowTick<=0;
    const dirty=this.lightChanged || moved || !this.moon.shadow.map;
    this.moon.shadow.needsUpdate=dirty;
    key.shadow.needsUpdate=dirty || this.keySource!==closest || !key.shadow.map;
    if (dirty) {
      this.lastCasters=casters;
      this.shadowTick=this.post.strained?.19:this.settings?.quality==='high'?.06:.12;
    }
    this.lightChanged=false;
    this.keySource=closest;
  }

  // ── 提灯 ──────────────────────────────────────────────────────────
  /** 本地角色手里的灯：不占光源池，跟随"观察者"（自己离场后改为跟随队友）。被转运时熄灭。 */
  private updateLantern(dt: number, obs: Unit | undefined) {
    const on = this.mode === 'play' && !!obs && (this.settings?.lights ?? true) && obs.state !== 'carried';
    this.lanternK += ((on ? 1 : 0) - this.lanternK) * Math.min(1, dt * 5);
    const k = this.lanternK;
    if (!obs || k < 0.01) { this.lantern.intensity = 0; return; }
    const civ = obs.role === 'civilian';
    const v = this.units.get(obs.id);
    const t = this.time;
    const s = Math.sin(obs.rot), c = Math.cos(obs.rot);
    // 右手提灯：偏向身体右侧，随步伐轻晃
    const sway = Math.sin(t * 5.2) * 0.03;
    const x = obs.x + c * 0.3 + s * (0.15 + sway), z = obs.z - s * 0.3 + c * (0.15 + sway);
    const y = (v ? v.y : 0) + 1.0;
    const hex = civ ? 0xff9d50 : 0x82cdc9;
    // 火苗轻微起伏（平滑的正弦叠加，不做逐帧随机，避免闪烁）
    const fl = this.settings?.flashes ? 1 + .026 * Math.sin(t * 5.1) : 1;
    this.lantern.position.set(x, y, z);
    this.lantern.color.setHex(hex);
    this.lantern.distance = 3.8;
    this.lantern.intensity = (civ ? 3.3 : 1.65) * k * fl;
  }

  // ── 按实际渲染位置剖开前景 ──────────────────────────────────────
  private readonly opened=new Set<object>();
  private updateOcclusion(dt:number,st:MatchState){
    const tracked=observer(st.units);
    const watch=this.watch;
    let count=0;
    if(this.mode==='play'&&tracked)for(const u of st.units){
      const v=this.units.get(u.id);
      if(!v?.rig.root.visible)continue;
      const {position:p,scale}=v.rig.root;
      // A distant ally never opens the building they are in for the player.
      const local=tracked===u;
      const range=u.role==='custodian'||u.state==='down'?8:5.2;
      if(!local&&(Math.hypot(p.x-tracked.x,p.z-tracked.z)>range||
        !hasLineOfSight(tracked.x,tracked.z,p.x,p.z)))continue;
      const w=watch[count]??(watch[count]={x:0,y:0,z:0,height:0,radius:0});
      w.x=p.x;w.z=p.z;w.y=p.y;
      w.height=(u.state==='down'?.71:u.state==='carried'?.9:v.rig.height)*scale.y;
      w.radius=(u.state==='down'?.77:local?.43:.34)*scale.x;
      count++;
    }
    const dir=this.camera.getWorldDirection(this.sight).negate();
    this.post.occlusion.begin();
    const opened=this.opened;
    opened.clear();
    for(const o of this.world.occluders){
      let hit=false;
      for(let i=0;i<count&&!hit;i++)hit=obstructs(o,watch[i],dir,o.open>0);
      if(hit)opened.add(o.group??o);
    }
    for(const o of this.world.occluders){
      advanceCut(o,opened.has(o.group??o),dt,this.resetCut);
      if(o.open>0)this.post.occlusion.block(o.mesh);
    }
    this.resetCut=false;
  }

  // ── 事件 ──────────────────────────────────────────────────────────
  private pan(x: number, z: number) {
    return (Math.cos(CAM_YAW) * (x - this.focus.x) - Math.sin(CAM_YAW) * (z - this.focus.z)) / 10;
  }

  private vol(x: number, z: number, range = 22): number {
    const d = Math.hypot(x - this.focus.x, z - this.focus.z);
    return Math.max(0, 1 - d / range);
  }

  private wave(x: number, z: number, radius: number) {
    this.particles.emit('scan',x,this.groundY(x,z)+.065,z,1,radius);
  }

  private onEvent(e: GameEvent, st: MatchState) {
    const A = this.audio;
    const me = st.units.find(u => u.isLocal);
    const play = this.mode === 'play';
    if (e.type === 'scan' || e.type === 'lock') {
      const cust = st.units.find(u => u.role === 'custodian');
      if (cust && (cust.visible || !play)) this.units.get(cust.id)?.rig.signal(e.type);
    }
    switch (e.type) {
      case 'actionStart': if(play)A?.uiClick();break;
      case 'chime': if(play)A?.chapter(e.cue);break;
      case 'passPaper': {
        const a=st.units.find(u=>u.id===e.from)!,b=st.units.find(u=>u.id===e.to)!;
        const angle=Math.atan2(b.x-a.x,b.z-a.z);
        if(!this.reduced.matches)this.receipt.begin(a.id,b.id);
        this.units.get(a.id)?.rig.exchange(angle);
        this.units.get(b.id)?.rig.exchange(angle+Math.PI);
        if(play)A?.chapter('note');
        break;
      }
      case 'clank': {
        if(!play) break;
        const volume=this.vol(e.x,e.z,e.strength??(e.source==='decoy'?34:e.source==='wall'?17:5));
        if(volume>0){
          A?.footstep(e.source==='stone'?'gravel':'metal',true,volume,this.pan(e.x,e.z));
          if(e.source!=='locker')this.particles.emit('spark',e.x,(e.height??this.groundY(e.x,e.z))+(e.source==='wall'?1:.2),e.z,6);
        }
        break;
      }
      case 'step': {
        const v = this.vol(e.x, e.z, e.heavy ? 26 : 14);
        if (v > 0.02) { A?.footstep(e.surface, e.heavy, v * (play ? 1 : 0.5), this.pan(e.x, e.z)); if (v > .3 && !rooms.some(r=>inside(r,e.x,e.z)&&e.z<r.z1-r.balcony) && this.units.get(e.id)?.rig.root.visible)
          this.particles.emit('splash',e.x,this.groundY(e.x,e.z)+.038,e.z,1,e.heavy?.84:.61); }
        break;
      }
      case 'taskTick': if (play && me && Math.hypot(me.x - (st.tasks.find(t => t.id === e.id)?.x ?? 99), me.z - (st.tasks.find(t => t.id === e.id)?.z ?? 99)) < 3) A?.taskTick(); break;
      case 'taskDone': {
        if(st.inquiry&&e.taskId==='task_1'&&st.inquiry.holder)
          this.units.get(st.inquiry.holder)?.rig.readSlip();
        if (play) A?.taskDone(this.pan(e.x, e.z));
        const y = this.groundY(e.x,e.z);
        this.particles.burst('receipt',e.x,y,e.z);
        break;
      }
      case 'exitsPowered':
        if (play) A?.exitsOpen();
        for (const x of st.exits) if(x.powered) this.particles.emit('arc', x.x, 1.25, x.z);
        break;
      case 'gateOpen': {
        const x = st.exits.find(g => g.id === e.exitId);
        if (x) {
          this.particles.burst('gate',x.x,this.groundY(x.x,x.z),x.z);
          A?.zap(this.vol(x.x,x.z),this.pan(x.x,x.z));
        }
        break;
      }
      case 'swing': { const u = st.units.find(u => u.id === e.id); if (u && this.vol(u.x, u.z) > 0.1 && play) A?.swing(this.pan(u.x, u.z)); break; }
      case 'hit': {
        this.particles.emit('spark',e.x,1.05,e.z,9);
        const v = this.units.get(e.id); v?.rig.flashHurt();
        if (play) {
          A?.hit();
          const close = this.vol(e.x, e.z, 14);
          this.shake = Math.min(1, this.shake + 0.4 + close * 0.5);
          if (e.id === me?.id && this.flashCd <= 0) { this.post.state.flash = 1; this.flashCd = 0.6; }
        }
        break;
      }
      case 'down': if (play) A?.down(); break;
      case 'restrained': {
        const p = st.posts.find(p => p.id === e.postId);
        if (p) this.particles.emit('steam',p.x,.6,p.z,2);
        break;
      }
      case 'removed': if (play) A?.down(); break;
      case 'rescued': case 'healed': case 'freed': {
        const u = st.units.find(u => u.id === e.id);
        if (u && u.visible) this.particles.emit('splash',u.x,this.groundY(u.x,u.z)+.035,u.z,1,1.4);
        break;
      }
      case 'escaped': if (play) A?.escape(); break;
      case 'scan':
        this.wave(e.x,e.z,e.r);
        if (play) A?.scan(this.pan(e.x,e.z));
        break;
      case 'lock': {
        const t = st.tasks.find(t => t.id === e.taskId);
        if (t) {
          this.particles.emit('arc',t.x,this.groundY(t.x,t.z)+1.9,t.z);
          if (play) A?.zap(.5,this.pan(t.x,t.z));
        }
        break;
      }
      case 'hideIn': case 'lockerOpen': this.lockerAnim.set(e.lockerId, 0.5); break;
      case 'skillResult': if (play) { if (e.ok) A?.uiClick(); else { this.shake = Math.min(1, this.shake + 0.3); A?.hit(); } } break;
      default: break;
    }
  }

  dispose() {
    this.disposed = true;
    for (const v of this.units.values()) {
      v.shadow.geometry.dispose(); (v.shadow.material as THREE.Material).dispose(); v.rig.dispose();
      v.ring?.geometry.dispose(); (v.ring?.material as THREE.Material | undefined)?.dispose();
      v.alert.material.dispose();
    }
    this.rain.dispose();
    this.winLight.dispose();
    this.world.dispose();
    this.key.shadow.dispose(); this.moon.shadow.dispose();
    this.particles.dispose();
    this.vision.dispose();
    this.post.dispose();
    this.scene.traverse(o => {
      const m = o as THREE.Mesh;
      if (!m.isMesh) return;
      m.geometry?.dispose();
      if (m instanceof THREE.InstancedMesh) m.dispose();
      if (!Array.isArray(m.material) && m.material.userData.own) m.material.dispose();
    });
    this.environment?.dispose();
    disposeMats(); disposeTextures();
    this.meter?.dispose();
    this.renderer.dispose();
  }
}
