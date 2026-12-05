/**
 * LightingSystem.ts — 动态光照管理
 * 双主题：村镇白天（暖）/ 管制设施夜间（冷）
 * 支持主题过渡插值，处理路灯/监护者眼光/任务台发光动画
 */
import * as THREE from 'three';
import { LIGHTING_THEME } from '../style/palette';

type ThemeKey = keyof typeof LIGHTING_THEME;

export class LightingSystem {
  private scene: THREE.Scene;
  private sun: THREE.DirectionalLight;
  private hemi: THREE.HemisphereLight;
  private ambient: THREE.AmbientLight;
  private currentTheme: ThemeKey = 'village_day';
  private targetTheme: ThemeKey = 'village_day';
  private blendT = 1.0; // 1 = fully at target
  private blendDuration = 2.5; // seconds

  constructor(scene: THREE.Scene, _renderer: THREE.WebGLRenderer) {
    this.scene = scene;

    this.ambient = new THREE.AmbientLight(0xffffff, 0.3);
    this.scene.add(this.ambient);

    this.sun = new THREE.DirectionalLight(0xffffff, 1.5);
    this.sun.castShadow = true;
    this.sun.shadow.mapSize.set(1024, 1024);
    this.sun.shadow.camera.near = 1;
    this.sun.shadow.camera.far = 80;
    this.sun.shadow.camera.left = -30;
    this.sun.shadow.camera.right = 30;
    this.sun.shadow.camera.top = 30;
    this.sun.shadow.camera.bottom = -30;
    this.sun.shadow.bias = -0.0003;
    this.scene.add(this.sun);
    this.scene.add(this.sun.target);

    this.hemi = new THREE.HemisphereLight(0xffffff, 0x444444, 0.4);
    this.scene.add(this.hemi);

    this.applyTheme('village_day', true);
  }

  applyTheme(theme: ThemeKey, instant = false) {
    this.targetTheme = theme;
    this.blendT = instant ? 1.0 : 0.0;
    if (instant) this._setFromTheme(theme);
  }

  private _setFromTheme(theme: ThemeKey) {
    const T = LIGHTING_THEME[theme];
    this.ambient.color.set(T.ambient.color);
    this.ambient.intensity = T.ambient.intensity;
    this.sun.color.set(T.sun.color);
    this.sun.intensity = T.sun.intensity;
    const [sx, sy, sz] = T.sun.pos;
    this.sun.position.set(sx, sy, sz);
    this.sun.target.position.set(0, 0, 0);
    this.hemi.color.set(T.hemi_sky);
    this.hemi.groundColor.set(T.hemi_ground);
    this.hemi.intensity = T.hemi_int;
    this.scene.fog = new THREE.Fog(T.fog.color, T.fog.near, T.fog.far);
  }

  private _lerpColor(a: number, b: number, t: number): number {
    const ar = (a >> 16) & 0xff, ag = (a >> 8) & 0xff, ab = a & 0xff;
    const br = (b >> 16) & 0xff, bg = (b >> 8) & 0xff, bb = b & 0xff;
    const r = Math.round(ar + (br - ar) * t);
    const g = Math.round(ag + (bg - ag) * t);
    const bv = Math.round(ab + (bb - ab) * t);
    return (r << 16) | (g << 8) | bv;
  }

  update(dt: number, clock: THREE.Clock) {
    const elapsed = clock.getElapsedTime();

    // 主题混合
    if (this.blendT < 1.0) {
      this.blendT = Math.min(1.0, this.blendT + dt / this.blendDuration);
      const A = LIGHTING_THEME[this.currentTheme];
      const B = LIGHTING_THEME[this.targetTheme];
      const t = this.blendT;

      this.ambient.color.set(this._lerpColor(A.ambient.color, B.ambient.color, t));
      this.ambient.intensity = A.ambient.intensity + (B.ambient.intensity - A.ambient.intensity) * t;
      this.sun.color.set(this._lerpColor(A.sun.color, B.sun.color, t));
      this.sun.intensity = A.sun.intensity + (B.sun.intensity - A.sun.intensity) * t;
      this.hemi.color.set(this._lerpColor(A.hemi_sky, B.hemi_sky, t));
      this.hemi.groundColor.set(this._lerpColor(A.hemi_ground, B.hemi_ground, t));
      this.hemi.intensity = A.hemi_int + (B.hemi_int - A.hemi_int) * t;

      const fogA = A.fog.color, fogB = B.fog.color;
      const fogNear = A.fog.near + (B.fog.near - A.fog.near) * t;
      const fogFar  = A.fog.far  + (B.fog.far  - A.fog.far)  * t;
      this.scene.fog = new THREE.Fog(this._lerpColor(fogA, fogB, t), fogNear, fogFar);

      if (this.blendT >= 1.0) this.currentTheme = this.targetTheme;
    }

    // 广播塔红灯慢闪
    this.scene.traverse(obj => {
      if (obj.name === 'tower_beacon' && obj instanceof THREE.PointLight) {
        obj.intensity = 0.5 + 0.5 * Math.sin(elapsed * 1.4);
      }
      // 任务台激活时脉冲
      if (obj.name === 'task_light' && obj instanceof THREE.PointLight && obj.intensity > 0) {
        obj.intensity = 1.2 + 0.6 * Math.sin(elapsed * 3.5);
      }
      // 监护者眼睛随状态呼吸
      if (obj.name === 'custodian_principal') {
        obj.traverse(child => {
          if (child instanceof THREE.PointLight) {
            child.intensity = 1.0 + 0.4 * Math.sin(elapsed * 2.0);
          }
        });
      }
    });
  }

  /** 激活某个任务台的发光（找到最近的 task_light 并点亮） */
  activateConsole(consoleGroup: THREE.Group) {
    consoleGroup.traverse(obj => {
      if (obj.name === 'task_light' && obj instanceof THREE.PointLight) {
        obj.intensity = 1.5;
      }
    });
  }

  dispose() {
    this.scene.remove(this.ambient, this.sun, this.sun.target, this.hemi);
  }
}
