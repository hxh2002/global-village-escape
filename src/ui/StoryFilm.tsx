import { useEffect, useLayoutEffect, useMemo, useRef, useState } from 'react';
import { Mark } from './Marks';
import { review } from '../core/Playtest';
import type { AudioEngine } from '../audio/AudioEngine';
import type { WebGLRenderer } from 'three';
import type { Investigator } from '../core/Inquiry';
import type { MatchState } from '../core/GameLogic';
import { getSettings } from '../core/Settings';
import { dawnFacts, direct, dragAmount, ease, ShotClock, type Film, type Sound } from '../cinema/Direction';
import { stage } from '../cinema/Stage';
export type { Film } from '../cinema/Direction';

type Props={audio:AudioEngine|null;kind:Film;actor:Investigator;state:MatchState|null;renderer:WebGLRenderer|null;
  done:()=>void;cue:(key:Sound)=>void};
type Gesture={id:number;x:number;y:number};
const hints={lift:'向左拖开木章',align:'向上拖动借阅卡',reels:'向右拖动下方纸带'};

export function StoryFilm({audio,kind,actor,state,renderer,done,cue}:Props){
  const [index,setIndex]=useState(0),[paused,pause]=useState(false);
  const [help,setHelp]=useState(false);
  const dawn=useMemo(()=>kind==='morning'&&state?dawnFacts(state):undefined,[state,kind]);
  const reel=useMemo(()=>direct(kind,actor,dawn),[kind,actor,dawn]);
  const shot=reel[index], last=index===reel.length-1;
  const clock=useMemo(()=>new ShotClock(),[shot]);
  const view=useRef<ReturnType<typeof stage>>();
  const gesture=useRef<Gesture>();
  const drag=useRef(0),snap=useRef<number>();
  const voice=useRef<ReturnType<AudioEngine['speak']>>();
  const voiced=!!audio&&getSettings().narration&&!getSettings().muted&&getSettings().volume>0&&getSettings().speechVolume>0;
  const released=useRef(0);
  const callbacks=useRef({cue,done});
  callbacks.current={cue,done};
  const skip=()=>{review?.skip(kind);done()};
  const go=()=>{
    if(paused||!renderer||snap.current!==undefined)return;
    if(shot.action){gesture.current=undefined;released.current=drag.current;snap.current=clock.seconds}
    else if(last)done();
    else setIndex(index+1);
  };

  useLayoutEffect(()=>{
    if(!renderer)return;
    const current=stage(renderer,kind,dawn,getSettings());
    view.current=current;
    return ()=>{current.dispose();view.current=undefined};
  },[renderer,kind,dawn]);

  useLayoutEffect(()=>{
    gesture.current=undefined;drag.current=0;snap.current=undefined;setHelp(false);
    if(!renderer)return;
    view.current?.render(shot.cut,0,0,0);
    const cueFrame=requestAnimationFrame(()=>callbacks.current.cue(shot.cue));
    voice.current=voiced?audio?.speak(shot.voice??shot.cut,getSettings().speechVolume):undefined;
    return ()=>{
      cancelAnimationFrame(cueFrame);
      voice.current?.dispose();voice.current=undefined;
    };
  },[shot,renderer,voiced,audio]);

  useLayoutEffect(()=>{voice.current?.pause(paused)},[paused,shot]);

  useEffect(()=>{
    if(!renderer)return;
    const refresh=()=>view.current?.render(shot.cut,clock.seconds,drag.current,0);
    const hide=()=>{if(document.hidden){clock.stop();gesture.current=undefined;pause(true)}};
    window.addEventListener('resize',refresh);
    window.visualViewport?.addEventListener('resize',refresh);
    document.addEventListener('visibilitychange',hide);
    let frame=0;
    const tick=(now:number)=>{
      if(document.hidden){hide();return}
      const before=clock.seconds;
      clock.tick(now);
      const t=clock.seconds;
      if(shot.action&&t>=8)setHelp(true);
      const snapAt=snap.current;
      if(snapAt!==undefined){
        const f=ease((t-snapAt)/.34);
        drag.current=released.current+(1-released.current)*f;
      }
      view.current?.render(shot.cut,t,drag.current,t-before);
      if((clock.advance(shot,last)&&!voice.current?.speaking)||(snapAt!==undefined&&drag.current>=1)){setIndex(index+1);return}
      frame=requestAnimationFrame(tick);
    };
    if(!paused)frame=requestAnimationFrame(tick);
    return ()=>{
      cancelAnimationFrame(frame);clock.stop();
      window.removeEventListener('resize',refresh);
      window.visualViewport?.removeEventListener('resize',refresh);
      document.removeEventListener('visibilitychange',hide);
    };
  },[paused,renderer,shot,last,index,clock]);

  useEffect(()=>{
    const key=(e:KeyboardEvent)=>{
      if(e.metaKey||e.ctrlKey||e.altKey||e.code==='Tab')return;
      e.stopImmediatePropagation();
      if(e.target instanceof HTMLButtonElement&&(e.code==='Enter'||e.code==='Space'))return;
      e.preventDefault();
      if(e.repeat)return;
      if(e.code==='KeyP'){clear();pause(v=>!v)}
      else if(e.code==='Escape')skip();
      else if(['Space','Enter','KeyE'].includes(e.code))go();
    };
    window.addEventListener('keydown',key,true);
    return ()=>window.removeEventListener('keydown',key,true);
  });
  const helpText=hints[shot.cut as keyof typeof hints];
  const clear=()=>{gesture.current=undefined;if(snap.current===undefined)drag.current=0};
  return <section className={'ns-film'+(paused?' is-paused':'')} role="dialog" aria-label="夜班车 · 过场"
    data-shot={shot.cut} data-ready={!!renderer}>
    {!renderer&&<div className="ns-preparing" role="status">正在布置图书室…</div>}
    {shot.action&&renderer&&<div className="ns-grab" aria-hidden
      onPointerDown={e=>{
        if(!e.isPrimary||paused||snap.current!==undefined||e.button!==0)return;
        e.currentTarget.setPointerCapture(e.pointerId);
        gesture.current={id:e.pointerId,x:e.clientX,y:e.clientY};
      }}
      onPointerMove={e=>{
        const g=gesture.current;if(!g||e.pointerId!==g.id||paused)return;
        drag.current=dragAmount(shot.cut,e.clientX-g.x,e.clientY-g.y,innerWidth,innerHeight);
      }}
      onPointerUp={e=>{
        if(e.pointerId!==gesture.current?.id)return;
        if(!paused&&drag.current>.61)go();else clear();
      }}
      onPointerCancel={clear}/>}
    <header className="ns-row">
      <div className="ns-slate"><span>{shot.place}</span>
        <span className="ns-frames" aria-label={'第'+(index+1)+'幕，共'+reel.length+'幕'}>{reel.map((_,j)=><i key={j} className={j<=index?'lit':''}/>)}</span>
      </div>
      <div className="ns-links">
        {renderer&&voiced&&<button onClick={()=>{voice.current?.replay();pause(false)}} title="重听本句" aria-label="重听本句"><Mark name="replay" size={19}/><span>重听</span></button>}
        <button onClick={()=>{clear();pause(v=>!v)}} aria-label={paused?'播放动画':'暂停动画'}><Mark name={paused?'play':'pause'}/></button>
        <button onClick={skip} title={kind==='morning'?'查看结案':'自动核对，保留后续行动选择'}><span>跳过动画</span><Mark name="skip" size={16}/></button>
      </div>
    </header>
    <footer>
      <div key={index} className="ns-dialogue eev-anim-fade" aria-live="polite">
        <b>{shot.who}</b>
        <p>{shot.text}</p>
      </div>
      <div className="ns-next">
        {helpText&&!paused&&<small>{help?'也可点击按钮':helpText}</small>}
        <button className={shot.action?'ns-action':'ns-text'} disabled={!renderer}
          onClick={paused?()=>pause(false):go}>
          {paused?'继续':shot.action??(last?kind==='opening'?'进入站区':kind==='wire'?'核对回执':'查看结案':'下一幕')}
          <Mark name="arrow" size={20}/>
        </button>
      </div>
    </footer>
  </section>
}
