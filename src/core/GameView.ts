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
import type { MatchState, GameEvent, Unit } from './GameLogic';
import { buildWorld, type World, type Emitter } from '../world/WorldBuilder';
import { CharacterRig } from '../art/Characters';
import { PostFX } from '../art/PostFX';
import { Rain, Ripples, Halos, Effects, blobTexture } from '../art/FX';
import { SharedUniforms, disposeMats } from '../art/Mat';
import { disposeTextures } from '../art/Textures';
import type { AudioEngine } from '../audio/AudioEngine';
import type { Settings } from './Settings';

const ELEV = 55 * Math.PI / 180;
export const CAM_YAW = -0.38;                 // 略微偏转，露出建筑侧面
const CAM_DIST = 50;
const POOL = 10;

interface UnitView {
  rig: CharacterRig;
  ring: THREE.Mesh | null;
  alert: THREE.Sprite;        // 透墙提示（队友倒地 / 被点名）
  last: { x: number; z: number };
  fade: number;
}

export class GameView {
  readonly renderer: THREE.WebGLRenderer;
  readonly scene = new THREE.Scene();
  readonly camera: THREE.OrthographicCamera;
  private post: PostFX;
  private world: World;
  private rain: Rain;
  private ripples: Ripples;
  private halos: Halos;
  private fx = new Effects();
  private moon: THREE.DirectionalLight;
  private hemi: THREE.HemisphereLight;
  private pool: THREE.PointLight[] = [];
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
  private disposed = false;

  constructor(canvas: HTMLCanvasElement) {
    this.renderer = new THREE.WebGLRenderer({ canvas, antialias: false, powerPreference: 'high-performance', stencil: false });
    this.renderer.setPixelRatio(1);
    this.renderer.shadowMap.enabled = true;
    this.renderer.shadowMap.type = THREE.PCFSoftShadowMap;
    this.renderer.toneMapping = THREE.NoToneMapping;   // 色调映射在 PostFX 里做
    this.renderer.setClearColor(0x0b1016, 1);

    this.camera = new THREE.OrthographicCamera(-10, 10, 10, -10, 1, 140);
    this.scene.background = new THREE.Color(0x0b1016);
    this.scene.fog = new THREE.Fog(0x0e141b, CAM_DIST - 6, CAM_DIST + 38);

    // ── 光照 ──
    this.hemi = new THREE.HemisphereLight(0x4a5e7c, 0x1c1610, 1.15);
    this.scene.add(this.hemi);
    this.moon = new THREE.DirectionalLight(0x9db4d8, 0.85);
    this.moon.castShadow = true;
    this.moon.shadow.mapSize.set(2048, 2048);
    const sc = this.moon.shadow.camera;
    sc.left = -26; sc.right = 26; sc.top = 26; sc.bottom = -26; sc.near = 1; sc.far = 90;
    this.moon.shadow.bias = -0.0006; this.moon.shadow.normalBias = 0.03;
    this.scene.add(this.moon, this.moon.target);
    for (let i = 0; i < POOL; i++) {
      const l = new THREE.PointLight(0xffb867, 0, 10, 1.7);
      l.position.set(0, -50, 0);
      this.pool.push(l); this.scene.add(l);
    }

    // ── 世界 ──
    this.world = buildWorld();
    this.scene.add(this.world.root);
    const lampPos = this.world.emitters.filter(e => e.id.startsWith('lamp') || e.id.startsWith('platform')).map(e => new THREE.Vector3(e.x, e.y, e.z));
    this.rain = new Rain(5000, lampPos);
    this.ripples = new Ripples(260);
    this.halos = new Halos(this.world.emitters);
    this.scene.add(this.rain.mesh, this.ripples.mesh, this.halos.group, this.fx.group);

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
  setMode(m: 'attract' | 'play') { this.mode = m; this.attractT = 0; }

  /** 新对局：清掉旧角色（本地身份可能变了），镜头直接跳到新焦点 */
  newMatch(st: MatchState) {
    for (const v of this.units.values()) {
      this.scene.remove(v.rig.root, v.alert); if (v.ring) this.scene.remove(v.ring);
      v.rig.dispose(); v.ring?.geometry.dispose(); (v.ring?.material as THREE.Material | undefined)?.dispose(); v.alert.material.dispose();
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
    this.post.setQuality(s.quality);
    this.moon.castShadow = s.quality !== 'low';
    const ms = s.quality === 'high' ? 2048 : 1024;
    if (this.moon.shadow.mapSize.x !== ms) { this.moon.shadow.mapSize.set(ms, ms); this.moon.shadow.map?.dispose(); this.moon.shadow.map = null; }
    this.rain.mesh.geometry.setDrawRange(0, (s.quality === 'low' ? 1800 : s.quality === 'medium' ? 3400 : 5000) * 2);
    this.ripples.mesh.count = s.quality === 'low' ? 90 : 260;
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
  }

  /** 屏幕方向输入 → 世界方向（相机有偏航角） */
  static screenToWorld(mx: number, mz: number): [number, number] {
    const c = Math.cos(CAM_YAW), s = Math.sin(CAM_YAW);
    return [c * mx + s * mz, -s * mx + c * mz];
  }

  // ── 每帧 ──────────────────────────────────────────────────────────
  frame(dt: number, st: MatchState, events: GameEvent[]) {
    this.time += dt;
    SharedUniforms.uTime.value = this.time;
    for (const e of events) this.onEvent(e, st);
    this.syncUnits(dt, st);
    this.syncProps(dt, st);
    this.updateCamera(dt, st);
    this.updateLights(dt);
    this.updateOcclusion(dt, st);
    this.rain.update(this.time, this.focus);
    this.ripples.update(this.time, this.focus);
    this.fx.update(dt);

    // 后处理状态
    const P = this.post.state;
    const me = st.units.find(u => u.isLocal);
    const threat = this.mode === 'play' ? st.threat : 0;
    P.staticI += ((threat > 0.25 ? (threat - 0.25) / 0.75 : 0) - P.staticI) * Math.min(1, dt * 4);
    P.flash = Math.max(0, P.flash - dt * 3.2);
    const downed = me && (me.state === 'down' || me.state === 'carried' || me.state === 'restrained');
    P.desat += ((downed ? 0.7 : 0) - P.desat) * Math.min(1, dt * 3);
    P.vignette = 0.75 + threat * 0.5 + (downed ? 0.4 : 0);
    P.saturation = 0.92 - threat * 0.12;
    P.tilt = this.mode === 'attract' ? 1.3 : 0.8;
    P.exposure = 1.18;
    this.post.render(this.scene, this.camera, dt);
  }

  // ── 单位 ──────────────────────────────────────────────────────────
  private mkUnit(u: Unit): UnitView {
    const rig = new CharacterRig(u.role, u.charIndex);
    this.scene.add(rig.root);
    const blobMesh = new THREE.Mesh(new THREE.PlaneGeometry(1.3, 1.3), new THREE.MeshBasicMaterial({ map: blobTexture(), color: 0x000000, transparent: true, opacity: 0.5, depthWrite: false }));
    blobMesh.rotation.x = -Math.PI / 2; blobMesh.position.y = 0.03;
    rig.root.add(blobMesh);
    let ring: THREE.Mesh | null = null;
    if (u.isLocal || u.role === 'civilian') {
      const g = new THREE.RingGeometry(0.48, 0.56, 32); g.rotateX(-Math.PI / 2);
      const col = u.isLocal ? 0xf0e2b8 : 0x8fb0a8;
      const m = new THREE.MeshBasicMaterial({ color: new THREE.Color(col).multiplyScalar(u.isLocal ? 1.6 : 0.9), transparent: true, opacity: u.isLocal ? 0.85 : 0.35, depthWrite: false });
      m.toneMapped = false;
      ring = new THREE.Mesh(g, m); ring.position.y = 0.05;
      this.scene.add(ring);
    }
    const alert = new THREE.Sprite(new THREE.SpriteMaterial({ map: blobTexture(), color: 0xe1b65b, transparent: true, depthTest: false, depthWrite: false, blending: THREE.AdditiveBlending }));
    alert.material.toneMapped = false;
    alert.scale.setScalar(0.9); alert.renderOrder = 20; alert.visible = false;
    this.scene.add(alert);
    return { rig, ring, alert, last: { x: u.x, z: u.z }, fade: 1 };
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
      v.rig.root.visible = v.fade > 0.05;
      if (v.ring) v.ring.visible = v.rig.root.visible && u.state !== 'carried';

      // 位置
      let y = 0;
      let x = u.x, z = u.z;
      if (u.state === 'carried' && cust) {
        const r = cust.rot + Math.PI / 2;
        x = cust.x + Math.sin(r) * 0.28; z = cust.z + Math.cos(r) * 0.28; y = 1.35;
      }
      const speed = Math.hypot(x - v.last.x, z - v.last.z) / Math.max(dt, 1e-3);
      v.last.x = x; v.last.z = z;
      v.rig.root.position.set(x, y, z);
      v.rig.update(dt, u.state === 'carried' ? 0 : Math.min(speed, 7), u.state === 'carried' && cust ? cust.rot + Math.PI / 2 : u.rot, u.action, u.state);
      if (v.ring) v.ring.position.set(x, 0.05, z);
      if (u.role === 'custodian') v.rig.setFaceAlert(u.action === 'swing' || u.action === 'carry' ? 1 : st.threat > 0.6 ? 0.6 : 0.2);

      // 透墙提示：本地平民看倒地/拘束的队友；本地监护者看被点名者
      let alert = false, col = 0xe1b65b;
      if (this.mode === 'play' && me && u !== me) {
        if (me.role === 'civilian' && u.role === 'civilian' && (u.state === 'down' || u.state === 'restrained')) { alert = true; col = u.state === 'restrained' ? 0x78b8b5 : 0xe1b65b; }
        if (me.role === 'custodian' && u.revealed > 0) { alert = true; col = 0x78b8b5; }
      }
      v.alert.visible = alert;
      if (alert) {
        v.alert.position.set(u.x, 2.6 + Math.sin(this.time * 4) * 0.12, u.z);
        v.alert.material.color.setHex(col).multiplyScalar(1.8);
        v.alert.scale.setScalar(0.8 + Math.sin(this.time * 6) * 0.12);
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
    // 窗户：村子渐渐入睡，偶尔有灯熄灭或亮起
    if (Math.random() < dt * 0.25 && this.world.windows.length) {
      const w = this.world.windows[Math.floor(Math.random() * this.world.windows.length)];
      w.mesh.visible = !w.mesh.visible;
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
      const seg = this.attractT / 14;
      const i = Math.floor(seg) % path.length, f = seg - Math.floor(seg);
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
    // 月光阴影跟随
    this.moon.position.set(this.focus.x - 16, 30, this.focus.z - 10);
    this.moon.target.position.set(this.focus.x, 0, this.focus.z);
  }

  // ── 点光源池 ──────────────────────────────────────────────────────
  private updateLights(dt: number) {
    const fx = this.focus.x, fz = this.focus.z;
    const t = this.time;
    const scored: { e: Emitter; s: number }[] = [];
    this.emitterLevel.clear();
    for (const e of this.world.emitters) {
      let lvl = e.on ? 1 : 0;
      if (e.flicker > 0) {
        const n = Math.sin(t * 23.1 + e.x) * Math.sin(t * 7.7 + e.z * 3.1);
        lvl *= 1 - e.flicker * (n > 0.55 ? 0.9 : Math.abs(n) * 0.25);
      }
      this.emitterLevel.set(e, lvl * Math.min(1.6, e.intensity / 1.2));
      if (lvl * e.intensity <= 0.01) continue;
      const d = Math.hypot(e.x - fx, e.z - fz);
      if (d > 26) continue;
      scored.push({ e, s: e.priority * 6 - d });
    }
    scored.sort((a, b) => b.s - a.s);
    for (let i = 0; i < POOL; i++) {
      const l = this.pool[i];
      const it = scored[i];
      if (!it) { l.intensity += (0 - l.intensity) * Math.min(1, dt * 8); continue; }
      const e = it.e;
      const lvl = this.emitterLevel.get(e) ?? 1;
      l.position.set(e.x, e.y - 0.2, e.z);
      l.color.copy(e.color);
      l.distance = e.distance * 1.15;
      // three r155+ 物理光照单位：路灯需要较高的坎德拉值
      l.intensity = e.intensity * lvl * 9;
    }
    this.halos.update(this.emitterLevel);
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
  private vol(x: number, z: number, range = 22): number {
    const d = Math.hypot(x - this.focus.x, z - this.focus.z);
    return Math.max(0, 1 - d / range);
  }

  private onEvent(e: GameEvent, st: MatchState) {
    const A = this.audio;
    const me = st.units.find(u => u.isLocal);
    const play = this.mode === 'play';
    switch (e.type) {
      case 'step': {
        const v = this.vol(e.x, e.z, e.heavy ? 26 : 14);
        if (v > 0.02) { A?.footstep(e.surface, e.heavy, v * (play ? 1 : 0.5)); if (v > 0.3) this.fx.splash(e.x, e.z, e.heavy); }
        break;
      }
      case 'taskTick': if (play && me && Math.hypot(me.x - (st.tasks.find(t => t.id === e.id)?.x ?? 99), me.z - (st.tasks.find(t => t.id === e.id)?.z ?? 99)) < 3) A?.taskTick(); break;
      case 'taskDone': this.fx.burst(e.x, 1.6, e.z); this.fx.ring(e.x, e.z, 4, 0xe1b65b, 1.0); if (play) A?.taskDone(); break;
      case 'exitsPowered': if (play) A?.exitsOpen(); for (const x of st.exits) this.fx.ring(x.x, x.z, 6, 0xe1b65b, 1.6); break;
      case 'gateOpen': { const x = st.exits.find(g => g.id === e.exitId); if (x) { this.fx.ring(x.x, x.z, 8, 0x7ac47a, 1.8); this.fx.burst(x.x, 2.5, x.z, 0x9ff0a0, 30); } break; }
      case 'swing': { const u = st.units.find(u => u.id === e.id); if (u && this.vol(u.x, u.z) > 0.1 && play) A?.swing(); break; }
      case 'hit': {
        this.fx.impact(e.x, e.z);
        const v = this.units.get(e.id); v?.rig.flashHurt();
        if (play) {
          A?.hit();
          const close = this.vol(e.x, e.z, 14);
          this.shake = Math.min(1, this.shake + 0.4 + close * 0.5);
          if (e.id === me?.id && this.flashCd <= 0) { this.post.state.flash = 1; this.post.state.flashColor.setRGB(0.85, 0.95, 0.95); }
        }
        break;
      }
      case 'down': if (play) A?.down(); break;
      case 'restrained': { const p = st.posts.find(p => p.id === e.postId); if (p) this.fx.ring(p.x, p.z, 3, 0x78b8b5, 1.2); break; }
      case 'removed': { const u = st.units.find(u => u.id === e.id); if (u) this.fx.ring(u.x, u.z, 5, 0x78b8b5, 2.2); if (play) A?.down(); break; }
      case 'rescued': case 'healed': case 'freed': { const u = st.units.find(u => u.id === e.id); if (u) this.fx.ring(u.x, u.z, 2.4, 0xf0e2b8, 0.9); break; }
      case 'escaped': if (play) A?.escape(); break;
      case 'scan': this.fx.ring(e.x, e.z, e.r, 0x78b8b5, 1.4); this.fx.ring(e.x, e.z, e.r * 0.6, 0x78b8b5, 1.0); if (play) A?.scan(); break;
      case 'lock': { const t = st.tasks.find(t => t.id === e.taskId); if (t) this.fx.ring(t.x, t.z, 2.5, 0x78b8b5, 0.8); break; }
      case 'hideIn': case 'lockerOpen': this.lockerAnim.set(e.lockerId, 0.5); break;
      case 'skillResult': if (play) { if (e.ok) A?.uiClick(); else { this.shake = Math.min(1, this.shake + 0.3); A?.hit(); } } break;
      default: break;
    }
  }

  dispose() {
    this.disposed = true;
    for (const v of this.units.values()) {
      v.rig.dispose();
      v.ring?.geometry.dispose(); (v.ring?.material as THREE.Material | undefined)?.dispose();
      v.alert.material.dispose();
    }
    this.rain.dispose(); this.ripples.dispose(); this.halos.dispose(); this.fx.dispose();
    this.post.dispose();
    this.scene.traverse(o => { const m = o as THREE.Mesh; if (m.isMesh && m.geometry) m.geometry.dispose(); });
    this.scene.environment?.dispose();
    disposeMats(); disposeTextures();
    this.renderer.dispose();
  }
}
