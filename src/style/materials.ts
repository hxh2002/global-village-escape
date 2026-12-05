/**
 * materials.ts — 统一材质库
 * 低多边形平面着色（flatShading）为基础，色板来自 palette.ts
 * 材质以键名共享实例，减少 GPU 状态切换
 */
import * as THREE from 'three';
import { COLOR } from './palette';

const cache = new Map<string, THREE.Material>();

function flat(opts: THREE.MeshStandardMaterialParameters): THREE.MeshStandardMaterial {
  return new THREE.MeshStandardMaterial({ flatShading: true, ...opts });
}

/** 共享材质注册表（key -> 实例），场景析构时统一 dispose */
export function mat(key: string, factory: () => THREE.Material): THREE.Material {
  if (!cache.has(key)) cache.set(key, factory());
  return cache.get(key)!;
}

export const M = {
  // ── 建筑基础 ──
  wallPlaster:  () => mat('wall.plaster',  () => flat({ color: COLOR.paperYellow,  roughness: 0.9 })),
  wallBrick:    () => mat('wall.brick',    () => flat({ color: COLOR.rustRed,     roughness: 0.95 })),
  wallWood:     () => mat('wall.wood',     () => flat({ color: 0x8A7A5C,          roughness: 0.85 })),
  roofTile:     () => mat('roof.tile',     () => flat({ color: 0x9A6B4F,          roughness: 0.9 })),
  roofTin:      () => mat('roof.tin',      () => flat({ color: 0x6B7078,          roughness: 0.6, metalness: 0.4 })),

  // ── 地面 ──
  groundDirt:   () => mat('ground.dirt',   () => flat({ color: 0x8B7A5E,          roughness: 1.0 })),
  groundGrass:  () => mat('ground.grass',  () => flat({ color: COLOR.oliveGreen,  roughness: 1.0 })),
  roadGravel:   () => mat('road.gravel',   () => flat({ color: 0x6E6A62,          roughness: 1.0 })),
  railMetal:    () => mat('rail.metal',    () => flat({ color: 0x5A5F66,          roughness: 0.5, metalness: 0.6 })),
  sleeperWood:  () => mat('sleeper.wood',  () => flat({ color: 0x4E3B2A,          roughness: 0.95 })),

  // ── 工业设施 ──
  steelCyan:    () => mat('steel.cyan',    () => flat({ color: COLOR.coalBlue,    roughness: 0.55, metalness: 0.35 })),
  steelDark:    () => mat('steel.dark',    () => flat({ color: 0x23282E,          roughness: 0.6,  metalness: 0.5 })),
  crateWood:    () => mat('crate.wood',    () => flat({ color: 0x9C8560,          roughness: 0.9 })),
  crateMetal:   () => mat('crate.metal',   () => flat({ color: 0x566068,          roughness: 0.65, metalness: 0.3 })),

  // ── 灯具发光面（Emissive，实际光晕由 light fx 提供）──
  lampWarm:     () => mat('lamp.warm',     () => new THREE.MeshBasicMaterial({ color: COLOR.warnYellow })),
  lampCold:     () => mat('lamp.cold',     () => new THREE.MeshBasicMaterial({ color: COLOR.coldCyan })),
  custodianEye: () => mat('custodian.eye', () => new THREE.MeshBasicMaterial({ color: COLOR.coldCyan })),

  // ── 任务/可交互物 ──
  taskConsole:  () => mat('task.console',  () => flat({ color: 0x3E4854,          roughness: 0.7, metalness: 0.2 })),
  taskGlow:     () => mat('task.glow',     () => new THREE.MeshBasicMaterial({ color: COLOR.taskGlow, transparent: true, opacity: 0.75 })),

  // ── 角色基础 ──
  civilianBody: (skin: number) => mat(`civ.body.${skin}`, () => flat({ color: skin,   roughness: 0.8 })),
  custodianSuit:() => mat('cust.suit',     () => flat({ color: 0x2E3440,          roughness: 0.7 })),
  custodianPlate:() => mat('cust.plate',   () => flat({ color: 0x4A5460,          roughness: 0.5, metalness: 0.45 })),
} as const;

/** 释放全部共享材质（场景切换时调用） */
export function disposeMaterials() {
  cache.forEach(m => m.dispose());
  cache.clear();
}
