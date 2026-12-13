/**
 * Settings.ts — 画质与无障碍设置（localStorage 持久化）
 * 设定集 §8.6 / §9.2：所有特效分档可关闭，闪烁与强烈畸变允许关闭。
 */
export type Quality = 'low' | 'medium' | 'high';

export interface Settings {
  quality: Quality;      // 渲染比例 / 雨量 / 阴影
  dither: boolean;       // 固定微抖，缓解 8 位输出色带
  crt: boolean;          // 桶形畸变 + 扫描线
  grain: boolean;        // 胶片颗粒
  flashes: boolean;      // 受击闪白、静电画面抖动（关闭后只保留 HUD 边框与图标提示）
  shake: boolean;        // 镜头震动
  pixel: boolean;        // 像素风格化：半分辨率、最近邻放大，停用 SMAA
  outline: boolean;      // 像素描边（深度边缘勾线）
  palette: boolean;      // 世界坐标干刷与 32³ 连续插值调色 LUT
  vision: boolean;       // 有限视野：视线外的区域压暗，探索过的区域保留记忆
  lights: boolean;       // 动态光影：云影、窗光地面光斑、手提灯
  // ── v2.1 新增 ──
  smaa: boolean;         // SMAA 抗锯齿（medium/high 默认开）
  autoExposure: boolean; // 自动曝光（场景亮度变化时 EV 缓慢收敛）
  kawaseBloom: boolean;  // 双重 Kawase 泛光（比 Gaussian 更高效）
  particles: boolean;    // GPU 粒子特效（雨溅、蒸汽、火花等）
  volume: number;        // 0–1
  muted: boolean;
  narration: boolean;
  speechVolume: number;
  showHints: boolean;    // 交互提示文字
}

const KEY = 'eev.settings.v1';

function detectQuality(): Quality {
  if (typeof navigator === 'undefined') return 'medium';
  const mobile = /Android|iPhone|iPad|iPod|Mobile/i.test(navigator.userAgent);
  const cores = navigator.hardwareConcurrency ?? 4;
  if (mobile) return cores >= 8 ? 'medium' : 'low';
  return 'high';
}

export const DEFAULT_SETTINGS: Settings = {
  quality: detectQuality(), dither: true, crt: false, grain: false,
  flashes: true, shake: true, pixel: false, outline: true, palette: true, vision: true, lights: true,
  smaa: true, autoExposure: true, kawaseBloom: true, particles: true,
  volume: 0.8, muted: false, narration: true, speechVolume: 1, showHints: true,
};

let current: Settings = (() => {
  try {
    const raw = typeof localStorage !== 'undefined' ? localStorage.getItem(KEY) : null;
    return raw ? { ...DEFAULT_SETTINGS, ...JSON.parse(raw) } : { ...DEFAULT_SETTINGS };
  } catch { return { ...DEFAULT_SETTINGS }; }
})();

const subs = new Set<(s: Settings) => void>();

export function getSettings(): Settings { return current; }
export function updateSettings(patch: Partial<Settings>) {
  current = { ...current, ...patch };
  try { localStorage.setItem(KEY, JSON.stringify(current)); } catch { /* 隐私模式 */ }
  subs.forEach(f => f(current));
}
export function subscribeSettings(f: (s: Settings) => void): () => void { subs.add(f); return () => { subs.delete(f); }; }
