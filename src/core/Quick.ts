// Extras for the short match only. Slot numbers are the arcade roster order.
export const talents=[
  ['校订','立刻通过校验，或让手头的设施前进 35%'],
  ['干扰','清除全员标记，阻止点名 10 秒'],
  ['短接','解除所有设施封锁，自己获得 3 秒保护'],
  ['急救','恢复自己的伤势，也能在倒地时自救'],
  ['疾行','补满体力并加速 5 秒'],
  ['幻影','获得 4 秒保护，窜出包围'],
]
export const traits=[
  ['点名','17 米范围预警，标记仍在移动的人'],
  ['听声','能听见 16 米内的奔跑声，提灯照亮前路'],
  ['封路','封锁持续 20 秒，周围 6 米禁止翻墙'],
  ['插播','点名冷却 12 秒，命中后标记持续 8 秒'],
  ['围栏','封锁区内布置护栏，平民移动减慢 35%'],
  ['押送','搬运时移速提高 25%，封锁距离 30 米'],
]
export type Quick={runner:number;name:string;boss:number;bossName:string;district?:number}
// Keep the guard's pace fixed when tuning the survivors' sprint advantage.
export const quickPace={civilian:1.18,custodian:1.15*1.12} as const
export const quickTiming={limit:4*60,repair:21,gate:9} as const
export const lockRadius=(boss?:number)=>boss===5?30:12
export const cordonRadius=(id:number)=>id===2?6:id===4?3.2:0
export function cordon(id:number,sites:{x:number;z:number;lockedFor:number}[],p:{x:number;z:number}){
  const radius=cordonRadius(id)
  return radius>0&&sites.some(t=>t.lockedFor>0&&Math.hypot(t.x-p.x,t.z-p.z)<radius)
}
