import type {Station} from './station'
import {mobile,needsHelp,range} from '../core/Pursuit'
import {talents,lockRadius} from '../core/Quick'
import {stoneLabel} from '../core/Stones'

// Stable slots, shared by touch and keyboard. Keep rules outside the DOM
// so visibility and cooldowns can be checked against a match snapshot.
const glyphs:Record<string,string>={
  维修:'wrench',维修中:'wrench',校验:'check',翻墙:'boot',拉闸:'switch',拉闸中:'switch',
  躲藏:'door',出来:'door',搜柜:'door',攻击:'blade',带走:'crew',登记:'lock',封锁中:'lock',
  解救:'cross',扶起:'cross',包扎:'cross',救援中:'cross',治疗中:'cross',快进:'fast',
}
export const talentIcons=['page','signal','bolt','cross','boot','star']
type Controls=Pick<Station,'state'|'me'|'guard'|'gone'|'target'|'boss'|'pilot'>&{
  engine:Pick<Station['engine'],'talentLeft'>
}
function primary(s:Controls){
  const {prompt,skillCheck,canVault}=s.state,m=s.me
  if(s.gone)return '快进'
  if(skillCheck)return '校验'
  if(prompt){
    if(prompt.startsWith('操作'))return '维修'
    if(prompt.includes('封锁'))return '封锁中'
    if(prompt.includes('柜'))return m.hidden?'出来':s.guard?'搜柜':'躲藏'
    return prompt.slice(0,2)
  }
  if(s.guard)return m.carrying?'互动':'攻击'
  if(canVault)return '翻墙'
  switch(m.action){
    case 'work':return '维修中'
    case 'rescue':return '救援中'
    case 'heal':return '治疗中'
    case 'lever':return '拉闸中'
    default:return '互动'
  }
}
export type Slot='route'|'act'|'one'|'two'|'talent'|'jump'|'power'|'sprint'|'kit'
export type Present=(id:Slot,label:string,glyph:string,show:boolean,cd?:number,locked?:boolean)=>void
export function actionSlots(s:Controls,show:Present){
  const v=s.state,m=s.me,t=v.trail
  const route=t?.following?'停止':!s.guard?'带路':m.carrying?'送往':s.target?.verb==='追击'?'追击':'巡逻'
  show('route',route,t?.following?'stop':'compass',!!t&&!t.arrived&&!t.unsafe&&!!t.path.length)
  const act=primary(s)
  show('act',act,glyphs[act]||'bolt',act!=='互动',0,act.endsWith('中'))
  if(s.guard){
    show('one','点名','signal',true,v.cd.scan)
    show('two','封锁','lock',!v.exits[0].powered&&v.tasks.some(p=>!p.done&&range(p,m)<lockRadius(s.boss)),v.cd.lock)
    return
  }
  const free=mobile(m),stone=v.stones
  const moving=free&&(m.action==='idle'||m.action==='walk'||m.action==='run')
  show('sprint','疾跑','dash',moving)
  const canThrow=stone.held&&moving
  show('one',stoneLabel(stone),'pebble',free&&(!!stone.nearby||canThrow),0,!!stone.flight)
  const help=v.units.some(needsHelp)&&v.units.some(u=>u.role==='civilian'&&mobile(u))
  const order=v.order?(v.order.helper===m.id||!free?'取消':'我去救'):needsHelp(m)?'求援':'救援'
  show('two',order,'cross',!s.gone&&help)
  const skill=s.pilot===0?free&&m.action==='work':s.pilot===3?m.state==='down'||(m.state==='injured'&&free):free
  show('talent',talents[s.pilot][0],talentIcons[s.pilot],skill,s.engine.talentLeft)
}
