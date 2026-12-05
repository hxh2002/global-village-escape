/**
 * CameraRig.ts - 2.5D等距视角相机系统
 * 提取自voxel-tactics项目并适配移动端
 */
import * as THREE from 'three';

const DEG = Math.PI / 180;
export const FOV = 45; // 移动端使用稍大FOV
const TACTICAL_PITCH = 45 * DEG; // 45度俯视角
const MIN_DIST = 8;
const MAX_DIST = 50; // 移动端限制最大距离
const DEFAULT_DIST = 20;
const PITCH_MIN = 30 * DEG;
const PITCH_MAX = 70 * DEG;
const BASE_YAW = Math.PI / 4; // 默认45度旋转

export class CameraRig {
  camera: THREE.PerspectiveCamera;
  target: THREE.Vector3;
  yaw: number;
  yawTarget: number;
  distance: number;
  distanceTarget: number;
  pitchOffset: number;
  aspect: number;

  constructor(aspect = 1.6) {
    this.aspect = aspect;
    this.camera = new THREE.PerspectiveCamera(FOV, aspect, 0.1, 500);
    this.target = new THREE.Vector3(0, 0, 0);
    this.yaw = BASE_YAW;
    this.yawTarget = BASE_YAW;
    this.distance = DEFAULT_DIST;
    this.distanceTarget = DEFAULT_DIST;
    this.pitchOffset = 0;
    this.apply();
  }

  pitch(): number {
    return Math.max(PITCH_MIN, Math.min(PITCH_MAX, TACTICAL_PITCH + this.pitchOffset));
  }

  setTarget(x: number, y: number, z: number) {
    this.target.set(x, y, z);
  }

  rotate(angleRadians: number) {
    this.yawTarget += angleRadians;
  }

  zoom(factor: number) {
    this.distanceTarget = Math.max(MIN_DIST, Math.min(MAX_DIST, this.distanceTarget * factor));
  }

  update(dt: number) {
    // 平滑插值
    const ease = 1 - Math.exp(-8 * dt);
    this.yaw += (this.yawTarget - this.yaw) * ease;
    this.distance += (this.distanceTarget - this.distance) * ease;

    this.apply();
  }

  apply() {
    const p = this.pitch();
    const y = this.yaw;
    const d = this.distance;

    // 计算相机位置（等距视角）
    const offsetX = Math.sin(y) * Math.cos(p) * d;
    const offsetY = Math.sin(p) * d;
    const offsetZ = Math.cos(y) * Math.cos(p) * d;

    this.camera.position.set(
      this.target.x + offsetX,
      this.target.y + offsetY,
      this.target.z + offsetZ
    );

    this.camera.lookAt(this.target);
    this.camera.updateProjectionMatrix();
  }

  setAspect(aspect: number) {
    this.aspect = aspect;
    this.camera.aspect = aspect;
    this.camera.updateProjectionMatrix();
  }
}
