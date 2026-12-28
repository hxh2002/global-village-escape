/**
 * Vision.ts — 有限视野（战争迷雾）
 *
 * 只做视觉表现：玩法侧的"谁看得见谁"仍由 GameLogic.updateVisibility 决定，
 * 这里只是把同一套视线规则画成一张遮罩贴图，交给 PostFX 压暗视野外的画面。
 *
 * 贴图两个通道：
 *   r = 当前可见（按视线，30Hz 刷新 + 时间平滑）
 *   g = 记忆（曾经看到过的范围，取 r 的历史最大值）
 * 规则与 GameLogic 一致：所有距离都被"挡视线"的障碍挡住。
 * 射线撞到障碍后会把它整块点亮（否则屋顶会黑掉），穿出障碍即停。
 */
import * as THREE from 'three';
import { WORLD } from '../world/MapData';
import { N, castVision } from '../core/VisibilityGrid';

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
  readonly rect = { minX: WORLD.min, minZ: WORLD.min, sizeX: WORLD.max - WORLD.min, sizeZ: WORLD.max - WORLD.min };

  /** 每帧调用；观察者位置 (px, pz)，到达第一个障碍的背面即停止 */
  update(dt: number, px: number, pz: number, far: number) {
    this.acc += dt;
    if (this.acc < 1 / 30) return;                // 视野 30Hz 刷新足够，射线不必每帧都跑
    this.acc = 0;
    const next = this.next;
    castVision(next,px,pz,far);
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
