// The chapter owns one line at a time. Stop even an undecoded line on a cut.
// Use the game's existing context so mute, volume and mobile unlock all apply.
export function dialogue(ctx:AudioContext, master:GainNode, room:GainNode, key:string, volume=1, onEnd?:(failed:boolean)=>void){
  const speech=ctx.createGain();
  speech.gain.value=volume;
  speech.connect(master);
  const cancel=new AbortController();
  let active:AudioBufferSourceNode|null=null;
  let buffer:AudioBuffer|null=null;
  let paused=false,closed=false,offset=0,start=0,finished=false;
  const duck=(speaking:boolean)=>{
    room.gain.cancelScheduledValues(ctx.currentTime);
    room.gain.setTargetAtTime(speaking?.27:1,ctx.currentTime,speaking?.05:.26);
  };
  const stop=()=>{
    if(!active)return;
    active.onended=null;
    active.stop();
    active.disconnect();
    active=null;
    duck(false);
  };
  const play=()=>{
    if(closed||paused||!buffer||active||finished||ctx.state==='closed')return;
    const source=ctx.createBufferSource();
    source.buffer=buffer;
    source.connect(speech);
    source.onended=()=>{
      if(source!==active)return;
      source.disconnect();active=null;finished=true;duck(false);onEnd?.(false);
    };
    active=source;
    start=ctx.currentTime+.08;
    duck(true);
    source.start(start,offset);
  };
  const timeout=window.setTimeout(()=>cancel.abort(),3000);
  fetch(import.meta.env.BASE_URL+'voice/'+key+'.mp3',{signal:cancel.signal})
    .then(response=>{if(!response.ok)throw Error('voice');return response.arrayBuffer()})
    .then(bytes=>ctx.decodeAudioData(bytes))
    .then(decoded=>{if(!closed){buffer=decoded;play()}})
    .catch(()=>{finished=true;if(!closed)onEnd?.(true)}) // Subtitles always remain playable offline.
    .finally(()=>clearTimeout(timeout));
  return {
    setVolume(value:number){speech.gain.setTargetAtTime(value,ctx.currentTime,.03)},
    get speaking(){return !!active&&ctx.state==='running'},
    // Use the clip clock while decoded, including pause and replay. Return no
    // position on fetch failure or a suspended device — captions have a clock.
    get position(){
      if(!buffer)return finished?undefined:ctx.state==='running'?0:undefined;
      if(finished)return buffer.duration;
      if(paused)return offset;
      return active&&ctx.state==='running'?offset+Math.max(0,ctx.currentTime-start):undefined;
    },
    pause(value:boolean){
      paused=value;
      if(value&&active){
        offset+=Math.max(0,ctx.currentTime-start);
        stop();
      }else if(!value)play();
    },
    replay(){stop();offset=0;finished=false;play()},
    dispose(){
      closed=true;clearTimeout(timeout);cancel.abort();stop();speech.disconnect();buffer=null;
    }
  };
}
