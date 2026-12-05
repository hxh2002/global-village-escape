/**
 * PostProcessing.ts v3 — Cinderwatch式多级后处理管线
 * MIT参考: github.com/kevintngo/cinderwatch (技术重实现，非直接复制)
 *
 * 管线顺序（半分辨率渲染，全部shader自定义）：
 *   scene(0.5x) → mist(SSAO-lite+体积雾) → bright(泛光提取)
 *   → blurH/blurV(可分离高斯) → comp(胶片tone+Bayer抖动+静电+色差+CRT)
 *   → up(放大+胶片颗粒到屏幕)
 */
import * as THREE from 'three';

const FS_VERT = `
varying vec2 vUv;
void main() {
  vUv = uv;
  gl_Position = vec4(position.xy, 0.0, 1.0);
}`;

const GLSL_BAYER = `
float bayer4(vec2 a) {
  vec2 b = floor(mod(a, 4.0));
  float x = b.x + b.y * 4.0;
  return fract(x * 0.2666666 + 0.4);
}
float hash12(vec2 p) {
  vec3 p3 = fract(vec3(p.xyx) * 0.1031);
  p3 += dot(p3, p3.yzx + 33.33);
  return fract((p3.x + p3.y) * p3.z);
}`;

export interface PostParams {
  dither: number;
  barrel: number;
  chromatic: number;
  grain: number;
  saturation: number;
  brightness: number;
  vignette: number;
  staticI: number;
  bloom: number;
  mist: number;
}

export class PostProcessor {
  private renderer: THREE.WebGLRenderer;
  private scene: THREE.Scene;
  private camera: THREE.Camera;
  private clock = new THREE.Clock();

  private rtScene!: THREE.WebGLRenderTarget;
  private rtMist!: THREE.WebGLRenderTarget;
  private rtBloomA!: THREE.WebGLRenderTarget;
  private rtBloomB!: THREE.WebGLRenderTarget;
  private rtComp!: THREE.WebGLRenderTarget;

  private quadScene = new THREE.Scene();
  private quadCam = new THREE.OrthographicCamera(-1, 1, 1, -1, 0, 1);
  private quadGeo = new THREE.PlaneGeometry(2, 2);

  private mats: Record<string, THREE.ShaderMaterial> = {};

  private params: PostParams = {
    dither: 0.35, barrel: 0.045, chromatic: 0, grain: 0.35,
    saturation: 1.05, brightness: 1.0, vignette: 0.55,
    staticI: 0, bloom: 0.5, mist: 0.6,
  };

  private W = 1; private H = 1;

  constructor(renderer: THREE.WebGLRenderer, scene: THREE.Scene, camera: THREE.Camera) {
    this.renderer = renderer;
    this.scene = scene;
    this.camera = camera;
    this.buildMaterials();
    this.allocate();
    window.addEventListener('resize', () => this.allocate());
  }

  private fsMat(frag: string, uniforms: Record<string, { value: unknown }>) {
    return new THREE.ShaderMaterial({
      vertexShader: FS_VERT,
      fragmentShader: frag,
      uniforms: uniforms as Record<string, THREE.IUniform>,
      depthTest: false, depthWrite: false,
    });
  }

  private buildMaterials() {
    const U = (v: unknown) => ({ value: v });

    // 1. SSAO-lite + 体积雾
    this.mats.mist = this.fsMat(`
      precision mediump float;
      varying vec2 vUv;
      uniform sampler2D tDiffuse;
      uniform vec2 uRes;
      uniform float uTime, uMist;
      ${GLSL_BAYER}
      void main() {
        vec3 base = texture2D(tDiffuse, vUv).rgb;
        vec2 px = 1.0 / uRes;
        float lum0 = dot(base, vec3(0.299, 0.587, 0.114));
        float ao = 0.0;
        ao += max(0.0, lum0 - dot(texture2D(tDiffuse, vUv + vec2(px.x*3.0, 0.0)).rgb, vec3(0.299,0.587,0.114)));
        ao += max(0.0, lum0 - dot(texture2D(tDiffuse, vUv - vec2(px.x*3.0, 0.0)).rgb, vec3(0.299,0.587,0.114)));
        ao += max(0.0, lum0 - dot(texture2D(tDiffuse, vUv + vec2(0.0, px.y*3.0)).rgb, vec3(0.299,0.587,0.114)));
        ao += max(0.0, lum0 - dot(texture2D(tDiffuse, vUv - vec2(0.0, px.y*3.0)).rgb, vec3(0.299,0.587,0.114)));
        float occ = 1.0 - clamp(ao * uMist * 1.5, 0.0, 0.45);
        float n = hash12(vUv * 38.0 + uTime * 0.12);
        float d = distance(vUv, vec2(0.5));
        float fog = mix(0.02, 0.09, n) * uMist * smoothstep(0.1, 0.72, d);
        vec3 fogCol = vec3(0.065, 0.085, 0.11);
        vec3 col = base * occ;
        col = mix(col, fogCol, clamp(fog, 0.0, 0.3));
        gl_FragColor = vec4(col, 1.0);
      }`,
      { tDiffuse: U(null), uRes: U(new THREE.Vector2()), uTime: U(0), uMist: U(0.6) });

    // 2. 泛光提取
    this.mats.bright = this.fsMat(`
      precision mediump float;
      varying vec2 vUv;
      uniform sampler2D tDiffuse;
      uniform float uThresh;
      void main() {
        vec3 c = texture2D(tDiffuse, vUv).rgb;
        float l = dot(c, vec3(0.299, 0.587, 0.114));
        float k = smoothstep(uThresh, uThresh + 0.28, l);
        gl_FragColor = vec4(c * k, 1.0);
      }`,
      { tDiffuse: U(null), uThresh: U(0.68) });

    // 3a. 高斯模糊 H
    this.mats.blurH = this.fsMat(`
      precision mediump float;
      varying vec2 vUv;
      uniform sampler2D tDiffuse;
      uniform vec2 uDir;
      void main() {
        vec3 c = texture2D(tDiffuse, vUv).rgb * 0.227027;
        c += texture2D(tDiffuse, vUv + uDir * 1.3846).rgb * 0.316216;
        c += texture2D(tDiffuse, vUv - uDir * 1.3846).rgb * 0.316216;
        c += texture2D(tDiffuse, vUv + uDir * 3.2308).rgb * 0.070270;
        c += texture2D(tDiffuse, vUv - uDir * 3.2308).rgb * 0.070270;
        gl_FragColor = vec4(c, 1.0);
      }`,
      { tDiffuse: U(null), uDir: U(new THREE.Vector2()) });

    // 3b. 高斯模糊 V
    this.mats.blurV = this.fsMat(`
      precision mediump float;
      varying vec2 vUv;
      uniform sampler2D tDiffuse;
      uniform vec2 uDir;
      void main() {
        vec3 c = texture2D(tDiffuse, vUv).rgb * 0.227027;
        c += texture2D(tDiffuse, vUv + uDir * 1.3846).rgb * 0.316216;
        c += texture2D(tDiffuse, vUv - uDir * 1.3846).rgb * 0.316216;
        c += texture2D(tDiffuse, vUv + uDir * 3.2308).rgb * 0.070270;
        c += texture2D(tDiffuse, vUv - uDir * 3.2308).rgb * 0.070270;
        gl_FragColor = vec4(c, 1.0);
      }`,
      { tDiffuse: U(null), uDir: U(new THREE.Vector2()) });

    // 4. 合成：tone-map + Bayer + CRT桶形 + 色差 + 静电
    this.mats.comp = this.fsMat(`
      precision mediump float;
      varying vec2 vUv;
      uniform sampler2D tDiffuse, tBloom;
      uniform float uTime, uDither, uBarrel, uChromatic;
      uniform float uSaturation, uBrightness, uVignette, uStaticI, uBloom;
      ${GLSL_BAYER}
      vec2 barrel(vec2 uv, float k) {
        vec2 c = uv * 2.0 - 1.0;
        c *= 1.0 + k * dot(c, c);
        return c * 0.5 + 0.5;
      }
      void main() {
        vec2 uv = barrel(vUv, uBarrel);
        if (uStaticI > 0.01) {
          float band = floor(uv.y * 52.0);
          float n = hash12(vec2(band, floor(uTime * 10.0)));
          uv.x += (n - 0.5) * uStaticI * 0.022;
        }
        float ca = uChromatic * 0.013;
        vec2 rUv = clamp(uv + vec2(ca, 0.0), 0.0, 1.0);
        vec2 bUv = clamp(uv - vec2(ca, 0.0), 0.0, 1.0);
        vec3 col;
        col.r = texture2D(tDiffuse, rUv).r;
        col.g = texture2D(tDiffuse, uv).g;
        col.b = texture2D(tDiffuse, bUv).b;
        col += texture2D(tBloom, uv).rgb * uBloom;
        // 胶片色调映射
        col = col / (col + vec3(0.55)) * 1.55;
        float lum = dot(col, vec3(0.299, 0.587, 0.114));
        col = mix(vec3(lum), col, uSaturation) * uBrightness;
        // 暗角
        vec2 vg = vUv * 2.0 - 1.0;
        col *= 1.0 - dot(vg, vg) * uVignette * 0.4;
        // 8-bit Bayer色阶量化（90s预渲染质感核心）
        float bay = (bayer4(gl_FragCoord.xy) - 0.5) * uDither * 0.07;
        col = floor((col + bay) * 32.0 + 0.5) / 32.0;
        gl_FragColor = vec4(clamp(col, 0.0, 1.0), 1.0);
      }`,
      { tDiffuse: U(null), tBloom: U(null), uTime: U(0), uDither: U(0.35),
        uBarrel: U(0.045), uChromatic: U(0), uSaturation: U(1.05),
        uBrightness: U(1.0), uVignette: U(0.55), uStaticI: U(0), uBloom: U(0.5) });

    // 5. 放大到屏幕 + 胶片颗粒
    this.mats.up = this.fsMat(`
      precision mediump float;
      varying vec2 vUv;
      uniform sampler2D tDiffuse;
      uniform float uTime, uGrain;
      ${GLSL_BAYER}
      void main() {
        vec3 c = texture2D(tDiffuse, vUv).rgb;
        float g = hash12(vUv * 1920.0 + fract(uTime * 73.1)) - 0.5;
        c += g * uGrain * 0.05;
        gl_FragColor = vec4(c, 1.0);
      }`,
      { tDiffuse: U(null), uTime: U(0), uGrain: U(0.35) });
  }

  private allocate() {
    const size = this.renderer.getSize(new THREE.Vector2());
    this.W = Math.max(2, Math.floor(size.width * 0.5));
    this.H = Math.max(2, Math.floor(size.height * 0.5));
    const mk = (w: number, h: number, depth = false) => new THREE.WebGLRenderTarget(w, h, {
      minFilter: THREE.LinearFilter, magFilter: THREE.LinearFilter,
      format: THREE.RGBAFormat, depthBuffer: depth,
    });
    this.rtScene?.dispose(); this.rtMist?.dispose(); this.rtBloomA?.dispose();
    this.rtBloomB?.dispose(); this.rtComp?.dispose();
    this.rtScene  = mk(this.W, this.H, true);
    this.rtMist   = mk(this.W, this.H);
    this.rtBloomA = mk(Math.floor(this.W / 2), Math.floor(this.H / 2));
    this.rtBloomB = mk(Math.floor(this.W / 2), Math.floor(this.H / 2));
    this.rtComp   = mk(this.W, this.H);
  }

  set(p: Partial<PostParams>) { Object.assign(this.params, p); }

  triggerAlert(intensity = 1) {
    this.params.staticI   = intensity;
    this.params.chromatic = intensity * 0.5;
    this.params.saturation = 1.05 - intensity * 0.35;
    this.params.vignette   = 0.55 + intensity * 0.25;
  }
  clearAlert() {
    this.params.staticI = 0; this.params.chromatic = 0;
    this.params.saturation = 1.05; this.params.vignette = 0.55;
  }
  setLucidity(v: number) {
    this.params.chromatic  = v * 0.8;
    this.params.saturation = 1.05 - v * 0.5;
    this.params.grain      = 0.3 + v * 0.4;
  }

  private fsPass(mat: THREE.ShaderMaterial, rt: THREE.WebGLRenderTarget | null) {
    const mesh = new THREE.Mesh(this.quadGeo, mat);
    mesh.frustumCulled = false;
    this.quadScene.add(mesh);
    this.renderer.setRenderTarget(rt);
    this.renderer.clear();
    this.renderer.render(this.quadScene, this.quadCam);
    this.quadScene.remove(mesh);
  }

  render() {
    const t  = this.clock.getElapsedTime();
    const P  = this.params;
    const u  = (m: THREE.ShaderMaterial) => m.uniforms;

    // 1. 场景 → 半分辨率 RT
    this.renderer.setRenderTarget(this.rtScene);
    this.renderer.clear();
    this.renderer.render(this.scene, this.camera);

    // 2. SSAO-lite + 体积雾
    u(this.mats.mist).tDiffuse.value = this.rtScene.texture;
    (u(this.mats.mist).uRes.value as THREE.Vector2).set(this.W, this.H);
    u(this.mats.mist).uTime.value  = t;
    u(this.mats.mist).uMist.value  = P.mist;
    this.fsPass(this.mats.mist, this.rtMist);

    // 3. 泛光提取
    u(this.mats.bright).tDiffuse.value = this.rtMist.texture;
    this.fsPass(this.mats.bright, this.rtBloomA);

    // 4a. 模糊 H
    const bw = this.rtBloomA.width, bh = this.rtBloomA.height;
    u(this.mats.blurH).tDiffuse.value = this.rtBloomA.texture;
    (u(this.mats.blurH).uDir.value as THREE.Vector2).set(1.5 / bw, 0);
    this.fsPass(this.mats.blurH, this.rtBloomB);

    // 4b. 模糊 V
    u(this.mats.blurV).tDiffuse.value = this.rtBloomB.texture;
    (u(this.mats.blurV).uDir.value as THREE.Vector2).set(0, 1.5 / bh);
    this.fsPass(this.mats.blurV, this.rtBloomA);

    // 5. 最终合成
    const cu = u(this.mats.comp);
    cu.tDiffuse.value    = this.rtMist.texture;
    cu.tBloom.value      = this.rtBloomA.texture;
    cu.uTime.value       = t;
    cu.uDither.value     = P.dither;
    cu.uBarrel.value     = P.barrel;
    cu.uChromatic.value  = P.chromatic;
    cu.uSaturation.value = P.saturation;
    cu.uBrightness.value = P.brightness;
    cu.uVignette.value   = P.vignette;
    cu.uStaticI.value    = P.staticI;
    cu.uBloom.value      = P.bloom;
    this.fsPass(this.mats.comp, this.rtComp);

    // 6. 放大 + 颗粒 → 屏幕
    u(this.mats.up).tDiffuse.value = this.rtComp.texture;
    u(this.mats.up).uTime.value    = t;
    u(this.mats.up).uGrain.value   = P.grain;
    this.fsPass(this.mats.up, null);
  }

  dispose() {
    [this.rtScene, this.rtMist, this.rtBloomA, this.rtBloomB, this.rtComp]
      .forEach(rt => rt?.dispose());
    Object.values(this.mats).forEach(m => m.dispose());
    this.quadGeo.dispose();
    window.removeEventListener('resize', () => this.allocate());
  }
}
