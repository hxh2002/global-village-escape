/**
 * theme.ts — UI 设计令牌与共享样式
 * 视觉方向（设定集 §9.3）：公共服务终端 × 私人证据册——纸面、表格、机械仪表、搪瓷标牌。
 * 只用 CSS 渐变 / 边框 / 阴影，不引用图片。正文使用易读的现代黑体，衬线体只用于短标题与编号。
 */
import type { CSSProperties } from 'react';
import { useEffect, useState } from 'react';
import { getSettings, subscribeSettings, type Settings } from '../core/Settings';

export const C = {
  paper: '#D8CCAF',
  paperLight: '#E8DFC8',
  paperDark: '#C4B692',
  ink: '#2A1F14',
  inkSoft: '#4A3D2E',
  inkDim: '#6B6050',
  rule: '#B8A888',
  olive: '#5a7054',
  oliveDark: '#3a4e38',
  coal: '#243840',
  coalDark: '#13232B',     // 更深青黑
  rust: '#A45D48',
  rustDark: '#7E4434',
  warn: '#E5B760',
  cyan: '#85CCC0',         // 青绿（与新场景色温一致）
  shadow: '#09141B',       // 深青黑背景
  enamel: '#214348',       // 青色搪瓷
  cream: '#ECE4CF',
} as const;

export const FONT = {
  title: '"Noto Serif SC","Source Han Serif SC","Songti SC","STSong",serif',
  body: '"Noto Sans SC","PingFang SC","Microsoft YaHei",system-ui,sans-serif',
  mono: '"JetBrains Mono","SFMono-Regular","Menlo","Consolas","Courier New",monospace',
} as const;

/** 半透明版本（hex + alpha 0–1） */
export function alpha(hex: string, a: number): string {
  const h = hex.replace('#', '');
  const r = parseInt(h.slice(0, 2), 16), g = parseInt(h.slice(2, 4), 16), b = parseInt(h.slice(4, 6), 16);
  return `rgba(${r},${g},${b},${a})`;
}

/** mm:ss */
export function fmtClock(sec: number): string {
  const s = Math.max(0, Math.ceil(sec));
  return `${String(Math.floor(s / 60)).padStart(2, '0')}:${String(s % 60).padStart(2, '0')}`;
}

/** 纸张底纹：极淡的纤维横纹 + 边缘泛黄 */
const PAPER_FIBER =
  `repeating-linear-gradient(0deg, rgba(42,31,20,0.025) 0 1px, transparent 1px 3px),` +
  `radial-gradient(ellipse at 50% 40%, transparent 55%, rgba(120,90,50,0.18) 100%)`;

/** 纸面卡片：内衬细线框 + 投影 */
export function paperCard(extra?: CSSProperties): CSSProperties {
  return {
    background: `${PAPER_FIBER}, linear-gradient(180deg, ${C.paperLight} 0%, ${C.paper} 100%)`,
    color: C.ink,
    border: `1px solid ${alpha(C.ink, 0.45)}`,
    borderRadius: 2,
    boxShadow: `inset 0 0 0 4px ${alpha(C.paperLight, 0.9)}, inset 0 0 0 5px ${alpha(C.ink, 0.28)}, 0 8px 24px rgba(0,0,0,0.45), 0 1px 0 rgba(255,255,255,0.15)`,
    ...extra,
  };
}

/** 横格账簿纸：蓝灰横线 + 左侧红色页边线 */
export function ruledPaper(lineGap = 26, margin = 34): CSSProperties {
  return {
    backgroundColor: C.paperLight,
    backgroundImage:
      `linear-gradient(90deg, transparent ${margin}px, ${alpha(C.rust, 0.45)} ${margin}px, ${alpha(C.rust, 0.45)} ${margin + 1}px, transparent ${margin + 1}px),` +
      `repeating-linear-gradient(180deg, transparent 0 ${lineGap - 1}px, ${alpha(C.coal, 0.16)} ${lineGap - 1}px ${lineGap}px),` +
      `radial-gradient(ellipse at 50% 40%, transparent 60%, rgba(120,90,50,0.16) 100%)`,
    color: C.ink,
  };
}

/** 橡皮图章 */
export function stamp(color: string = C.rust, rotate = -8, extra?: CSSProperties): CSSProperties {
  return {
    display: 'inline-block',
    padding: '4px 12px',
    border: `3px double ${color}`,
    borderRadius: 4,
    color,
    fontFamily: FONT.title,
    fontWeight: 900,
    letterSpacing: '0.3em',
    textIndent: '0.3em',
    transform: `rotate(${rotate}deg)`,
    opacity: 0.86,
    mixBlendMode: 'multiply',
    boxShadow: `inset 0 0 0 1px ${alpha(color, 0.4)}`,
    background: `repeating-linear-gradient(115deg, transparent 0 5px, ${alpha(color, 0.05)} 5px 7px)`,
    ...extra,
  };
}

/** 搪瓷标牌：深青底、奶白描边、顶部高光 */
export function enamelPlaque(extra?: CSSProperties): CSSProperties {
  return {
    background: `linear-gradient(180deg, rgba(255,255,255,0.10) 0%, transparent 40%), linear-gradient(180deg, ${C.enamel} 0%, ${C.coal} 100%)`,
    color: C.cream,
    border: `2px solid ${alpha(C.cream, 0.82)}`,
    borderRadius: 6,
    boxShadow: `inset 0 0 0 2px ${C.coalDark}, inset 0 0 0 3px ${alpha(C.cream, 0.25)}, 0 3px 10px rgba(0,0,0,0.5)`,
    ...extra,
  };
}

/** HUD 上的小型暗色底板（半透明，保证地图仍可见） */
export function hudPanel(extra?: CSSProperties): CSSProperties {
  return {
    background: `linear-gradient(180deg, ${alpha(C.enamel, 0.88)} 0%, ${alpha(C.shadow, 0.90)} 100%)`,
    color: C.cream,
    border: `1px solid ${alpha(C.cyan, 0.35)}`,
    borderRadius: 4,
    boxShadow: `0 2px 8px rgba(0,0,0,0.55), inset 0 1px 0 rgba(255,255,255,0.06)`,
    ...extra,
  };
}

/** 小号编号标签（复古字体，仅用于编号/短标题） */
export function smallLabel(color: string = C.inkDim, extra?: CSSProperties): CSSProperties {
  return {
    fontFamily: FONT.mono,
    fontSize: 11,
    letterSpacing: '0.12em',
    color,
    textTransform: 'uppercase',
    ...extra,
  };
}

/** 全屏模态遮罩 */
export function backdrop(extra?: CSSProperties): CSSProperties {
  return {
    position: 'fixed', inset: 0,
    background: `radial-gradient(ellipse at 50% 45%, ${alpha(C.shadow, 0.55)} 0%, ${alpha(C.shadow, 0.88)} 100%)`,
    display: 'flex', alignItems: 'center', justifyContent: 'center',
    padding: 'max(16px, env(safe-area-inset-top)) max(16px, env(safe-area-inset-right)) max(16px, env(safe-area-inset-bottom)) max(16px, env(safe-area-inset-left))',
    fontFamily: FONT.body,
    pointerEvents: 'auto',
    overflowY: 'auto',
    WebkitOverflowScrolling: 'touch',
    zIndex: 40,
    ...extra,
  } as CSSProperties;
}

// ── 全局样式（keyframes + 工具类）────────────────────────────────────
const STYLE_ID = 'eev-ui-styles';

const CSS = `
@keyframes eev-pulse { 0%,100% { opacity: .35 } 50% { opacity: 1 } }
@keyframes eev-stamp-in {
  0% { opacity: 0; transform: scale(1.18) rotate(var(--eev-rot, -8deg)); }
  60% { opacity: .95; transform: scale(.94) rotate(var(--eev-rot, -8deg)); }
  100% { opacity: .86; transform: scale(1) rotate(var(--eev-rot, -8deg)); }
}
@keyframes eev-slide-up { from { opacity: 0; translate: 0 10px; } to { opacity: 1; translate: 0 0; } }
@keyframes eev-static-flicker {
  0%,100% { opacity: .9 } 12% { opacity: .55 } 14% { opacity: .95 } 47% { opacity: .7 } 49% { opacity: 1 } 80% { opacity: .6 }
}
@keyframes eev-fade { from { opacity: 0 } to { opacity: 1 } }
@keyframes eev-caret { 0%,49% { opacity: 1 } 50%,100% { opacity: 0 } }

.eev-root, .eev-root * { box-sizing: border-box; }
.eev-root { -webkit-tap-highlight-color: transparent; -webkit-touch-callout: none; user-select: none; -webkit-user-select: none; }
.eev-anim-slide { animation: eev-slide-up .42s cubic-bezier(.2,.8,.2,1) both; }
.eev-anim-fade { animation: eev-fade .3s ease-out both; }
.eev-anim-stamp { animation: eev-stamp-in .5s cubic-bezier(.3,1.4,.5,1) .35s both; }
.eev-anim-pulse { animation: eev-pulse 1.4s ease-in-out infinite; }
.eev-anim-flicker { animation: eev-static-flicker 2.2s steps(1,end) infinite; }
.eev-caret { display: inline-block; width: .5em; animation: eev-caret 1s steps(1,end) infinite; }

.eev-btn {
  min-width: 44px; min-height: 44px; font: inherit; color: inherit; cursor: pointer; border: none; background: none; margin: 0;
  touch-action: manipulation; transition: transform .08s ease, filter .12s ease, box-shadow .12s ease;
}
.eev-btn:hover:not(:disabled) { filter: brightness(1.08); }
.eev-btn:active:not(:disabled) { transform: translateY(1px); filter: brightness(.94); }
.eev-btn:focus { outline: none; }
.eev-btn:focus-visible { outline: 2px solid ${C.warn}; outline-offset: 3px; }
.eev-btn:disabled { cursor: default; opacity: .55; }
.eev-touch { touch-action: none; }

.eev-range { -webkit-appearance: none; appearance: none; width: 100%; height: 44px; margin: 0; background: transparent; cursor: pointer; }
.eev-range:focus { outline: none; }
.eev-range:focus-visible { outline: 2px solid ${C.warn}; outline-offset: 2px; }
.eev-range::-webkit-slider-runnable-track { height: 6px; background: ${C.paperDark}; border: 1px solid ${alpha(C.ink, 0.5)}; border-radius: 3px; }
.eev-range::-moz-range-track { height: 6px; background: ${C.paperDark}; border: 1px solid ${alpha(C.ink, 0.5)}; border-radius: 3px; }
.eev-range::-webkit-slider-thumb { -webkit-appearance: none; width: 20px; height: 20px; margin-top: -8px; border-radius: 50%; background: radial-gradient(circle at 35% 35%, #F2E9D3, ${C.paperDark} 70%); border: 2px solid ${C.ink}; }
.eev-range::-moz-range-thumb { width: 18px; height: 18px; border-radius: 50%; background: ${C.paperDark}; border: 2px solid ${C.ink}; }

.eev-scroll { scrollbar-width: thin; scrollbar-color: ${alpha(C.ink, 0.4)} transparent; }

@keyframes eev-depart { from { transform: translateX(-20px) } to { transform: translateX(-558px) } }
.eev-train { animation: eev-depart 2.5s cubic-bezier(.35,.05,.35,1) both; }
.eev-scroll { touch-action: pan-y; overscroll-behavior: contain; }
body[data-still] .eev-root * { animation: none !important; transition: none !important; }
body[data-still] .eev-train { display: none; }
body[data-still] .eev-btn:is(:active, :hover) { filter: none; transform: none; }
@media (prefers-reduced-motion: reduce) {
  .eev-train { display: none; }

  .eev-anim-slide, .eev-anim-fade, .eev-anim-stamp, .eev-anim-pulse, .eev-anim-flicker, .eev-caret, .eev-motion { animation: none !important; }
}
`;

/** 注入一次全局样式（幂等） */
export function injectGlobalUIStyles(): void {
  if (typeof document === 'undefined' || document.getElementById(STYLE_ID)) return;
  const el = document.createElement('style');
  el.id = STYLE_ID;
  el.textContent = CSS;
  document.head.appendChild(el);
  // 与样式表同寿命，菜单、简报、HUD 同时遵循无闪烁设置。
  const sync = (s: Settings) => document.body.toggleAttribute('data-still', !s.flashes);
  sync(getSettings());
  subscribeSettings(sync);
}

/** 订阅设置（组件内读取实时设置） */
export function useSettings(): Settings {
  const [s, setS] = useState<Settings>(getSettings);
  useEffect(() => subscribeSettings(setS), []);
  return s;
}
