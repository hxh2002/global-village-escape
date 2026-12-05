/**
 * PostProcessing.ts — 后处理特效系统 v2
 * CRT + Bayer有序抖动 + 桶形畸变 + 磷光扫描线
 * 受 FrostPunchGames 90s pre-rendered look 启发
 */
import * as THREE from 'three';

const vertSrc = /* glsl */`
  varying vec2 vUv;
  void main() {
    vUv = uv;
    gl_Position = vec4(position.xy, 0.0, 1.0);
  }
`;

const fragSrc = /* glsl */`
  precision mediump float;
  varying vec2 vUv;

  uniform sampler2D tDiffuse;
  uniform float uTime;
  uniform vec2  uResolution;
  uniform float uDither;
  uniform float uBarrel;
  uniform float uScanline;
  uniform float uChromatic;
  uniform float uGrain;
  uniform float uSaturation;
  uniform float uBrightness;
  uniform float uStatic;
  uniform float uVignette;

  // 4x4 Bayer matrix (normalized 0..1)
  float bayer4(vec2 p) {
    int x = int(mod(p.x, 4.0));
    int y = int(mod(p.y, 4.0));
    // row-major Bayer4
    if (y == 0) { if (x==0) return  0.0/16.0; if (x==1) return  8.0/16.0; if (x==2) return  2.0/16.0; return 10.0/16.0; }
    if (y == 1) { if (x==0) return 12.0/16.0; if (x==1) return  4.0/16.0; if (x==2) return 14.0/16.0; return  6.0/16.0; }
    if (y == 2) { if (x==0) return  3.0/16.0; if (x==1) return 11.0/16.0; if (x==2) return  1.0/16.0; return  9.0/16.0; }
                 if (x==0) return 15.0/16.0; if (x==1) return  7.0/16.0; if (x==2) return 13.0/16.0; return  5.0/16.0;
  }

  // Barrel/pincushion distortion
  vec2 barrel(vec2 uv, float k) {
    vec2 cc = uv - 0.5;
    float r2 = dot(cc, cc);
    return uv + cc * r2 * k;
  }

  float rand(vec2 co) {
    return fract(sin(dot(co, vec2(12.9898, 78.233))) * 43758.5453);
  }

  void main() {
    // 1. CRT barrel distortion
    vec2 uv = uBarrel > 0.001 ? barrel(vUv, uBarrel * 2.5) : vUv;

    // clip barrel edges
    if (uv.x < 0.0 || uv.x > 1.0 || uv.y < 0.0 || uv.y > 1.0) {
      gl_FragColor = vec4(0.0, 0.0, 0.0, 1.0);
      return;
    }

    // 2. Static interference (custodian warning) — applied to UV before sampling
    if (uStatic > 0.01) {
      float band = floor(uv.y * 60.0) / 60.0;
      float noise = rand(vec2(band, uTime * 8.0));
      uv.x += (noise - 0.5) * uStatic * 0.018;
      uv.x = clamp(uv.x, 0.0, 1.0);
    }

    // 3. Chromatic aberration
    float ca = uChromatic * 0.012;
    float r = texture2D(tDiffuse, clamp(uv + vec2( ca, 0.0), 0.0, 1.0)).r;
    float g = texture2D(tDiffuse, uv).g;
    float b = texture2D(tDiffuse, clamp(uv + vec2(-ca, 0.0), 0.0, 1.0)).b;
    vec3 col = vec3(r, g, b);

    // 4. Ordered Bayer dithering (adds halftone texture before grading)
    if (uDither > 0.001 && uResolution.x > 0.0) {
      vec2 pixelPos = uv * uResolution;
      float threshold = bayer4(pixelPos);
      float lum = dot(col, vec3(0.299, 0.587, 0.114));
      // Quantise to 4 levels and dither
      float levels = 4.0;
      float quantised = floor(lum * levels) / levels;
      float next      = ceil(lum * levels) / levels;
      float remainder = lum * levels - floor(lum * levels);
      float dithered  = remainder > threshold ? next : quantised;
      col = mix(col, col * (dithered / max(lum, 0.001)), uDither * 0.6);
    }

    // 5. CRT phosphor scanlines (every 2 screen-pixels)
    if (uScanline > 0.01 && uResolution.y > 0.0) {
      float scanY = uv.y * uResolution.y;
      float sl = mod(floor(scanY), 2.0) < 1.0 ? 1.0 : (1.0 - uScanline * 0.18);
      col *= sl;
    }

    // 6. Film grain
    if (uGrain > 0.01) {
      col += (rand(uv + fract(uTime)) - 0.5) * uGrain * 0.07;
    }

    // 7. Saturation
    float lum2 = dot(col, vec3(0.299, 0.587, 0.114));
    col = mix(vec3(lum2), col, uSaturation);

    // 8. Brightness
    col *= uBrightness;

    // 9. Vignette
    if (uVignette > 0.01) {
      vec2 vig = vUv * 2.0 - 1.0;
      col *= clamp(1.0 - dot(vig, vig) * uVignette * 0.4, 0.0, 1.0);
    }

    gl_FragColor = vec4(clamp(col, 0.0, 1.0), 1.0);
  }
`;

export interface PostParams {
  dither?:     number;
  barrel?:     number;
  chromaticAberration?: number;
  scanlineStrength?:    number;
  grainStrength?:       number;
  saturation?:          number;
  brightness?:          number;
  staticStrength?:      number;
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

  private params = {
    dither:               0.35,
    barrel:               0.05,
    chromaticAberration:  0,
    scanlineStrength:     0.5,
    grainStrength:        0.35,
    saturation:           1.0,
    brightness:           1.0,
    staticStrength:       0,
    vignette:             0.55,
  };

  constructor(renderer: THREE.WebGLRenderer, scene: THREE.Scene, camera: THREE.Camera) {
    this.renderer = renderer;
    this.scene    = scene;
    this.camera   = camera;
    this.clock    = new THREE.Clock();

    const sz = renderer.getSize(new THREE.Vector2());
    this.target = new THREE.WebGLRenderTarget(sz.x, sz.y, {
      minFilter: THREE.LinearFilter,
      magFilter: THREE.LinearFilter,
    });

    this.material = new THREE.ShaderMaterial({
      vertexShader:   vertSrc,
      fragmentShader: fragSrc,
      uniforms: {
        tDiffuse:   { value: this.target.texture },
        uTime:      { value: 0 },
        uResolution:{ value: new THREE.Vector2(sz.x, sz.y) },
        uDither:    { value: this.params.dither },
        uBarrel:    { value: this.params.barrel },
        uScanline:  { value: this.params.scanlineStrength },
        uChromatic: { value: this.params.chromaticAberration },
        uGrain:     { value: this.params.grainStrength },
        uSaturation:{ value: this.params.saturation },
        uBrightness:{ value: this.params.brightness },
        uStatic:    { value: this.params.staticStrength },
        uVignette:  { value: this.params.vignette },
      },
      depthTest: false, depthWrite: false,
    });

    this.quadScene  = new THREE.Scene();
    this.quadCamera = new THREE.OrthographicCamera(-1, 1, 1, -1, 0, 1);
    const quad = new THREE.Mesh(new THREE.PlaneGeometry(2, 2), this.material);
    quad.frustumCulled = false;
    this.quadScene.add(quad);

    window.addEventListener('resize', () => this._onResize());
  }

  set(p: PostParams) { Object.assign(this.params, p); }

  triggerAlert(intensity = 1.0) {
    this.params.staticStrength       = intensity;
    this.params.chromaticAberration  = intensity * 0.5;
    this.params.saturation           = 1.0 - intensity * 0.3;
    this.params.vignette              = 0.6 + intensity * 0.3;
    this.params.dither                = 0.35 + intensity * 0.3;
  }

  clearAlert() {
    this.params.staticStrength       = 0;
    this.params.chromaticAberration  = 0;
    this.params.saturation           = 1.0;
    this.params.vignette              = 0.55;
    this.params.dither                = 0.35;
  }

  setLucidity(value: number) {
    this.params.chromaticAberration  = value * 0.8;
    this.params.saturation           = 1.0 - value * 0.6;
    this.params.grainStrength        = 0.3 + value * 0.5;
    this.params.vignette              = 0.5 + value * 0.4;
    this.params.dither                = 0.35 + value * 0.4;
  }

  render() {
    const dt      = this.clock.getDelta();
    const elapsed = this.clock.getElapsedTime();
    const u       = this.material.uniforms;
    const factor  = Math.min(1, dt * 4); // smooth 4/s approach
    const lerp    = (a: number, b: number) => a + (b - a) * factor;

    u.uTime.value       = elapsed;
    u.uDither.value     = lerp(u.uDither.value,     this.params.dither);
    u.uBarrel.value     = lerp(u.uBarrel.value,      this.params.barrel);
    u.uScanline.value   = lerp(u.uScanline.value,    this.params.scanlineStrength);
    u.uChromatic.value  = lerp(u.uChromatic.value,   this.params.chromaticAberration);
    u.uGrain.value      = lerp(u.uGrain.value,       this.params.grainStrength);
    u.uSaturation.value = lerp(u.uSaturation.value,  this.params.saturation);
    u.uBrightness.value = lerp(u.uBrightness.value,  this.params.brightness);
    u.uStatic.value     = lerp(u.uStatic.value,      this.params.staticStrength);
    u.uVignette.value   = lerp(u.uVignette.value,    this.params.vignette);

    this.renderer.setRenderTarget(this.target);
    this.renderer.render(this.scene, this.camera);
    this.renderer.setRenderTarget(null);
    this.renderer.render(this.quadScene, this.quadCamera);
  }

  private _onResize() {
    const sz = this.renderer.getSize(new THREE.Vector2());
    this.target.setSize(sz.x, sz.y);
    this.material.uniforms.uResolution.value.set(sz.x, sz.y);
  }

  dispose() {
    this.target.dispose();
    this.material.dispose();
    window.removeEventListener('resize', () => this._onResize());
  }
}
