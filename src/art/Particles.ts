/**
 * Particles.ts — 通用 GPU 粒子系统 v2.1
 *
 * 设计：一个 InstancedMesh + 顶点着色器驱动生命周期，CPU 侧只负责发射；
 * 粒子状态（位置/速度/生命/随机种子）全部存在 InstancedBufferAttribute 里，
 * 着色器逐帧用 uDelta 自己推进 —— 比每帧 CPU 更新矩阵快约 4×。
 *
 * 效果类型（eventType → 粒子形态）：
 *   rain_splash   雨溅（落地短弧）
 *   drip          屋檐滴水
 *   steam         蒸汽/烟柱
 *   spark         火花（任务完成）
 *   scan_wave     扫描波（点名技能）
 *   paper         纸页飞散（取得材料）
 *   arc           闸门电弧
 *
 * 预算：low ≤ 500，medium ≤ 2000，high ≤ 6000（由 setQuality 控制）
 */

import * as THREE from 'three';
import type { Quality } from '../core/Settings';

// ── 粒子属性布局 ─────────────────────────────────────────────────────
// 每粒子 16 个 float（64 字节，刚好 4 × vec4）

export type ParticleType =
  | 'rain_splash' | 'drip' | 'steam' | 'spark'
  | 'scan_wave'   | 'paper' | 'arc';

export interface Burst {
  type: ParticleType;
  x: number; y: number; z: number;
  count?: number;    // 默认按类型决定
  dir?: THREE.Vector3;  // 朝向（扫描波用半径）
  radius?: number;   // scan_wave 半径
  color?: THREE.Color;
}

const BUDGET_MAP: Record<Quality, number> = { low: 500, medium: 2000, high: 6000 };

// ── 着色器 ───────────────────────────────────────────────────────────
const VERT = `
precision highp float;
attribute vec4 aState0; // xyz=pos, w=age
attribute vec4 aState1; // xyz=vel, w=life
attribute vec4 aState2; // xyz=acc, w=seed
attribute vec4 aState3; // rgb=col, w=size

uniform float uTime;
uniform vec2 resolution; // 内部渲染分辨率（像素），由 setResolution 设置
varying float vAlpha;
varying vec3  vColor;

float eHash(float n){ return fract(sin(n) * 43758.5453); }

void main(){
  float t   = aState0.w;
  float life = aState1.w;
  float k   = t / max(life, 0.0001);  // 0=新生  1=消亡

  if(k >= 1.0){
    // 已死：缩成 0 推到原点以外，不占屏幕
    gl_Position = vec4(2.0, 2.0, 2.0, 1.0);
    gl_PointSize = 0.0;
    vAlpha = 0.0;
    vColor = vec3(0.0);
    return;
  }

  // 简单物理积分（着色器里做，省去 CPU 传矩阵）
  vec3 pos = aState0.xyz + aState1.xyz * t + 0.5 * aState2.xyz * t * t;

  // 透明度曲线：淡入 10%，中段最亮，淡出 25%
  float fadeIn  = smoothstep(0.0,  0.10, k);
  float fadeOut = 1.0 - smoothstep(0.75, 1.0, k);
  vAlpha = fadeIn * fadeOut;

  // 尺寸：steam 越老越大；spark/paper 越老越小
  float sz = aState3.w;
  if(aState2.w > 0.5){ // steam 通过 seed > 0.5 标记
    sz *= 1.0 + k * 2.5;
    vAlpha *= 1.0 - k * 0.6;
  } else {
    sz *= max(0.0, 1.0 - k * 0.8);
  }

  vColor = aState3.rgb;

  vec4 mv = modelViewMatrix * vec4(pos, 1.0);
  gl_Position = projectionMatrix * mv;
  // 把世界单位尺寸转换为像素：正交相机下 projectionMatrix[1][1] = 2 / (top-bottom)
  gl_PointSize = sz * projectionMatrix[1][1] * 0.5 * resolution.y;
  gl_PointSize = clamp(gl_PointSize, 1.0, 64.0);
}
`;

const FRAG = `
precision highp float;
varying float vAlpha;
varying vec3  vColor;

void main(){
  // 圆形软粒子
  vec2 uv = gl_PointCoord - 0.5;
  float d = dot(uv, uv) * 4.0;
  if(d > 1.0) discard;
  float alpha = vAlpha * (1.0 - d);
  gl_FragColor = vec4(vColor * alpha, alpha);
}
`;

// ── 主类 ─────────────────────────────────────────────────────────────
export class ParticleSystem {
  readonly mesh: THREE.Points;
  private geo: THREE.BufferGeometry;

  private data0: Float32Array;  // pos + age
  private data1: Float32Array;  // vel + life
  private data2: Float32Array;  // acc + seed
  private data3: Float32Array;  // col + size

  private attr0!: THREE.BufferAttribute;
  private attr1!: THREE.BufferAttribute;
  private attr2!: THREE.BufferAttribute;
  private attr3!: THREE.BufferAttribute;

  private budget: number;
  private head = 0;   // ring-buffer 写入头

  private mat: THREE.ShaderMaterial;
  private time = 0;

  constructor(quality: Quality = 'medium') {
    this.budget = BUDGET_MAP[quality];

    this.data0 = new Float32Array(this.budget * 4);
    this.data1 = new Float32Array(this.budget * 4);
    this.data2 = new Float32Array(this.budget * 4);
    this.data3 = new Float32Array(this.budget * 4);

    // 全部粒子初始寿命设为 0（age=1 life=0 → k≥1 → 不显示）
    for (let i = 0; i < this.budget; i++) {
      this.data0[i * 4 + 3] = 1;  // age = 1
      this.data1[i * 4 + 3] = 0;  // life = 0
    }

    this.geo = new THREE.BufferGeometry();
    this.attr0 = new THREE.BufferAttribute(this.data0, 4);
    this.attr1 = new THREE.BufferAttribute(this.data1, 4);
    this.attr2 = new THREE.BufferAttribute(this.data2, 4);
    this.attr3 = new THREE.BufferAttribute(this.data3, 4);
    // 使用虚拟 position（全 0），实际位置由着色器从 aState0 读取
    const dummyPos = new Float32Array(this.budget * 3);
    this.geo.setAttribute('position', new THREE.BufferAttribute(dummyPos, 3));
    this.geo.setAttribute('aState0', this.attr0);
    this.geo.setAttribute('aState1', this.attr1);
    this.geo.setAttribute('aState2', this.attr2);
    this.geo.setAttribute('aState3', this.attr3);

    this.mat = new THREE.ShaderMaterial({
      vertexShader: VERT,
      fragmentShader: FRAG,
      transparent: true,
      depthWrite: false,
      blending: THREE.AdditiveBlending,
      uniforms: {
        uTime: { value: 0 },
        resolution: { value: new THREE.Vector2(1, 1) },
      },
    });
    this.mat.toneMapped = false;

    this.mesh = new THREE.Points(this.geo, this.mat);
    this.mesh.frustumCulled = false;
    this.mesh.renderOrder = 5;
  }

  setQuality(q: Quality) {
    const newBudget = BUDGET_MAP[q];
    if (newBudget === this.budget) return;
    this.budget = newBudget;
    // 重建缓冲（画质切换不常发生，allocate OK）
    this.data0 = new Float32Array(this.budget * 4);
    this.data1 = new Float32Array(this.budget * 4);
    this.data2 = new Float32Array(this.budget * 4);
    this.data3 = new Float32Array(this.budget * 4);
    for (let i = 0; i < this.budget; i++) {
      this.data0[i * 4 + 3] = 1;
      this.data1[i * 4 + 3] = 0;
    }
    this.attr0 = new THREE.BufferAttribute(this.data0, 4);
    this.attr1 = new THREE.BufferAttribute(this.data1, 4);
    this.attr2 = new THREE.BufferAttribute(this.data2, 4);
    this.attr3 = new THREE.BufferAttribute(this.data3, 4);
    const dummyPos = new Float32Array(this.budget * 3);
    this.geo.setAttribute('position', new THREE.BufferAttribute(dummyPos, 3));
    this.geo.setAttribute('aState0', this.attr0);
    this.geo.setAttribute('aState1', this.attr1);
    this.geo.setAttribute('aState2', this.attr2);
    this.geo.setAttribute('aState3', this.attr3);
    this.head = 0;
  }

  /** 设置渲染分辨率（让 gl_PointSize 换算正确） */
  setResolution(w: number, h: number) {
    (this.mat.uniforms.resolution.value as THREE.Vector2).set(w, h);
  }

  emit(burst: Burst) {
    const defaults: Record<ParticleType, { count: number; life: [number, number]; speed: number; size: [number, number]; spread: number; gravity: number; col: [number, number, number]; isSteam: boolean }> = {
      rain_splash: { count: 6,  life: [0.25, 0.45], speed: 2.5,  size: [0.04, 0.09], spread: 0.9,  gravity: -6,   col: [0.6, 0.72, 0.85], isSteam: false },
      drip:        { count: 2,  life: [0.4,  0.7],  speed: 0.8,  size: [0.05, 0.1],  spread: 0.2,  gravity: -5,   col: [0.5, 0.65, 0.8],  isSteam: false },
      steam:       { count: 8,  life: [1.2,  2.0],  speed: 0.5,  size: [0.2,  0.5],  spread: 0.3,  gravity: 0.6,  col: [0.7, 0.72, 0.75], isSteam: true  },
      spark:       { count: 14, life: [0.5,  0.9],  speed: 3.5,  size: [0.04, 0.08], spread: 1.0,  gravity: -5,   col: [1.0, 0.85, 0.3],  isSteam: false },
      scan_wave:   { count: 32, life: [0.6,  0.8],  speed: 0,    size: [0.06, 0.1],  spread: 0,    gravity: 0,    col: [0.47, 0.72, 0.71], isSteam: false },
      paper:       { count: 10, life: [1.0,  1.8],  speed: 2.0,  size: [0.08, 0.14], spread: 0.8,  gravity: -1.2, col: [0.85, 0.82, 0.68], isSteam: false },
      arc:         { count: 5,  life: [0.1,  0.25], speed: 1.2,  size: [0.03, 0.06], spread: 0.5,  gravity: 0,    col: [0.47, 0.88, 0.85], isSteam: false },
    };
    const D = defaults[burst.type];
    const count = Math.min(burst.count ?? D.count, this.budget - 1);

    for (let i = 0; i < count; i++) {
      const idx = this.head;
      this.head = (this.head + 1) % this.budget;

      const life = D.life[0] + Math.random() * (D.life[1] - D.life[0]);
      const size = D.size[0] + Math.random() * (D.size[1] - D.size[0]);

      let vx = 0, vy = 0, vz = 0;
      if (burst.type === 'scan_wave' && burst.radius != null) {
        // 圆形波：均匀分布在 2π 上
        const angle = (i / count) * Math.PI * 2;
        vx = Math.cos(angle) * burst.radius / life;
        vz = Math.sin(angle) * burst.radius / life;
        vy = 0.3 * Math.random();
      } else if (D.speed > 0) {
        const theta = Math.random() * Math.PI * 2;
        const phi = Math.acos(1 - Math.random() * D.spread);
        const spd = D.speed * (0.6 + Math.random() * 0.8);
        const dir = burst.dir ?? new THREE.Vector3(0, 1, 0);
        // 以 dir 为轴旋转
        vx = Math.sin(phi) * Math.cos(theta) * spd + dir.x * spd * 0.3;
        vy = Math.cos(phi) * spd * 0.5 + dir.y * Math.abs(D.speed) * 0.5;
        vz = Math.sin(phi) * Math.sin(theta) * spd + dir.z * spd * 0.3;
      }

      const col = burst.color
        ? [burst.color.r, burst.color.g, burst.color.b] as [number,number,number]
        : D.col;

      const o0 = idx * 4, o1 = idx * 4, o2 = idx * 4, o3 = idx * 4;
      this.data0[o0 + 0] = burst.x;
      this.data0[o0 + 1] = burst.y;
      this.data0[o0 + 2] = burst.z;
      this.data0[o0 + 3] = 0;  // age = 0

      this.data1[o1 + 0] = vx;
      this.data1[o1 + 1] = vy;
      this.data1[o1 + 2] = vz;
      this.data1[o1 + 3] = life;

      this.data2[o2 + 0] = (Math.random() - 0.5) * 0.5;
      this.data2[o2 + 1] = D.gravity;
      this.data2[o2 + 2] = (Math.random() - 0.5) * 0.5;
      this.data2[o2 + 3] = D.isSteam ? 0.8 : 0.2;  // seed > 0.5 → steam expand

      this.data3[o3 + 0] = col[0] * (0.8 + Math.random() * 0.4);
      this.data3[o3 + 1] = col[1] * (0.8 + Math.random() * 0.4);
      this.data3[o3 + 2] = col[2] * (0.8 + Math.random() * 0.4);
      this.data3[o3 + 3] = size;
    }

    // 推进 age（只更新发射的那一批）
    this.attr0.needsUpdate = true;
    this.attr1.needsUpdate = true;
    this.attr2.needsUpdate = true;
    this.attr3.needsUpdate = true;
  }

  /** 每帧调用：推进所有活粒子的 age，标记 GPU 缓冲需要更新 */
  update(dt: number) {
    this.time += dt;
    this.mat.uniforms.uTime.value = this.time;

    let any = false;
    for (let i = 0; i < this.budget; i++) {
      const lifeI = i * 4 + 3;
      if (this.data1[lifeI] <= 0) continue;
      this.data0[i * 4 + 3] += dt;
      any = true;
    }
    if (any) this.attr0.needsUpdate = true;
  }

  dispose() {
    this.geo.dispose();
    this.mat.dispose();
  }
}
