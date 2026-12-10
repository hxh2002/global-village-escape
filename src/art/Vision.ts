/**
 * Vision.ts — 有限视野（战争迷雾）
 *
 * 只做视觉表现：玩法侧的"谁看得见谁"仍由 GameLogic.updateVisibility 决定，
 * 这里只是把同一套视线规则画成一张遮罩贴图，交给 PostFX 压暗视野外的画面。
 *
 * 贴图两个通道：
 *   r = 当前可见（按视线，30Hz 刷新 + 时间平滑）
 *   g = 记忆（曾经看到过的范围，取 r 的历史最大值）
 * 规则与 GameLogic 一致：near 以内无条件可见；near..far 之间被"挡视线"的障碍挡住。
 * 射线撞到障碍后会把它整块点亮（否则屋顶会黑掉），穿出障碍即停。
 */
import * as THREE from 'three';
import { WORLD, sightBlocked } from '../world/MapData';

const N = 232;                                   // 0.25 世界单位 / 格
const CELL = (WORLD.max - WORLD.min) / N;
const RAYS = 720;                                // 远端相邻射线间距 < 0.25，栅格不会漏格
const STEP = 0.2;

export class Vision {
  readonly texture: THREE.DataTexture;
  private readonly vis = new Float32Array(N * N);
  private readonly mem = new Float32Array(N * N);
  private readonly next = new Float32Array(N * N);
  private readonly data = new Uint8Array(N * N * 4);
  private acc = 1;

  constructor() {
    this.texture = new THREE.DataTexture(this.data, N, N, THREE.RGBAFormat);
    this.texture.minFilter = THREE.LinearFilter;
    this.texture.magFilter = THREE.LinearFilter;
    this.texture.wrapS = this.texture.wrapT = THREE.ClampToEdgeWrapping;
    this.texture.needsUpdate = true;
  }

  /** 世界坐标 → 遮罩 uv 的换算参数（PostFX 用） */
  get rect() { return { minX: WORLD.min, minZ: WORLD.min, sizeX: WORLD.max - WORLD.min, sizeZ: WORLD.max - WORLD.min }; }

  /** 每帧调用；观察者位置 (px, pz)，near 内无条件可见，far 内按视线可见 */
  update(dt: number, px: number, pz: number, near: number, far: number) {
    this.acc += dt;
    if (this.acc < 1 / 30) return;                // 视野 30Hz 刷新足够，射线不必每帧都跑
    this.acc = 0;
    const next = this.next;
    next.fill(0);
    for (let i = 0; i < RAYS; i++) {
      const a = (i / RAYS) * Math.PI * 2;
      const dx = Math.cos(a), dz = Math.sin(a);
      let inBlock = false;
      for (let r = 0; r <= far; r += STEP) {
        const x = px + dx * r, z = pz + dz * r;
        const gx = Math.floor((x - WORLD.min) / CELL), gz = Math.floor((z - WORLD.min) / CELL);
        if (gx < 0 || gz < 0 || gx >= N || gz >= N) break;
        next[gz * N + gx] = 1;
        // 撞上障碍：继续把整块障碍点亮；穿出障碍后停下。
        // near 以内不做遮挡（与 GameLogic 的"近身无条件可见"一致），但仍要记录"已经穿过障碍"，
        // 否则射线会从墙里穿出去把墙后的整片区域都点亮
        if (sightBlocked(x, z)) inBlock = true;
        else if (inBlock && r > near) break;
      }
    }
    // 时间平滑 + 记忆
    const vis = this.vis, mem = this.mem, data = this.data;
    for (let i = 0; i < N * N; i++) {
      const v = vis[i] + (next[i] - vis[i]) * 0.35;
      vis[i] = v;
      if (v > mem[i]) mem[i] = v;
      const o = i * 4;
      data[o] = v * 255; data[o + 1] = mem[i] * 255; data[o + 2] = 0; data[o + 3] = 255;
    }
    this.texture.needsUpdate = true;
  }

  /** 新一局：清空记忆 */
  reset() {
    this.vis.fill(0); this.mem.fill(0); this.data.fill(0);
    this.acc = 1;
    this.texture.needsUpdate = true;
  }

  dispose() { this.texture.dispose(); }
}
