// Patches are non-musical transients. Hz, seconds and linear amplitude.
// One patch shares positioning, priority and lifetime across all its layers.
export type Layer={
  wave:OscillatorType|'noise';hz:number;to?:number;duration:number;level:number
  delay?:number;attack?:number;q?:number
}
export type Patch=readonly Layer[]
export type SoundOptions={gain?:number;pan?:number;cutoff?:number;rate?:number;priority?:number;dry?:boolean}
export type Bed={hz:number;q:number;pan:number;rate:number}
export const tone=(hz:number,to:number,duration:number,level:number,delay=0,wave:OscillatorType='sine',attack=.004):Layer=>
  ({wave,hz,to,duration,level,delay,attack})
export const noise=(hz:number,duration:number,level:number,q=1,delay=0,to=hz,attack=.003):Layer=>
  ({wave:'noise',hz,to,duration,level,q,delay,attack})
const clamp=(x:number,min:number,max:number)=>Math.max(min,Math.min(max,x))
type Voice={sources:Set<AudioScheduledSourceNode>;out:GainNode;priority:number}
type Loop={src:AudioBufferSourceNode;out:GainNode;level:number}

export class Mixer{
  private noise:AudioBuffer
  private master:GainNode
  private buses:AudioNode[]=[]
  private voices=new Set<Voice>()
  private beds=new Map<string,Loop>()
  private room?:GainNode
  private send?:GainNode
  private wet=0
  private cursor=0
  constructor(readonly ctx:AudioContext,readonly limit=32){
    this.noise=ctx.createBuffer(1,ctx.sampleRate*2,ctx.sampleRate)
    const data=this.noise.getChannelData(0)
    let seed=17981
    for(let i=0;i<data.length;i++){
      seed=Math.imul(1664525,seed)+1013904223|0
      data[i]=seed/2147483648
    }
    this.master=ctx.createGain()
    this.master.gain.value=.86
    // Keep quiet sounds near unity and reserve headroom for concurrent impacts.
    if(ctx.createWaveShaper){
      const limiter=ctx.createWaveShaper(),curve=new Float32Array(2049)
      for(let i=0;i<curve.length;i++)curve[i]=.91*Math.tanh((i-1024)/910)
      limiter.curve=curve
      this.master.connect(limiter);limiter.connect(ctx.destination)
    }else this.master.connect(ctx.destination)
    for(let i=-4;i<=4;i++){
      if(!ctx.createStereoPanner){this.buses.push(this.master);continue}
      const bus=ctx.createStereoPanner()
      bus.pan.value=i/4;bus.connect(this.master)
      this.buses.push(bus)
    }
  }
  get active(){return this.voices.size}
  get layers(){
    let total=0
    for(const v of this.voices)total+=v.sources.size
    return total
  }
  private bus(pan:number){return this.buses[4+Math.round(4*clamp(pan,-1,1))]}
  // Short diffuse returns. The send is pre-pan, so distant walls never
  // relocate the direct transient. No feedback chain can survive stop().
  reflections(amount:number){
    if(!this.ctx.createDelay||amount===this.wet)return
    const ctx=this.ctx
    if(!this.send){
      const send=this.send=ctx.createGain(),room=this.room=ctx.createGain()
      send.gain.value=0
      const damp=ctx.createBiquadFilter()
      damp.type='lowpass';damp.frequency.value=2350
      send.connect(damp)
      for(const [time,pan,level] of [[.031,-.75,.31],[.052,.75,.26],[.096,-.25,.15],[.153,.5,.09]]){
        const delay=ctx.createDelay(.2),g=ctx.createGain()
        delay.delayTime.value=time;g.gain.value=level
        damp.connect(delay);delay.connect(g)
        if(ctx.createStereoPanner){
          const side=ctx.createStereoPanner()
          side.pan.value=pan;g.connect(side);side.connect(room)
        }else g.connect(room)
      }
      room.connect(this.master)
    }
    this.wet=clamp(amount,0,1)
    this.send.gain.setTargetAtTime(this.wet,ctx.currentTime,.09)
  }
  bed(key:string,spec:Bed,level:number){
    const a=this.ctx
    let loop=this.beds.get(key)
    if(!loop){
      if(level<=0)return
      const src=a.createBufferSource(),filter=a.createBiquadFilter(),out=a.createGain()
      src.buffer=this.noise;src.loop=true;src.playbackRate.value=spec.rate
      filter.type='bandpass';filter.frequency.value=spec.hz;filter.Q.value=spec.q
      src.connect(filter);filter.connect(out);out.connect(this.bus(spec.pan))
      out.gain.value=0
      src.start(0,this.offset())
      this.beds.set(key,loop={src,out,level:0})
    }
    if(loop.level!==level){
      loop.level=level
      loop.out.gain.setTargetAtTime(level,a.currentTime,.18)
    }
  }
  private offset(){return this.cursor=(this.cursor+.137)%1}
  private retire(v:Voice){
    v.out.disconnect()
    for(const s of v.sources){s.onended=null;s.stop();s.disconnect()}
    this.voices.delete(v)
  }
  stopBeds(){
    for(const {src,out} of this.beds.values()){src.stop();src.disconnect();out.disconnect()}
    this.beds.clear()
  }
  stop(){
    for(const v of this.voices)this.retire(v)
    this.stopBeds()
    this.room?.disconnect();this.send?.disconnect()
    this.room=this.send=undefined;this.wet=0
  }
  play(patch:Patch,{gain=1,pan=0,cutoff=0,rate=1,priority=1,dry=false}:SoundOptions={}){
    if(!(gain>.01&&rate>0)||!patch.length||patch.length>this.limit)return false
    if(patch.some(l=>!(l.hz>0&&(l.to??1)>0&&l.duration>0&&l.level>0&&(l.delay??0)>=0&&(l.attack??0)>=0)))
      throw RangeError('Invalid sound layer')
    let space=this.limit-this.layers
    if(space<patch.length){
      const expendable=[...this.voices].filter(v=>v.priority<priority).sort((a,b)=>a.priority-b.priority)
      if(expendable.reduce((n,v)=>n+v.sources.size,space)<patch.length)return false
      for(const v of expendable){
        space+=v.sources.size;this.retire(v)
        if(space>=patch.length)break
      }
    }
    const a=this.ctx,now=a.currentTime,out=a.createGain()
    const voice:Voice={out,priority,sources:new Set()}
    this.voices.add(voice)
    out.gain.value=gain
    let target:AudioNode=out
    if(cutoff){
      const filter=a.createBiquadFilter()
      filter.type='lowpass';filter.frequency.value=cutoff
      filter.connect(out);target=filter
    }
    out.connect(this.bus(pan))
    if(!dry&&this.send)out.connect(this.send)
    for(const layer of patch){
      const {wave,hz,to=hz,duration,level,delay=0,attack=.004,q=1}=layer
      const start=now+delay,end=start+duration,amp=a.createGain()
      amp.gain.setValueAtTime(0,start)
      amp.gain.linearRampToValueAtTime(level,start+Math.min(attack,duration*.65))
      amp.gain.exponentialRampToValueAtTime(.00001,end)
      amp.connect(target)
      const pitch=(p:AudioParam)=>{
        p.setValueAtTime(hz*rate,start)
        if(to!==hz)p.exponentialRampToValueAtTime(to*rate,end)
      }
      let src:AudioScheduledSourceNode
      if(wave==='noise'){
        const s=a.createBufferSource(),f=a.createBiquadFilter()
        s.buffer=this.noise;s.loop=true
        f.type=q?'bandpass':'lowpass';f.Q.value=q
        pitch(f.frequency);s.connect(f);f.connect(amp)
        s.start(start,this.offset());src=s
      }else{
        const s=a.createOscillator()
        s.type=wave;pitch(s.frequency);s.connect(amp)
        s.start(start);src=s
      }
      voice.sources.add(src)
      src.onended=()=>{
        src.disconnect();amp.disconnect();voice.sources.delete(src)
        if(!voice.sources.size){out.disconnect();this.voices.delete(voice)}
      }
      src.stop(end)
    }
    return true
  }
}

// Create only on a user gesture. Hosting code may inject an offline mixer
// for deterministic tests without emulating user activation.
export class AudioDevice{
  private mixer?:Mixer
  private silent=false
  get muted(){return this.silent}
  set muted(value:boolean){this.silent=value;if(value)this.stop()}
  get output(){
    if(!this.silent&&this.mixer?.ctx.state==='running')return this.mixer
  }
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
  dispose(){
    this.stop()
    this.mixer?.ctx.close().catch(()=>{})
    this.mixer=undefined
  }
}
