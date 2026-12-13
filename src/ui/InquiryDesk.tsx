import { useState } from 'react';
import { input } from '../core/InputState';
import { crew, type Investigator, paperLabel, progressTitle, bypass } from '../core/Inquiry';
import type { MatchState } from '../core/GameLogic';
import { C, FONT, enamelPlaque, hudPanel, paperCard, smallLabel } from './theme';
import { Overlay } from './Overlay';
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
      <p style={{fontSize:14,lineHeight:1.75}}>刘先生一夜没回家。查客运名册，取临运单，再查电报回执。最后任选一处中继站通电，拉闸撤离。</p>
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
      <button className="eev-btn" onClick={()=>enter(actor)} style={enamelPlaque({width:'100%',fontSize:17,fontWeight:800})}>进入站区</button>
    </section>
  </Overlay>;
}

export function CaseStatus({state:s}:{state:MatchState}){
  const c=s.inquiry!;
  const grid=c.outage>0?(bypass(c)?'备用电源':'停电 '+Math.ceil(c.outage)+'s'):c.nextOutage<7?'即将停电 '+Math.ceil(c.nextOutage)+'s':'';
  const pick=s.tasks[0].done&&!c.relay;
  const Title=pick?'button':'div';
  return <Title className={pick?'eev-btn':undefined} onClick={pick?()=>input.route=true:undefined}
    style={hudPanel({fontSize:12,textAlign:'center',padding:'4px 9px',maxWidth:'min(54vw,260px)',pointerEvents:pick?'auto':'none'})}>
    <b style={{color:C.warn}}>{pick?'B · ':''}{progressTitle(s.tasks,c)}</b>
    <div style={{marginTop:3}}>{paperLabel(c,s.units)}{c.sent?' · 副本已到':''}{grid?'　'+grid:''}</div>
  </Title>;
}

export function InquiryReport({state:s}:{state:MatchState}){
  const c=s.inquiry!;
  return <section style={{marginTop:12,fontSize:14,borderTop:'1px solid '+C.rule,paddingTop:10}}>
    <b>夜班车　/　{c.sent||c.paper==='safe'?'证据保全':'未带回原件'}</b>
    <div style={{marginTop:5}}>{paperLabel(c,s.units)}　交接 {c.handoffs} 次　{c.sent?'副本已送达':'未发报'}</div>
  </section>
}
