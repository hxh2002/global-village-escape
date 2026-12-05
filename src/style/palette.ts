/**
 * palette.ts — 逃离地球村 色彩系统
 * 基于设定集 §9.2 的官方色板，双层主题：村镇（暖）/ 管制设施（冷）
 */

export const HEX = {
  // 核心色板
  paperYellow:  '#D8CCAF', // 旧纸米黄 — 民居墙、文件纸张
  oliveGreen:   '#77816B', // 橄榄绿   — 植被、木质陈旧面
  coalBlue:     '#303B44', // 煤灰蓝   — 夜间主色调、工业金属
  rustRed:      '#A45D48', // 铁锈棕红 — 砖墙、旧机械、危险标记
  warnYellow:   '#E1B65B', // 警示黄   — 路灯暖光、广播灯、门牌
  coldCyan:     '#78B8B5', // 冷青     — 监护者指示灯、扫描波纹
  deepShadow:   '#171E26', // 深阴影   — 暗部、夜间地面

  // 派生功能色
  civilianBlue: '#5A8FC4', // 平民标记
  custodianRed: '#C45A5A', // 监护者标记
  taskGlow:     '#E8D87A', // 任务可交互物高亮
  safeGreen:    '#7AC47A', // 出口激活/安全区
  capturedDim:  '#888888', // 被拘束玩家 desaturate

  // UI 功能色
  uiPaper:      '#E8DFC8', // UI 底层纸质背景
  uiInk:        '#2A1F14', // UI 文字深棕墨色
  uiBorder:     '#B8A888', // UI 边框
  uiRed:        '#C0392B', // UI 警告红
  uiDim:        '#6B6050', // UI 次要文字
} as const;

/** 转换为 Three.js 接受的 0xRRGGBB 整数 */
export function hex(h: string): number {
  return parseInt(h.replace('#', ''), 16);
}

/** 色板作为 Three.js 颜色整数常量 */
export const COLOR = {
  paperYellow:  hex(HEX.paperYellow),
  oliveGreen:   hex(HEX.oliveGreen),
  coalBlue:     hex(HEX.coalBlue),
  rustRed:      hex(HEX.rustRed),
  warnYellow:   hex(HEX.warnYellow),
  coldCyan:     hex(HEX.coldCyan),
  deepShadow:   hex(HEX.deepShadow),
  civilianBlue: hex(HEX.civilianBlue),
  custodianRed: hex(HEX.custodianRed),
  taskGlow:     hex(HEX.taskGlow),
  safeGreen:    hex(HEX.safeGreen),
  uiPaper:      hex(HEX.uiPaper),
  uiInk:        hex(HEX.uiInk),
} as const;

/**
 * 场景光照主题
 * 白天村镇 = 暖光，夜间管制区 = 冷工业光
 */
export const LIGHTING_THEME = {
  village_day: {
    ambient:     { color: 0xFFEDD0, intensity: 0.55 },
    sun:         { color: 0xFFF5CC, intensity: 1.6, pos: [30, 40, 20] as const },
    hemi_sky:    0xC8D8E8,
    hemi_ground: 0x8B7355,
    hemi_int:    0.4,
    fog:         { color: 0xC8BEA8, near: 40, far: 90 },
  },
  industrial_night: {
    ambient:     { color: 0x1A2232, intensity: 0.25 },
    sun:         { color: 0x8899BB, intensity: 0.4, pos: [-20, 30, -10] as const },
    hemi_sky:    0x2A3850,
    hemi_ground: 0x101418,
    hemi_int:    0.2,
    fog:         { color: 0x101822, near: 20, far: 55 },
  },
  custodian_alert: {
    ambient:     { color: 0x1A1A2E, intensity: 0.2 },
    sun:         { color: 0x6688CC, intensity: 0.35, pos: [-20, 30, -10] as const },
    hemi_sky:    0x1E2840,
    hemi_ground: 0x0A0C10,
    hemi_int:    0.15,
    fog:         { color: 0x0C1018, near: 15, far: 45 },
  },
} as const;
