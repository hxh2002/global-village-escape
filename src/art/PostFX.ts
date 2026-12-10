/**
 * PostFX.ts — 后处理管线 v5（像素风格化）
 *
 * 思路参考 Cinderwatch（MIT, github.com/kevintngo/cinderwatch）的「低分辨率渲染 +
 * 有序抖动 + 深度移轴 + 泛光 + 颗粒」，以及 FrostPunchGames 的 90s 预渲染 CRT 质感。
 * 全部为本项目重新实现，不含其源码。
 *
 *   scene ──(HalfFloat, 内部分辨率)──► bright ─► blur×2 (1/2) ─► blur×2 (1/4)
 *      │                                                          │
 *      └──────────────► comp: 移轴DOF + 泛光 + ACES + 调色 + 暗角 + 深度描边 + 调色板量化
 *                        └──► present: 整数倍最近邻放大 + 扫描线 + 桶形畸变 + 颗粒 → 屏幕
 *
 * 像素化的三件事互相独立、可单独关闭：
 *  - pixel   ：内部分辨率 = 屏幕像素 ÷ 整数 N；present 阶段把屏幕按 N×N 整块划分，
 *              整块取同一个纹素 → 没有亚像素抖动，也没有插值模糊
 *  - outline ：comp 阶段用深度的二阶差分找断层，只画在"自己比邻居远"的那一侧，
 *              线宽恒为 1 个内部像素；放在泛光之后叠加，不会被泛光冲掉
 *  - palette ：comp 末尾把颜色吸附到设定集色板（45 色，预烘成 3D 查找表）；dither 打开时带 Bayer 有序抖动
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

/**
 * 调色板（45 色，sRGB）。前 12 级是专门的暗部梯度：雨夜画面大半是暗面，
 * 暗部只放一个"影"色会整片糊成同一块，所以按亮度等距铺开。
 * 其余色阶围绕设定集 §9.2 的 7 个基准色展开（纸米 / 橄榄 / 煤灰 / 铁锈 / 旧黄 / 冷青 / 影），
 * 覆盖雨夜冷蓝（月光、湿地面）到暖灯（灯罩、窗）的完整明暗范围。
 * 另有三组补色是为了让画面里的信号色不被吸走：闸门绿灯、闸门红灯、警戒冷青的中间调。
 */
const PALETTE_HEX = [
  // 深青黑背景（场景底色 — 参考 lazygunner 的近黑深邃感）
  0x060c0b, 0x0c1614, 0x101c1a, 0x162220, 0x1c2e2b,
  // 深青绿墙体 → 中青绿漫反射面 → 亮青绿高光（环境主色）
  0x1a3530, 0x224540, 0x2d5750, 0x3a6b62, 0x4d807a,
  0x63968f, 0x85b0a8, 0xb5cec9,
  // 暖琥珀（桌面、工作台光晕，从暗褐 → 金琥珀 → 灯芯白）
  0xd8b878, 0x1e1008, 0x2e1a0c, 0x422416, 0x5c3220,
  0x7a4830, 0x9a6040, 0xba7e52, 0xd8a46c, 0xf0c884,
  0xffd898, 0xfff0cc,
  // 橄榄（植被、木料、地面苔痕）
  0x1e2416, 0x2e3822, 0x3e4c2e, 0x546440, 0x6c7c56,
  // 冷青（科技屏幕、登记桩、警戒指示）
  0x0e2a2e, 0x1a4248, 0x286068, 0x48a0a8, 0x90d0cc,
  // 月光银（金属高光、湿地面反射）
  0x3a5862, 0x567888, 0x78a0b0,
  // 信号绿（闸门开启灯）
  0x122018, 0x285030, 0x50a858,
  // 警示红（闸门红灯）
  0x2e1210, 0x602622, 0xb83c30,
  // 暖灰（混凝土、灰泥墙）
  0x706858,
];
const PAL_N = PALETTE_HEX.length;
/** 调色板查找表的边长：32³ 足够细，抖动后看不出色阶断层 */
const LUT_N = 32;
/** 描边颜色：深青黑，与 lazygunner 场景底色吻合；不用纯黑 —— 纯黑勾线在暗场里像贴上去的网格 */
const LINE_HEX = 0x07100e;

/**
 * 把调色板量化预烘成 3D 查找表：每格存"离它最近的调色板颜色"。
 * 着色器里原来要逐像素遍历整个调色板（32 色时已经是最贵的一段），换成一次采样后
 * 调色板扩到 45 色反而更省，弱机上尤其明显。
 */
function buildPaletteLUT(pal: Float32Array): THREE.Data3DTexture {
  const n = LUT_N, data = new Uint8Array(n * n * n * 4);
  let o = 0;
  for (let b = 0; b < n; b++) for (let g = 0; g < n; g++) for (let r = 0; r < n; r++) {
    const cr = r / (n - 1), cg = g / (n - 1), cb = b / (n - 1);
    let best = 1e9, pick = 0;
    for (let i = 0; i < PAL_N; i++) {
      const dr = cr - pal[i * 3], dg = cg - pal[i * 3 + 1], db = cb - pal[i * 3 + 2];
      const dl = dr * 0.299 + dg * 0.587 + db * 0.114;
      // 亮度差额外加权：暗部色阶彼此只差亮度，不加权会被色相吸走而糊成色块
      const dist = dr * dr * 0.299 + dg * dg * 0.587 + db * db * 0.114 + dl * dl * 0.8;
      if (dist < best) { best = dist; pick = i; }
    }
    data[o++] = Math.round(pal[pick * 3] * 255);
    data[o++] = Math.round(pal[pick * 3 + 1] * 255);
    data[o++] = Math.round(pal[pick * 3 + 2] * 255);
    data[o++] = 255;
  }
  const t = new THREE.Data3DTexture(data, n, n, n);
  t.format = THREE.RGBAFormat; t.type = THREE.UnsignedByteType;
  t.minFilter = THREE.NearestFilter; t.magFilter = THREE.NearestFilter;
  t.wrapS = t.wrapT = t.wrapR = THREE.ClampToEdgeWrapping;
  t.unpackAlignment = 1;
  t.needsUpdate = true;
  return t;
}

export interface PostState {
  dither: boolean; crt: boolean; grain: boolean; flashes: boolean;
  pixel: boolean;       // 整数像素栅格
  outline: boolean;     // 深度描边
  palette: boolean;     // 调色板量化
  exposure: number;
  autoExposure: boolean; // v2.1：自动曝光
  saturation: number;
  vibrance: number;     // 鲜艳度：只提低饱和的颜色，已经很艳的信号灯不再加强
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
    pixel: true, outline: true, palette: true,
    exposure: 1.0, autoExposure: true, saturation: 0.92, vibrance: 0.35, staticI: 0, flash: 0, flashColor: new THREE.Color(1, 0.92, 0.85),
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
  private mKawaseDown: THREE.ShaderMaterial; private mKawaseUp: THREE.ShaderMaterial;
  private mDownLuma: THREE.ShaderMaterial;
  private mComp: THREE.ShaderMaterial; private mPresent: THREE.ShaderMaterial;
  private palLut: THREE.Data3DTexture;
  // ── v2.1 렌더 타겟 ──
  private rtLuma!: THREE.WebGLRenderTarget;      // 8×8 luma for auto-exposure
  private rtKA!: THREE.WebGLRenderTarget;        // Kawase 1/2
  private rtKB!: THREE.WebGLRenderTarget;        // Kawase 1/4
  private rtKC!: THREE.WebGLRenderTarget;        // Kawase 1/8
  private rtKD!: THREE.WebGLRenderTarget;        // up 1/4
  private rtKE!: THREE.WebGLRenderTarget;        // up 1/2
  // auto-exposure state
  private currentEV = 0;        // current log-exposure (0 = scene average matches target)
  private lumaPixel = new Uint8Array(4);
  private useKawase = true;
  private scale = 0.55;
  private pixelN = 3;                 // 画质档决定的栅格倍率
  private budget = 1100000;           // 该画质档允许的内部像素上限
  private curN = 3;                   // 实际生效的倍率（像素预算可能把它顶大）
  private origin = new THREE.Vector2();   // 内部图在屏幕上的整数偏移（居中放掉不足 N 的余量）
  private w = 2; private h = 2;
  private time = 0;
  private lastDither = true;
  private lastPixel = true;
  private tmp = new THREE.Vector2();   // 复用，避免每帧 new
  private visionTex: THREE.Texture | null = null;      // 有限视野遮罩（r=当前可见，g=记忆）
  private visionRect = new THREE.Vector4(0, 0, 1, 1);   // (minX, minZ, 1/sizeX, 1/sizeZ)
  private invVP = new THREE.Matrix4();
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
        // 只让真正的光源（灯芯、发光窗）进泛光，压住中间调以消除漫射晕染
        float k = smoothstep(0.88, 2.2, l);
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

    // ── v2.1：双重 Kawase（降/升采样循环，模糊一个像素同时借用邻居，比同质量 Gaussian 少 ~40% pass）──
    this.mKawaseDown = fs(`
      precision highp float; varying vec2 vUv; uniform sampler2D tSrc; uniform vec2 uTexel;
      void main(){
        // 4 个对角采样各带半像素偏移（Kawase down 核心）
        vec2 o = uTexel * 0.5;
        vec3 c = texture2D(tSrc, vUv + o).rgb;
        c += texture2D(tSrc, vUv - o).rgb;
        c += texture2D(tSrc, vUv + vec2(o.x, -o.y)).rgb;
        c += texture2D(tSrc, vUv + vec2(-o.x, o.y)).rgb;
        gl_FragColor = vec4(c * 0.25, 1.0);
      }`, { tSrc: { value: null }, uTexel: { value: new THREE.Vector2() } });

    this.mKawaseUp = fs(`
      precision highp float; varying vec2 vUv; uniform sampler2D tSrc; uniform vec2 uTexel;
      void main(){
        // 8 向采样（Kawase up 核心）：中心 0.5，四周 1.5 texel 各 0.0625
        vec3 c = texture2D(tSrc, vUv).rgb * 0.5;
        c += texture2D(tSrc, vUv + uTexel * 1.5).rgb * 0.125;
        c += texture2D(tSrc, vUv - uTexel * 1.5).rgb * 0.125;
        c += texture2D(tSrc, vUv + vec2(uTexel.x, -uTexel.y) * 1.5).rgb * 0.125;
        c += texture2D(tSrc, vUv - vec2(uTexel.x, -uTexel.y) * 1.5).rgb * 0.125;
        gl_FragColor = vec4(c, 1.0);
      }`, { tSrc: { value: null }, uTexel: { value: new THREE.Vector2() } });

    // ── v2.1：自动曝光——把场景亮度压到 8×8 小图（每像素存 luma×255）──
    this.mDownLuma = fs(`
      precision highp float; varying vec2 vUv; uniform sampler2D tSrc; uniform vec2 uTexel;
      void main(){
        // 8×8 的 box 平均：着色器里一次做完，CPU 每帧只 readPixels 64 字节
        vec3 c = vec3(0.0);
        for (int i = 0; i < 4; i++) for (int j = 0; j < 4; j++)
          c += texture2D(tSrc, vUv + uTexel * (vec2(float(i), float(j)) * 2.0 - 3.0)).rgb;
        c /= 16.0;
        float l = dot(c, vec3(0.2126, 0.7152, 0.0722));
        gl_FragColor = vec4(l, 0.0, 0.0, 1.0);
      }`, { tSrc: { value: null }, uTexel: { value: new THREE.Vector2() } });

    const pal = new Float32Array(PAL_N * 3);
    PALETTE_HEX.forEach((hx, i) => {
      pal[i * 3] = ((hx >> 16) & 255) / 255; pal[i * 3 + 1] = ((hx >> 8) & 255) / 255; pal[i * 3 + 2] = (hx & 255) / 255;
    });
    this.palLut = buildPaletteLUT(pal);
    const line = new THREE.Vector3(((LINE_HEX >> 16) & 255) / 255, ((LINE_HEX >> 8) & 255) / 255, (LINE_HEX & 255) / 255);

    this.mComp = fs(`
      precision highp float; varying vec2 vUv;
      uniform sampler2D tScene, tBloomA, tBloomB, tDepth, tVision;
      uniform highp sampler3D tPalLut;
      uniform mat4 uInvVP; uniform vec4 uWorldRect; uniform float uVision;
      uniform vec2 uRes; uniform float uTime, uExposure, uSat, uVib, uStatic, uStaticT, uFlash, uDesat, uVig, uBloom, uTilt, uFocusY, uDither, uFlashes;
      uniform float uPixel, uOutline, uEdge, uPalette, uPalSpread, uTiltPx;
      uniform vec3 uProj, uFlashColor, uLine;
      uniform vec3 uBalS, uBalM, uBalH, uLiftS;
      ${COMMON}
      float linDepth(vec2 uv){
        float d = texture2D(tDepth, uv).r;
        // 正交投影的深度缓冲本身就是线性的；透视才需要按 1/z 还原
        return uProj.z > 0.5 ? uProj.x + d * (uProj.y - uProj.x) : uProj.x * uProj.y / (uProj.y - d * (uProj.y - uProj.x));
      }
      void main(){
        vec2 uv = vUv;
        // 静电干扰：水平条带错位 + 偶发横向撕裂（flashes 关闭时退化为静态条纹）
        if (uStatic > 0.01) {
          float band = floor(uv.y * 64.0);
          float n = hash12(vec2(band, floor(uStaticT * 14.0)));
          float tear = step(1.0 - uStatic * 0.09, hash12(vec2(floor(uStaticT * 7.0), band * 0.37)));
          uv.x += (n - 0.5) * uStatic * 0.006 * uFlashes + tear * (n - 0.5) * 0.03 * uFlashes;
        }
        // 像素栅格下把位移吸附到整纹素，否则线性采样会把像素块糊成半像素
        if (uPixel > 0.5) uv = (floor(uv * uRes) + 0.5) / uRes;
        vec3 col = texture2D(tScene, uv).rgb;

        // 移轴景深：画面上下边缘模糊，中心（角色所在）清晰 —— 微缩模型感
        float d = abs(vUv.y - uFocusY);
        float blur = smoothstep(0.16, 0.62, d) * uTilt;
        if (blur > 0.01) {
          vec2 px = blur * uTiltPx / uRes;
          vec3 acc = col; float wsum = 1.0;
          for (int i = 0; i < 8; i++) {
            float a = float(i) * 2.39996 + 0.5;
            float r = sqrt(float(i) + 0.5) / 2.9;
            vec2 o = vec2(cos(a), sin(a)) * r * px * 4.0;
            acc += texture2D(tScene, uv + o).rgb; wsum += 1.0;
          }
          col = mix(col, acc / wsum, clamp(blur * 1.3, 0.0, 1.0));
        }

        // 有限视野：按深度还原世界坐标，取遮罩（r=当前可见，g=探索记忆）
        // 视野外压暗并去色；探索过但当前看不到的地方留一半亮度
        float eevSeen = 1.0;
        if (uVision > 0.5) {
          vec4 wp = uInvVP * vec4(vUv * 2.0 - 1.0, texture2D(tDepth, vUv).r * 2.0 - 1.0, 1.0);
          vec2 wuv = clamp((wp.xz - uWorldRect.xy) * uWorldRect.zw, 0.0, 1.0);
          vec2 vm = texture2D(tVision, wuv).rg;
          eevSeen = max(vm.r, vm.g * 0.5);
          float eevL = dot(col, vec3(0.2126, 0.7152, 0.0722));
          col = mix(vec3(eevL), col, mix(0.3, 1.0, eevSeen)) * mix(0.2, 1.0, eevSeen);
        }

        // 泛光（两级）：视野外的光晕一并压低
        vec3 bloom = texture2D(tBloomA, uv).rgb * 0.6 + texture2D(tBloomB, uv).rgb * 0.9;
        col += bloom * uBloom * mix(0.3, 1.0, eevSeen);

        // 曝光 + ACES
        col = aces(col * uExposure);

        // 三路色彩平衡：暗部偏煤灰蓝、中间调略偏橄榄、高光偏旧纸米黄（色温由冷到暖）
        float l = dot(col, vec3(0.2126, 0.7152, 0.0722));
        float wS = 1.0 - smoothstep(0.0, 0.32, l);
        float wH = smoothstep(0.45, 0.92, l);
        float wM = max(0.0, 1.0 - wS - wH);
        col *= uBalS * wS + uBalM * wM + uBalH * wH;
        col += uLiftS * wS;
        // 鲜艳度：低饱和的颜色多提一点，已经很艳的（灯罩、信号灯）不再加强，避免过曝成色块
        float eevSat = max(col.r, max(col.g, col.b)) - min(col.r, min(col.g, col.b));
        l = dot(col, vec3(0.2126, 0.7152, 0.0722));
        col = mix(vec3(l), col, 1.0 + uVib * (1.0 - eevSat));
        col = mix(vec3(l), col, uSat * (1.0 - uDesat));
        col = mix(col, col * vec3(0.78, 0.86, 0.92), uDesat * 0.6);

        // 暗角
        vec2 v = vUv - 0.5;
        col *= 1.0 - dot(v, v) * uVig * 1.15;

        // 受击闪屏
        col = mix(col, uFlashColor, uFlash * 0.55);

        col = toSRGB(max(col, 0.0));

        // 深度描边：二阶差分在平面上恒为 0（地面、墙面这种缓坡不会被描），
        // 只有深度断层才会跳变；只取"自己比两侧邻居远"的一侧，线宽因此恒为 1 个内部像素
        if (uOutline > 0.5) {
          vec2 tx = 1.0 / uRes;
          float dC = linDepth(uv);
          float dL = linDepth(uv - vec2(tx.x, 0.0)), dR = linDepth(uv + vec2(tx.x, 0.0));
          float dU = linDepth(uv + vec2(0.0, tx.y)), dD = linDepth(uv - vec2(0.0, tx.y));
          float e = max(-(dL + dR - 2.0 * dC), -(dU + dD - 2.0 * dC));
          float edge = smoothstep(uEdge, uEdge * 2.2, e) * (1.0 - blur * 0.45);
          col = mix(col, uLine, edge * 0.92);
        }

        // 调色板量化 + 有序抖动（查预烘的 3D 查找表）；关闭调色板时退回原有的每通道 24 级量化
        if (uPalette > 0.5) {
          vec3 c = col;
          if (uDither > 0.5) c += (bayer(gl_FragCoord.xy) - 0.5) * uPalSpread;
          c = clamp(c, 0.0, 1.0);
          col = texture(tPalLut, (c * ${LUT_N - 1}.0 + 0.5) / ${LUT_N}.0).rgb;
        } else if (uDither > 0.5) {
          float b = bayer(gl_FragCoord.xy) - 0.5;
          float levels = 24.0;
          col = floor(col * levels + 0.5 + b * 0.9) / levels;
        }
        gl_FragColor = vec4(clamp(col, 0.0, 1.0), 1.0);
      }`, {
      tScene: { value: null }, tBloomA: { value: null }, tBloomB: { value: null }, tDepth: { value: null }, tVision: { value: null },
      tPalLut: { value: this.palLut },
      uInvVP: { value: this.invVP }, uWorldRect: { value: this.visionRect }, uVision: { value: 0 },
      uRes: { value: new THREE.Vector2() }, uTime: { value: 0 }, uExposure: { value: 1 }, uSat: { value: 1 }, uVib: { value: 0.35 },
      // 三路色彩平衡：暗部深青绿（lazygunner 墙体色调）、中间调微暖绿、高光琥珀暖
      uBalS: { value: new THREE.Vector3(0.88, 1.04, 1.08) }, uBalM: { value: new THREE.Vector3(0.96, 1.05, 0.98) },
      uBalH: { value: new THREE.Vector3(1.08, 1.0, 0.82) }, uLiftS: { value: new THREE.Vector3(0.010, 0.022, 0.028) },
      uStatic: { value: 0 }, uStaticT: { value: 0 }, uFlash: { value: 0 }, uDesat: { value: 0 }, uVig: { value: 0.8 }, uBloom: { value: 0.75 },
      uTilt: { value: 1 }, uTiltPx: { value: 3.2 }, uFocusY: { value: 0.5 }, uDither: { value: 1 }, uFlashes: { value: 1 },
      uPixel: { value: 1 }, uOutline: { value: 1 }, uEdge: { value: 0.24 }, uPalette: { value: 1 }, uPalSpread: { value: 0.08 },
      uProj: { value: new THREE.Vector3(1, 140, 1) }, uFlashColor: { value: new THREE.Color() }, uLine: { value: line },
    });

    this.mPresent = fs(`
      precision highp float; varying vec2 vUv;
      uniform sampler2D tSrc; uniform vec2 uSrcRes, uOutRes, uOrigin; uniform float uTime, uCrt, uGrain, uPixel;
      ${COMMON}
      void main(){
        vec2 uv = vUv;
        if (uPixel > 0.5) {
          // 屏幕按 N×N 整块划分，块内所有屏幕像素取同一个内部纹素：
          // 这样放大倍率恒为整数，不存在亚像素抖动，也不会有插值糊边
          vec2 cell = floor((gl_FragCoord.xy - uOrigin) / uPixel);
          cell = clamp(cell, vec2(0.0), uSrcRes - 1.0);
          uv = (cell + 0.5) / uSrcRes;
        }
        if (uCrt > 0.5) {
          // 轻微桶形畸变
          vec2 c = uv * 2.0 - 1.0;
          c *= 1.0 + 0.028 * dot(c, c);
          uv = c * 0.5 + 0.5;
          if (uv.x < 0.0 || uv.x > 1.0 || uv.y < 0.0 || uv.y > 1.0) { gl_FragColor = vec4(0.0, 0.0, 0.0, 1.0); return; }
          // 畸变后再吸附回纹素中心：像素块仍然是完整的 N×N，只是内容被弯曲
          if (uPixel > 0.5) uv = (floor(uv * uSrcRes) + 0.5) / uSrcRes;
        }
        vec3 col = texture2D(tSrc, uv).rgb;
        if (uCrt > 0.5) {
          // 低分辨率像素行对应的扫描线（跟随内部分辨率，而非屏幕像素）
          float row = uPixel > 0.5 ? fract(gl_FragCoord.y / uPixel) : fract(uv.y * uSrcRes.y);
          col *= 0.86 + 0.14 * smoothstep(0.0, 0.45, row) * (1.0 - smoothstep(0.55, 1.0, row));
          // 荧光点阵的轻微 RGB 色偏
          float px = mod(floor(gl_FragCoord.x), 3.0);
          col *= vec3(px == 0.0 ? 1.04 : 0.98, px == 1.0 ? 1.04 : 0.98, px == 2.0 ? 1.04 : 0.98);
          // 边角暗化
          vec2 e = abs(uv - 0.5) * 2.0;
          col *= 1.0 - pow(max(e.x, e.y), 10.0) * 0.6;
        }
        if (uGrain > 0.5) {
          // 颗粒每秒只换 12 次：逐帧换会在高刷屏上变成刺眼的高频噪点闪烁
          float g = hash12(floor(gl_FragCoord.xy / 2.0) + floor(uTime * 12.0) * 7.31) - 0.5;
          col += g * 0.045 * (1.0 - dot(col, vec3(0.33)));
        }
        gl_FragColor = vec4(col, 1.0);
      }`, {
      tSrc: { value: null }, uSrcRes: { value: new THREE.Vector2() }, uOutRes: { value: new THREE.Vector2() },
      uOrigin: { value: new THREE.Vector2() }, uTime: { value: 0 }, uCrt: { value: 1 }, uGrain: { value: 1 }, uPixel: { value: 3 },
    });

    this.quad = new THREE.Mesh(new THREE.PlaneGeometry(2, 2), this.mPresent);
    this.quad.frustumCulled = false;
    this.qScene.add(this.quad);
    this.resize();
    window.addEventListener('resize', this.onResize);
  }

  setKawase(enabled: boolean) { this.useKawase = enabled; }

  setQuality(q: Quality) {
    this.scale = q === 'low' ? 0.42 : q === 'medium' ? 0.55 : 0.7;
    // 高画质档用 1:1 栅格（不做降采样），像素风格由调色板 / 有序抖动 / 描边 / 扫描线承担，
    // 因此"像素化"不会牺牲整体分辨率与清晰度；中低档才逐级降内部分辨率以保帧率。
    this.pixelN = q === 'low' ? 3 : q === 'medium' ? 2 : 1;
    this.budget = q === 'low' ? 600000 : q === 'medium' ? 1100000 : 2600000;
    this.resize();
  }

  /** 内部渲染分辨率（场景实际绘制的像素数） */
  get size() { return { w: this.w, h: this.h }; }

  /** 有限视野遮罩：tex 为 null 时关闭。rect 为世界范围（minX, minZ, sizeX, sizeZ） */
  setVision(tex: THREE.Texture | null, minX = 0, minZ = 0, sizeX = 1, sizeZ = 1) {
    this.visionTex = tex;
    this.visionRect.set(minX, minZ, 1 / sizeX, 1 / sizeZ);
  }

  resize() {
    const S = this.state;
    const out = this.renderer.getDrawingBufferSize(new THREE.Vector2());
    const budget = this.budget;
    let w: number, h: number, n = 0;
    if (S.pixel) {
      // 整数栅格：内部像素数 = 屏幕像素 ÷ N。超出像素预算时把 N 顶大（仍是整数），
      // 绝不缩放成小数倍 —— 小数倍会让像素块边缘出现 1 屏幕像素的抖动
      n = this.pixelN;
      while (Math.ceil(out.x / n) * Math.ceil(out.y / n) > budget && n < 32) n++;
      w = Math.max(4, Math.floor(out.x / n));
      h = Math.max(4, Math.floor(out.y / n));
      // 内部图只覆盖 w·n × h·n，剩下不足 n 的余量对称放掉，保证每块都是完整的 n×n
      this.origin.set(Math.floor((out.x - w * n) * 0.5), Math.floor((out.y - h * n) * 0.5));
    } else {
      // 关闭像素栅格：沿用原来的比例 + 像素预算
      const s = this.renderer.getSize(new THREE.Vector2());
      const dpr = Math.min(window.devicePixelRatio || 1, 2);
      w = Math.floor(s.x * dpr * this.scale); h = Math.floor(s.y * dpr * this.scale);
      if (w * h > budget) { const k = Math.sqrt(budget / (w * h)); w = Math.floor(w * k); h = Math.floor(h * k); }
      w = Math.max(64, w); h = Math.max(64, h);
      this.origin.set(0, 0);
    }
    this.curN = n; this.w = w; this.h = h;

    const mk = (rw: number, rh: number, depth = false) => {
      const rt = new THREE.WebGLRenderTarget(rw, rh, { type: THREE.HalfFloatType, depthBuffer: depth });
      if (depth) rt.depthTexture = new THREE.DepthTexture(rw, rh);
      return rt;
    };
    [this.rtScene, this.rtA, this.rtB, this.rtC, this.rtD, this.rtComp,
     this.rtLuma, this.rtKA, this.rtKB, this.rtKC, this.rtKD, this.rtKE].forEach(r => { r?.depthTexture?.dispose(); r?.dispose(); });
    this.rtScene = mk(this.w, this.h, true);
    const hw = Math.max(1, this.w >> 1), hh = Math.max(1, this.h >> 1);
    const qw = Math.max(1, this.w >> 2), qh = Math.max(1, this.h >> 2);
    this.rtA = mk(hw, hh); this.rtB = mk(hw, hh);
    this.rtC = mk(qw, qh); this.rtD = mk(qw, qh);
    // Kawase chain: 1/2 → 1/4 → 1/8 → up 1/4 → up 1/2
    this.rtKA = mk(hw, hh);
    this.rtKB = mk(qw, qh);
    this.rtKC = mk(Math.max(1, this.w >> 3), Math.max(1, this.h >> 3));
    this.rtKD = mk(qw, qh);
    this.rtKE = mk(hw, hh);
    // luma: tiny fixed 8×8
    this.rtLuma = new THREE.WebGLRenderTarget(8, 8, { type: THREE.UnsignedByteType, depthBuffer: false });
    // 抖动开启时最近邻放大保留像素颗粒；关闭时线性放大更柔和
    const f = S.dither ? THREE.NearestFilter : THREE.LinearFilter;
    this.lastDither = S.dither; this.lastPixel = S.pixel;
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
    if (S.dither !== this.lastDither || S.pixel !== this.lastPixel) this.resize();

    r.setRenderTarget(this.rtScene);
    r.clear();
    r.render(scene, camera);

    // ── 泛光（v2.1：双重 Kawase，比原 Gaussian 少 ~40% draw call）──
    this.mBright.uniforms.tSrc.value = this.rtScene.texture;
    (this.mBright.uniforms.uTexel.value as THREE.Vector2).set(0.5 / this.w, 0.5 / this.h);
    this.pass(this.mBright, this.rtA);  // bright-extract → 1/2

    const kawaseDown = (src: THREE.WebGLRenderTarget, dst: THREE.WebGLRenderTarget) => {
      this.mKawaseDown.uniforms.tSrc.value = src.texture;
      (this.mKawaseDown.uniforms.uTexel.value as THREE.Vector2).set(1 / src.width, 1 / src.height);
      this.pass(this.mKawaseDown, dst);
    };
    const kawaseUp = (src: THREE.WebGLRenderTarget, dst: THREE.WebGLRenderTarget) => {
      this.mKawaseUp.uniforms.tSrc.value = src.texture;
      (this.mKawaseUp.uniforms.uTexel.value as THREE.Vector2).set(1 / src.width, 1 / src.height);
      this.pass(this.mKawaseUp, dst);
    };
    // Gaussian fallback (always build legacy rts for mComp compatibility)
    const blur = (src: THREE.WebGLRenderTarget, dst: THREE.WebGLRenderTarget, dx: number, dy: number) => {
      this.mBlur.uniforms.tSrc.value = src.texture;
      (this.mBlur.uniforms.uDir.value as THREE.Vector2).set(dx / src.width, dy / src.height);
      this.pass(this.mBlur, dst);
    };

    let bloomA: THREE.Texture, bloomB: THREE.Texture;
    if (this.useKawase && S.bloom > 0) {
      kawaseDown(this.rtA, this.rtKA);   // 1/2  → 1/4
      kawaseDown(this.rtKA, this.rtKB);  // 1/4  → 1/8
      kawaseUp(this.rtKB, this.rtKD);    // 1/8  → 1/4 up
      kawaseUp(this.rtKD, this.rtKE);    // 1/4  → 1/2 up
      bloomA = this.rtKE.texture;
      bloomB = this.rtKD.texture;
    } else {
      blur(this.rtA, this.rtB, 1, 0); blur(this.rtB, this.rtA, 0, 1);
      blur(this.rtA, this.rtC, 1, 0); blur(this.rtC, this.rtD, 0, 1);
      blur(this.rtD, this.rtC, 1.6, 0); blur(this.rtC, this.rtD, 0, 1.6);
      bloomA = this.rtA.texture;
      bloomB = this.rtD.texture;
    }

    // ── 自动曝光（v2.1）：每帧用 mDownLuma 把场景亮度压到 8×8 RT，然后 readPixels 取 luma ──
    // 仅在中/高档开启，避免 readPixels 在低端机上成为瓶颈
    if (S.autoExposure ?? true) {
      this.mDownLuma.uniforms.tSrc.value = this.rtScene.texture;
      (this.mDownLuma.uniforms.uTexel.value as THREE.Vector2).set(1 / this.w, 1 / this.h);
      this.pass(this.mDownLuma, this.rtLuma);
      r.readRenderTargetPixels(this.rtLuma, 3, 3, 1, 1, this.lumaPixel);
      const luma = this.lumaPixel[0] / 255;
      if (luma > 0.001) {
        const targetLuma = 0.28;  // darker target → scene stays in deep teal register, not washed out
        const targetEV = Math.log2(targetLuma / luma);
        const clampedEV = Math.max(-1.5, Math.min(1.5, targetEV));
        // 缓慢收敛，避免场景变化时曝光跳变（dt 通常 0.016 s）
        this.currentEV += (clampedEV - this.currentEV) * Math.min(1, dt * 0.3);
      }
      S.exposure = Math.pow(2, this.currentEV);
    }

    const u = this.mComp.uniforms;
    u.tScene.value = this.rtScene.texture; u.tBloomA.value = bloomA; u.tBloomB.value = bloomB;
    u.tDepth.value = this.rtScene.depthTexture;
    (u.uRes.value as THREE.Vector2).set(this.w, this.h);
    u.uTime.value = this.time; u.uExposure.value = S.exposure; u.uSat.value = S.saturation; u.uVib.value = S.vibrance;
    u.uStatic.value = S.staticI; u.uStaticT.value = S.flashes ? this.time : 0; u.uFlash.value = S.flashes ? S.flash : 0; u.uDesat.value = S.desat;
    u.uVig.value = S.vignette; u.uBloom.value = S.bloom; u.uTilt.value = S.tilt; u.uFocusY.value = S.focusY;
    u.uDither.value = S.dither ? 1 : 0; u.uFlashes.value = S.flashes ? 1 : 0.15;
    u.uPixel.value = S.pixel ? 1 : 0; u.uOutline.value = S.outline ? 1 : 0; u.uPalette.value = S.palette ? 1 : 0;
    // 低内部分辨率下同样的纹素半径对应更大的世界范围，移轴半径要收一点才不糊
    u.uTiltPx.value = S.pixel ? 2.0 : 3.2;
    // 描边阈值按世界单位给：正交相机下每个内部像素覆盖的世界宽度可由视锥直接算出，
    // 分辨率越低阈值越大，避免低分辨率时把矮台阶也描成线
    const cam = camera as THREE.OrthographicCamera & THREE.PerspectiveCamera;
    const ortho = cam.isOrthographicCamera === true;
    const wpp = ortho ? (cam.top - cam.bottom) / this.h : 0.1;
    u.uEdge.value = 0.22 + wpp * 0.5;
    (u.uProj.value as THREE.Vector3).set(cam.near ?? 1, cam.far ?? 140, ortho ? 1 : 0);
    // 有限视野：屏幕像素 → 世界坐标（正交相机下用逆视图投影矩阵直接还原）
    u.tVision.value = this.visionTex;
    u.uVision.value = this.visionTex ? 1 : 0;
    this.invVP.multiplyMatrices(camera.matrixWorld, camera.projectionMatrixInverse);
    (u.uFlashColor.value as THREE.Color).copy(S.flashColor);
    this.pass(this.mComp, this.rtComp);

    const p = this.mPresent.uniforms;
    p.tSrc.value = this.rtComp.texture;
    (p.uSrcRes.value as THREE.Vector2).set(this.w, this.h);
    const out = r.getDrawingBufferSize(this.tmp);
    (p.uOutRes.value as THREE.Vector2).set(out.x, out.y);
    (p.uOrigin.value as THREE.Vector2).copy(this.origin);
    p.uPixel.value = this.curN;
    p.uTime.value = this.time; p.uCrt.value = S.crt ? 1 : 0; p.uGrain.value = S.grain ? 1 : 0;
    this.pass(this.mPresent, null);
  }

  dispose() {
    window.removeEventListener('resize', this.onResize);
    [this.rtScene, this.rtA, this.rtB, this.rtC, this.rtD, this.rtComp].forEach(r => { r?.depthTexture?.dispose(); r?.dispose(); });
    [this.mBright, this.mBlur, this.mComp, this.mPresent].forEach(m => m.dispose());
    this.palLut.dispose();
    this.quad.geometry.dispose();
  }
}
