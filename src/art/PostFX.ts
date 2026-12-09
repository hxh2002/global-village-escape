/**
 * PostFX.ts — 后处理管线 v4
 *
 * 思路参考 Cinderwatch（MIT, github.com/kevintngo/cinderwatch）的「低分辨率渲染 +
 * 有序抖动 + 深度移轴 + 泛光 + 颗粒」，以及 FrostPunchGames 的 90s 预渲染 CRT 质感。
 * 全部为本项目重新实现，不含其源码。
 *
 *   scene ──(HalfFloat, 内部分辨率)──► bright ─► blur×2 (1/2) ─► blur×2 (1/4)
 *      │                                                          │
 *      └──────────────► comp: 移轴DOF + 泛光 + ACES + 调色 + 暗角 + 抖动量化 + 闪屏/静电
 *                        └──► present: 最近邻放大 + 扫描线 + 桶形畸变 + 颗粒 → 屏幕
 */
import * as THREE from 'three';
import type { Quality } from '../core/Settings';

const VERT = `varying vec2 vUv; void main(){ vUv = uv; gl_Position = vec4(position.xy, 0.0, 1.0); }`;

const COMMON = `
float hash12(vec2 p){ vec3 p3 = fract(vec3(p.xyx) * .1031); p3 += dot(p3, p3.yzx + 33.33); return fract((p3.x + p3.y) * p3.z); }
float bayer(vec2 p){
  // 4x4 Bayer 矩阵（值 0..15）
  int x = int(mod(p.x, 4.0)); int y = int(mod(p.y, 4.0));
  int i = x + y * 4;
  float m[16];
  m[0]=0.;m[1]=8.;m[2]=2.;m[3]=10.;m[4]=12.;m[5]=4.;m[6]=14.;m[7]=6.;
  m[8]=3.;m[9]=11.;m[10]=1.;m[11]=9.;m[12]=15.;m[13]=7.;m[14]=13.;m[15]=5.;
  for (int k = 0; k < 16; k++) if (k == i) return m[k] / 16.0;
  return 0.0;
}
vec3 aces(vec3 x){ const float a=2.51; const float b=0.03; const float c=2.43; const float d=0.59; const float e=0.14; return clamp((x*(a*x+b))/(x*(c*x+d)+e), 0.0, 1.0); }
vec3 toSRGB(vec3 c){ return mix(c * 12.92, 1.055 * pow(c, vec3(1.0/2.4)) - 0.055, step(0.0031308, c)); }
`;

export interface PostState {
  dither: boolean; crt: boolean; grain: boolean; flashes: boolean;
  exposure: number;
  saturation: number;
  staticI: number;      // 静电预警 0–1
  flash: number;        // 受击闪屏 0–1
  flashColor: THREE.Color;
  desat: number;        // 倒地时的去色 0–1
  vignette: number;
  bloom: number;
  tilt: number;         // 移轴强度
  focusY: number;       // 屏幕焦点 y（0–1，0 在下）
}

export class PostFX {
  readonly state: PostState = {
    dither: true, crt: true, grain: true, flashes: true,
    exposure: 1.0, saturation: 0.92, staticI: 0, flash: 0, flashColor: new THREE.Color(1, 0.92, 0.85),
    desat: 0, vignette: 0.75, bloom: 0.85, tilt: 1, focusY: 0.5,
  };
  private renderer: THREE.WebGLRenderer;
  private rtScene!: THREE.WebGLRenderTarget;
  private rtA!: THREE.WebGLRenderTarget; private rtB!: THREE.WebGLRenderTarget;   // 1/2
  private rtC!: THREE.WebGLRenderTarget; private rtD!: THREE.WebGLRenderTarget;   // 1/4
  private rtComp!: THREE.WebGLRenderTarget;
  private quad: THREE.Mesh;
  private qScene = new THREE.Scene();
  private qCam = new THREE.OrthographicCamera(-1, 1, 1, -1, 0, 1);
  private mBright: THREE.ShaderMaterial; private mBlur: THREE.ShaderMaterial;
  private mComp: THREE.ShaderMaterial; private mPresent: THREE.ShaderMaterial;
  private scale = 0.55;
  private w = 2; private h = 2;
  private time = 0;
  private lastDither = true;
  private onResize = () => this.resize();

  constructor(renderer: THREE.WebGLRenderer) {
    this.renderer = renderer;
    const fs = (frag: string, uniforms: Record<string, THREE.IUniform>) =>
      new THREE.ShaderMaterial({ vertexShader: VERT, fragmentShader: frag, uniforms, depthTest: false, depthWrite: false });

    this.mBright = fs(`
      precision highp float; varying vec2 vUv; uniform sampler2D tSrc; uniform vec2 uTexel;
      void main(){
        // 4 点降采样 + 软阈值：只让灯、窗、发光体进泛光
        vec3 c = texture2D(tSrc, vUv + uTexel * vec2(-1.,-1.)).rgb + texture2D(tSrc, vUv + uTexel * vec2(1.,-1.)).rgb
               + texture2D(tSrc, vUv + uTexel * vec2(-1.,1.)).rgb + texture2D(tSrc, vUv + uTexel * vec2(1.,1.)).rgb;
        c *= 0.25;
        float l = max(c.r, max(c.g, c.b));
        float k = smoothstep(0.55, 1.6, l);
        gl_FragColor = vec4(c * k, 1.0);
      }`, { tSrc: { value: null }, uTexel: { value: new THREE.Vector2() } });

    this.mBlur = fs(`
      precision highp float; varying vec2 vUv; uniform sampler2D tSrc; uniform vec2 uDir;
      void main(){
        vec3 c = texture2D(tSrc, vUv).rgb * 0.227027;
        c += texture2D(tSrc, vUv + uDir * 1.3846).rgb * 0.316216; c += texture2D(tSrc, vUv - uDir * 1.3846).rgb * 0.316216;
        c += texture2D(tSrc, vUv + uDir * 3.2308).rgb * 0.070270; c += texture2D(tSrc, vUv - uDir * 3.2308).rgb * 0.070270;
        gl_FragColor = vec4(c, 1.0);
      }`, { tSrc: { value: null }, uDir: { value: new THREE.Vector2() } });

    this.mComp = fs(`
      precision highp float; varying vec2 vUv;
      uniform sampler2D tScene, tBloomA, tBloomB, tDepth;
      uniform vec2 uRes; uniform float uTime, uExposure, uSat, uStatic, uFlash, uDesat, uVig, uBloom, uTilt, uFocusY, uDither, uFlashes;
      uniform vec3 uFlashColor;
      ${COMMON}
      void main(){
        vec2 uv = vUv;
        // 静电干扰：水平条带错位 + 偶发横向撕裂（可在设置中关闭为静态）
        if (uStatic > 0.01) {
          float band = floor(uv.y * 64.0);
          float n = hash12(vec2(band, floor(uTime * 14.0)));
          float tear = step(1.0 - uStatic * 0.09, hash12(vec2(floor(uTime * 7.0), band * 0.37)));
          uv.x += (n - 0.5) * uStatic * 0.006 * uFlashes + tear * (n - 0.5) * 0.03 * uFlashes;
        }
        vec3 col = texture2D(tScene, uv).rgb;

        // 移轴景深：画面上下边缘模糊，中心（角色所在）清晰 —— 微缩模型感
        float d = abs(uv.y - uFocusY);
        float blur = smoothstep(0.16, 0.62, d) * uTilt;
        if (blur > 0.01) {
          vec2 px = blur * 3.2 / uRes;
          vec3 acc = col; float wsum = 1.0;
          for (int i = 0; i < 8; i++) {
            float a = float(i) * 2.39996 + 0.5;
            float r = sqrt(float(i) + 0.5) / 2.9;
            vec2 o = vec2(cos(a), sin(a)) * r * px * 4.0;
            acc += texture2D(tScene, uv + o).rgb; wsum += 1.0;
          }
          col = mix(col, acc / wsum, clamp(blur * 1.3, 0.0, 1.0));
        }

        // 泛光（两级）
        vec3 bloom = texture2D(tBloomA, uv).rgb * 0.6 + texture2D(tBloomB, uv).rgb * 0.9;
        col += bloom * uBloom;

        // 曝光 + ACES
        col = aces(col * uExposure);

        // 调色：阴影偏煤灰蓝，高光偏旧纸米黄（分离色调）
        float l = dot(col, vec3(0.2126, 0.7152, 0.0722));
        vec3 shadowTint = vec3(0.11, 0.15, 0.19);
        vec3 highTint = vec3(1.04, 0.98, 0.86);
        col = mix(col + shadowTint * (1.0 - smoothstep(0.0, 0.35, l)) * 0.22, col * highTint, smoothstep(0.35, 0.9, l));
        l = dot(col, vec3(0.2126, 0.7152, 0.0722));
        col = mix(vec3(l), col, uSat * (1.0 - uDesat));
        col = mix(col, col * vec3(0.78, 0.86, 0.92), uDesat * 0.6);

        // 暗角
        vec2 v = vUv - 0.5;
        col *= 1.0 - dot(v, v) * uVig * 1.15;

        // 受击闪屏
        col = mix(col, uFlashColor, uFlash * 0.55);

        col = toSRGB(max(col, 0.0));

        // 有序抖动 + 色阶量化（每通道 24 级）
        if (uDither > 0.5) {
          float b = bayer(gl_FragCoord.xy) - 0.5;
          float levels = 24.0;
          col = floor(col * levels + 0.5 + b * 0.9) / levels;
        }
        gl_FragColor = vec4(clamp(col, 0.0, 1.0), 1.0);
      }`, {
      tScene: { value: null }, tBloomA: { value: null }, tBloomB: { value: null }, tDepth: { value: null },
      uRes: { value: new THREE.Vector2() }, uTime: { value: 0 }, uExposure: { value: 1 }, uSat: { value: 1 },
      uStatic: { value: 0 }, uFlash: { value: 0 }, uDesat: { value: 0 }, uVig: { value: 0.8 }, uBloom: { value: 0.8 },
      uTilt: { value: 1 }, uFocusY: { value: 0.5 }, uDither: { value: 1 }, uFlashes: { value: 1 }, uFlashColor: { value: new THREE.Color() },
    });

    this.mPresent = fs(`
      precision highp float; varying vec2 vUv;
      uniform sampler2D tSrc; uniform vec2 uSrcRes, uOutRes; uniform float uTime, uCrt, uGrain;
      ${COMMON}
      void main(){
        vec2 uv = vUv;
        if (uCrt > 0.5) {
          // 轻微桶形畸变
          vec2 c = uv * 2.0 - 1.0;
          c *= 1.0 + 0.028 * dot(c, c);
          uv = c * 0.5 + 0.5;
          if (uv.x < 0.0 || uv.x > 1.0 || uv.y < 0.0 || uv.y > 1.0) { gl_FragColor = vec4(0.0, 0.0, 0.0, 1.0); return; }
        }
        vec3 col = texture2D(tSrc, uv).rgb;
        if (uCrt > 0.5) {
          // 低分辨率像素行对应的扫描线（跟随内部分辨率，而非屏幕像素）
          float row = fract(uv.y * uSrcRes.y);
          col *= 0.86 + 0.14 * smoothstep(0.0, 0.45, row) * smoothstep(1.0, 0.55, row);
          // 荧光点阵的轻微 RGB 色偏
          float px = mod(floor(gl_FragCoord.x), 3.0);
          col *= vec3(px == 0.0 ? 1.04 : 0.98, px == 1.0 ? 1.04 : 0.98, px == 2.0 ? 1.04 : 0.98);
          // 边角暗化
          vec2 e = abs(uv - 0.5) * 2.0;
          col *= 1.0 - pow(max(e.x, e.y), 10.0) * 0.6;
        }
        if (uGrain > 0.5) {
          float g = hash12(floor(gl_FragCoord.xy / 2.0) + fract(uTime * 23.17) * 417.0) - 0.5;
          col += g * 0.045 * (1.0 - dot(col, vec3(0.33)));
        }
        gl_FragColor = vec4(col, 1.0);
      }`, {
      tSrc: { value: null }, uSrcRes: { value: new THREE.Vector2() }, uOutRes: { value: new THREE.Vector2() },
      uTime: { value: 0 }, uCrt: { value: 1 }, uGrain: { value: 1 },
    });

    this.quad = new THREE.Mesh(new THREE.PlaneGeometry(2, 2), this.mPresent);
    this.quad.frustumCulled = false;
    this.qScene.add(this.quad);
    this.resize();
    window.addEventListener('resize', this.onResize);
  }

  setQuality(q: Quality) {
    this.scale = q === 'low' ? 0.42 : q === 'medium' ? 0.55 : 0.7;
    this.resize();
  }

  /** 内部渲染分辨率（场景实际绘制的像素数） */
  get size() { return { w: this.w, h: this.h }; }

  resize() {
    const s = this.renderer.getSize(new THREE.Vector2());
    const dpr = Math.min(window.devicePixelRatio || 1, 2);
    let w = Math.floor(s.x * dpr * this.scale), h = Math.floor(s.y * dpr * this.scale);
    // 像素预算：不超过 ~1.1M 像素
    const budget = 1100000;
    if (w * h > budget) { const k = Math.sqrt(budget / (w * h)); w = Math.floor(w * k); h = Math.floor(h * k); }
    this.w = Math.max(64, w); this.h = Math.max(64, h);
    const mk = (w: number, h: number, depth = false, nearest = false) => {
      const rt = new THREE.WebGLRenderTarget(w, h, {
        type: THREE.HalfFloatType, depthBuffer: depth,
        minFilter: nearest ? THREE.NearestFilter : THREE.LinearFilter, magFilter: nearest ? THREE.NearestFilter : THREE.LinearFilter,
      });
      if (depth) rt.depthTexture = new THREE.DepthTexture(w, h);
      return rt;
    };
    [this.rtScene, this.rtA, this.rtB, this.rtC, this.rtD, this.rtComp].forEach(r => r?.dispose());
    this.rtScene = mk(this.w, this.h, true);
    this.rtA = mk(this.w >> 1, this.h >> 1); this.rtB = mk(this.w >> 1, this.h >> 1);
    this.rtC = mk(this.w >> 2, this.h >> 2); this.rtD = mk(this.w >> 2, this.h >> 2);
    const f = this.state.dither ? THREE.NearestFilter : THREE.LinearFilter;
    this.lastDither = this.state.dither;
    this.rtComp = new THREE.WebGLRenderTarget(this.w, this.h, { depthBuffer: false, minFilter: f, magFilter: f });
  }

  private pass(m: THREE.ShaderMaterial, rt: THREE.WebGLRenderTarget | null) {
    this.quad.material = m;
    this.renderer.setRenderTarget(rt);
    this.renderer.render(this.qScene, this.qCam);
  }

  render(scene: THREE.Scene, camera: THREE.Camera, dt: number) {
    this.time += dt;
    const S = this.state;
    const r = this.renderer;
    // 抖动开启时最近邻放大保留像素颗粒；关闭时线性放大更柔和
    if (S.dither !== this.lastDither) this.resize();

    r.setRenderTarget(this.rtScene);
    r.clear();
    r.render(scene, camera);

    // 泛光
    this.mBright.uniforms.tSrc.value = this.rtScene.texture;
    (this.mBright.uniforms.uTexel.value as THREE.Vector2).set(0.5 / this.w, 0.5 / this.h);
    this.pass(this.mBright, this.rtA);
    const blur = (src: THREE.WebGLRenderTarget, dst: THREE.WebGLRenderTarget, dx: number, dy: number) => {
      this.mBlur.uniforms.tSrc.value = src.texture;
      (this.mBlur.uniforms.uDir.value as THREE.Vector2).set(dx / src.width, dy / src.height);
      this.pass(this.mBlur, dst);
    };
    blur(this.rtA, this.rtB, 1, 0); blur(this.rtB, this.rtA, 0, 1);
    blur(this.rtA, this.rtC, 1, 0); blur(this.rtC, this.rtD, 0, 1);
    blur(this.rtD, this.rtC, 1.6, 0); blur(this.rtC, this.rtD, 0, 1.6);

    const u = this.mComp.uniforms;
    u.tScene.value = this.rtScene.texture; u.tBloomA.value = this.rtA.texture; u.tBloomB.value = this.rtD.texture;
    u.tDepth.value = this.rtScene.depthTexture;
    (u.uRes.value as THREE.Vector2).set(this.w, this.h);
    u.uTime.value = this.time; u.uExposure.value = S.exposure; u.uSat.value = S.saturation;
    u.uStatic.value = S.staticI; u.uFlash.value = S.flashes ? S.flash : 0; u.uDesat.value = S.desat;
    u.uVig.value = S.vignette; u.uBloom.value = S.bloom; u.uTilt.value = S.tilt; u.uFocusY.value = S.focusY;
    u.uDither.value = S.dither ? 1 : 0; u.uFlashes.value = S.flashes ? 1 : 0.15;
    (u.uFlashColor.value as THREE.Color).copy(S.flashColor);
    this.pass(this.mComp, this.rtComp);

    const p = this.mPresent.uniforms;
    p.tSrc.value = this.rtComp.texture;
    (p.uSrcRes.value as THREE.Vector2).set(this.w, this.h);
    const s = r.getSize(new THREE.Vector2());
    (p.uOutRes.value as THREE.Vector2).set(s.x, s.y);
    p.uTime.value = this.time; p.uCrt.value = S.crt ? 1 : 0; p.uGrain.value = S.grain ? 1 : 0;
    this.pass(this.mPresent, null);
  }

  dispose() {
    window.removeEventListener('resize', this.onResize);
    [this.rtScene, this.rtA, this.rtB, this.rtC, this.rtD, this.rtComp].forEach(r => r.dispose());
    [this.mBright, this.mBlur, this.mComp, this.mPresent].forEach(m => m.dispose());
    this.quad.geometry.dispose();
  }
}
