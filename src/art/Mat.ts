/**
 * Mat.ts — 材质工厂
 *
 * 所有场景材质都走这里：MeshStandardMaterial + flatShading（低模平直面），
 * 并通过 onBeforeCompile 注入：
 *  - 粒子厚涂：笔脊和结粒改变漫反射、法线与粗糙度
 *  - 月光轮廓光（fresnel rim）：角色与建筑边缘在夜色中被冷青色勾出来
 *  - 接地环境光遮蔽：按世界高度压暗贴地部分，让墙脚、道具、鞋底"坐"在地上
 *  - 雨后湿润：朝上的面按世界噪声出现低粗糙度水膜，路灯在地面拉出断续高光
 *  - 风摆：旗、晾衣、草叶的顶点摆动
 * 另外注入云影：按月光方向投到云层高度取噪声，遮住月光时整体变暗（见 LIGHTS_BEGIN）
 *
 * 材质按 key（含全部参数）缓存共享；需要单独淡出的（遮挡建筑）用 clone()。
 */
import * as THREE from 'three';
import { applyOil, disposeBrush } from './Brush';
import { tex, normalTex, type TexName } from './Textures';

export interface MatOpts {
  color?: number;
  map?: TexName;
  repeat?: [number, number];
  normal?: number;        // 法线贴图强度（0 = 不启用）
  rough?: number;
  metal?: number;
  emissive?: number;
  emissiveIntensity?: number;
  rim?: number;           // 轮廓光强度（默认 0.35；角色用 0.9）
  rimColor?: number;
  ao?: number;            // 接地遮蔽强度 0–1（贴地处压暗的比例；0 = 关闭）
  aoH?: number;           // 遮蔽过渡高度（世界单位）
  wet?: number;           // 湿润水膜强度 0–1
  sway?: { amp: number; freq?: number; by?: 'uvx' | 'uvy' | 'y'; scale?: number; worldPhase?: boolean };
  flat?: boolean;
  transparent?: boolean;
  opacity?: number;
  side?: THREE.Side;
  vertexColors?: boolean;
  // ── V2 新增（只增；默认 0 = 完全不启用，保证既有材质的外观与缓存行为不变）──
  /** 大尺度世界空间污渍：打破贴图平铺重复感，0–1 */
  grime?: number;
  /** 苔痕：朝上的面与背阴处按世界噪声长苔（偏绿、更粗糙），0–1 */
  moss?: number;
  /** 积水镜面：低洼处压平法线 + 极低粗糙度，让路灯在地面拉出完整倒影，0–1 */
  puddle?: number;
  /** 顶点自发光：读取几何体的 aGlow 属性，让窗、灯泡、指示牌与细节合并进同一个 draw call */
  vertexGlow?: number;
  /** 布料透光：背光面按月光方向透出一部分颜色（帆布、晾衣、遮雨布），0–1 */
  translucent?: number;
  /** 积水涟漪：朝上的面按时间生成雨滴涟漪法线并压低粗糙度（水洼），0–1 */
  water?: number;
}

/** 全局共享 uniform：时间、轮廓光增益、湿润度、阵风强度（驱动旗/晾衣/帆布的摆幅）、雨势（涟漪幅度）、云影强度 */
export const SharedUniforms = {
  uTime: { value: 0 },
  uRimBoost: { value: 1 },
  uWet: { value: 1 },
  uGust: { value: 1 },
  uRain: { value: 1 },
  uCloud: { value: 1 },
  uPower: { value: 1 },
  uOil: { value: 3 },
};

/**
 * lights_fragment_begin：给平行光（场景里只有月光）乘上云影系数 eevCloudK。
 * three 把这个 chunk 以 #include 形式留在片元着色器里，onBeforeCompile 阶段还没展开，
 * 所以这里先取出来改好，再整块替换进去。
 */
// A finite luminous aperture keeps nearby metal and lamp backs from
// receiving unbounded radiance when the point source approaches a surface.
const LIGHTS_PARS = THREE.ShaderChunk.lights_pars_begin.replace(
  'max( pow( lightDistance, decayExponent ), 0.01 )',
  '( pow( lightDistance, decayExponent ) + 0.22 )',
);

const LIGHTS_BEGIN = THREE.ShaderChunk.lights_fragment_begin.replace(
  'getDirectionalLightInfo( directionalLight, directLight );',
  'getDirectionalLightInfo( directionalLight, directLight );\n\t\tdirectLight.color *= eevCloudK;',
);

const cache = new Map<string, THREE.MeshStandardMaterial>();

function patch(m: THREE.MeshStandardMaterial, o: MatOpts) {
  const rim = o.rim ?? 0.3;
  const rc = new THREE.Color(o.rimColor ?? 0x48a0a8);
  const ao = o.ao ?? 0.5;
  const aoH = o.aoH ?? 1.1;
  const wet = o.wet ?? 0;
  const grime = o.grime ?? 0;
  const moss = o.moss ?? 0;
  const puddle = o.puddle ?? 0;
  const vglow = o.vertexGlow ?? 0;
  const transl = o.translucent ?? 0;
  const water = o.water ?? 0;
  const sw = o.sway;
  const swFreq = sw?.freq ?? 1.6, swAmp = sw?.amp ?? 0.05, swScale = sw?.scale ?? 1;
  const defs = [
    ao > 0 ? '#define EEV_AO' : '', wet > 0 ? '#define EEV_WET' : '', sw ? '#define EEV_SWAY' : '',
    grime > 0 ? '#define EEV_GRIME' : '', moss > 0 ? '#define EEV_MOSS' : '', puddle > 0 ? '#define EEV_PUDDLE' : '',
    vglow > 0 ? '#define EEV_VGLOW' : '', transl > 0 ? '#define EEV_TRANSL' : '', water > 0 ? '#define EEV_WATER' : '',
    sw?.worldPhase ? '#define EEV_SWAY_WP' : '',
  ].filter(Boolean).join('\n');
  const swWeight = sw?.by === 'uvx' ? 'uv.x' : sw?.by === 'y' ? `clamp(position.y * ${swScale.toFixed(3)}, 0.0, 1.0)` : '(1.0 - uv.y)';
  const f = (v: number) => v.toFixed(4);

  m.onBeforeCompile = (shader) => {
    shader.uniforms.uTime = SharedUniforms.uTime;
    shader.uniforms.uRimBoost = SharedUniforms.uRimBoost;
    shader.uniforms.uWet = SharedUniforms.uWet;
    shader.uniforms.uGust = SharedUniforms.uGust;
    shader.uniforms.uRain = SharedUniforms.uRain;
    shader.uniforms.uRim = { value: rim };
    shader.uniforms.uRimColor = { value: rc };
    shader.uniforms.uAoMin = { value: 1 - ao };
    shader.uniforms.uAoH = { value: aoH };
    shader.uniforms.uGrime = { value: grime };
    shader.uniforms.uMoss = { value: moss };
    shader.uniforms.uPuddle = { value: puddle };
    shader.uniforms.uVGlow = { value: vglow };
    shader.uniforms.uTransl = { value: transl };
    shader.uniforms.uWater = { value: water };
    shader.uniforms.uCloud = SharedUniforms.uCloud;
    shader.uniforms.uPower=SharedUniforms.uPower;

    shader.vertexShader = shader.vertexShader
      .replace('#include <common>', `${defs}
#include <common>
uniform float uTime;
uniform float uGust;
varying vec3 vEevWP;
#ifdef EEV_VGLOW
attribute float aGlow;
varying float vEevGlow;
#endif`)
      .replace('#include <begin_vertex>', `#include <begin_vertex>
#ifdef EEV_VGLOW
  vEevGlow = aGlow;
#endif
#ifdef EEV_SWAY
{
  float swW = ${swWeight};
  #ifdef EEV_SWAY_WP
    // 相位取顶点世界坐标：合并成一个网格的多个摆动件（晾衣、旗角）各自错开
    vec4 swP4 = vec4(position, 1.0);
    #ifdef USE_INSTANCING
      swP4 = instanceMatrix * swP4;
    #endif
    vec3 swP = (modelMatrix * swP4).xyz;
  #else
    // 实例化的物件按实例位置错开相位，否则一排旗子会同步摆动
    #ifdef USE_INSTANCING
      vec3 swP = instanceMatrix[3].xyz;
    #else
      vec3 swP = modelMatrix[3].xyz;
    #endif
  #endif
  float swPh = uTime * ${f(swFreq)} + swP.x * 0.9 + swP.z * 1.3;
  float swA = ${f(swAmp)} * uGust;
  transformed.x += (sin(swPh) + 0.4 * sin(swPh * 2.3 + 1.7)) * swA * swW;
  transformed.z += cos(swPh * 0.8 + 0.6) * ${f(swAmp * 0.5)} * uGust * swW;
}
#endif`)
      .replace('#include <project_vertex>', `#include <project_vertex>
{
  vec4 eevWP = vec4(transformed, 1.0);
  #ifdef USE_INSTANCING
    eevWP = instanceMatrix * eevWP;
  #endif
  vEevWP = (modelMatrix * eevWP).xyz;
}`);

    shader.fragmentShader = shader.fragmentShader
      .replace('#include <lights_pars_begin>', LIGHTS_PARS)
      .replace('#include <common>', `${defs}
#include <common>
uniform float uTime;
uniform float uRim;
uniform vec3 uRimColor;
uniform float uRimBoost;
uniform float uWet;
uniform float uGust;
uniform float uRain;
uniform float uAoMin;
uniform float uAoH;
uniform float uGrime;
uniform float uMoss;
uniform float uPuddle;
uniform float uVGlow;
uniform float uTransl;
uniform float uWater;
uniform float uCloud;
uniform float uPower;
varying vec3 vEevWP;
#ifdef EEV_VGLOW
varying float vEevGlow;
#endif
float eevHash(vec2 p){ vec3 p3 = fract(vec3(p.xyx) * .1031); p3 += dot(p3, p3.yzx + 33.33); return fract((p3.x + p3.y) * p3.z); }
float eevNoise(vec2 p){
  vec2 i = floor(p), f = fract(p); f = f * f * (3.0 - 2.0 * f);
  return mix(mix(eevHash(i), eevHash(i + vec2(1.0, 0.0)), f.x), mix(eevHash(i + vec2(0.0, 1.0)), eevHash(i + vec2(1.0, 1.0)), f.x), f.y);
}`)
      .replace('#include <normal_fragment_maps>', `#include <normal_fragment_maps>
{
  vec3 eevUp = normalize((viewMatrix * vec4(0.0, 1.0, 0.0, 0.0)).xyz);
  float eevUpF = smoothstep(0.55, 0.95, dot(normal, eevUp));
  #ifdef EEV_AO
    // 接地遮蔽：越靠近地面越暗（世界高度），斜面上形成一圈柔和的接触阴影
    diffuseColor.rgb *= mix(uAoMin, 1.0, smoothstep(0.0, uAoH, vEevWP.y));
  #endif
  #ifdef EEV_GRIME
    // 大尺度污渍：用世界坐标取噪声，同一张贴图在不同位置呈现不同深浅，墙脚更重
    float eevGn = eevNoise(vEevWP.xz * 0.23 + vEevWP.y * 0.31) * 0.6 + eevNoise(vEevWP.xy * 0.9 + vEevWP.z * 0.7) * 0.4;
    float eevGk = smoothstep(0.32, 0.74, eevGn);
    float eevFoot = 1.0 - 0.35 * (1.0 - smoothstep(0.0, 1.4, vEevWP.y));
    diffuseColor.rgb *= mix(1.0 - 0.34 * uGrime * eevFoot, 1.0 + 0.1 * uGrime, eevGk);
  #endif
  #ifdef EEV_MOSS
    // 苔痕：朝上的面与背阴处按世界噪声长苔，颜色偏绿、粗糙度拉高（不反光）
    float eevMn = eevNoise(vEevWP.xz * 0.9 + 7.3) * 0.6 + eevNoise(vEevWP.xz * 3.1 + 2.0) * 0.4;
    float eevMk = smoothstep(0.52, 0.72, eevMn) * uMoss * (0.35 + 0.65 * eevUpF);
    diffuseColor.rgb = mix(diffuseColor.rgb, diffuseColor.rgb * vec3(0.55, 0.8, 0.5) + vec3(0.0, 0.02, 0.0), eevMk);
    roughnessFactor = mix(roughnessFactor, 0.95, eevMk);
  #endif
  #ifdef EEV_WET
    float eevWn = eevNoise(vEevWP.xz * 0.42) * 0.65 + eevNoise(vEevWP.xz * 1.7 + 11.0) * 0.35;
    float eevWet = smoothstep(0.31, 0.76, eevWn) * ${f(wet)} * uWet * eevUpF;
    diffuseColor.rgb *= mix(1.0, 0.58, eevWet);
    roughnessFactor = mix(roughnessFactor, 0.29, eevWet);
  #endif
  #ifdef EEV_PUDDLE
    // 积水：低洼处把法线压平、粗糙度压到镜面，路灯在地面拉出完整倒影
    float eevPn = eevNoise(vEevWP.xz * 0.55 + 3.7) * 0.7 + eevNoise(vEevWP.xz * 2.3) * 0.3;
    float eevPk = smoothstep(0.56, 0.68, eevPn) * uPuddle * eevUpF;
    normal = normalize(mix(normal, nonPerturbedNormal, eevPk));
    diffuseColor.rgb *= mix(1.0, 0.5, eevPk);
    roughnessFactor = mix(roughnessFactor, 0.235, eevPk);
  #endif
  #ifdef EEV_WATER
    // 雨滴涟漪：每个世界坐标格子里一圈向外扩散的环，叠加成水面细碎的高光
    vec2 eevWp = vEevWP.xz * 2.4;
    vec2 eevCell = floor(eevWp);
    vec2 eevF = fract(eevWp) - 0.5;
    float eevH1 = eevHash(eevCell);
    float eevPh = fract(uTime * (0.5 + 0.4 * eevH1) + eevH1 * 9.0);
    vec2 eevC = (vec2(eevHash(eevCell + 3.1), eevHash(eevCell + 7.7)) - 0.5) * 0.45;
    vec2 eevDv = eevF - eevC;
    float eevD = length(eevDv);
    float eevRing = sin((eevD - eevPh * 0.5) * 46.0) * (1.0 - smoothstep(0.0, 0.1, abs(eevD - eevPh * 0.5))) * (1.0 - eevPh);
    // 偏心波环在最近的格边之前消散，避免水洼出现方格截线。
    eevRing *= 1.0 - smoothstep(0.30, 0.50, max(abs(eevF.x),abs(eevF.y)));
    vec3 eevNw = vec3(eevDv.x, 0.0, eevDv.y) / max(eevD, 0.001) * eevRing * uRain * uWater * eevUpF;
    normal = normalize(normal + (viewMatrix * vec4(eevNw, 0.0)).xyz * 0.22);
    roughnessFactor = mix(roughnessFactor, 0.215, uWater * eevUpF);
  #endif
}`)
      .replace('#include <emissivemap_fragment>', `#include <emissivemap_fragment>
{
  // 视线与法线夹角越大越亮：从上方斜看时，朝上的面不亮，侧面边缘亮
  vec3 Vv = isOrthographic ? vec3(0.,0.,1.) : normalize(vViewPosition);
  float fres = pow(1.0 - clamp(abs(dot(normal, -Vv)), 0.0, 1.0), 2.6);
  // 只让朝向月光一侧（画面左上）的边缘发亮，暗侧保持干净
  float side = clamp(0.55 + 0.45 * dot(normal, normalize(vec3(-0.6, 0.6, 0.3))), 0.0, 1.0);
  totalEmissiveRadiance += uRimColor * fres * side * uRim * uRimBoost;
  #ifdef EEV_VGLOW
    // 顶点自发光：窗、灯泡、指示牌靠 aGlow 亮起来，不必为每个发光件多开一个 draw call
    totalEmissiveRadiance += diffuseColor.rgb * vEevGlow * uVGlow * uPower;
  #endif
  #ifdef EEV_TRANSL
    // 布料透光：月光从背面透过织物（世界空间月光方向固定，见 GameView 的月光位置）
    vec3 eevNrmW = inverseTransformDirection(normal, viewMatrix);
    float eevTr = 0.25 + 0.75 * max(0.0, dot(-eevNrmW, vec3(-0.4515, 0.8465, -0.2822)));
    totalEmissiveRadiance += diffuseColor.rgb * uTransl * eevTr * 0.35;
  #endif
}`)
      .replace('#include <lights_fragment_begin>', `float eevCloudK = 1.0;
{
  // 云影：沿月光方向把世界坐标投到云层高度取噪声，云随风缓慢移动。
  // 云遮住月亮时平行光与天光一起变暗，地面与墙面上出现缓慢游走的阴影。
  // 尺度取 ~7 个世界单位一格：一屏里始终能看到两三块云影在走，太大就看不出"动"了
  vec2 eevCp = vEevWP.xz + vec2(-0.5334, -0.3334) * (14.0 - vEevWP.y);
  vec2 eevCq = eevCp * 0.14 + vec2(uTime * 0.112, uTime * 0.066);
  float eevCn = eevNoise(eevCq) * 0.62 + eevNoise(eevCq * 2.7 + 4.0) * 0.38;
  eevCloudK = mix(1.0, 0.34, smoothstep(0.56, 0.74, eevCn) * uCloud);
}
// 天光（半球光 + HDRI）也一起压暗：月光只占画面亮度的一小部分，只压它云影几乎看不出来
float eevCloudAmb = 0.5 + 0.5 * eevCloudK;
${LIGHTS_BEGIN}
#if defined( RE_IndirectDiffuse )
  irradiance *= eevCloudAmb;
#endif`)
      .replace('#include <lights_fragment_maps>', `#include <lights_fragment_maps>
#if defined( RE_IndirectDiffuse )
  iblIrradiance *= eevCloudAmb;
#endif
#if defined( RE_IndirectSpecular )
  radiance *= eevCloudAmb;
#endif`);
    applyOil(shader, SharedUniforms.uOil);
  };
  m.customProgramCacheKey = () => `eev|${rim.toFixed(2)}|${o.rimColor ?? 0x6f9fb8}|${ao}|${aoH}|${wet}|${grime}|${moss}|${puddle}|${sw ? `${swAmp}|${swFreq}|${sw.by ?? 'uvy'}|${swScale}` : '-'}|${vglow}|${transl}|${water}|${sw?.worldPhase ? 1 : 0}`;
}

function build(o: MatOpts): THREE.MeshStandardMaterial {
  const m = new THREE.MeshStandardMaterial({
    color: o.color ?? 0xffffff,
    roughness: o.rough ?? 0.88,
    metalness: o.metal ?? 0.0,
    flatShading: o.flat ?? true,
    transparent: o.transparent ?? false,
    opacity: o.opacity ?? 1,
    side: o.side ?? THREE.FrontSide,
    vertexColors: o.vertexColors ?? false,
  });
  if (o.map) {
    const t = tex(o.map).clone();
    t.needsUpdate = true;
    if (o.repeat) t.repeat.set(o.repeat[0], o.repeat[1]);
    m.map = t;
    if (o.normal) {
      const n = normalTex(o.map).clone();
      n.needsUpdate = true;
      if (o.repeat) n.repeat.set(o.repeat[0], o.repeat[1]);
      m.normalMap = n;
      m.normalScale.set(o.normal, o.normal);
    }
  }
  if (o.emissive !== undefined) { m.emissive.setHex(o.emissive); m.emissiveIntensity = o.emissiveIntensity ?? 1; }
  // 供 WorldBuilder 的 bake() 判断是否要保留 aGlow 属性
  if (o.vertexGlow) m.userData.eevVGlow = o.vertexGlow;
  patch(m, o);
  return m;
}

export function mat(key: string, o: MatOpts = {}): THREE.MeshStandardMaterial {
  const fullKey = `${key}|${JSON.stringify(o)}`;
  const hit = cache.get(fullKey);
  if (hit) return hit;
  const m = build(o);
  cache.set(fullKey, m);
  return m;
}

/** 独立实例（不进缓存）：角色等需要单独改色 / 受击闪白的对象使用；调用方负责 dispose() */
export function matInstance(o: MatOpts = {}): THREE.MeshStandardMaterial { return build(o); }

/** 纯发光材质（窗户、灯泡、指示灯）——不受光照、进泛光 */
const basicCache = new Map<string, THREE.MeshBasicMaterial>();
export function glow(color: number, intensity = 1, opts: { transparent?: boolean; opacity?: number; additive?: boolean } = {}): THREE.MeshBasicMaterial {
  const key = `${color}_${intensity}_${opts.transparent ?? false}_${opts.opacity ?? 1}_${opts.additive ?? false}`;
  const hit = basicCache.get(key);
  if (hit) return hit;
  const c = new THREE.Color(color).multiplyScalar(intensity);
  const m = new THREE.MeshBasicMaterial({
    color: c, transparent: opts.transparent ?? false, opacity: opts.opacity ?? 1,
    blending: opts.additive ? THREE.AdditiveBlending : THREE.NormalBlending,
    depthWrite: !(opts.additive || opts.transparent), fog: !opts.additive,
  });
  m.toneMapped = false;
  basicCache.set(key, m);
  return m;
}

export function disposeMats() {
  disposeBrush();
  cache.forEach(m => { m.map?.dispose(); m.normalMap?.dispose(); m.dispose(); });
  basicCache.forEach(m => m.dispose());
  cache.clear(); basicCache.clear();
}

// ── 常用材质预设（色板来自设定集 §9.2）─────────────────────────────
export const MP = {
  brick:    (rx = 1, ry = 1) => mat(`brick_${rx}_${ry}`, { map: 'brick', repeat: [rx, ry], normal: 1.0, rough: 0.92 }),
  plaster:  (rx = 1, ry = 1) => mat(`plaster_${rx}_${ry}`, { map: 'plaster', repeat: [rx, ry], normal: 0.5, rough: 0.95 }),
  plank:    (rx = 1, ry = 1) => mat(`plank_${rx}_${ry}`, { map: 'woodPlank', repeat: [rx, ry], normal: 0.9, rough: 0.9 }),
  crate:    () => mat('crate', { map: 'woodCrate', normal: 0.9, rough: 0.85 }),
  roof:     (rx = 1, ry = 1) => mat(`roof_${rx}_${ry}`, { map: 'roofTile', repeat: [rx, ry], normal: 1.2, rough: 0.75 }),
  tin:      (rx = 1, ry = 1) => mat(`tin_${rx}_${ry}`, { map: 'tin', repeat: [rx, ry], normal: 1.0, rough: 0.5, metal: 0.35 }),
  panel:    (rx = 1, ry = 1) => mat(`panel_${rx}_${ry}`, { map: 'metalPanel', repeat: [rx, ry], normal: 0.8, rough: 0.55, metal: 0.3 }),
  concrete: (rx = 1, ry = 1) => mat(`concrete_${rx}_${ry}`, { map: 'concrete', repeat: [rx, ry], normal: 0.6, rough: 0.8 }),
  // 湿润路面：低粗糙度 + 水膜让路灯在地面拉出高光
  cobble:   (rx = 1, ry = 1) => mat(`cobble_${rx}_${ry}`, { map: 'cobble', repeat: [rx, ry], normal: .66, rough: .52, metal: 0.05, rim: 0, ao: 0, wet: 1 }),
  gravel:   (rx = 1, ry = 1) => mat(`gravel_${rx}_${ry}`, { map: 'gravel', repeat: [rx, ry], normal: .67, rough: 0.7, rim: 0, ao: 0, wet: 0.7 }),
  dirt:     (rx = 1, ry = 1) => mat(`dirt_${rx}_${ry}`, { map: 'dirt', repeat: [rx, ry], normal: .54, rough: 0.62, rim: 0, ao: 0, wet: 0.8 }),
  grass:    (rx = 1, ry = 1) => mat(`grass_${rx}_${ry}`, { map: 'grass', repeat: [rx, ry], normal: 0.6, rough: 0.9, rim: 0, ao: 0 }),
  poster:   () => mat('poster', { map: 'poster', rough: 0.95, rim: 0, flat: false, ao: 0 }),
  sign:     () => mat('sign', { map: 'sign', rough: 0.4, metal: 0.1, rim: 0, flat: false, ao: 0 }),
  color:    (c: number, rough = 0.85, metal = 0, rim = 0.3) => mat(`c_${c}_${rough}_${metal}_${rim}`, { color: c, rough, metal, rim }),
  iron:     () => mat('iron', { color: 0x1e2e2c, rough: 0.55, metal: 0.55 }),
  coal:     () => mat('coal', { color: 0x243432, rough: 0.6, metal: 0.3 }),
  rust:     () => mat('rust', { color: 0x6a3e2a, rough: 0.8, metal: 0.2 }),
  woodDark: () => mat('woodDark', { color: 0x2a2018, rough: 0.9 }),
  puddle:   () => mat('puddle', { color: 0x1e3832, rough: 0.05, metal: 0.3, rim: 0, flat: false, transparent: true, opacity: 0.5, ao: 0 }),
  // ── V2 新增贴图预设（参数风格与 MP.brick 一致）──
  rustMap:  (rx = 1, ry = 1) => mat(`rustMap_${rx}_${ry}`, { map: 'rust', repeat: [rx, ry], normal: 1.0, rough: 0.62, metal: 0.4, wet: 0.55, grime: 0.5 }),
  leaves:   (rx = 1, ry = 1) => mat(`leaves_${rx}_${ry}`, { map: 'leaves', repeat: [rx, ry], normal: 0.8, rough: 0.88, rim: 0.35, moss: 0.3 }),
  fabric:   (rx = 1, ry = 1) => mat(`fabric_${rx}_${ry}`, { map: 'fabric', repeat: [rx, ry], normal: 0.7, rough: 0.95, rim: 0.4, translucent: 0.5 }),
  shingle:  (rx = 1, ry = 1) => mat(`shingle_${rx}_${ry}`, { map: 'shingle', repeat: [rx, ry], normal: 1.2, rough: 0.8, wet: 0.5, moss: 0.4 }),
  /** 雨夜水洼：透明 + 雨滴涟漪法线（WorldBuilder 的积水用；与 MP.puddle 并存） */
  puddleRain: () => mat('puddleRain', { color: 0x1e3832, rough: 0.06, metal: 0.3, rim: 0, flat: false, transparent: true, opacity: 0.55, ao: 0, water: 1 }),
};
