import { useEffect, useLayoutEffect, useMemo, useRef, useState } from 'react';
import { FamilyPhoto } from './NightBook';
import { Overlay } from './Overlay';
import { Mark, Portrait } from './Marks';
import { review } from '../core/Playtest';
import type { AudioEngine } from '../audio/AudioEngine';
import type { WebGLRenderer } from 'three';
import type { Investigator } from '../core/Inquiry';
import type { MatchState } from '../core/GameLogic';
import { getSettings } from '../core/Settings';
import { dawnFacts, direct, dragAmount, ease, ShotClock, type Film, type Sound } from '../cinema/Direction';
import { captions,captionAt } from '../cinema/Subtitles';
import { stage } from '../cinema/Stage';
export type { Film } from '../cinema/Direction';

type Props={audio:AudioEngine|null;kind:Film;actor:Investigator;state:MatchState|null;renderer:WebGLRenderer|null;
  done:()=>void;cue:(key:Sound)=>void};
type Gesture={id:number;x:number;y:number};
const hints={lift:'向左拖开木章',align:'向上拖动借阅卡',reels:'向右拖动下方纸带'};

export function StoryFilm({audio,kind,actor,state,renderer,done,cue}:Props){
  const [index,setIndex]=useState(0),[paused,pause]=useState(false);
  const [history,reviewLines]=useState(false);
  const [help,setHelp]=useState(false);
  const dawn=useMemo(()=>kind==='morning'&&state?dawnFacts(state):undefined,[state,kind]);
  const reel=useMemo(()=>direct(kind,actor,dawn),[kind,actor,dawn]);
  const shot=reel[index], last=index===reel.length-1;
  // Contiguous notes share the same action. Keep the arriving train and
  // the gesture on the previous shot at their actual place in the take.
  let offset=0;
  for(let n=index-1;n>=0&&reel[n].cut===shot.cut;n--)offset+=reel[n].seconds;
  const lines=useMemo(()=>captions(shot),[shot]);
  const [line,setLine]=useState(lines[0]);
  const guide=useRef<HTMLSpanElement>(null);
  const clock=useMemo(()=>new ShotClock(),[shot]);
  const view=useRef<ReturnType<typeof stage>>();
  const gesture=useRef<Gesture>();
  const meter=useRef<HTMLSpanElement>(null);
  const drag=useRef(0),snap=useRef<number>();
  const tone=useRef<ReturnType<AudioEngine['filmRoom']>>();
  const voice=useRef<ReturnType<AudioEngine['speak']>>();
  const held=paused||history;
  const voiced=!shot.written&&!!audio&&getSettings().narration&&!getSettings().muted&&getSettings().volume>0&&getSettings().speechVolume>0;
  const released=useRef(0);
  const callbacks=useRef({cue,done});
  callbacks.current={cue,done};
  const skip=()=>{review?.skip(kind);done()};
  const go=()=>{
    if(held||!renderer||snap.current!==undefined)return;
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
    if(!renderer||!audio)return;
    const room=audio.filmRoom();
    tone.current=room;
    return ()=>{room?.dispose();tone.current=undefined};
  },[renderer,audio]);

  const render=(dt:number)=>{
    const v=view.current;
    if(!v)return;
    v.render(shot.cut,offset+clock.seconds,drag.current,dt);
    const el=guide.current;
    if(!el)return;
    const at=v.prompt(shot.cut,drag.current);
    el.style.left=(at.x+1)*50+'%';
    el.style.top=(1-at.y)*50+'%';
    el.style.opacity=String(1-ease(drag.current/.44));
  };
  useLayoutEffect(()=>{
    gesture.current=undefined;drag.current=0;snap.current=undefined;setHelp(false);
    setLine(lines[0]);
    if(!renderer)return;
    render(0);
    tone.current?.enter(shot.cut,offset);
    const cueFrame=requestAnimationFrame(()=>callbacks.current.cue(shot.cue));
    voice.current=voiced?audio?.speak(shot.voice??shot.cut,getSettings().speechVolume):undefined;
    return ()=>{
      cancelAnimationFrame(cueFrame);
      voice.current?.dispose();voice.current=undefined;
    };
  },[shot,renderer,voiced,audio]);

  useLayoutEffect(()=>{voice.current?.pause(held);tone.current?.pause(held)},[held,shot,renderer,audio]);

  useEffect(()=>{
    if(!renderer)return;
    const refresh=()=>render(0);
    const hide=()=>{if(document.hidden){clock.stop();gesture.current=undefined;pause(true)}};
    window.addEventListener('resize',refresh);
    window.visualViewport?.addEventListener('resize',refresh);
    document.addEventListener('visibilitychange',hide);
    let frame=0, previous=captionAt(lines,voice.current?.position??clock.seconds);
    setLine(previous);
    const tick=(now:number)=>{
      if(document.hidden){hide();return}
      const before=clock.seconds;
      clock.tick(now);
      const t=clock.seconds;
      const at=voice.current?.position??t;
      const current=captionAt(lines,at);
      if(current!==previous){previous=current;setLine(current)}
      if(shot.action&&t>=8&&before<8)setHelp(true);
      const snapAt=snap.current;
      if(snapAt!==undefined){
        const f=ease((t-snapAt)/.34);
        drag.current=released.current+(1-released.current)*f;
      }
      if(meter.current){
        const progress=shot.action?Math.min(1,drag.current/.61):Math.min(1,t/shot.seconds);
        meter.current.style.transform='scaleX('+progress+')';
      }
      render(t-before);
      if((clock.advance(shot,last)&&!voice.current?.speaking)||(snapAt!==undefined&&drag.current>=1)){setIndex(index+1);return}
      frame=requestAnimationFrame(tick);
    };
    if(!held)frame=requestAnimationFrame(tick);
    return ()=>{
      cancelAnimationFrame(frame);clock.stop();
      window.removeEventListener('resize',refresh);
      window.visualViewport?.removeEventListener('resize',refresh);
      document.removeEventListener('visibilitychange',hide);
    };
  },[held,renderer,shot,last,index,clock]);

  useEffect(()=>{
    const key=(e:KeyboardEvent)=>{
      if(history&&e.code==='KeyJ'&&!e.repeat){e.stopImmediatePropagation();reviewLines(false);return}
      if(history||e.metaKey||e.ctrlKey||e.altKey||e.code==='Tab')return;
      e.stopImmediatePropagation();
      if(e.target instanceof HTMLButtonElement&&(e.code==='Enter'||e.code==='Space'))return;
      e.preventDefault();
      if(e.repeat)return;
      if(e.code==='KeyJ'){clear();reviewLines(true)}
      else if(e.code==='KeyP'){clear();pause(v=>!v)}
      else if(e.code==='Escape')skip();
      else if(['Space','Enter','KeyE'].includes(e.code))go();
    };
    window.addEventListener('keydown',key,true);
    return ()=>window.removeEventListener('keydown',key,true);
  });
  const helpText=hints[shot.cut as keyof typeof hints];
  const clear=()=>{gesture.current=undefined;if(snap.current===undefined)drag.current=0};
  return <section className={'ns-film'+(paused?' is-paused':'')} role="dialog" aria-label="夜班车 · 过场"
    data-insert={shot.insert} data-shot={shot.cut} data-written={shot.written} data-ready={!!renderer}>
    {!renderer&&<div className="ns-preparing" role="status">正在布置图书室…</div>}
    {renderer&&shot.insert==='family'&&line.at>=4&&line.at<8.9&&
      <aside className="nc-memory eev-anim-fade">
        <FamilyPhoto/>
        <div className="nc-missing"><span>寻人单　刘建平</span><b>缺车次　退回</b></div>
      </aside>}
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
      onLostPointerCapture={clear} onPointerCancel={clear}>
      <span className="film-drag" ref={guide}><i/><Mark name="arrow" size={32}/></span>
    </div>}
    <header className="ns-row">
      <div className="ns-slate"><span>{shot.place}</span>
        <span className="ns-frames" aria-label={'第'+(index+1)+'幕，共'+reel.length+'幕'}>{reel.map((_,j)=><i key={j} className={j<=index?'lit':''}/>)}</span>
      </div>
      <div className="ns-links">
        <button aria-label="回看对白" title="回看对白（J）" onClick={()=>{clear();reviewLines(true)}}><Mark name="ledger" size={18}/><span>回看</span></button>
        {renderer&&voiced&&<button onClick={()=>{clock.seconds=0;setLine(lines[0]);voice.current?.replay();pause(false)}} title="重听本句" aria-label="重听本句"><Mark name="replay" size={19}/><span>重听</span></button>}
        <button onClick={()=>{clear();pause(v=>!v)}} aria-label={paused?'播放动画':'暂停动画'}><Mark name={paused?'play':'pause'}/></button>
        <button aria-label="跳过动画" onClick={skip} title={kind==='morning'?'查看结案':kind==='opening'?'直接商量分工':'查看回电，决定是否发报'}><span>跳过动画</span><Mark name="skip" size={16}/></button>
      </div>
    </header>
    <footer>
      <div key={index} className="ns-dialogue eev-anim-fade" aria-live="polite">
        {shot.insert==='dates'&&<div className="nc-dates"><span>周三　离村培训</span><span>周五　本人还书</span></div>}
        <b>{shot.who==='林秋'?<Portrait index={0}/>:shot.who==='玛拉'?<Portrait index={1}/>:shot.who==='刘老师'||shot.who==='刘建平'?<i className={'nc-kin'+(shot.who==='刘老师'?' nc-sis':'')}/>:null}
          {shot.who}{shot.identity&&<small>{shot.identity}</small>}</b>
        <p key={line.at}>{line.text}</p>
      </div>
      <div className="ns-next">
        {helpText&&!paused&&<small>{help?'也可按 E 或点按钮':helpText}</small>}
        <button className={shot.action?'ns-action':'ns-text'} disabled={!renderer}
          onClick={paused?()=>pause(false):go}>
          {paused?'继续':shot.action??(last?kind==='opening'?'商量分工':kind==='wire'?'核对回执':'查看结案':'下一幕')}
          {!last&&<span key={index} className="nc-meter" aria-hidden ref={meter}/>}
          <Mark name="arrow" size={20}/>
        </button>
      </div>
    </footer>
    {history&&<Overlay title="回看对白" close={()=>reviewLines(false)}>
      <div className="nc-transcript eev-scroll">
        <div className="nc-caption">回看对白<i/>已暂停<button data-initial-focus onClick={()=>reviewLines(false)}>返回<Mark name="close" size={16}/></button></div>
        {reel.slice(0,index+1).map((line,i)=><article key={i}>
          <small>{line.place}</small>
          <p><b>{line.who}</b>　{line.text}</p>
          <button onClick={()=>{reviewLines(false);setIndex(i);pause(false)}}>{i===index?'回到当前':'从这里看'}<Mark name="arrow" size={15}/></button>
        </article>).reverse()}
      </div>
    </Overlay>}
  </section>
}
