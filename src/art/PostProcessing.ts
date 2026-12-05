/**
 * PostProcessing.ts — 后处理特效系统
 * 轻量级自定义实现（不依赖 three/examples 的 EffectComposer）
 * 使用双缓冲 + 全屏 quad shader
 *
 * 效果层：
 *  1. 色差（Chromatic Aberration）— 认知污染/觉醒状态
 *  2. 轻微扫描线（Scanline）— 工业显示器感
 *  3. 噪声颗粒（Film Grain）
 *  4. 饱和度/色调整体调（村镇暖 / 管制冷）
 *  5. 静电干扰条纹（监护者接近预警）
 */
import * as THREE from 'three';

// ── Shader 源码 ──────────────────────────────────────────────────

const vertSrc = /* glsl */ `
  varying vec2 vUv;
  void main() {
    vUv = uv;
    gl_Position = vec4(position.xy, 0.0, 1.0);
  }
`;

const fragSrc = /* glsl */ `
  precision mediump float;
  varying vec2 vUv;

  uniform sampler2D tDiffuse;
  uniform float uTime;
  uniform float uChromaticAberration; // 0–1  觉醒程度
  uniform float uScanlineStrength;    // 0–1
  uniform float uGrainStrength;       // 0–1
  uniform float uSaturation;          // 0=灰, 1=正常, 1.3=暖, 0.7=冷
  uniform float uBrightness;          // 1=正常
  uniform float uStaticStrength;      // 0–1  监护者预警
  uniform float uVignette;            // 0–1  暗角

  // 伪随机
  float rand(vec2 co) {
    return fract(sin(dot(co, vec2(12.9898, 78.233))) * 43758.5453);
  }

  void main() {
    vec2 uv = vUv;

    // 1. 静电干扰条纹（竖向随机位移）
    if (uStaticStrength > 0.01) {
      float band = floor(uv.y * 60.0) / 60.0;
      float noise = rand(vec2(band, uTime * 8.0));
      float shift = (noise - 0.5) * uStaticStrength * 0.018;
      uv.x += shift;
      // 偶发横条白噪声
      float barNoise = rand(vec2(uTime * 3.0, band));
      if (barNoise > 0.97 && uStaticStrength > 0.4) {
        uv.y += (rand(vec2(uTime, uv.y)) - 0.5) * 0.004;
      }
    }

    // 2. 色差偏移
    float ca = uChromaticAberration * 0.012;
    vec2 rUv = uv + vec2( ca, 0.0);
    vec2 bUv = uv + vec2(-ca, 0.0);
    rUv = clamp(rUv, 0.0, 1.0);
    bUv = clamp(bUv, 0.0, 1.0);

    float r = texture2D(tDiffuse, rUv).r;
    float g = texture2D(tDiffuse, uv ).g;
    float b = texture2D(tDiffuse, bUv).b;
    vec3 col = vec3(r, g, b);

    // 3. 扫描线
    if (uScanlineStrength > 0.01) {
      float sl = sin(uv.y * 400.0 + uTime * 0.5) * 0.5 + 0.5;
      col *= 1.0 - uScanlineStrength * 0.12 * (1.0 - sl);
    }

    // 4. 胶片颗粒
    if (uGrainStrength > 0.01) {
      float grain = rand(uv + vec2(uTime * 0.1)) - 0.5;
      col += grain * uGrainStrength * 0.06;
    }

    // 5. 饱和度
    float lum = dot(col, vec3(0.299, 0.587, 0.114));
    col = mix(vec3(lum), col, uSaturation);

    // 6. 亮度
    col *= uBrightness;

    // 7. 暗角
    if (uVignette > 0.01) {
      vec2 vig = vUv * 2.0 - 1.0;
      float v = 1.0 - dot(vig, vig) * uVignette * 0.4;
      col *= clamp(v, 0.0, 1.0);
    }

    gl_FragColor = vec4(clamp(col, 0.0, 1.0), 1.0);
  }
`;

// ── PostProcessor 类 ─────────────────────────────────────────────

export interface PostParams {
  chromaticAberration?: number; // 0–1
  scanlineStrength?:    number;
  grainStrength?:       number;
  saturation?:          number; // 1=normal
  brightness?:          number;
  staticStrength?:      number; // 监护者预警
  vignette?:            number;
}

export class PostProcessor {
  private renderer:   THREE.WebGLRenderer;
  private scene:      THREE.Scene;
  private camera:     THREE.Camera;
  private target:     THREE.WebGLRenderTarget;
  private quadScene:  THREE.Scene;
  private quadCamera: THREE.OrthographicCamera;
  private material:   THREE.ShaderMaterial;
  private clock:      THREE.Clock;

  // 当前参数（可插值）
  private params: Required<PostParams> = {
    chromaticAberration: 0,
    scanlineStrength:    0.3,
    grainStrength:       0.4,
    saturation:          1.1, // 略暖
    brightness:          1.0,
    staticStrength:      0,
    vignette:            0.5,
  };

  constructor(renderer: THREE.WebGLRenderer, scene: THREE.Scene, camera: THREE.Camera) {
    this.renderer = renderer;
    this.scene    = scene;
    this.camera   = camera;
    this.clock    = new THREE.Clock();

    const { width, height } = renderer.getSize(new THREE.Vector2());
    this.target = new THREE.WebGLRenderTarget(width, height, {
      minFilter: THREE.LinearFilter,
      magFilter: THREE.LinearFilter,
      format:    THREE.RGBAFormat,
    });

    this.material = new THREE.ShaderMaterial({
      vertexShader:   vertSrc,
      fragmentShader: fragSrc,
      uniforms: {
        tDiffuse:            { value: this.target.texture },
        uTime:               { value: 0 },
        uChromaticAberration:{ value: 0 },
        uScanlineStrength:   { value: 0.3 },
        uGrainStrength:      { value: 0.4 },
        uSaturation:         { value: 1.1 },
        uBrightness:         { value: 1.0 },
        uStaticStrength:     { value: 0 },
        uVignette:           { value: 0.5 },
      },
      depthTest:  false,
      depthWrite: false,
    });

    // 全屏 quad
    this.quadScene  = new THREE.Scene();
    this.quadCamera = new THREE.OrthographicCamera(-1, 1, 1, -1, 0, 1);
    const quad = new THREE.Mesh(new THREE.PlaneGeometry(2, 2), this.material);
    quad.frustumCulled = false;
    this.quadScene.add(quad);

    window.addEventListener('resize', () => this.onResize());
  }

  /** 设置参数（即时或过几帧插值到目标） */
  set(p: PostParams) {
    Object.assign(this.params, p);
  }

  /** 监护者进入追逐状态时调用 */
  triggerAlert(intensity = 1.0) {
    this.params.staticStrength      = intensity;
    this.params.chromaticAberration = intensity * 0.5;
    this.params.saturation          = 1.0 - intensity * 0.3;
    this.params.vignette             = 0.6 + intensity * 0.3;
  }

  /** 恢复正常 */
  clearAlert() {
    this.params.staticStrength      = 0;
    this.params.chromaticAberration = 0;
    this.params.saturation          = 1.1;
    this.params.vignette             = 0.5;
  }

  /** 觉醒状态（认知污染值高时） */
  setLucidity(value: number) {
    // value: 0=完全教化, 1=完全觉醒
    this.params.chromaticAberration = value * 0.8;
    this.params.saturation          = 1.1 - value * 0.6;
    this.params.grainStrength       = 0.3 + value * 0.5;
    this.params.vignette             = 0.5 + value * 0.4;
  }

  render() {
    const dt = this.clock.getDelta();
    const elapsed = this.clock.getElapsedTime();

    // 插值当前 uniforms 向目标值靠近
    const u = this.material.uniforms;
    const lerp = (a: number, b: number, t: number) => a + (b - a) * t;
    const factor = Math.min(1, dt * 4); // 平滑

    u.uTime.value                = elapsed;
    u.uChromaticAberration.value = lerp(u.uChromaticAberration.value, this.params.chromaticAberration, factor);
    u.uScanlineStrength.value    = lerp(u.uScanlineStrength.value,    this.params.scanlineStrength,    factor);
    u.uGrainStrength.value       = lerp(u.uGrainStrength.value,       this.params.grainStrength,       factor);
    u.uSaturation.value          = lerp(u.uSaturation.value,          this.params.saturation,          factor);
    u.uBrightness.value          = lerp(u.uBrightness.value,          this.params.brightness,          factor);
    u.uStaticStrength.value      = lerp(u.uStaticStrength.value,      this.params.staticStrength,      factor);
    u.uVignette.value            = lerp(u.uVignette.value,            this.params.vignette,            factor);

    // 1. 渲染游戏场景到 render target
    this.renderer.setRenderTarget(this.target);
    this.renderer.render(this.scene, this.camera);

    // 2. 后处理 quad 渲染到屏幕
    this.renderer.setRenderTarget(null);
    this.renderer.render(this.quadScene, this.quadCamera);
  }

  private onResize() {
    const { width, height } = this.renderer.getSize(new THREE.Vector2());
    this.target.setSize(width, height);
  }

  dispose() {
    this.target.dispose();
    this.material.dispose();
  }
}
