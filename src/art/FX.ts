/**
 * FX.ts — 氛围与特效
 *  - Rain：顶点着色器驱动的雨丝（围绕镜头焦点循环），被路灯照亮时更亮
 *  - Ripples：地面雨滴涟漪（实例化，着色器动画）
 *  - Halos：每个发光体的软光晕 sprite（即使未分到真实光源也能读出"这里有灯"）
 *  - LightCones：路灯下雨中的体积光锥
 *  - Burst / Ring / Flash：一次性事件特效（任务完成火花、点名扫描波、受击冲击）
 */
import * as THREE from 'three';
import type { Emitter } from '../world/WorldBuilder';

// ── 共用：径向渐变贴图 ───────────────────────────────────────────────
let radialTex: THREE.Texture | null = null;
function radial(): THREE.Texture {
  if (radialTex) return radialTex;
  const c = document.createElement('canvas'); c.width = c.height = 64;
  const g = c.getContext('2d')!;
  const grd = g.createRadialGradient(32, 32, 0, 32, 32, 32);
  grd.addColorStop(0, 'rgba(255,255,255,1)'); grd.addColorStop(0.25, 'rgba(255,255,255,0.55)');
  grd.addColorStop(0.6, 'rgba(255,255,255,0.12)'); grd.addColorStop(1, 'rgba(255,255,255,0)');
  g.fillStyle = grd; g.fillRect(0, 0, 64, 64);
  radialTex = new THREE.CanvasTexture(c);
  return radialTex;
}

// ── 雨 ──────────────────────────────────────────────────────────────
export class Rain {
  readonly mesh: THREE.LineSegments;
  private mat: THREE.ShaderMaterial;
  constructor(count: number, lampPositions: THREE.Vector3[]) {
    const pos = new Float32Array(count * 2 * 3);
    const seed = new Float32Array(count * 2 * 4);
    for (let i = 0; i < count; i++) {
      const x = Math.random(), y = Math.random(), z = Math.random(), s = Math.random();
      for (let k = 0; k < 2; k++) {
        pos.set([0, k, 0], (i * 2 + k) * 3);       // y 分量 0/1 标记雨丝头尾
        seed.set([x, y, z, s], (i * 2 + k) * 4);
      }
    }
    const g = new THREE.BufferGeometry();
    g.setAttribute('position', new THREE.BufferAttribute(pos, 3));
    g.setAttribute('aSeed', new THREE.BufferAttribute(seed, 4));
    const lamps = lampPositions.slice(0, 12);
    while (lamps.length < 12) lamps.push(new THREE.Vector3(0, -999, 0));
    this.mat = new THREE.ShaderMaterial({
      uniforms: {
        uTime: { value: 0 }, uCenter: { value: new THREE.Vector3() }, uBox: { value: new THREE.Vector3(34, 16, 34) },
        uWind: { value: new THREE.Vector2(0.9, 0.35) }, uLamps: { value: lamps }, uIntensity: { value: 1 },
      },
      vertexShader: `
        attribute vec4 aSeed; uniform float uTime; uniform vec3 uCenter; uniform vec3 uBox; uniform vec2 uWind;
        uniform vec3 uLamps[12]; varying float vLit; varying float vA;
        void main(){
          float speed = 15.0 + aSeed.w * 6.0;
          float y = mod(aSeed.y * uBox.y - uTime * speed, uBox.y);
          vec3 p = vec3(aSeed.x * uBox.x, y, aSeed.z * uBox.z);
          // 以镜头焦点为中心循环平铺
          p.xz = uCenter.xz + mod(p.xz - uCenter.xz + uBox.xz * 0.5, uBox.xz) - uBox.xz * 0.5;
          p.xz += uWind * (uBox.y - y) * 0.06;
          float len = 0.55 + aSeed.w * 0.35;
          p += vec3(uWind.x * 0.06, 1.0, uWind.y * 0.06) * position.y * len;
          float lit = 0.0;
          for (int i = 0; i < 12; i++) { float d = distance(p, uLamps[i]); lit += smoothstep(5.5, 0.5, d); }
          vLit = min(lit, 1.5);
          vA = position.y;
          gl_Position = projectionMatrix * modelViewMatrix * vec4(p, 1.0);
        }`,
      fragmentShader: `
        varying float vLit; varying float vA; uniform float uIntensity;
        void main(){
          vec3 base = vec3(0.42, 0.5, 0.58) * 0.35;
          vec3 lit = vec3(1.0, 0.78, 0.5) * vLit * 1.1;
          float a = (0.18 + vLit * 0.35) * (0.35 + vA * 0.65) * uIntensity;
          gl_FragColor = vec4(base + lit, a);
        }`,
      transparent: true, depthWrite: false, blending: THREE.AdditiveBlending,
    });
    this.mesh = new THREE.LineSegments(g, this.mat);
    this.mesh.frustumCulled = false;
    this.mesh.renderOrder = 5;
  }
  update(t: number, center: THREE.Vector3) {
    this.mat.uniforms.uTime.value = t;
    (this.mat.uniforms.uCenter.value as THREE.Vector3).copy(center);
  }
  dispose() { this.mesh.geometry.dispose(); this.mat.dispose(); }
}

// ── 地面涟漪 ────────────────────────────────────────────────────────
export class Ripples {
  readonly mesh: THREE.InstancedMesh;
  private mat: THREE.ShaderMaterial;
  constructor(count: number) {
    const geo = new THREE.PlaneGeometry(1, 1);
    geo.rotateX(-Math.PI / 2);
    const phase = new Float32Array(count);
    for (let i = 0; i < count; i++) phase[i] = Math.random();
    geo.setAttribute('aPhase', new THREE.InstancedBufferAttribute(phase, 1));
    this.mat = new THREE.ShaderMaterial({
      uniforms: { uTime: { value: 0 }, uCenter: { value: new THREE.Vector3() } },
      vertexShader: `
        attribute float aPhase; uniform float uTime; uniform vec3 uCenter; varying vec2 vUv; varying float vT;
        float h(float n){ return fract(sin(n) * 43758.5453); }
        void main(){
          float cyc = uTime * 1.6 + aPhase * 17.0;
          float id = floor(cyc); vT = fract(cyc);
          vec2 off = vec2(h(id * 1.3 + aPhase * 91.0), h(id * 2.7 + aPhase * 37.0)) * 30.0 - 15.0;
          vec3 p = position * (0.12 + vT * 0.32);
          p.xz += uCenter.xz + off; p.y += 0.03;
          vUv = uv;
          gl_Position = projectionMatrix * modelViewMatrix * vec4(p, 1.0);
        }`,
      fragmentShader: `
        varying vec2 vUv; varying float vT;
        void main(){
          float r = length(vUv - 0.5) * 2.0;
          float ring = smoothstep(0.08, 0.0, abs(r - 0.85)) * (1.0 - vT);
          gl_FragColor = vec4(vec3(0.55, 0.62, 0.66), ring * 0.16);
        }`,
      transparent: true, depthWrite: false, blending: THREE.AdditiveBlending,
    });
    this.mesh = new THREE.InstancedMesh(geo, this.mat, count);
    const m = new THREE.Matrix4();
    for (let i = 0; i < count; i++) this.mesh.setMatrixAt(i, m);
    this.mesh.frustumCulled = false;
  }
  update(t: number, center: THREE.Vector3) {
    this.mat.uniforms.uTime.value = t;
    (this.mat.uniforms.uCenter.value as THREE.Vector3).copy(center);
  }
  dispose() { this.mesh.geometry.dispose(); this.mat.dispose(); }
}

// ── 发光体光晕 + 光锥 ───────────────────────────────────────────────
export class Halos {
  readonly group = new THREE.Group();
  private items: { em: Emitter; sprite: THREE.Sprite; cone: THREE.Mesh | null; base: number }[] = [];
  constructor(emitters: Emitter[]) {
    const coneGeo = new THREE.ConeGeometry(2.1, 3.9, 16, 1, true);
    coneGeo.translate(0, -1.95, 0);
    // 光锥：顶部亮、底部淡，加法混合
    const coneMat = new THREE.ShaderMaterial({
      uniforms: { uColor: { value: new THREE.Color(0xffb867) } },
      vertexShader: `varying float vY; varying vec3 vN; varying vec3 vV;
        void main(){ vY = position.y; vec4 mv = modelViewMatrix * vec4(position, 1.0); vN = normalize(normalMatrix * normal); vV = normalize(-mv.xyz); gl_Position = projectionMatrix * mv; }`,
      fragmentShader: `uniform vec3 uColor; varying float vY; varying vec3 vN; varying vec3 vV;
        void main(){ float fall = smoothstep(-3.9, 0.0, vY); float edge = pow(abs(dot(vN, vV)), 1.5);
          gl_FragColor = vec4(uColor * 0.55, fall * fall * edge * 0.16); }`,
      transparent: true, depthWrite: false, blending: THREE.AdditiveBlending, side: THREE.DoubleSide,
    });
    for (const em of emitters) {
      const m = new THREE.SpriteMaterial({ map: radial(), color: em.color.clone(), transparent: true, depthWrite: false, blending: THREE.AdditiveBlending, opacity: 0.55 });
      m.toneMapped = false;
      const s = new THREE.Sprite(m);
      const size = em.id.startsWith('lamp') ? 2.2 : em.id === 'beacon' ? 1.4 : em.id.startsWith('task') ? 1.1 : 1.6;
      s.scale.setScalar(size);
      s.position.set(em.x, em.y + (em.id.startsWith('lamp') ? 0.15 : 0), em.z);
      s.renderOrder = 6;
      this.group.add(s);
      let cone: THREE.Mesh | null = null;
      if (em.id.startsWith('lamp') || em.id.startsWith('platform') || em.id === 'station_porch') {
        cone = new THREE.Mesh(coneGeo, coneMat);
        cone.position.set(em.x, em.y + 0.05, em.z);
        cone.renderOrder = 4;
        this.group.add(cone);
      }
      this.items.push({ em, sprite: s, cone, base: size });
    }
  }
  /** 同步发光体亮度/颜色（闪烁、开关） */
  update(levels: Map<Emitter, number>) {
    for (const it of this.items) {
      const k = levels.get(it.em) ?? (it.em.on ? 1 : 0);
      const m = it.sprite.material;
      m.color.copy(it.em.color);
      m.opacity = 0.55 * Math.min(1.4, k);
      it.sprite.visible = k > 0.02;
      if (it.cone) it.cone.visible = k > 0.2;
    }
  }
  dispose() { this.items.forEach(i => i.sprite.material.dispose()); }
}

// ── 一次性特效 ──────────────────────────────────────────────────────
interface Live { obj: THREE.Object3D; t: number; dur: number; tick: (k: number, dt: number) => void; dispose: () => void }

export class Effects {
  readonly group = new THREE.Group();
  private live: Live[] = [];

  /** 设施完成：暖色火花 + 纸带飞散 */
  burst(x: number, y: number, z: number, color = 0xffd27a, n = 26) {
    const geo = new THREE.BufferGeometry();
    const pos = new Float32Array(n * 3), vel: THREE.Vector3[] = [];
    for (let i = 0; i < n; i++) { pos.set([x, y, z], i * 3); vel.push(new THREE.Vector3((Math.random() - 0.5) * 4, 2 + Math.random() * 3.5, (Math.random() - 0.5) * 4)); }
    geo.setAttribute('position', new THREE.BufferAttribute(pos, 3));
    const mat = new THREE.PointsMaterial({ color, size: 0.12, transparent: true, depthWrite: false, blending: THREE.AdditiveBlending });
    mat.toneMapped = false;
    const pts = new THREE.Points(geo, mat);
    this.add(pts, 1.4, (k, dt) => {
      const a = geo.attributes.position as THREE.BufferAttribute;
      for (let i = 0; i < n; i++) {
        vel[i].y -= 9 * dt;
        a.setXYZ(i, a.getX(i) + vel[i].x * dt, Math.max(0.05, a.getY(i) + vel[i].y * dt), a.getZ(i) + vel[i].z * dt);
        if (a.getY(i) <= 0.05) vel[i].multiplyScalar(0.5).setY(Math.abs(vel[i].y) * 0.3);
      }
      a.needsUpdate = true;
      mat.opacity = 1 - k;
      mat.color.setHex(color).multiplyScalar(2.2 * (1 - k * 0.7));
    }, () => { geo.dispose(); mat.dispose(); });
  }

  /** 地面扩散环（点名扫描、闸门开启、拘束） */
  ring(x: number, z: number, radius: number, color: number, dur = 1.2, width = 0.25) {
    const geo = new THREE.RingGeometry(0.92, 1.0, 64);
    geo.rotateX(-Math.PI / 2);
    const mat = new THREE.MeshBasicMaterial({ color, transparent: true, depthWrite: false, blending: THREE.AdditiveBlending, side: THREE.DoubleSide });
    mat.toneMapped = false;
    const m = new THREE.Mesh(geo, mat);
    m.position.set(x, 0.08, z);
    this.add(m, dur, k => {
      const r = 0.3 + (radius - 0.3) * (1 - Math.pow(1 - k, 3));
      m.scale.set(r, 1, r);
      mat.opacity = (1 - k) * 0.9;
      mat.color.setHex(color).multiplyScalar(1.8);
      void width;
    }, () => { geo.dispose(); mat.dispose(); });
  }

  /** 受击：短促的冲击闪光 + 水花 */
  impact(x: number, z: number) {
    const s = new THREE.Sprite(new THREE.SpriteMaterial({ map: radial(), color: 0xdff6f4, transparent: true, depthWrite: false, blending: THREE.AdditiveBlending }));
    s.material.toneMapped = false;
    s.position.set(x, 1.1, z);
    this.add(s, 0.35, k => { s.scale.setScalar(0.6 + k * 2.2); s.material.opacity = (1 - k) * 0.9; }, () => s.material.dispose());
    this.burst(x, 0.3, z, 0x9fb8c4, 14);
  }

  /** 脚步水花 */
  splash(x: number, z: number, big: boolean) {
    const s = new THREE.Sprite(new THREE.SpriteMaterial({ map: radial(), color: 0x8fa4b0, transparent: true, depthWrite: false, blending: THREE.AdditiveBlending }));
    s.position.set(x, 0.08, z);
    const sz = big ? 0.9 : 0.55;
    this.add(s, 0.4, k => { s.scale.set(sz * (0.4 + k), sz * 0.35 * (0.4 + k), 1); s.material.opacity = (1 - k) * 0.35; }, () => s.material.dispose());
  }

  private add(obj: THREE.Object3D, dur: number, tick: (k: number, dt: number) => void, dispose: () => void) {
    this.group.add(obj);
    this.live.push({ obj, t: 0, dur, tick, dispose });
  }

  update(dt: number) {
    for (let i = this.live.length - 1; i >= 0; i--) {
      const l = this.live[i];
      l.t += dt;
      const k = Math.min(1, l.t / l.dur);
      l.tick(k, dt);
      if (k >= 1) { this.group.remove(l.obj); l.dispose(); this.live.splice(i, 1); }
    }
  }
  dispose() { this.live.forEach(l => l.dispose()); this.live = []; }
}

/** 角色脚下的软阴影 / 标记圈 */
export function blobTexture(): THREE.Texture { return radial(); }
