import { review } from '../core/Playtest';
import { useState } from 'react';
import { documents, ending, finales, finds } from '../core/NightShift';

import { crew, type Investigator, paperLabel } from '../core/Inquiry';
import type { MatchState } from '../core/GameLogic';
import { C, FONT, enamelPlaque, paperCard, smallLabel } from './theme';
import { Overlay } from './Overlay';
import { Platform } from './Platform';
import { Station } from './Station';

export function InquiryDesk({enter,close}:{enter:(actor:Investigator)=>void;close:()=>void}){
  const [actor,select]=useState<Investigator>(0);
  return <Overlay title="夜班车" close={close}>
    <section className="eev-scroll eev-anim-slide" style={paperCard({width:'min(510px,100%)',padding:'18px 20px',maxHeight:'100%',overflowY:'auto'})}>
      <header style={{display:'flex',alignItems:'center',gap:10}}>
        <span style={smallLabel(C.rustDark)}>GV · 01</span>
        <b style={{font: '900 24px '+FONT.title,letterSpacing:'.18em'}}>夜班车</b>
        <button className="eev-btn" onClick={close} style={{marginLeft:'auto'}}>返回</button>
      </header>
      <Station depart/>
      <p style={{fontSize:14,lineHeight:1.75}}><b>平民视角　·　选择同行者</b><br/>{documents[0].body}<br/><b>入夜后，先去设备登记处核对客运名册。</b></p>
      <div style={{display:'grid',gridTemplateColumns:'1fr 1fr',gap:6}}>
        {crew.map((person,i)=><button className="eev-btn" key={person.name} aria-pressed={i===actor}
          onClick={()=>select(i as Investigator)} style={{textAlign:'left',padding:'8px 10px',border:'1px solid '+C.coal,
            color:i===actor?C.cream:C.coal,background:i===actor?C.coal:'transparent'}}>
          <b>{person.name}</b><div style={{marginTop:3,fontSize:12}}>{person.job} · {person.skill}</div>
        </button>)}
      </div>
      <div style={{fontSize:14,marginBlock:12,minHeight:44,lineHeight:1.6}}><b>X　{crew[actor].skill}　</b>{crew[actor].detail}</div>
      <div style={{fontSize:13,lineHeight:1.7,borderTop:'1px solid '+C.rule,paddingBlock:10}}>
        停下按 E 操作，指针进入黄区再按。Q 投响片，V 翻越，R 救援。G 招呼队友，靠近交接原件。持原件在电报机旁按 T 发送副本，电键声会引来校长。触屏点同名按钮。
      </div>
      <button className="eev-btn" onClick={()=>enter(actor)} style={enamelPlaque({width:'100%',fontSize:17,fontWeight:800})}>从序幕开始</button>
    </section>
  </Overlay>;
}

export function InquiryReport({state:s,saved,onRetry,onMenu}:{
  state:MatchState;saved:boolean;onRetry:()=>void;onMenu:()=>void
}){
  const c=s.inquiry!;
  const story=finales[ending(c,s.stats.escaped)];
  const notes=finds.filter((_,i)=>c.finds&(1<<i));
  const kept=c.sent||c.paper==='safe';
  return <Overlay title="结算" close={onMenu}>
    <article className="ns-report eev-scroll eev-anim-slide">
      <header>
        <Platform dawn={kept} empty={s.units[0].state!=='escaped'}/>
        <div><small>第一章　/　夜班车　 ·　 {kept?'已结案':'待查'}</small>
          <h1>{story.title}</h1></div>
      </header>
      <section>
        <p>{story.line}</p>
        {c.sent&&c.paper==='safe'&&s.stats.escaped<3&&<p>原件也送到了。刘老师留下空椅子，等没回来的人。</p>}
        <div className="ns-list">{s.units.filter(u=>u.role==='civilian').map(u=>
          <div key={u.id}><b>{u.name}</b><br/><span style={{color:u.state==='escaped'?C.cyan:'#f4a881'}}>{u.state==='escaped'?'已撤离':'已转运'}</span></div>)}</div>
        <div>{paperLabel(c,s.units)}　{c.sent?'副本已送达':'未发报'}　交接 {c.handoffs} 次</div>
        <div>撤离 {s.stats.escaped} 人　救援 {s.stats.rescues} 次　拾记 {notes.length} / {finds.length}</div>
        <small>{saved?'已归档，可在主菜单的证据册回看。':'无法写入浏览器，记录仅保留到本次会话结束。'}</small>
        {review&&<button className="eev-btn" onClick={()=>review?.download()}>导出试玩记录　·　{review.report().actionSeconds} 秒</button>}
        <footer>
          <button className="eev-btn" onClick={onMenu}>返回菜单</button>
          <button className="eev-btn" onClick={onRetry}>再走一次　→</button>
        </footer>
      </section>
    </article>
  </Overlay>;
}
