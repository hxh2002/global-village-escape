/**
 * GameRenderer.ts — 核心渲染器
 * 整合场景、相机、光照、后处理、地图、角色
 * 主循环驱动，与 React 层通过事件/状态解耦
 */
import * as THREE from 'three';
import { CameraRig } from '../core/CameraRig';
import { LightingSystem } from '../art/LightingSystem';
import { PostProcessor } from '../art/PostProcessing';
import { buildVillageMap, activateExit } from '../maps/Map_Village';
import {
  buildLinQiu, buildMara, buildChenShoushi, buildElias, buildCustodian,
} from '../art/CharacterModels';

export interface PlayerState {
  id: string;
  x: number;
  z: number;
  rot: number;
  role: 'civilian' | 'custodian';
  name: string;
  state: 'ok' | 'down' | 'captured' | 'escaped';
}

export class GameRenderer {
  canvas: HTMLCanvasElement;
  renderer: THREE.WebGLRenderer;
  scene: THREE.Scene;
  clock: THREE.Clock;
  rig: CameraRig;
  lighting: LightingSystem;
  post: PostProcessor;

  private playerMeshes = new Map<string, THREE.Group>();
  private animMixers: THREE.AnimationMixer[] = [];
  private rafId = 0;
  private tasksDone = new Set<string>();
  private staticWarning = 0;

  // 外部回调
  onStaticWarning?: (strength: number) => void;

  constructor(canvas: HTMLCanvasElement) {
    this.canvas = canvas;

    this.renderer = new THREE.WebGLRenderer({
      canvas,
      antialias: true,
      powerPreference: 'high-performance',
    });
    this.renderer.setPixelRatio(Math.min(window.devicePixelRatio, 2));
    this.renderer.shadowMap.enabled = true;
    this.renderer.shadowMap.type = THREE.PCFSoftShadowMap;
    this.renderer.outputColorSpace = THREE.SRGBColorSpace;
    this.renderer.toneMapping = THREE.ACESFilmicToneMapping;
    this.renderer.toneMappingExposure = 1.05;

    this.scene = new THREE.Scene();
    this.clock = new THREE.Clock();

    const aspect = canvas.clientWidth / Math.max(1, canvas.clientHeight);
    this.rig = new CameraRig(aspect);

    this.lighting = new LightingSystem(this.scene, this.renderer);
    this.lighting.applyTheme('industrial_night', true);

    this.post = new PostProcessor(this.renderer, this.scene, this.rig.camera);
    this.post.set({ scanlineStrength: 0.25, grainStrength: 0.35, saturation: 0.9, vignette: 0.55 });

    // 地图
    buildVillageMap(this.scene);

    this.onResize();
    window.addEventListener('resize', () => this.onResize());
  }

  // ── 玩家管理 ────────────────────────────────────────────────

  spawnPlayer(ps: PlayerState) {
    if (this.playerMeshes.has(ps.id)) return;

    let mesh: THREE.Group;
    if (ps.role === 'custodian') {
      mesh = buildCustodian();
    } else {
      const builders = [buildLinQiu, buildMara, buildChenShoushi, buildElias];
      const idx = parseInt(ps.id.replace(/\D/g, '').slice(-1) || '0', 10) % 4;
      mesh = builders[idx]();
    }
    mesh.position.set(ps.x, 0, ps.z);
    mesh.rotation.y = ps.rot;
    this.scene.add(mesh);
    this.playerMeshes.set(ps.id, mesh);
  }

  removePlayer(id: string) {
    const m = this.playerMeshes.get(id);
    if (m) { this.scene.remove(m); this.playerMeshes.delete(id); }
  }

  updatePlayer(ps: PlayerState) {
    const mesh = this.playerMeshes.get(ps.id);
    if (!mesh) { this.spawnPlayer(ps); return; }

    // 平滑插值位移
    mesh.position.lerp(new THREE.Vector3(ps.x, 0, ps.z), 0.25);

    // 旋转
    const targetQ = new THREE.Quaternion().setFromEuler(new THREE.Euler(0, ps.rot, 0));
    mesh.quaternion.slerp(targetQ, 0.2);

    // 被拘束时下沉+变暗
    if (ps.state === 'captured') {
      mesh.position.y = Math.max(-0.5, mesh.position.y - 0.02);
    } else {
      mesh.position.y = 0;
    }
  }

  followPlayer(id: string) {
    const mesh = this.playerMeshes.get(id);
    if (mesh) {
      this.rig.setTarget(mesh.position.x, mesh.position.y, mesh.position.z);
    }
  }

  // ── 游戏事件响应 ────────────────────────────────────────────

  taskCompleted(taskId: string) {
    this.tasksDone.add(taskId);
    // 任务完成 4/6 时开启出口
    if (this.tasksDone.size >= 4) {
      activateExit(this.scene, 'exit_a');
      activateExit(this.scene, 'exit_b');
    }
  }

  setStaticWarning(strength: number) {
    this.staticWarning = Math.max(0, Math.min(1, strength));
    if (strength > 0.1) {
      this.post.triggerAlert(strength);
      this.lighting.applyTheme('custodian_alert');
    } else {
      this.post.clearAlert();
      this.lighting.applyTheme('industrial_night');
    }
    this.onStaticWarning?.(this.staticWarning);
  }

  setLucidity(value: number) {
    this.post.setLucidity(value);
  }

  // ── 主循环 ──────────────────────────────────────────────────

  start() {
    const loop = () => {
      this.rafId = requestAnimationFrame(loop);
      const dt = this.clock.getDelta();

      // 相机
      this.rig.update(dt);

      // 光照动画
      this.lighting.update(dt, this.clock);

      // 动画混合器
      for (const mx of this.animMixers) mx.update(dt);

      // 后处理渲染（内含 renderer.render）
      this.post.render();
    };
    this.clock.start();
    loop();
  }

  stop() {
    cancelAnimationFrame(this.rafId);
  }

  onResize() {
    const w = this.canvas.clientWidth;
    const h = this.canvas.clientHeight;
    this.renderer.setSize(w, h, false);
    this.rig.setAspect(w / Math.max(1, h));
  }

  dispose() {
    this.stop();
    this.lighting.dispose();
    this.post.dispose();
    this.renderer.dispose();
    window.removeEventListener('resize', () => this.onResize());
  }
}
