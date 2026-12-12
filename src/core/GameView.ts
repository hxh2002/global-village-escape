/**
 * GameView.ts — 渲染层（只读 MatchState，不改变对局）
 *
 *  - 固定倾斜正交相机（设定集 §10.1：约 55° 俯角），竖屏/横屏自动调整视野
 *  - 月光（唯一投影光源）+ 半球光 + 点光源池（按与镜头焦点的距离/优先级分配）
 *  - Poly Haven CC0 夜景 HDRI 作环境反射（积水、湿石板、金属）
 *  - 挡住本地角色的建筑自动半透明
 *  - 事件 → 特效 / 音效 / 镜头震动
 */
import * as THREE from 'three';
import { RGBELoader } from 'three/examples/jsm/loaders/RGBELoader.js';
import { FrameMeter } from './FrameMeter';
import { PLATFORM } from '../world/MapData';
import type { MatchState, GameEvent, Unit } from './GameLogic';
import { buildWorld, type World, type Emitter } from '../world/WorldBuilder';
import { CharacterRig } from '../art/Characters';
import { PostFX } from '../art/PostFX';
import { Rain, Ripples, Halos, Effects, WindowLight, blobTexture } from '../art/FX';
import { GroundFog, Lightning, Steam, Arcs, Motes, WeatherUniforms } from '../art/Weather';
import { ParticleSystem } from '../art/Particles';
import { Vision } from '../art/Vision';
import { SharedUniforms, disposeMats } from '../art/Mat';
import { disposeTextures } from '../art/Textures';
import type { AudioEngine } from '../audio/AudioEngine';
import { getSettings, type Settings } from './Settings';

const ELEV = 55 * Math.PI / 180;
export const CAM_YAW = -0.38;                 // 略微偏转，露出建筑侧面
const CAM_DIST = 50;
const POOL = 10;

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
  readonly camera: THREE.OrthographicCamera;
  private post: PostFX;
  private world: World;
  private rain: Rain;
  private ripples: Ripples;
  private halos: Halos;
  private fx = new Effects();
  private fog: GroundFog;
  private lightning = new Lightning();
  private steam: Steam;
  private arcs: Arcs;
  private motes: Motes;
  private particles!: ParticleSystem;
  private moon: THREE.DirectionalLight;
  private hemi: THREE.HemisphereLight;
  private pool: THREE.PointLight[] = [];
  /** 月光阴影相机的两条世界轴（方向恒定），用于把阴影目标对齐到纹素网格 */
  private readonly lightX = new THREE.Vector3();
  private readonly lightY = new THREE.Vector3();
  /** 点光源池的槽位状态：当前灯 / 目标灯 / 淡入淡出系数（换灯时先淡出再淡入，避免光照跳变） */
  private readonly slotEm: (Emitter | null)[] = new Array(POOL).fill(null);
  private readonly slotTarget: (Emitter | null)[] = new Array(POOL).fill(null);
  private readonly slotK = new Float32Array(POOL);
  private readonly slotWant: Emitter[] = [];
  private readonly scored: { e: Emitter; s: number }[] = [];
  private readonly scorePool: { e: Emitter; s: number }[] = [];
  private winT = 4;
  private winLast = -1;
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
  private occA = new THREE.Vector3();
  private readonly vision = new Vision();   // 有限视野遮罩
  private winLight: WindowLight;           // 窗光地面光斑
  private lantern: THREE.PointLight;       // 提灯（常驻场景，强度 0 时不发光）
  private lanternHalo: THREE.Sprite;
  private lanternK = 0;
  private disposed = false;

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
    this.scene.fog = new THREE.Fog(0x0d1a18, CAM_DIST - 6, CAM_DIST + 38);

    // ── 光照 ──
    this.hemi = new THREE.HemisphereLight(0x2a5550, 0x14100a, 0.14);
    this.scene.add(this.hemi);
    this.moon = new THREE.DirectionalLight(0xa0c8c0, 0.75);
    this.moon.castShadow = true;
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
      const l = new THREE.PointLight(0xf0a840, 0, 10, 2.0);  // warm amber — lazygunner focal light
      l.position.set(0, -50, 0);
      this.pool.push(l); this.scene.add(l);
    }
    // 提灯：常驻场景（不用时强度为 0），避免运行中增减光源让全部材质重编译
    this.lantern = new THREE.PointLight(0xffc27a, 0, 7.5, 1.7);
    this.lantern.position.set(0, -50, 0);
    this.lanternHalo = new THREE.Sprite(new THREE.SpriteMaterial({ map: blobTexture(), color: 0xffc27a, transparent: true, depthWrite: false, blending: THREE.AdditiveBlending, opacity: 0 }));
    this.lanternHalo.material.toneMapped = false;
    this.lanternHalo.scale.setScalar(0.55);
    this.lanternHalo.renderOrder = 6;
    this.lanternHalo.visible = false;
    this.scene.add(this.lantern, this.lanternHalo);

    // ── 世界 ──
    this.world = buildWorld();
    this.scene.add(this.world.root);
    const lampPos = this.world.emitters.filter(e => e.id.startsWith('lamp') || e.id.startsWith('platform')).map(e => new THREE.Vector3(e.x, e.y, e.z));
    this.rain = new Rain(5000, lampPos);
    this.ripples = new Ripples(260);
    this.halos = new Halos(this.world.emitters);
    // 大气与天气：贴地雨雾、蒸汽烟柱、电弧、水汽微粒
    const vfx = this.world.vfx;
    this.fog = new GroundFog();
    this.steam = new Steam(vfx?.steam ?? []);
    this.arcs = new Arcs(vfx?.arcs ?? []);
    this.motes = new Motes(560, lampPos);
    this.scene.add(
      this.rain.mesh, this.ripples.mesh, this.halos.group, this.fx.group,
      this.fog.group, this.steam.group, this.arcs.group, this.motes.points,
    );
    // 窗光：亮着的窗在墙脚外投下的暖色光斑
    this.winLight = new WindowLight(this.world.windows.map(w => w.mesh));
    this.scene.add(this.winLight.mesh);

    // v2.1：GPU 粒子系统（雨溅、火花、扫描波、纸页、电弧等一次性事件粒子）
    this.particles = new ParticleSystem(getSettings().quality);
    this.scene.add(this.particles.mesh);

    this.post = new PostFX(this.renderer);

    // ── CC0 HDRI（Poly Haven · Moonless Golf · Greg Zaal）──
    const pmrem = new THREE.PMREMGenerator(this.renderer);
    new RGBELoader().load(`${import.meta.env.BASE_URL}assets/hdri/moonless_golf_1k.hdr`, (hdr) => {
      if (this.disposed) { hdr.dispose(); pmrem.dispose(); return; }
      hdr.mapping = THREE.EquirectangularReflectionMapping;
      this.scene.environment = pmrem.fromEquirectangular(hdr).texture;
      this.scene.environmentIntensity = 0.55;
      hdr.dispose(); pmrem.dispose();
    }, undefined, () => pmrem.dispose());

    this.resize();
  }

  // ── 外部接口 ──────────────────────────────────────────────────────
  async precompile(st: MatchState) {
    this.syncUnits(0, st);
    this.updateCamera(0, st);
    await this.renderer.compileAsync(this.scene, this.camera);
  }

  setMode(m: 'attract' | 'play') { this.mode = m; this.attractT = 0; if (m === 'play') this.vision.reset(); }

  /** 新对局：清掉旧角色（本地身份可能变了），镜头直接跳到新焦点 */
  newMatch(st: MatchState) {
    for (const v of this.units.values()) {
      this.scene.remove(v.rig.root, v.alert); if (v.ring) this.scene.remove(v.ring);
      v.shadow.geometry.dispose(); (v.shadow.material as THREE.Material).dispose(); v.rig.dispose(); v.ring?.geometry.dispose(); (v.ring?.material as THREE.Material | undefined)?.dispose(); v.alert.material.dispose();
    }
    this.units.clear();
    const me = st.units.find(u => u.isLocal);
    if (me && this.mode === 'play') { this.focus.set(me.x, 0, me.z); this.focusVel.set(0, 0, 0); }
    this.post.state.flash = 0; this.post.state.staticI = 0; this.shake = 0;
  }
  setAudio(a: AudioEngine | null) { this.audio = a; }

  applySettings(s: Settings) {
    this.settings = s;
    const P = this.post.state;
    P.dither = s.dither; P.crt = s.crt; P.grain = s.grain; P.flashes = s.flashes;
    P.pixel = s.pixel; P.outline = s.outline; P.palette = s.palette;
    P.autoExposure = s.autoExposure;
    this.post.setKawase(s.kawaseBloom);
    SharedUniforms.uCloud.value = s.lights ? 1 : 0;
    this.post.setQuality(s.quality);
    this.moon.castShadow = s.quality !== 'low';
    const ms = s.quality === 'high' ? 2048 : 1024;
    if (this.moon.shadow.mapSize.x !== ms) { this.moon.shadow.mapSize.set(ms, ms); this.moon.shadow.map?.dispose(); this.moon.shadow.map = null; }
    this.rain.mesh.geometry.setDrawRange(0, (s.quality === 'low' ? 1800 : s.quality === 'medium' ? 3400 : 5000) * 2);
    this.ripples.mesh.count = s.quality === 'low' ? 90 : 260;
    this.fog.setDensity(s.quality === 'low' ? 0.7 : 1);
  }

  resize() {
    const c = this.renderer.domElement;
    const w = c.clientWidth || window.innerWidth, h = c.clientHeight || window.innerHeight;
    this.renderer.setSize(w, h, false);
    const aspect = w / Math.max(1, h);
    // 竖屏保证横向至少 ~17 单位；横屏纵向约 20 单位
    this.viewH = aspect < 1 ? Math.min(30, 12.5 / aspect) : 15;
    if (this.mode === 'attract') this.viewH *= 1.25;
    this.camera.left = -this.viewH * aspect / 2; this.camera.right = this.viewH * aspect / 2;
    this.camera.top = this.viewH / 2; this.camera.bottom = -this.viewH / 2;
    this.camera.updateProjectionMatrix();
    this.post.resize();
    // 点精灵像素尺寸：正交相机下 1 世界单位 = 内部渲染高度像素 / 视野高度
    WeatherUniforms.uPxPerUnit.value = this.post.size.h / Math.max(1, this.viewH);
  }

  /** 屏幕方向输入 → 世界方向（相机有偏航角） */
  static screenToWorld(mx: number, mz: number): [number, number] {
    const c = Math.cos(CAM_YAW), s = Math.sin(CAM_YAW);
    return [c * mx + s * mz, -s * mx + c * mz];
  }

  // ── 每帧 ──────────────────────────────────────────────────────────
  frame(dt: number, st: MatchState, events: GameEvent[]) {
    this.time += dt;
    this.flashCd = Math.max(0, this.flashCd - dt);
    SharedUniforms.uTime.value = this.time;
    if (this.audio) {
      const x = this.focus.x, z = this.focus.z;
      this.audio.setRoom(x > PLATFORM.x0 && x < PLATFORM.x1 && z > PLATFORM.z0 && z < PLATFORM.z1
        ? 'platform' : (x > -21 && x < -11 && z > 3 && z < 11) || (x > 11 && x < 20 && z > -13 && z < -11)
          ? 'interior' : x > -13 && x < -9 && z > -15 && z < -6 ? 'alley' : 'street');
    }
    for (const e of events) this.onEvent(e, st);
    this.syncUnits(dt, st);
    this.syncProps(dt, st);
    this.updateCamera(dt, st);
    this.updateLights(dt);
    this.updateOcclusion(dt, st);
    this.rain.update(this.time, this.focus);
    this.ripples.update(this.time, this.focus);
    this.fx.update(dt);
    // 大气与天气：贴地雾、水汽、蒸汽、电弧、偶发闪电
    this.fog.update(this.time, this.focus);
    this.motes.update(this.time, this.focus);
    this.steam.update(this.time, dt);
    this.arcs.update(this.time, dt);
    this.particles.update(dt);
    this.particles.setResolution(this.post.size.w, this.post.size.h);
    // 环境可动道具：风向袋、钟摆、排风扇、信号臂、阀门、吊灯、排水沟…
    const anims = this.world.animators;
    if (anims) for (let i = 0; i < anims.length; i++) anims[i](this.time, dt);
    const play = this.mode === 'play';
    const bolt = this.lightning.update(dt);
    if (bolt.strike && this.audio) this.audio.thunder((play ? 0.7 : 0.35) * (0.6 + Math.random() * 0.4));
    this.hemi.intensity = 0.14 + bolt.flash * 1.25;
    // 点精灵像素尺寸随视野变化，保证水汽微粒在任意分辨率下大小一致
    WeatherUniforms.uPxPerUnit.value = this.post.size.h / Math.max(1, this.viewH);

    // 后处理状态
    const P = this.post.state;
    const me = st.units.find(u => u.isLocal);
    // 有限视野：以"观察者"为圆心做视线遮罩（自己被转运/离场后改为跟随仍在行动的队友）
    const obs = me && me.state !== 'removed' && me.state !== 'escaped'
      ? me : (st.units.find(u => u.role === 'civilian' && u.state !== 'removed' && u.state !== 'escaped') ?? me);
    const visionOn = play && !!obs && (this.settings?.vision ?? true);
    if (visionOn && obs) this.vision.update(dt, obs.x, obs.z, obs.role === 'civilian' ? 7 : 5, obs.role === 'civilian' ? 24 : 20);
    const vr = this.vision.rect;
    this.post.setVision(visionOn ? this.vision.texture : null, vr.minX, vr.minZ, vr.sizeX, vr.sizeZ);
    // 动态光影：窗光地面光斑 + 提灯（云影由 SharedUniforms.uCloud 在材质里算）
    this.winLight.update(dt, this.time, this.settings?.lights ?? true ? 1 : 0);
    this.updateLantern(dt, obs);
    const threat = this.mode === 'play' ? st.threat : 0;
    P.staticI += ((threat > 0.25 ? (threat - 0.25) / 0.75 : 0) - P.staticI) * Math.min(1, dt * 4);
    P.flash = Math.max(0, P.flash - dt * 3.2);
    const downed = me && (me.state === 'down' || me.state === 'carried' || me.state === 'restrained');
    P.desat += ((downed ? 0.7 : 0) - P.desat) * Math.min(1, dt * 3);
    P.vignette = 0.75 + threat * 0.5 + (downed ? 0.4 : 0);
    P.saturation = 0.92 - threat * 0.12;
    // 鲜艳度随威胁收紧：被追的时候画面收成冷灰，安静时才有暖色生活气
    P.vibrance = 0.35 - threat * 0.25;
    // 移轴景深收在很轻的档位：保留微缩模型感，但不牺牲画面清晰度
    P.tilt = this.mode === 'attract' ? 0.9 : 0.5;
    P.exposure = 1.18 + bolt.flash * 0.45;
    if (bolt.flash > 0.4 && (this.settings?.flashes ?? true)) P.flash = Math.max(P.flash, bolt.flash * 0.32);
    this.meter?.begin();
    this.post.render(this.scene, this.camera, dt);
    this.meter?.end();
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
      const g = new THREE.RingGeometry(0.54, 0.585, 28, 1, .35, Math.PI * 2 - .7); g.rotateX(-Math.PI / 2);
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
  private groundY(x: number, z: number): number {
    let h = 0;
    for (const s of this.world.slabs ?? []) {
      if (x > s.x0 && x < s.x1 && z > s.z0 && z < s.z1 && s.h > h) h = s.h;
    }
    return h;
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
      v.rig.root.scale.setScalar(0.6 + 0.4 * v.fade);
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
      v.rig.root.position.set(x, v.y, z);
      if (u.role === 'custodian') {
        const pursuing = st.units.some(c => c.role === 'civilian' && c.visible && !c.hidden &&
          (c.state === 'healthy' || c.state === 'injured') && Math.hypot(c.x - x, c.z - z) < 9);
        v.rig.setFaceAlert(u.action === 'swing' || pursuing ? 1 : 0);
      }
      v.rig.update(dt, u.state === 'carried' ? 0 : u.speedNow,
        u.state === 'carried' && cust ? cust.rot + Math.PI / 2 : u.rot, u.action, u.state,
        Math.hypot(x - this.focus.x, z - this.focus.z), this.settings?.flashes, this.settings?.shake);
      if (v.ring) {
        v.ring.position.set(x, y + .045, z);
        v.ring.rotation.y = u.rot - Math.PI / 2;
      }

      // 透墙提示：本地平民看倒地/拘束的队友；本地监护者看被点名者
      let alert = false, col = 0xe1b65b;
      if (this.mode === 'play' && me && u !== me) {
        if (me.role === 'civilian' && u.role === 'civilian' && (u.state === 'down' || u.state === 'restrained')) { alert = true; col = u.state === 'restrained' ? 0x78b8b5 : 0xe1b65b; }
        if (me.role === 'custodian' && u.revealed > 0) { alert = true; col = 0x78b8b5; }
      }
      v.alert.visible = alert;
      if (alert) {
        v.alert.position.set(u.x, 2.6 + (this.settings?.flashes ? Math.sin(this.time * 4) * .12 : 0), u.z);
        v.alert.material.color.setHex(col).multiplyScalar(1.8);
        v.alert.scale.setScalar(0.8 + (this.settings?.flashes ? Math.sin(this.time * 6) * .12 : 0));
      }
    }
  }

  // ── 场景道具状态 ──────────────────────────────────────────────────
  private syncProps(dt: number, st: MatchState) {
    const t = this.time;
    for (const task of st.tasks) {
      const h = this.world.consoles.get(task.id);
      if (!h) continue;
      h.needle.rotation.z = 1.2 - task.progress * 2.4;
      h.paper.scale.z = 0.05 + task.progress * 0.95;
      h.paper.position.z = 0.1 + task.progress * 0.22;
      const locked = task.lockedFor > 0;
      h.lockBars.visible = locked;
      const lampMat = h.lamp.material as THREE.MeshBasicMaterial;
      let col: number, inten: number;
      if (task.done) { col = 0xfff0d0; inten = 1.6; }
      else if (locked) { col = 0x78b8b5; inten = 1.8 + Math.sin(t * 8) * 0.4; }
      else if (task.workers > 0 || task.progress > 0) { col = 0xe1b65b; inten = 1.2 + Math.sin(t * 6) * 0.6; }
      else { col = 0xe1b65b; inten = 0.9; }
      if ((lampMat.userData.col ?? -1) !== col) { h.lamp.material = lampMat.clone(); (h.lamp.material as THREE.MeshBasicMaterial).userData.col = col; }
      (h.lamp.material as THREE.MeshBasicMaterial).color.setHex(col).multiplyScalar(inten);
      h.emitter.color.setHex(col);
      h.emitter.intensity = task.done ? 1.4 : locked ? 1.2 : 0.8;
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
      const blink = e.powered && !e.open ? (Math.sin(t * 5) > 0 ? 1 : 0.3) : 1;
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
      const rm = h.ring.material as THREE.MeshBasicMaterial;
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
    // 窗户：村子渐渐入睡，偶尔有灯熄灭或亮起。
    // 用冷却计时而不是每帧掷骰子 —— 掷骰子可能连续命中同一扇窗，看上去就成了闪烁
    this.winT -= dt;
    if (this.winT <= 0 && this.world.windows.length) {
      const n = this.world.windows.length;
      let i = Math.floor(Math.random() * n);
      if (i === this.winLast) i = (i + 1) % n;          // 不连续切同一扇
      this.winLast = i;
      this.world.windows[i].mesh.visible = !this.world.windows[i].mesh.visible;
      this.winT = 2.5 + Math.random() * 5;
    }
    // 航标灯 / 钟
    const beaconOn = Math.sin(t * 2.2) > 0.2;
    (this.world.beacon.material as THREE.MeshBasicMaterial).color.setHex(beaconOn ? 0xff3a2a : 0x301010).multiplyScalar(beaconOn ? 2.4 : 1);
    const b = this.world.emitters.find(e => e.id === 'beacon');
    if (b) b.intensity = beaconOn ? 1.6 : 0;
    this.world.clockHand.rotation.z = -(st.time / 480) * Math.PI * 2 * 0.25 - 0.4;
  }

  // ── 镜头 ──────────────────────────────────────────────────────────
  private updateCamera(dt: number, st: MatchState) {
    const target = new THREE.Vector3();
    if (this.mode === 'attract') {
      this.attractT += dt;
      // 缓慢漂移：在站台、仓库巷、村委会之间巡游
      const path: [number, number][] = [[-4, 2], [-12, -10], [6, -14], [12, 6], [-14, 8], [2, 20]];
      const seg = Math.max(0, this.attractT) / 14;
      const fi = Math.floor(seg);
      const i = ((fi % path.length) + path.length) % path.length;
      const f = seg - fi;
      const a = path[i], b2 = path[(i + 1) % path.length];
      const s = f * f * (3 - 2 * f);
      target.set(a[0] + (b2[0] - a[0]) * s, 0, a[1] + (b2[1] - a[1]) * s);
    } else {
      const me = st.units.find(u => u.isLocal);
      const cust = st.units.find(u => u.role === 'custodian');
      let fx = me ? me.x : 0, fz = me ? me.z : 0;
      if (me && (me.state === 'removed' || me.state === 'escaped')) {
        // 观察模式：跟随仍在行动的队友
        const mate = st.units.find(u => u.role === 'civilian' && u.state !== 'removed' && u.state !== 'escaped');
        if (mate) { fx = mate.x; fz = mate.z; }
      }
      if (me && me.state === 'carried' && cust) { fx = cust.x; fz = cust.z; }
      // 前瞻：朝移动方向多看一点
      const v = this.units.get(me?.id ?? '');
      const look = me ? Math.min(1, me.speedNow / 4) * 1.8 : 0;
      target.set(fx + Math.sin(me?.rot ?? 0) * look * (v ? 1 : 0), 0, fz + Math.cos(me?.rot ?? 0) * look * (v ? 1 : 0));
    }
    // 临界阻尼跟随
    const k = this.mode === 'attract' ? 1.5 : 6;
    const acc = target.clone().sub(this.focus).multiplyScalar(k * k).sub(this.focusVel.clone().multiplyScalar(2 * k));
    this.focusVel.addScaledVector(acc, dt);
    this.focus.addScaledVector(this.focusVel, dt);

    this.shake = Math.max(0, this.shake - dt * 2.5);
    const sh = (this.settings?.shake ?? true) ? this.shake * this.shake * 0.35 : 0;
    const off = new THREE.Vector3(Math.sin(CAM_YAW) * Math.cos(ELEV), Math.sin(ELEV), Math.cos(CAM_YAW) * Math.cos(ELEV)).multiplyScalar(CAM_DIST);
    this.camera.position.copy(this.focus).add(off).add(new THREE.Vector3((Math.random() - 0.5) * sh, (Math.random() - 0.5) * sh, 0));
    this.camera.lookAt(this.focus.x, 0.6, this.focus.z);
    // 横竖屏切换后视野
    const want = (this.mode === 'attract' ? 1.25 : 1) * (this.renderer.domElement.clientWidth < this.renderer.domElement.clientHeight
      ? Math.min(30, 12.5 / (this.renderer.domElement.clientWidth / Math.max(1, this.renderer.domElement.clientHeight))) : 15);
    if (Math.abs(want - this.viewH) > 0.01) {
      this.viewH += (want - this.viewH) * Math.min(1, dt * 2);
      const aspect = this.renderer.domElement.clientWidth / Math.max(1, this.renderer.domElement.clientHeight);
      this.camera.left = -this.viewH * aspect / 2; this.camera.right = this.viewH * aspect / 2;
      this.camera.top = this.viewH / 2; this.camera.bottom = -this.viewH / 2;
      this.camera.updateProjectionMatrix();
    }
    // 焦点在屏幕上的位置（给移轴用）
    const p = new THREE.Vector3(this.focus.x, 1, this.focus.z).project(this.camera);
    this.post.state.focusY = p.y * 0.5 + 0.5;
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

  // ── 点光源池 ──────────────────────────────────────────────────────
  private updateLights(dt: number) {
    const fx = this.focus.x, fz = this.focus.z;
    const t = this.time;
    // 打分缓冲复用：逐帧不产生临时对象
    const scored = this.scored;
    scored.length = 0;
    this.emitterLevel.clear();
    for (const e of this.world.emitters) {
      let lvl = e.on ? 1 : 0;
      if (e.flicker > 0) {
        // 接触不良的灯：抖动量做平滑过渡，避免亮度在两帧之间硬跳
        const n = Math.sin(t * 23.1 + e.x) * Math.sin(t * 7.7 + e.z * 3.1);
        const hit = Math.min(1, Math.max(0, (n - 0.5) / 0.12));
        lvl *= 1 - e.flicker * (hit * 0.9 + (1 - hit) * Math.abs(n) * 0.25);
      }
      this.emitterLevel.set(e, lvl * Math.min(1.6, e.intensity / 1.2));
      if (lvl * e.intensity <= 0.01) continue;
      const d = Math.hypot(e.x - fx, e.z - fz);
      if (d > 26) continue;
      const it = this.scorePool[scored.length] ?? (this.scorePool[scored.length] = { e, s: 0 });
      it.e = e; it.s = e.priority * 6 - d;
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
      if (this.slotEm[i] !== this.slotTarget[i]) {
        this.slotK[i] = Math.max(0, this.slotK[i] - dt * 6);      // 淡出
        if (this.slotK[i] <= 0.001) this.slotEm[i] = this.slotTarget[i];
      } else if (this.slotEm[i] !== null) {
        this.slotK[i] = Math.min(1, this.slotK[i] + dt * 4.5);    // 淡入
      }
      const e = this.slotEm[i];
      if (!e || this.slotK[i] <= 0.001) { l.intensity = 0; continue; }
      const lvl = this.emitterLevel.get(e) ?? 1;
      l.position.set(e.x, e.y - 0.2, e.z);
      l.color.copy(e.color);
      l.distance = e.distance * 1.15;
      // 物理强度：4.5 坎德拉在 distance=10、decay=2 下，1m 处约 0.045 lux，贴近真实路灯
      l.intensity = e.intensity * lvl * 4.5 * this.slotK[i];
    }
    this.halos.update(this.emitterLevel);
  }

  // ── 提灯 ──────────────────────────────────────────────────────────
  /** 本地角色手里的灯：不占光源池，跟随"观察者"（自己离场后改为跟随队友）。被转运时熄灭。 */
  private updateLantern(dt: number, obs: Unit | undefined) {
    const on = this.mode === 'play' && !!obs && (this.settings?.lights ?? true) && obs.state !== 'carried';
    this.lanternK += ((on ? 1 : 0) - this.lanternK) * Math.min(1, dt * 5);
    const k = this.lanternK;
    if (!obs || k < 0.01) { this.lantern.intensity = 0; this.lanternHalo.visible = false; return; }
    const civ = obs.role === 'civilian';
    const v = this.units.get(obs.id);
    const t = this.time;
    const s = Math.sin(obs.rot), c = Math.cos(obs.rot);
    // 右手提灯：偏向身体右侧，随步伐轻晃
    const sway = Math.sin(t * 5.2) * 0.03;
    const x = obs.x + c * 0.3 + s * (0.15 + sway), z = obs.z - s * 0.3 + c * (0.15 + sway);
    const y = (v ? v.y : 0) + 1.0;
    const hex = civ ? 0xffc27a : 0xff7a5a;
    // 火苗轻微起伏（平滑的正弦叠加，不做逐帧随机，避免闪烁）
    const fl = 1 + 0.05 * Math.sin(t * 9.1) + 0.035 * Math.sin(t * 23.7 + 1.3);
    this.lantern.position.set(x, y, z);
    this.lantern.color.setHex(hex);
    this.lantern.distance = civ ? 7.5 : 5.5;
    this.lantern.intensity = (civ ? 5.5 : 3.2) * k * fl;
    this.lanternHalo.visible = true;
    this.lanternHalo.position.set(x, y, z);
    this.lanternHalo.material.color.setHex(hex);
    this.lanternHalo.material.opacity = 0.42 * k * fl;
  }

  // ── 遮挡淡出 ──────────────────────────────────────────────────────
  private updateOcclusion(dt: number, st: MatchState) {
    const me = st.units.find(u => u.isLocal);
    const watch: { x: number; z: number }[] = [];
    if (this.mode === 'play' && me) watch.push({ x: me.x, z: me.z });
    if (this.mode === 'play') {
      for (const u of st.units) if (!u.isLocal && u.visible && (u.role === 'custodian' || u.state === 'down')) watch.push({ x: u.x, z: u.z });
    }
    const dir = new THREE.Vector3(Math.sin(CAM_YAW) * Math.cos(ELEV), Math.sin(ELEV), Math.cos(CAM_YAW) * Math.cos(ELEV));
    for (const o of this.world.occluders) {
      let hide = false;
      for (const w of watch) {
        // 从角色胸口朝镜头方向的射线是否穿过建筑包围盒（slab 测试）
        this.occA.set(w.x, 1.0, w.z);
        let tmin = 0.05, tmax = 40;
        const ax = [[this.occA.x, dir.x, o.x0 - 0.25, o.x1 + 0.25], [this.occA.y, dir.y, 0, o.h], [this.occA.z, dir.z, o.z0 - 0.25, o.z1 + 0.25]];
        for (const [p, d, lo, hi] of ax) {
          if (Math.abs(d) < 1e-6) { if (p < lo || p > hi) { tmin = 1; tmax = 0; } continue; }
          let t1 = (lo - p) / d, t2 = (hi - p) / d;
          if (t1 > t2) [t1, t2] = [t2, t1];
          tmin = Math.max(tmin, t1); tmax = Math.min(tmax, t2);
        }
        if (tmin <= tmax) { hide = true; break; }
      }
      const tgt = hide ? 0.22 : 1;
      if (Math.abs(o.fade - tgt) < 0.005) continue;
      o.fade += (tgt - o.fade) * Math.min(1, dt * 7);
      for (const m of o.mats) {
        m.transparent = o.fade < 0.99;
        m.opacity = o.fade;
        m.depthWrite = o.fade > 0.6;
        m.needsUpdate = m.transparent !== (m.userData.wasT ?? false);
        m.userData.wasT = m.transparent;
      }
    }
  }

  // ── 事件 ──────────────────────────────────────────────────────────
  private pan(x: number, z: number) {
    return (Math.cos(CAM_YAW) * (x - this.focus.x) - Math.sin(CAM_YAW) * (z - this.focus.z)) / 10;
  }

  private vol(x: number, z: number, range = 22): number {
    const d = Math.hypot(x - this.focus.x, z - this.focus.z);
    return Math.max(0, 1 - d / range);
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
      case 'step': {
        const v = this.vol(e.x, e.z, e.heavy ? 26 : 14);
        if (v > 0.02) { A?.footstep(e.surface, e.heavy, v * (play ? 1 : 0.5), this.pan(e.x, e.z)); if (v > 0.3) this.fx.splash(e.x, e.z, e.heavy); }
        break;
      }
      case 'taskTick': if (play && me && Math.hypot(me.x - (st.tasks.find(t => t.id === e.id)?.x ?? 99), me.z - (st.tasks.find(t => t.id === e.id)?.z ?? 99)) < 3) A?.taskTick(); break;
      case 'taskDone': this.fx.burst(e.x, 1.6, e.z); this.fx.ring(e.x, e.z, 4, 0xe1b65b, 1.0); this.fx.steam(e.x, 1.3, e.z, 1.1); if (play) A?.taskDone(this.pan(e.x, e.z));
        this.particles.emit({ type: 'spark', x: e.x, y: 1.6, z: e.z });
        this.particles.emit({ type: 'paper', x: e.x, y: 1.2, z: e.z });
        break;
      case 'exitsPowered': if (play) A?.exitsOpen(); for (const x of st.exits) this.fx.ring(x.x, x.z, 6, 0xe1b65b, 1.6); break;
      case 'gateOpen': { const x = st.exits.find(g => g.id === e.exitId); if (x) { this.fx.ring(x.x, x.z, 8, 0x7ac47a, 1.8); this.fx.burst(x.x, 2.5, x.z, 0x9ff0a0, 30); } break; }
      case 'swing': { const u = st.units.find(u => u.id === e.id); if (u && this.vol(u.x, u.z) > 0.1 && play) A?.swing(this.pan(u.x, u.z)); break; }
      case 'hit': {
        this.fx.impact(e.x, e.z);
        this.fx.sparks(e.x, 1.05, e.z, 0xffcf90, 12);
        const v = this.units.get(e.id); v?.rig.flashHurt();
        if (play) {
          A?.hit();
          const close = this.vol(e.x, e.z, 14);
          this.shake = Math.min(1, this.shake + 0.4 + close * 0.5);
          if (e.id === me?.id && this.flashCd <= 0) { this.post.state.flash = 1; this.post.state.flashColor.setRGB(0.85, 0.95, 0.95); this.flashCd = 0.6; }
        }
        break;
      }
      case 'down': if (play) A?.down(); break;
      case 'restrained': { const p = st.posts.find(p => p.id === e.postId); if (p) this.fx.ring(p.x, p.z, 3, 0x78b8b5, 1.2); break; }
      case 'removed': { const u = st.units.find(u => u.id === e.id); if (u) this.fx.ring(u.x, u.z, 5, 0x78b8b5, 2.2); if (play) A?.down(); break; }
      case 'rescued': case 'healed': case 'freed': { const u = st.units.find(u => u.id === e.id); if (u) this.fx.ring(u.x, u.z, 2.4, 0xf0e2b8, 0.9); break; }
      case 'escaped': if (play) A?.escape(); break;
      case 'scan': this.fx.ring(e.x, e.z, e.r, 0x78b8b5, 1.4); this.fx.ring(e.x, e.z, e.r * 0.6, 0x78b8b5, 1.0); if (play) A?.scan(this.pan(e.x, e.z));
        this.particles.emit({ type: 'scan_wave', x: e.x, y: 0.3, z: e.z, radius: e.r });
        break;
      case 'lock': { const t = st.tasks.find(t => t.id === e.taskId); if (t) { this.fx.ring(t.x, t.z, 2.5, 0x78b8b5, 0.8); this.arcs.strike(t.x, 1.9, t.z); if (play) A?.zap(0.5, this.pan(t.x, t.z)); } break; }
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
    this.rain.dispose(); this.ripples.dispose(); this.halos.dispose(); this.fx.dispose();
    this.winLight.dispose(); this.lanternHalo.material.dispose();
    this.fog.dispose(); this.steam.dispose(); this.arcs.dispose(); this.motes.dispose(); this.lightning.dispose();
    this.particles.dispose();
    this.vision.dispose();
    this.post.dispose();
    this.scene.traverse(o => { const m = o as THREE.Mesh; if (m.isMesh && m.geometry) m.geometry.dispose(); });
    this.scene.environment?.dispose();
    disposeMats(); disposeTextures();
    this.meter?.dispose();
    this.renderer.dispose();
  }
}
