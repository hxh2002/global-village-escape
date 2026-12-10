/**
 * Weather.ts — 大气与天气特效
 *  - GroundFog：贴地流动的雨雾（多层半透明噪声平面，跟着镜头走，噪声取世界坐标所以不"游动"）
 *  - Lightning：偶发闪电的时序器（多段闪烁包络），只产出闪光强度，不自带网格
 *  - Steam   ：蒸汽 / 烟柱（实例化公告板，着色器里完成上升、打旋、消散）
 *  - Arcs    ：电弧（预分配折线池，间歇短路闪光）
 *  - Motes   ：被路灯照亮的水汽 / 尘埃微粒
 *
 * 所有动画都在着色器或预分配缓冲里完成，逐帧不产生临时对象。
 */
import * as THREE from 'three';

export interface VfxPoint { x: number; y: number; z: number }

/**
 * 内部渲染分辨率下，1 个世界单位对应多少像素。
 * 正交相机下 gl_PointSize 的单位是"渲染目标像素"，必须由渲染层在 resize 时写入，
 * 否则点精灵在像素化（低分辨率）管线里会小到看不见。
 */
export const WeatherUniforms = { uPxPerUnit: { value: 20 } };

const NOISE_GLSL = `
float eevH(vec2 p){ vec3 p3 = fract(vec3(p.xyx) * .1031); p3 += dot(p3, p3.yzx + 33.33); return fract((p3.x + p3.y) * p3.z); }
float eevN(vec2 p){
  vec2 i = floor(p), f = fract(p); f = f * f * (3.0 - 2.0 * f);
  return mix(mix(eevH(i), eevH(i + vec2(1.0, 0.0)), f.x), mix(eevH(i + vec2(0.0, 1.0)), eevH(i + vec2(1.0, 1.0)), f.x), f.y);
}`;

let glowTex: THREE.Texture | null = null;
function radial(): THREE.Texture {
  if (glowTex) return glowTex;
  const c = document.createElement('canvas'); c.width = c.height = 32;
  const g = c.getContext('2d')!;
  const grd = g.createRadialGradient(16, 16, 0, 16, 16, 16);
  grd.addColorStop(0, 'rgba(255,255,255,1)'); grd.addColorStop(0.3, 'rgba(255,255,255,0.5)');
  grd.addColorStop(1, 'rgba(255,255,255,0)');
  g.fillStyle = grd; g.fillRect(0, 0, 32, 32);
  glowTex = new THREE.CanvasTexture(c);
  return glowTex;
}

// ── 贴地雨雾 ────────────────────────────────────────────────────────
export class GroundFog {
  readonly group = new THREE.Group();
  private geo: THREE.PlaneGeometry;
  private mats: THREE.ShaderMaterial[] = [];

  constructor() {
    this.geo = new THREE.PlaneGeometry(1, 1);
    this.geo.rotateX(-Math.PI / 2);
    // 三层：越低越浓、越慢；越高越淡、越快 —— 叠出"有厚度"的雾而不是一张贴纸
    // 透明度整体压低：只作为氛围层，不能盖住地面材质与路面对比度（清晰度优先）
    const layers = [
      { y: 0.16, size: 48, speed: 0.05, dx: 1.0, dz: 0.35, alpha: 0.055, scale: 0.08 },
      { y: 0.52, size: 44, speed: 0.08, dx: -0.6, dz: 1.0, alpha: 0.032, scale: 0.05 },
      { y: 0.98, size: 40, speed: 0.12, dx: 0.4, dz: -0.9, alpha: 0.018, scale: 0.03 },
    ];
    layers.forEach((L, i) => {
      const mat = new THREE.ShaderMaterial({
        uniforms: {
          uTime: { value: 0 }, uDensity: { value: 1 },
          uDir: { value: new THREE.Vector2(L.dx, L.dz) }, uSpeed: { value: L.speed },
          uAlpha: { value: L.alpha }, uScale: { value: L.scale },
        },
        vertexShader: `
          varying vec2 vW; varying vec2 vUv;
          void main(){
            vec4 wp = modelMatrix * vec4(position, 1.0);
            vW = wp.xz; vUv = uv;
            gl_Position = projectionMatrix * viewMatrix * wp;
          }`,
        fragmentShader: `
          uniform float uTime, uDensity, uAlpha, uScale, uSpeed; uniform vec2 uDir;
          varying vec2 vW; varying vec2 vUv;
          ${NOISE_GLSL}
          void main(){
            vec2 q = vW * uScale + uDir * uTime * uSpeed;
            float f = eevN(q) * 0.58 + eevN(q * 2.3 + 4.1) * 0.3 + eevN(q * 5.3 - 2.0) * 0.12;
            f = smoothstep(0.46, 0.86, f);
            // 平面跟着镜头走，边缘必须淡出，否则会看到一条硬边
            vec2 d = abs(vUv - 0.5) * 2.0;
            float edge = (1.0 - smoothstep(0.62, 1.0, d.x)) * (1.0 - smoothstep(0.62, 1.0, d.y));
            gl_FragColor = vec4(vec3(0.14, 0.26, 0.24), f * edge * uAlpha * uDensity);
          }`,
        transparent: true, depthWrite: false,
      });
      const m = new THREE.Mesh(this.geo, mat);
      m.scale.set(L.size, 1, L.size);
      m.position.y = L.y;
      m.frustumCulled = false;
      m.renderOrder = 2 + i;
      this.group.add(m);
      this.mats.push(mat);
    });
  }

  setDensity(k: number): void {
    for (const m of this.mats) m.uniforms.uDensity.value = k;
  }

  update(t: number, center: THREE.Vector3): void {
    for (let i = 0; i < this.group.children.length; i++) {
      const m = this.group.children[i];
      m.position.x = center.x; m.position.z = center.z;
      this.mats[i].uniforms.uTime.value = t;
    }
  }

  dispose(): void {
    this.geo.dispose();
    for (const m of this.mats) m.dispose();
    this.mats.length = 0;
  }
}

// ── 闪电（只产出闪光强度；提亮月光 / 曝光与雷声由渲染层决定）────────
export class Lightning {
  private next = 10 + Math.random() * 14;
  private age = -1;                          // 本次闪电已过去多久；<0 表示当前没有闪电
  private readonly pulses = new Float32Array(16);   // [起始时刻, 强度] 成对存放
  private np = 0;
  private readonly out = { flash: 0, strike: false };

  constructor() { /* 无需 GPU 资源 */ }

  private begin(): void {
    this.age = 0;
    // 多段闪烁：一次强闪之后跟两三次弱回闪，间隔随机
    const n = 2 + ((Math.random() * 3) | 0);
    let t = 0;
    this.np = Math.min(n, 8);
    for (let i = 0; i < this.np; i++) {
      this.pulses[i * 2] = t;
      this.pulses[i * 2 + 1] = i === 0 ? 1 : 0.22 + Math.random() * 0.5;
      t += 0.05 + Math.random() * 0.13;
    }
  }

  update(dt: number): { flash: number; strike: boolean } {
    const out = this.out;
    out.strike = false;
    this.next -= dt;
    if (this.next <= 0) {
      this.next = 12 + Math.random() * 22;
      this.begin();
      out.strike = true;
    }
    let f = 0;
    if (this.age >= 0) {
      this.age += dt;
      let alive = false;
      for (let i = 0; i < this.np; i++) {
        const d = this.age - this.pulses[i * 2];
        if (d < 0) { alive = true; continue; }
        const v = this.pulses[i * 2 + 1] * Math.exp(-d / 0.06);
        if (v > 0.004) alive = true;
        if (v > f) f = v;
      }
      if (!alive) this.age = -1;
    }
    out.flash = f;
    return out;
  }

  /** 立刻触发一次闪电（下一次 update 生效） */
  strike(): void { this.next = 0; }

  dispose(): void { /* 无 GPU 资源 */ }
}

// ── 蒸汽 / 烟柱 ─────────────────────────────────────────────────────
const STEAM_PER_SOURCE = 12;

export class Steam {
  readonly group = new THREE.Group();
  private geo: THREE.InstancedBufferGeometry;
  private mat: THREE.ShaderMaterial;
  private base: THREE.PlaneGeometry;

  constructor(sources: VfxPoint[]) {
    const n = sources.length * STEAM_PER_SOURCE;
    this.base = new THREE.PlaneGeometry(1, 1);
    this.geo = new THREE.InstancedBufferGeometry();
    this.geo.index = this.base.index;
    this.geo.setAttribute('position', this.base.attributes.position);
    this.geo.setAttribute('uv', this.base.attributes.uv);
    const aSrc = new Float32Array(Math.max(1, n) * 3);
    const aSeed = new Float32Array(Math.max(1, n) * 4);
    sources.forEach((s, si) => {
      for (let k = 0; k < STEAM_PER_SOURCE; k++) {
        const i = si * STEAM_PER_SOURCE + k;
        aSrc.set([s.x, s.y, s.z], i * 3);
        // 相位均匀铺开，避免同一处烟一团一团地冒
        aSeed.set([(k + Math.random() * 0.6) / STEAM_PER_SOURCE, Math.random(), Math.random(), Math.random()], i * 4);
      }
    });
    this.geo.setAttribute('aSrc', new THREE.InstancedBufferAttribute(aSrc, 3));
    this.geo.setAttribute('aSeed', new THREE.InstancedBufferAttribute(aSeed, 4));
    this.geo.instanceCount = n;
    this.mat = new THREE.ShaderMaterial({
      uniforms: { uTime: { value: 0 } },
      vertexShader: `
        attribute vec3 aSrc; attribute vec4 aSeed; uniform float uTime;
        varying vec2 vUv; varying float vA;
        void main(){
          float rate = 0.2 + aSeed.y * 0.14;
          float life = fract(uTime * rate + aSeed.x);
          float rise = life * (1.7 + aSeed.z * 1.5);
          // 上升时被风带偏并缓慢打旋，越往上偏得越多
          vec3 c = aSrc + vec3(
            0.42 * life * life + sin(uTime * 0.7 + aSeed.w * 6.28) * 0.13 * life,
            rise,
            0.2 * life * life + cos(uTime * 0.6 + aSeed.w * 4.0) * 0.13 * life);
          float size = mix(0.26, 1.3, life) * (0.75 + aSeed.w * 0.6);
          vec4 mv = modelViewMatrix * vec4(c, 1.0);
          mv.xy += position.xy * size;          // 公告板：始终正对镜头
          vUv = uv;
          vA = smoothstep(0.0, 0.12, life) * pow(1.0 - life, 1.4);
          gl_Position = projectionMatrix * mv;
        }`,
      fragmentShader: `
        varying vec2 vUv; varying float vA;
        void main(){
          float r = length(vUv - 0.5) * 2.0;
          float a = smoothstep(1.0, 0.15, r) * vA;
          gl_FragColor = vec4(vec3(0.6, 0.67, 0.72), a * 0.3);
        }`,
      transparent: true, depthWrite: false,
    });
    const mesh = new THREE.Mesh(this.geo, this.mat);
    mesh.frustumCulled = false;
    mesh.renderOrder = 3;
    mesh.visible = n > 0;
    this.group.add(mesh);
  }

  update(t: number, _dt: number): void { this.mat.uniforms.uTime.value = t; }

  dispose(): void {
    this.geo.dispose(); this.base.dispose(); this.mat.dispose();
  }
}

// ── 电弧 ────────────────────────────────────────────────────────────
const BOLTS = 8;
const SEGS = 6;
const VERTS = BOLTS * SEGS * 2;

interface Bolt {
  on: boolean; t: number; dur: number; re: number;
  sx: number; sy: number; sz: number; ex: number; ey: number; ez: number;
}

export class Arcs {
  readonly group = new THREE.Group();
  private sources: VfxPoint[];
  private nextAt: Float32Array;
  private bolts: Bolt[] = [];
  private pos = new Float32Array(VERTS * 3);
  private col = new Float32Array(VERTS * 3);
  private geo: THREE.BufferGeometry;
  private mat: THREE.LineBasicMaterial;
  private lines: THREE.LineSegments;
  private glows: THREE.Sprite[] = [];
  private cursor = 0;
  private dirty = false;

  constructor(sources: VfxPoint[]) {
    this.sources = sources;
    this.nextAt = new Float32Array(sources.length);
    for (let i = 0; i < sources.length; i++) this.nextAt[i] = 2 + Math.random() * 8;
    for (let i = 0; i < BOLTS; i++) {
      this.bolts.push({ on: false, t: 0, dur: 0.12, re: 0, sx: 0, sy: 0, sz: 0, ex: 0, ey: 0, ez: 0 });
      const s = new THREE.Sprite(new THREE.SpriteMaterial({ map: radial(), color: 0x9fe8ff, transparent: true, depthWrite: false, blending: THREE.AdditiveBlending }));
      s.material.toneMapped = false;
      s.visible = false; s.renderOrder = 7;
      this.group.add(s); this.glows.push(s);
    }
    this.geo = new THREE.BufferGeometry();
    this.geo.setAttribute('position', new THREE.BufferAttribute(this.pos, 3));
    this.geo.setAttribute('color', new THREE.BufferAttribute(this.col, 3));
    this.mat = new THREE.LineBasicMaterial({ vertexColors: true, transparent: true, depthWrite: false, blending: THREE.AdditiveBlending });
    this.mat.toneMapped = false;
    this.lines = new THREE.LineSegments(this.geo, this.mat);
    this.lines.frustumCulled = false;
    this.lines.renderOrder = 7;
    this.group.add(this.lines);
  }

  /** 在 (x,y,z) 立刻放一次电弧 */
  strike(x: number, y: number, z: number): void {
    const b = this.bolts[this.cursor];
    this.cursor = (this.cursor + 1) % BOLTS;
    b.on = true; b.t = 0; b.dur = 0.09 + Math.random() * 0.09; b.re = 0;
    b.sx = x; b.sy = y; b.sz = z;
    // 终点落在附近：多数向下垂（漏电到地），偶尔横向拉出一道
    const a = Math.random() * Math.PI * 2, len = 0.45 + Math.random() * 0.55;
    b.ex = x + Math.cos(a) * len * 0.7;
    b.ey = y - Math.random() * 0.55;
    b.ez = z + Math.sin(a) * len * 0.7;
    this.shape(b);
  }

  /** 重新抖一次折线形状（每 30ms 左右抖一次，才有"滋啦"的不稳定感） */
  private shape(b: Bolt): void {
    const i = this.bolts.indexOf(b);
    const o = i * SEGS * 2 * 3;
    let px = b.sx, py = b.sy, pz = b.sz;
    for (let s = 1; s <= SEGS; s++) {
      const k = s / SEGS;
      const j = s === SEGS ? 0 : 0.16;
      const nx = b.sx + (b.ex - b.sx) * k + (Math.random() - 0.5) * j;
      const ny = b.sy + (b.ey - b.sy) * k + (Math.random() - 0.5) * j;
      const nz = b.sz + (b.ez - b.sz) * k + (Math.random() - 0.5) * j;
      const v = o + (s - 1) * 6;
      this.pos[v] = px; this.pos[v + 1] = py; this.pos[v + 2] = pz;
      this.pos[v + 3] = nx; this.pos[v + 4] = ny; this.pos[v + 5] = nz;
      px = nx; py = ny; pz = nz;
    }
  }

  update(t: number, dt: number): void {
    // 各电弧源按自己的节奏间歇短路；偶尔连发两次
    for (let i = 0; i < this.sources.length; i++) {
      if (t < this.nextAt[i]) continue;
      const s = this.sources[i];
      this.strike(s.x, s.y, s.z);
      this.nextAt[i] = t + (Math.random() < 0.3 ? 0.12 + Math.random() * 0.2 : 2.5 + Math.random() * 8);
    }
    for (let i = 0; i < BOLTS; i++) {
      const b = this.bolts[i];
      const g = this.glows[i];
      if (!b.on) continue;
      b.t += dt;
      const k = b.t / b.dur;
      if (k >= 1) {
        b.on = false;
        const o = i * SEGS * 2 * 3;
        for (let j = 0; j < SEGS * 6; j++) { this.pos[o + j] = 0; this.col[o + j] = 0; }
        g.visible = false;
        this.dirty = true;
        continue;
      }
      b.re -= dt;
      if (b.re <= 0) { b.re = 0.03; this.shape(b); }
      const f = (1 - k) * 2.6;
      const o = i * SEGS * 2 * 3;
      for (let s = 0; s < SEGS * 2; s++) {
        const v = o + s * 3;
        const fade = f * (1 - (s >> 1) / SEGS * 0.55);
        this.col[v] = 0.62 * fade; this.col[v + 1] = 0.92 * fade; this.col[v + 2] = fade;
      }
      g.visible = true;
      g.position.set((b.sx + b.ex) * 0.5, (b.sy + b.ey) * 0.5, (b.sz + b.ez) * 0.5);
      g.scale.setScalar(0.5 + 0.5 * (1 - k));
      g.material.opacity = 0.75 * (1 - k);
      this.dirty = true;
    }
    if (this.dirty) {
      this.geo.attributes.position.needsUpdate = true;
      this.geo.attributes.color.needsUpdate = true;
      this.dirty = false;
    }
  }

  dispose(): void {
    this.geo.dispose(); this.mat.dispose();
    for (const g of this.glows) g.material.dispose();
    this.glows.length = 0;
  }
}

// ── 空气中的水汽 / 尘埃 ─────────────────────────────────────────────
export class Motes {
  readonly points: THREE.Points;
  private mat: THREE.ShaderMaterial;

  constructor(count: number, lampPositions: THREE.Vector3[]) {
    const seed = new Float32Array(count * 4);
    const pos = new Float32Array(count * 3);
    for (let i = 0; i < count; i++) seed.set([Math.random(), Math.random(), Math.random(), Math.random()], i * 4);
    const g = new THREE.BufferGeometry();
    g.setAttribute('position', new THREE.BufferAttribute(pos, 3));
    g.setAttribute('aSeed', new THREE.BufferAttribute(seed, 4));
    const lamps = lampPositions.slice(0, 12);
    while (lamps.length < 12) lamps.push(new THREE.Vector3(0, -999, 0));
    this.mat = new THREE.ShaderMaterial({
      uniforms: {
        uTime: { value: 0 }, uCenter: { value: new THREE.Vector3() }, uBox: { value: new THREE.Vector3(30, 4.5, 30) },
        uLamps: { value: lamps }, uPx: WeatherUniforms.uPxPerUnit, uIntensity: { value: 1 },
      },
      vertexShader: `
        attribute vec4 aSeed; uniform float uTime, uPx; uniform vec3 uCenter, uBox; uniform vec3 uLamps[12];
        varying float vLit;
        void main(){
          vec3 p = aSeed.xyz * uBox;
          p.x += sin(uTime * 0.13 + aSeed.w * 40.0) * 0.9 + uTime * 0.12;
          p.y += sin(uTime * 0.21 + aSeed.w * 17.0) * 0.35;
          p.z += cos(uTime * 0.11 + aSeed.w * 29.0) * 0.9 + uTime * 0.05;
          p = mod(p, uBox);
          p.xz = uCenter.xz + mod(p.xz - uCenter.xz + uBox.xz * 0.5, uBox.xz) - uBox.xz * 0.5;
          p.y += 0.25;
          float lit = 0.0;
          for (int i = 0; i < 12; i++) { float d = distance(p, uLamps[i]); lit += smoothstep(4.5, 0.4, d); }
          vLit = min(lit, 1.4);
          gl_Position = projectionMatrix * modelViewMatrix * vec4(p, 1.0);
          gl_PointSize = max(1.0, uPx * (0.035 + aSeed.w * 0.045));
        }`,
      fragmentShader: `
        varying float vLit; uniform float uIntensity;
        void main(){
          vec3 c = mix(vec3(0.22, 0.42, 0.40), vec3(1.0, 0.8, 0.55), min(1.0, vLit));
          gl_FragColor = vec4(c, (0.05 + vLit * 0.5) * uIntensity);
        }`,
      transparent: true, depthWrite: false, blending: THREE.AdditiveBlending,
    });
    this.points = new THREE.Points(g, this.mat);
    this.points.frustumCulled = false;
    this.points.renderOrder = 5;
  }

  update(t: number, center: THREE.Vector3): void {
    this.mat.uniforms.uTime.value = t;
    (this.mat.uniforms.uCenter.value as THREE.Vector3).copy(center);
  }

  dispose(): void {
    this.points.geometry.dispose();
    this.mat.dispose();
  }
}
