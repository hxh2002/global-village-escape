import type {GameEvent,MatchState} from '../../core/GameLogic'
import {observer} from '../../core/Sight'
import {range,type Point} from '../../core/Pursuit'
import {hasLineOfSight,LOCKERS} from '../../world/MapData'
import {elevation} from '../../world/Levels'
import {exposedAt,materialAt,sheltered,surfaces} from '../surface'
import type {SoundOptions} from '../../engine/audio'
import type {Sound} from './patches'

export type PlaySound=(cue:Sound,options?:SoundOptions)=>void
export type ProjectX=(x:number,z:number)=>number
export function locate(ear:Point,source:Point,radius:number,right:ProjectX):SoundOptions|undefined{
  const distance=range(ear,source)
  if(distance>=radius)return
  const level=Math.abs(elevation(ear.x,ear.z)-elevation(source.x,source.z))
  const blocked=level>1.5||!hasLineOfSight(ear.x,ear.z,source.x,source.z)
  const far=distance/radius
  return {gain:(1-far)*(blocked?.35:1),pan:right(source.x-ear.x,source.z-ear.z)/125,
    cutoff:blocked?860:far>.3?6500-4700*far:0}
}

// Visibility is an input, never inferred from a sound. A scan warning and
// the danger pulse carry no directional information about a hidden opponent.
export function stationEvent(s:MatchState,e:GameEvent,play:PlaySound,right:ProjectX){
  const ear=observer(s.units)!
  const local=(cue:Sound,p:Point,r:number,priority=1)=>{
    const options=locate(ear,p,r,right)
    if(options)play(cue,{...options,priority})
  }
  switch(e.type){
    case 'scan':if(range(ear,e)<=e.r+3)play('scan',{priority:3});break
    case 'hit':case 'swing':case 'step':{
      const u=s.units.find(u=>u.id===e.id)
      if(!u||u.hidden||!u.isLocal&&!u.visible)break
      if(e.type==='step'){
        const m=materialAt(e.x,e.z)
        const foot=m==='cobble'&&!exposedAt(e.x,e.z)?'concrete':surfaces[m].step
        const opts=locate(ear,e,e.heavy?26:14,right)
        if(!opts)break
        // The gait event sets the cadence. Brighten the running impact
        // without scheduling extra sounds between footfalls.
        const rate=e.heavy?.78:u.action==='run'?1.08:1
        play(foot,{...opts,rate,priority:u.isLocal?2:1})
        if(e.heavy)play('heavy',opts)
      }else if(e.type==='hit')local('hurt',e,15,4)
      else local('swing',u,15,3)
      break
    }
    case 'stone':play(e.action==='picked'?'gravel':'dodge',{gain:.57,rate:1.23});break
    case 'clank':
      if(e.source==='stone'){
        const power=e.strength??34,o=locate(ear,e,power,right)
        if(o)play('stone',{...o,gain:(o.gain??1)*power/34,rate:power===25?1.24:power===16?.82:1,priority:3})
        break
      }
      local(e.source==='locker'?'latch':'metal',e,e.source==='decoy'?34:e.source==='wall'?17:5);break
    case 'hideIn':if(ear.id===e.id)play('latch');break
    case 'lockerOpen':{
      const door=LOCKERS.find(p=>p.id===e.lockerId)
      if(door)local('latch',door,10)
      break
    }
    case 'taskTick':{
      const task=s.tasks.find(a=>a.id===e.id)
      if(task)local('relay',task,4)
      break
    }
    case 'gateOpen':{
      const exit=s.exits.find(a=>a.id===e.exitId)
      if(exit)local('gate',exit,22,3)
      play('alert',{priority:3});break
    }
    case 'actionStart':play('click');break
    case 'chime':if(e.cue!=='school')play(e.cue==='power'?'skill':'alert');break
    case 'skillCheck':play('alert',{priority:4});break
    case 'skillResult':play(e.ok?'catch':'lock',{priority:4});break
    case 'taskDone':play('power',{priority:3});break
    case 'exitsPowered':play('gate',{priority:3});break
    case 'rescued':case 'escaped':play('rescue');break
    case 'lock':case 'restrained':play('lock',{priority:2});break
  }
}

export function acoustics(ear:Point){
  const below=Math.max(0,-elevation(ear.x,ear.z)/3)
  const covered=sheltered(ear)
  return {rain:(covered?.18:1)*(1-below*.85),room:below>.5?.96:covered?.65:.12,
    bank:Math.max(0,(ear.z-18)/11),rail:Math.max(0,(-ear.z-14)/13),below}
}
