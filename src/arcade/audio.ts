import type {Surface} from '../core/GameLogic'
import type {Cue} from './game'

type Sound=Cue|Surface|'relay'|'swing'|'scan'|'gate'|'beat'
export type PlaySound=(cue:Sound,volume?:number,pan?:number,heavy?:boolean)=>void
const tones={
  jump:[360,870,.13],skill:[240,1060,.26],catch:[1070,1520,.065],clear:[545,1440,.28],
  over:[335,67,.37],click:[630,420,.065],dodge:[470,690,.08],
}

// Adapted from AudioEngine's procedural effects. One shared noise buffer,
// bounded transient voices and fixed pan buses, with no music or audio files.
class Mixer{
  private noise:AudioBuffer
  private cursor=0
  private buses:AudioNode[]=[]
  private live=new Set<AudioScheduledSourceNode>()
  private rain?:GainNode
  private indoors=false
  private nextBeat=0
  constructor(readonly ctx:AudioContext){
    this.noise=ctx.createBuffer(1,ctx.sampleRate*2,ctx.sampleRate)
    const data=this.noise.getChannelData(0)
    let seed=17981
    for(let i=0;i<data.length;i++){
      seed=Math.imul(1664525,seed)+1013904223|0
      data[i]=seed/2147483648
    }
    for(let i=-4;i<=4;i++){
      if(!i||!ctx.createStereoPanner){this.buses.push(ctx.destination);continue}
      const bus=ctx.createStereoPanner()
      bus.pan.value=i/4
      bus.connect(ctx.destination)
      this.buses.push(bus)
    }
  }
  stop(){
    for(const node of this.live)node.stop()
    this.live.clear()
    this.rain=undefined
    this.nextBeat=0
  }
  private track(node:AudioScheduledSourceNode){
    this.live.add(node)
    node.onended=()=>{this.live.delete(node);node.disconnect()}
  }
  station(indoors:boolean,threat:number){
    const a=this.ctx,t=a.currentTime
    if(!this.rain){
      const noise=a.createBufferSource(),filter=a.createBiquadFilter()
      noise.buffer=this.noise;noise.loop=true
      filter.type='bandpass';filter.frequency.value=1750;filter.Q.value=.55
      const vol=this.rain=a.createGain()
      vol.gain.value=0
      noise.connect(filter);filter.connect(vol);vol.connect(a.destination)
      this.track(noise);noise.start()
      this.indoors=!indoors
    }
    if(indoors!==this.indoors){
      this.indoors=indoors
      this.rain.gain.setTargetAtTime(indoors?.004:.021,t,.14)
    }
    if(threat<.35){this.nextBeat=0;return}
    if(t>=this.nextBeat){
      const k=(threat-.35)/.65
      this.play('beat',.4+.6*k)
      this.nextBeat=t+60/(55+65*k)
    }
  }
  play(cue:Sound,volume=1,pan=0,heavy=false){
    const a=this.ctx,now=a.currentTime
    if(volume<=.02||this.live.size>=32)return
    const bus=this.buses[4+Math.round(4*Math.max(-1,Math.min(1,pan)))]
    const voice=(src:AudioScheduledSourceNode,out:AudioNode,start:number,d:number,peak:number,attack=.003)=>{
      const v=a.createGain()
      v.gain.setValueAtTime(0,start)
      v.gain.linearRampToValueAtTime(peak*volume,start+attack)
      v.gain.exponentialRampToValueAtTime(.0001,start+d)
      out.connect(v);v.connect(bus)
      this.track(src)
      src.stop(start+d)
    }
    const tone=(from:number,to:number,d:number,peak:number,delay=0,type:OscillatorType='sine')=>{
      const osc=a.createOscillator(),t=now+delay
      osc.type=type;osc.frequency.setValueAtTime(from,t)
      osc.frequency.exponentialRampToValueAtTime(to,t+d)
      osc.start(t);voice(osc,osc,t,d,peak,cue==='beat'?.008:.003)
    }
    const hiss=(freq:number,d:number,peak:number,q=1,delay=0,sweep=0)=>{
      const src=a.createBufferSource(),f=a.createBiquadFilter(),t=now+delay
      f.type=q?'bandpass':'lowpass';f.Q.value=q
      f.frequency.setValueAtTime(freq,t)
      if(sweep){
        f.frequency.exponentialRampToValueAtTime(sweep,t+d*.35)
        f.frequency.exponentialRampToValueAtTime(freq,t+d)
      }
      src.buffer=this.noise;src.connect(f)
      this.cursor=(this.cursor+.137)%1
      src.start(t,this.cursor);voice(src,f,t,d,peak,sweep?d*.31:.003)
    }
    const k=heavy?.65:1
    switch(cue){
      case 'land':tone(135,60,.11,.11);hiss(1500,.075,.13,2);return
      case 'wood':
        tone(150*k,80*k,.12,.095);hiss(600,.08,.12);break
      case 'metal':
        hiss(1800,.13,.16,6);tone(310*k,275*k,.22,.043,0,'triangle');tone(120,70,.08,.08);break
      case 'gravel':
        hiss(900*k,.14,.16);hiss(1200,.04,.085,1,.009);hiss(1920,.05,.06,1,.038);break
      case 'relay':
        hiss(2100,.038,.21,2);tone(420,300,.055,.06,.055,'triangle');return
      case 'swing':hiss(250,.39,.25,.8,0,1100);return
      case 'scan':hiss(300,.65,.19,3,0,2200);tone(180,700,.48,.055);return
      case 'hurt':tone(95,38,.26,.23);hiss(900,.2,.29,0);return
      case 'shot':tone(168,85,.08,.066,0,'triangle');hiss(1750,.042,.086);return
      case 'gate':tone(92,44,.42,.15);hiss(820,.23,.16);hiss(1650,.12,.11,3,.19);return
      case 'beat':tone(62,40,.16,.21);tone(54,36,.14,.145,.17);return
      default:{
        const [from,to,d]=tones[cue]
        tone(from,to,d,.037,0,'square');return
      }
    }
    if(heavy){tone(70,38,.22,.16);hiss(2300,.045,.08,3,.03)}
  }
}

export class AudioFX{
  private mixer?:Mixer
  private silent=false
  get muted(){return this.silent}
  set muted(value:boolean){this.silent=value;if(value)this.stop()}
  unlock(){
    if(this.muted)return
    try{
      const Audio=window.AudioContext||(window as Window & {webkitAudioContext?:typeof AudioContext}).webkitAudioContext
      if(!this.mixer&&Audio)this.mixer=new Mixer(new Audio())
      const ctx=this.mixer?.ctx
      if(ctx?.state==='suspended')ctx.resume().catch(()=>{})
    }catch{this.muted=true}
  }
  stop(){this.mixer?.stop()}
  station(indoors:boolean,threat:number){
    if(!this.muted&&this.mixer?.ctx.state==='running')this.mixer.station(indoors,threat)
  }
  play:PlaySound=(...args)=>{
    if(!this.muted&&this.mixer?.ctx.state==='running')this.mixer.play(...args)
  }
}
