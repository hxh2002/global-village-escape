import { review } from '../core/Playtest';
import { useState } from 'react';
import { friends, nightClock, outcomeNote } from '../core/CaseNotes';
import { ending, finales, finds } from '../core/NightShift';

import { crew, type Investigator, paperLabel } from '../core/Inquiry';
import type { MatchState } from '../core/GameLogic';
import { C } from './theme';
import { Overlay } from './Overlay';
import { Platform } from './Platform';
import { Mark, Portrait } from './Marks';

export function InquiryDesk({enter,close}:{enter:(actor:Investigator)=>void;close:()=>void}){
  const [actor,select]=useState<Investigator>(0);
  return <Overlay title="夜班车" close={close}>
    <section className="ns-party eev-anim-slide">
      <header><small>夜班车</small><h2>选择你的视角</h2>
        <button className="eev-btn" onClick={close}>返回<Mark name="close" size={15}/></button>
      </header>
      <div className="ns-party-body eev-scroll">
        <div className="ns-party-portrait">
          <Portrait index={actor}/>
          <div key={actor} className="eev-anim-fade">
            <small>0{actor+1}　/　{crew[actor].job}</small>
            <h3>{crew[actor].name}</h3>
          </div>
        </div>
        <section>
          <div className="ns-roll" role="group" aria-label="平民视角">
            {crew.map((person,i)=><button className="eev-btn" key={person.name} aria-pressed={i===actor}
              onClick={()=>select(i as Investigator)}><Portrait index={i}/>{person.name}</button>)}
          </div>
          <div className="ns-ability" aria-live="polite">
            <b>{crew[actor].skill}</b><p>{crew[actor].detail}</p>
          </div>
          <p>“{friends[actor]}”</p>
          <small>序幕从林秋的图书室开始。到车站后，你将操控{crew[actor].name}。</small>
        </section>
      </div>
      <footer>
        <span>第一章　/　夜班车</span>
        <button className="eev-btn ns-choose" onClick={()=>enter(actor)}>从序幕开始<Mark name="arrow"/></button>
      </footer>
    </section>
  </Overlay>;
}

export function InquiryReport({state:s,saved,onRetry,onMenu,onSouth}:{
  state:MatchState;saved:boolean;onRetry:()=>void;onMenu:()=>void;onSouth:()=>void
}){
  const c=s.inquiry!;
  const story=finales[ending(c,s.stats.escaped)];
  const notes=finds.filter((_,i)=>c.finds&(1<<i));
  const kept=c.sent||c.paper==='safe';
  const missing=s.units.filter(u=>u.role==='civilian'&&u.state!=='escaped').map(u=>u.name);
  return <Overlay title="结算" close={onMenu}>
    <article className="ns-report eev-scroll eev-anim-slide">
      <header>
        <Platform dawn empty={s.units[0].state!=='escaped'}/>
        <div><small>第一章　/　夜班车　 ·　 {kept?'消息已送到学校':'未能送回证据'}</small>
          <h1>{story.title}</h1></div>
      </header>
      <section>
        <p>{story.line}</p>
        <div className="nc-consequence">{s.timeLeft<=0&&'十点封站，没能出站的人都被带走了。'}{outcomeNote(s)}</div>
        {s.stats.escaped>0&&s.stats.escaped<4&&<p>{missing.join('、')}没回来。刘老师把名字写在寻人单背面。</p>}
        <div className="ns-list">{s.units.filter(u=>u.role==='civilian').map(u=>
          <div key={u.id}><Portrait index={u.charIndex}/><b>{u.name}</b><br/><span style={{color:u.state==='escaped'?C.cyan:'#f4a881'}}>{u.state==='escaped'?'已撤离':'未归队'}</span></div>)}</div>
        <div>{paperLabel(c,s.units)}　{c.sent?'副本已送达':'未发报'}　交接 {c.handoffs} 次</div>
        <div>撤离 {s.stats.escaped} 人　救援 {s.stats.rescues} 次　拾记 {notes.length} / {finds.length}</div>
        {c.log.length>0&&<details className="nc-recap">
          <summary>回看这一夜　·　{nightClock(s.time)}</summary>
          <ol>{c.log.map((item,i)=><li key={i}>
            <time>{nightClock(item.at)}</time><div><b>{item.title}</b><br/>{item.detail}</div>
          </li>)}</ol>
        </details>}
        <small>{saved?'已归档，可在主菜单的证据册回看。':'无法写入浏览器，记录仅保留到本次会话结束。'}</small>
        {review&&<button className="eev-btn" onClick={()=>review?.download()}>导出试玩记录　·　{review.report().actionSeconds} 秒</button>}
        <footer>
          <button className="eev-btn" onClick={onMenu}>返回菜单</button>
          <button className="eev-btn" onClick={onRetry}>重新分工</button>
          {kept&&<button className="eev-btn" onClick={onSouth}>前往南岸　→</button>}
        </footer>
      </section>
    </article>
  </Overlay>;
}
