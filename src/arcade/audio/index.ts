import {AudioDevice,type Mixer} from '../../engine/audio'
import {dice} from '../../engine/random'
import type {Attack,Cue} from '../game'
import type {Point} from '../../core/Pursuit'
import {patches,type Sound} from './patches'
import {acoustics,type PlaySound,type ProjectX} from './space'
export {stationEvent,locate,acoustics,type PlaySound} from './space'
export {patches,type Sound} from './patches'

const rainL={hz:1540,q:.64,pan:-.75,rate:.93},rainR={hz:2330,q:.58,pan:.75,rate:1.071}
const surf={hz:410,q:.61,pan:.25,rate:.68},pump={hz:112,q:5,pan:0,rate:.74}
const wheels={hz:168,q:1.24,pan:-.25,rate:.85}
const urgent=new Set<Sound>(['hurt','clear','over','skill','scan','gate','power'])
const fixed=new Set<Sound>(['beat','alert','click','scan','catch'])
const steps=new Set<Sound>(['grass','gravel','cobble','wood','metal','concrete','water'])
const quantize=(x:number)=>Math.round(x*24)/24

export class AudioFX extends AudioDevice{
  private rand=dice(693)
  private nextBeat=0
  private nextDetail=0
  private nextWheel=0
  private nextMix=0
  private duck=0
  private last=new Map<Sound,number>()
  stop(){
    super.stop()
    this.last.clear()
    this.nextBeat=this.nextDetail=this.nextWheel=this.nextMix=this.duck=0
  }
  play:PlaySound=(cue,opts={})=>{
    const a=this.output
    if(!a)return
    const t=a.ctx.currentTime,impact=urgent.has(cue)
    const interval=cue==='shot'?.045:cue==='relay'?.061:steps.has(cue)?0:.026
    if(t-(this.last.get(cue)??-1)<interval)return
    const rate=(opts.rate??1)*(fixed.has(cue)?1:.945+this.rand(111)*.001)
    const priority=opts.priority??(impact?3:1)
    if(a.play(patches[cue],{...opts,rate,priority,dry:cue==='click'||cue==='beat'})){
      this.last.set(cue,t)
      if(impact){this.duck=t+.32;this.nextMix=0}
    }
  }
  private rail(a:Mixer,t:number,gain:number,pan:number){
    a.bed('rail',wheels,gain*.085)
    if(gain>.12&&t>=this.nextWheel){
      this.play('wheels',{pan,gain:gain*.42,priority:0})
      this.nextWheel=t+.68+this.rand(7)*.012
    }
  }
  runEvent=(cue:Cue,attack?:Attack)=>{
    if(!attack){this.play(cue);return}
    const warning:Record<Attack,Sound>={
      bell:'alert',book:'swing',train:'wheels',beacon:'scan',speaker:'lock',
      cone:'latch',ray:'power',drone:'pipe',fence:'metal',
    }
    this.play(warning[attack],{gain:.52,pan:.63,priority:2})
  }
  express(){
    const a=this.output
    if(!a||a.ctx.currentTime<this.nextMix)return
    const t=a.ctx.currentTime
    this.nextMix=t+.08
    a.reflections(.19)
    this.rail(a,t,t<this.duck?.21:.59,.55*Math.sin(t*.81))
  }
  station(ear:Point,threat:number,right:ProjectX){
    const a=this.output
    if(!a)return
    const t=a.ctx.currentTime
    if(t>=this.nextMix){
      this.nextMix=t+.08
      const {rain,bank,room,below,rail}=acoustics(ear)
      const base=quantize((t<this.duck?.39:1)*(1-.34*threat))
      const rainLevel=quantize(rain*base*(.92+.08*Math.sin(t*.67)))
      a.reflections(room)
      a.bed('rainL',rainL,rainLevel*.021)
      a.bed('rainR',rainR,rainLevel*.018)
      a.bed('surf',surf,quantize(bank*base*(.71+.25*Math.sin(t*2.2)))*.09)
      a.bed('pump',pump,quantize(below*base*(.85+.12*Math.sin(t*3.4)))*.26)
      this.rail(a,t,quantize(rail*base),right(0,-5)/92)
      if(t>=this.nextDetail){
        const pan=(this.rand(17)-8)/10
        if(below>.48)this.play('pipe',{gain:below*.56,pan,priority:0})
        else this.play('drop',{gain:rainLevel*(.24+.32*bank),pan,priority:0,rate:.65+this.rand(74)*.01})
        this.nextDetail=t+(below>.48?1.2:.24)+this.rand(960)*.001
      }
    }
    if(threat<.35){this.nextBeat=0;return}
    if(t>=this.nextBeat){
      const k=Math.min(1,(threat-.35)/.65)
      this.play('beat',{gain:.39+.61*k,priority:2})
      this.nextBeat=t+60/(55+65*k)
    }
  }
}
