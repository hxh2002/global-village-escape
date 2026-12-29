import type { Cut } from '../cinema/Direction';

type Take = 'library' | 'canopy' | 'arrival';
type Layer = {
  name: Take;
  gain: GainNode;
  source?: AudioBufferSourceNode;
  clip?: AudioBuffer;
  offset: number;
  started: number;
  level: number;
  ended?: boolean;
};

// The synthetic rain and score remain on the mixer. These near-field stereo
// recordings belong to the room, across edits and across a paused transcript.
export class RoomTone {
  private readonly clips = new Map<Take, Promise<AudioBuffer | undefined>>();
  private readonly active = new Map<Take, Layer>();
  private readonly cancel = new AbortController();
  private paused = false;
  private closed = false;

  constructor(private ctx: AudioContext, private room: AudioNode, private effects: AudioNode) {}

  private load(name: Take) {
    let clip = this.clips.get(name);
    if (!clip) {
      clip = fetch(import.meta.env.BASE_URL + 'sound/' + name + '.mp3', { signal:this.cancel.signal })
        .then(response => {
          if (!response.ok) throw new Error('Missing room tone');
          return response.arrayBuffer();
        })
        .then(bytes => this.ctx.decodeAudioData(bytes))
        .catch(() => undefined); // Offline, the rain synthesizer keeps playing.
      this.clips.set(name, clip);
    }
    return clip;
  }

  private run(layer: Layer) {
    if (!layer.clip || layer.source || layer.ended || this.closed || this.paused ||
      this.active.get(layer.name)!==layer || this.ctx.state==='closed') return;
    const at=this.ctx.currentTime;
    const loop=layer.name!=='arrival';
    if (!loop && layer.offset>=layer.clip.duration) return;
    const source=this.ctx.createBufferSource();
    source.buffer=layer.clip;
    source.loop=loop;
    source.connect(layer.gain);
    layer.started=at;
    layer.source=source;
    layer.gain.gain.cancelScheduledValues(at);
    layer.gain.gain.setValueAtTime(0,at);
    layer.gain.gain.linearRampToValueAtTime(layer.level,at+.19);
    source.onended=()=>{
      source.disconnect();
      if (layer.source===source) { layer.source=undefined; layer.ended=true; }
    };
    source.start(at,layer.offset % layer.clip.duration);
  }

  private stop(layer: Layer, leaving: boolean) {
    const at=this.ctx.currentTime;
    const source=layer.source;
    if (source) {
      layer.offset+=Math.max(0,at-layer.started);
      layer.source=undefined;
      if (leaving) {
        const gain=layer.gain.gain;
        gain.cancelScheduledValues(at);
        gain.setTargetAtTime(0,at,.046);
        source.onended=()=>{source.disconnect();layer.gain.disconnect()};
        source.stop(at+.28);
      } else {
        source.onended=null;
        source.stop();
        source.disconnect();
      }
    } else if(leaving)layer.gain.disconnect();
    if (leaving) this.active.delete(layer.name);
  }

  private add(name: Take, level: number, offset=0) {
    if(this.active.has(name))return;
    const gain=this.ctx.createGain();
    gain.connect(name==='arrival'?this.effects:this.room);
    const layer:Layer={name,gain,level,offset,started:0};
    this.active.set(name,layer);
    this.load(name).then(clip=>{layer.clip=clip;this.run(layer)});
  }

  enter(cut: Cut, offset: number) {
    if(this.closed)return;
    const outside=cut==='station';
    for(const layer of this.active.values()) {
      if((layer.name==='library')===outside)this.stop(layer,true);
    }
    if(outside) {
      this.add('canopy',.88);
      if(offset===0)this.add('arrival',.41);
    } else {
      this.add('library',.78);
      if(cut==='parcel'){this.load('arrival');this.load('canopy')}
    }
  }

  pause(held: boolean) {
    if(this.paused===held || this.closed)return;
    this.paused=held;
    for(const layer of this.active.values()){
      if(held)this.stop(layer,false);
      else this.run(layer);
    }
  }

  dispose(){
    this.closed=true;
    this.cancel.abort();
    for(const layer of this.active.values())this.stop(layer,true);
    this.clips.clear();
  }
}
