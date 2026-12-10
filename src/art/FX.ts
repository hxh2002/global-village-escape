/**
 * FX.ts — 氛围与特效
 *  - Rain：顶点着色器驱动的雨丝（围绕镜头焦点循环），被路灯照亮时更亮
 *  - Ripples：地面雨滴涟漪（实例化，着色器动画）
 *  - Halos：每个发光体的软光晕 sprite（即使未分到真实光源也能读出"这里有灯"）
 *  - LightCones：路灯下雨中的体积光锥
 *  - WindowLight：亮着的窗在地面投下的暖色光斑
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
    // 对齐到 8 单位网格：雨丝相对地面固定，不随镜头焦点漂移。
    const snap = 8;
    const sx = Math.round(center.x / snap) * snap;
    const sz = Math.round(center.z / snap) * snap;
    (this.mat.uniforms.uCenter.value as THREE.Vector3).set(sx, center.y, sz);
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
    // 光锥：顶部亮、底部淡，加法混合。亮度由 uK 连续驱动（不用 visible 硬切），
    // 否则灯一闪，光锥会整块突然出现/消失
    const coneMat = () => new THREE.ShaderMaterial({
      uniforms: { uColor: { value: new THREE.Color(0xffb867) }, uK: { value: 1 } },
      vertexShader: `varying float vY; varying vec3 vN; varying vec3 vV;
        void main(){ vY = position.y; vec4 mv = modelViewMatrix * vec4(position, 1.0); vN = normalize(normalMatrix * normal); vV = normalize(-mv.xyz); gl_Position = projectionMatrix * mv; }`,
      fragmentShader: `uniform vec3 uColor; uniform float uK; varying float vY; varying vec3 vN; varying vec3 vV;
        void main(){ float fall = smoothstep(-3.9, 0.0, vY); float edge = pow(abs(dot(vN, vV)), 1.5);
          gl_FragColor = vec4(uColor * 0.55, fall * fall * edge * 0.16 * smoothstep(0.0, 0.6, uK)); }`,
      transparent: true, depthWrite: false, blending: THREE.AdditiveBlending, side: THREE.DoubleSide,
    });
    for (const em of emitters) {
      const m = new THREE.SpriteMaterial({ map: radial(), color: em.color.clone(), transparent: true, depthWrite: false, blending: THREE.AdditiveBlending, opacity: 0.18 });
      m.toneMapped = false;
      const s = new THREE.Sprite(m);
      // 光晕只标记"这里有灯"，不扩散到邻近区域：路灯 1.0，其余更小
      const size = em.id.startsWith('lamp') ? 1.0 : em.id === 'beacon' ? 0.7 : em.id.startsWith('task') ? 0.6 : 0.8;
      s.scale.setScalar(size);
      s.position.set(em.x, em.y + (em.id.startsWith('lamp') ? 0.15 : 0), em.z);
      s.renderOrder = 6;
      this.group.add(s);
      let cone: THREE.Mesh | null = null;
      if (em.id.startsWith('lamp') || em.id.startsWith('platform') || em.id === 'station_porch') {
        cone = new THREE.Mesh(coneGeo, coneMat());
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
      m.opacity = 0.18 * Math.min(1.4, k);
      it.sprite.visible = k > 0.02;
      if (it.cone) {
        // 光锥亮度连续变化：只在完全不可见时才隐藏，避免出现/消失的硬切
        const u = (it.cone.material as THREE.ShaderMaterial).uniforms;
        (u.uColor.value as THREE.Color).copy(it.em.color);
        u.uK.value = k;
        it.cone.visible = k > 0.01;
      }
    }
  }
  dispose() {
    this.items.forEach(i => {
      i.sprite.material.dispose();
      (i.cone?.material as THREE.Material | undefined)?.dispose();
    });
  }
}

// ── 窗光：亮着的窗在地面投下的暖色光斑 ─────────────────────────────
/**
 * 每扇亮着的窗在墙脚外铺一块梯形光斑（带窗棂的十字暗条），加法混合。
 * 全部窗合并成一个网格、一个 draw call；窗明灭时光斑连续淡入淡出，不硬切。
 */
export class WindowLight {
  readonly mesh: THREE.Mesh;
  private readonly on: THREE.BufferAttribute;
  private readonly k: Float32Array;
  private readonly panes: THREE.Mesh[];
  private readonly mat: THREE.ShaderMaterial;

  constructor(panes: THREE.Mesh[], color = 0xffbe6e) {
    const n = panes.length;
    const pos = new Float32Array(n * 12), uv = new Float32Array(n * 8), seed = new Float32Array(n * 4);
    const idx = new Uint16Array(n * 6);
    this.k = new Float32Array(n);
    this.panes = panes;
    const p = new THREE.Vector3(), d = new THREE.Vector3();
    for (let i = 0; i < n; i++) {
      const pane = panes[i];
      pane.updateWorldMatrix(true, false);
      pane.getWorldPosition(p);
      pane.getWorldDirection(d);                 // 窗面法线（PlaneGeometry 的 +Z），即朝向屋外
      d.y = 0; d.normalize();
      const g = pane.geometry;
      if (!g.boundingBox) g.computeBoundingBox();
      const w = (g.boundingBox!.max.x - g.boundingBox!.min.x) * 1.2;
      const len = Math.min(3.4, Math.max(1.0, p.y * 1.15));   // 窗越高，光斑甩得越远
      const tx = d.z, tz = -d.x;
      const x0 = p.x + d.x * 0.05, z0 = p.z + d.z * 0.05;
      const c: [number, number, number, number][] = [
        [x0 - tx * w * 0.5, z0 - tz * w * 0.5, 0, 0],
        [x0 + tx * w * 0.5, z0 + tz * w * 0.5, 1, 0],
        [x0 + d.x * len + tx * w * 1.05, z0 + d.z * len + tz * w * 1.05, 1, 1],
        [x0 + d.x * len - tx * w * 1.05, z0 + d.z * len - tz * w * 1.05, 0, 1],
      ];
      for (let j = 0; j < 4; j++) {
        pos.set([c[j][0], 0.034, c[j][1]], (i * 4 + j) * 3);
        uv.set([c[j][2], c[j][3]], (i * 4 + j) * 2);
        seed[i * 4 + j] = i * 1.37;
      }
      idx.set([i * 4, i * 4 + 1, i * 4 + 2, i * 4, i * 4 + 2, i * 4 + 3], i * 6);
      this.k[i] = pane.visible ? 1 : 0;
    }
    const geo = new THREE.BufferGeometry();
    geo.setAttribute('position', new THREE.BufferAttribute(pos, 3));
    geo.setAttribute('uv', new THREE.BufferAttribute(uv, 2));
    geo.setAttribute('aSeed', new THREE.BufferAttribute(seed, 1));
    this.on = new THREE.BufferAttribute(new Float32Array(n * 4), 1);
    for (let i = 0; i < n; i++) for (let j = 0; j < 4; j++) this.on.setX(i * 4 + j, this.k[i]);
    geo.setAttribute('aOn', this.on);
    geo.setIndex(new THREE.BufferAttribute(idx, 1));
    this.mat = new THREE.ShaderMaterial({
      uniforms: { uColor: { value: new THREE.Color(color) }, uTime: { value: 0 }, uGain: { value: 1 } },
      vertexShader: `
        attribute float aOn; attribute float aSeed; varying vec2 vUv; varying float vOn; varying float vSeed;
        void main(){ vUv = uv; vOn = aOn; vSeed = aSeed; gl_Position = projectionMatrix * modelViewMatrix * vec4(position, 1.0); }`,
      fragmentShader: `
        uniform vec3 uColor; uniform float uTime; uniform float uGain; varying vec2 vUv; varying float vOn; varying float vSeed;
        void main(){
          // 两侧收边；靠墙根处最暗（窗台挡住了直射光），向外渐淡
          float edge = smoothstep(0.0, 0.22, vUv.x) * smoothstep(1.0, 0.78, vUv.x);
          float fall = smoothstep(0.03, 0.3, vUv.y) * (1.0 - smoothstep(0.4, 1.0, vUv.y));
          // 窗棂的影子：十字暗条
          float bx = 1.0 - smoothstep(0.03, 0.08, abs(vUv.x - 0.5));
          float by = 1.0 - smoothstep(0.025, 0.07, abs(vUv.y - 0.45));
          float pane = 1.0 - 0.55 * max(bx, by);
          float fl = 0.93 + 0.07 * sin(uTime * 2.1 + vSeed * 3.7);
          gl_FragColor = vec4(uColor, edge * fall * pane * fl * vOn * 0.16 * uGain);
        }`,
      transparent: true, depthWrite: false, blending: THREE.AdditiveBlending, side: THREE.DoubleSide,
    });
    this.mesh = new THREE.Mesh(geo, this.mat);
    this.mesh.frustumCulled = false;
    this.mesh.renderOrder = 2;
  }

  /** gain：整体强度（关闭动态光影时传 0） */
  update(dt: number, t: number, gain = 1) {
    this.mat.uniforms.uTime.value = t;
    this.mat.uniforms.uGain.value = gain;
    let dirty = false;
    for (let i = 0; i < this.panes.length; i++) {
      const tgt = this.panes[i].visible ? 1 : 0;
      const cur = this.k[i];
      if (cur === tgt) continue;
      const next = cur + (tgt - cur) * Math.min(1, dt * 3);
      this.k[i] = Math.abs(tgt - next) < 0.004 ? tgt : next;
      for (let j = 0; j < 4; j++) this.on.setX(i * 4 + j, this.k[i]);
      dirty = true;
    }
    if (dirty) this.on.needsUpdate = true;
  }

  dispose() { this.mesh.geometry.dispose(); this.mat.dispose(); }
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

  /** 蒸汽 / 烟柱：从 (x,y,z) 升起并消散的柔和粒子（一次性喷发；持续烟柱见 Weather.Steam） */
  steam(x: number, y: number, z: number, scale = 1) {
    const n = 7;
    const g = new THREE.Group();
    g.position.set(x, y, z);
    const puffs: { s: THREE.Sprite; vx: number; vy: number; vz: number; delay: number; s0: number; s1: number }[] = [];
    for (let i = 0; i < n; i++) {
      const m = new THREE.SpriteMaterial({ map: radial(), color: 0xaebcc4, transparent: true, depthWrite: false, opacity: 0 });
      const s = new THREE.Sprite(m);
      s.visible = false;
      g.add(s);
      puffs.push({
        s, delay: i * 0.11 + Math.random() * 0.06,
        vx: (Math.random() - 0.5) * 0.35 + 0.22, vy: 0.75 + Math.random() * 0.55, vz: (Math.random() - 0.5) * 0.35 + 0.1,
        s0: (0.3 + Math.random() * 0.2) * scale, s1: (1.1 + Math.random() * 0.5) * scale,
      });
    }
    const dur = 2.4;
    let t = 0;
    this.add(g, dur, (k, dt) => {
      t += dt;
      for (const p of puffs) {
        const a = t - p.delay;
        if (a < 0) continue;
        const life = Math.min(1, a / (dur - p.delay));
        p.s.visible = true;
        p.s.position.set(p.vx * a, p.vy * a * (1 - life * 0.35), p.vz * a);
        p.s.scale.setScalar(p.s0 + (p.s1 - p.s0) * life);
        // 先迅速显形，再缓慢散开
        p.s.material.opacity = Math.min(1, a / 0.18) * (1 - life) * (1 - life) * 0.42;
      }
      void k;
    }, () => { for (const p of puffs) p.s.material.dispose(); });
  }

  /** 电弧火花：短促折线闪光（每帧重新抖动）+ 光晕 + 飞溅火星 */
  sparks(x: number, y: number, z: number, color = 0x9fe8ff, n = 18) {
    const SEG = 5;
    const pos = new Float32Array(SEG * 2 * 3);
    const geo = new THREE.BufferGeometry();
    geo.setAttribute('position', new THREE.BufferAttribute(pos, 3));
    const lm = new THREE.LineBasicMaterial({ color: new THREE.Color(color).multiplyScalar(2.6), transparent: true, depthWrite: false, blending: THREE.AdditiveBlending });
    lm.toneMapped = false;
    const line = new THREE.LineSegments(geo, lm);
    line.frustumCulled = false;
    const ex = x + (Math.random() - 0.5) * 1.2, ey = y - Math.random() * 0.6, ez = z + (Math.random() - 0.5) * 1.2;
    const jitter = () => {
      let px = x, py = y, pz = z;
      for (let s = 1; s <= SEG; s++) {
        const k = s / SEG, j = s === SEG ? 0 : 0.2;
        const nx = x + (ex - x) * k + (Math.random() - 0.5) * j;
        const ny = y + (ey - y) * k + (Math.random() - 0.5) * j;
        const nz = z + (ez - z) * k + (Math.random() - 0.5) * j;
        pos.set([px, py, pz, nx, ny, nz], (s - 1) * 6);
        px = nx; py = ny; pz = nz;
      }
      geo.attributes.position.needsUpdate = true;
    };
    jitter();
    const halo = new THREE.Sprite(new THREE.SpriteMaterial({ map: radial(), color, transparent: true, depthWrite: false, blending: THREE.AdditiveBlending }));
    halo.material.toneMapped = false;
    halo.position.set(x, y, z);
    const g = new THREE.Group();
    g.add(line, halo);
    this.add(g, 0.18, k => {
      if (Math.random() < 0.75) jitter();
      lm.opacity = 1 - k;
      halo.material.opacity = (1 - k) * 0.85;
      halo.scale.setScalar(0.5 + k * 0.9);
    }, () => { geo.dispose(); lm.dispose(); halo.material.dispose(); });

    // 火星：初速快、寿命短，落地后弹一下就灭
    const pgeo = new THREE.BufferGeometry();
    const ppos = new Float32Array(n * 3);
    const vel: THREE.Vector3[] = [];
    for (let i = 0; i < n; i++) {
      ppos.set([x, y, z], i * 3);
      const a = Math.random() * Math.PI * 2, sp = 1.5 + Math.random() * 3.5;
      vel.push(new THREE.Vector3(Math.cos(a) * sp, 0.5 + Math.random() * 3, Math.sin(a) * sp));
    }
    pgeo.setAttribute('position', new THREE.BufferAttribute(ppos, 3));
    const pm = new THREE.PointsMaterial({ color, size: 0.12, transparent: true, depthWrite: false, blending: THREE.AdditiveBlending });
    pm.toneMapped = false;
    const pts = new THREE.Points(pgeo, pm);
    pts.frustumCulled = false;
    this.add(pts, 0.6, (k, dt) => {
      const a = pgeo.attributes.position as THREE.BufferAttribute;
      for (let i = 0; i < n; i++) {
        vel[i].y -= 11 * dt;
        const ny = a.getY(i) + vel[i].y * dt;
        a.setXYZ(i, a.getX(i) + vel[i].x * dt, Math.max(0.04, ny), a.getZ(i) + vel[i].z * dt);
        if (ny <= 0.04) { vel[i].multiplyScalar(0.35); vel[i].y = Math.abs(vel[i].y) * 0.4; }
      }
      a.needsUpdate = true;
      pm.opacity = 1 - k * k;
      pm.color.setHex(color).multiplyScalar(2.6 * (1 - k * 0.6));
    }, () => { pgeo.dispose(); pm.dispose(); });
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
