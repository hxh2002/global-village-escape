/**
 * Mat.ts — 材质工厂
 *
 * 所有场景材质都走这里：MeshStandardMaterial + flatShading（低模平直面）
 * + onBeforeCompile 注入的「月光轮廓光」（fresnel rim），
 * 让角色与建筑边缘在夜色中被冷青色勾出来，小屏上也读得清剪影。
 *
 * 材质按 key 缓存共享；需要单独淡出的（遮挡建筑）用 clone()。
 */
import * as THREE from 'three';
import { tex, type TexName } from './Textures';

export interface MatOpts {
  color?: number;
  map?: TexName;
  repeat?: [number, number];
  rough?: number;
  metal?: number;
  emissive?: number;
  emissiveIntensity?: number;
  rim?: number;          // 轮廓光强度（默认 0.35；角色用 0.9）
  rimColor?: number;
  flat?: boolean;
  transparent?: boolean;
  opacity?: number;
  side?: THREE.Side;
  vertexColors?: boolean;
}

/** 全局共享 uniform：雨夜湿润度、时间（给材质做细微闪烁/水光） */
export const SharedUniforms = {
  uTime: { value: 0 },
  uRimBoost: { value: 1 },
};

const cache = new Map<string, THREE.MeshStandardMaterial>();

function patchRim(m: THREE.MeshStandardMaterial, rim: number, rimColor: number) {
  const rc = new THREE.Color(rimColor);
  m.onBeforeCompile = (shader) => {
    shader.uniforms.uRim = { value: rim };
    shader.uniforms.uRimColor = { value: rc };
    shader.uniforms.uRimBoost = SharedUniforms.uRimBoost;
    shader.fragmentShader = shader.fragmentShader
      .replace('#include <common>', `#include <common>
uniform float uRim;
uniform vec3 uRimColor;
uniform float uRimBoost;`)
      .replace('#include <emissivemap_fragment>', `#include <emissivemap_fragment>
{
  // 视线与法线夹角越大越亮：从上方斜看时，朝上的面不亮，侧面边缘亮
  vec3 Vv = normalize(vViewPosition);
  float fres = pow(1.0 - clamp(abs(dot(normal, -Vv)), 0.0, 1.0), 2.6);
  // 只让朝向月光一侧（画面左上）的边缘发亮，暗侧保持干净
  float side = clamp(0.55 + 0.45 * dot(normal, normalize(vec3(-0.6, 0.6, 0.3))), 0.0, 1.0);
  totalEmissiveRadiance += uRimColor * fres * side * uRim * uRimBoost;
}`);
  };
  m.customProgramCacheKey = () => `rim${rim.toFixed(2)}_${rimColor}`;
}

export function mat(key: string, o: MatOpts = {}): THREE.MeshStandardMaterial {
  const hit = cache.get(key);
  if (hit) return hit;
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
  }
  if (o.emissive !== undefined) { m.emissive.setHex(o.emissive); m.emissiveIntensity = o.emissiveIntensity ?? 1; }
  patchRim(m, o.rim ?? 0.3, o.rimColor ?? 0x6f9fb8);
  cache.set(key, m);
  return m;
}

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
  cache.forEach(m => { m.map?.dispose(); m.dispose(); });
  basicCache.forEach(m => m.dispose());
  cache.clear(); basicCache.clear();
}

// ── 常用材质预设（色板来自设定集 §9.2）─────────────────────────────
export const MP = {
  brick:    (rx = 1, ry = 1) => mat(`brick_${rx}_${ry}`, { map: 'brick', repeat: [rx, ry], rough: 0.92 }),
  plaster:  (rx = 1, ry = 1) => mat(`plaster_${rx}_${ry}`, { map: 'plaster', repeat: [rx, ry], rough: 0.95 }),
  plank:    (rx = 1, ry = 1) => mat(`plank_${rx}_${ry}`, { map: 'woodPlank', repeat: [rx, ry], rough: 0.9 }),
  crate:    () => mat('crate', { map: 'woodCrate', rough: 0.85 }),
  roof:     (rx = 1, ry = 1) => mat(`roof_${rx}_${ry}`, { map: 'roofTile', repeat: [rx, ry], rough: 0.75 }),
  tin:      (rx = 1, ry = 1) => mat(`tin_${rx}_${ry}`, { map: 'tin', repeat: [rx, ry], rough: 0.5, metal: 0.35 }),
  panel:    (rx = 1, ry = 1) => mat(`panel_${rx}_${ry}`, { map: 'metalPanel', repeat: [rx, ry], rough: 0.55, metal: 0.3 }),
  concrete: (rx = 1, ry = 1) => mat(`concrete_${rx}_${ry}`, { map: 'concrete', repeat: [rx, ry], rough: 0.8 }),
  // 湿润路面：低粗糙度让路灯在地面拉出高光
  cobble:   (rx = 1, ry = 1) => mat(`cobble_${rx}_${ry}`, { map: 'cobble', repeat: [rx, ry], rough: 0.38, metal: 0.05, rim: 0 }),
  gravel:   (rx = 1, ry = 1) => mat(`gravel_${rx}_${ry}`, { map: 'gravel', repeat: [rx, ry], rough: 0.7, rim: 0 }),
  dirt:     (rx = 1, ry = 1) => mat(`dirt_${rx}_${ry}`, { map: 'dirt', repeat: [rx, ry], rough: 0.62, rim: 0 }),
  grass:    (rx = 1, ry = 1) => mat(`grass_${rx}_${ry}`, { map: 'grass', repeat: [rx, ry], rough: 0.9, rim: 0 }),
  poster:   () => mat('poster', { map: 'poster', rough: 0.95, rim: 0, flat: false }),
  sign:     () => mat('sign', { map: 'sign', rough: 0.4, metal: 0.1, rim: 0, flat: false }),
  color:    (c: number, rough = 0.85, metal = 0, rim = 0.3) => mat(`c_${c}_${rough}_${metal}_${rim}`, { color: c, rough, metal, rim }),
  iron:     () => mat('iron', { color: 0x2b3238, rough: 0.55, metal: 0.55 }),
  coal:     () => mat('coal', { color: 0x303B44, rough: 0.6, metal: 0.3 }),
  rust:     () => mat('rust', { color: 0x7d4a3a, rough: 0.8, metal: 0.2 }),
  woodDark: () => mat('woodDark', { color: 0x4a3a2a, rough: 0.9 }),
  puddle:   () => mat('puddle', { color: 0x46525e, rough: 0.05, metal: 0.3, rim: 0, flat: false, transparent: true, opacity: 0.5 }),
};
