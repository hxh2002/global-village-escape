import { useState } from 'react';
import { type MatchState } from '../core/GameLogic';
import { mobile } from '../core/Pursuit';
import { exchangePartner, relays, sendPossible, paperLabel } from '../core/Inquiry';
import { borrowing, documents, finales, finds, readJournal, remarks, telegram } from '../core/NightShift';
import { Overlay } from './Overlay';
import { C, enamelPlaque, FONT, paperCard, ruledPaper, smallLabel, stamp } from './theme';

// 用每份原件的票孔、签章和手写改动表现线索，保留文字抄录供小屏阅读。
function Slip({page}:{page:number}){
  const [left,right,mark]=[
    ['','',''],['客车','28 / 28','检讫'],[telegram.number,telegram.departure,'临运'],[telegram.number,telegram.revoked,'撤销'],['南　岸','沿河路 7 号','待核']
  ][page];
  return <svg viewBox="0 0 380 94" width="100%" aria-hidden style={{display:'block',marginBlock:10,background:C.coal}}>
    <path fill="none" stroke="#527170" d="M0 70L55 51H88L120 65H180L250 40H320L380 63M0 80H380M0 84H380"/>
    <g transform="rotate(-3 190 48)">
      <path d="M43 16H337V39a8 8 0 0 0 0 16V78H43V55a8 8 0 0 0 0-16Z" fill={C.paperLight}/>
      <path d="M51 21H327V72H51ZM150 21V72M238 21V72" stroke={C.rule} fill="none"/>
      <g fontWeight="bold" fill={C.coal} fontFamily={FONT.mono} textAnchor="middle">
        <text x="101" y="52" fontSize="16">{left}</text>
        <text x="194" y="52" fontSize="13">{right}</text>
      </g>
      {Array.from({length:page===3?25:8},(_,i)=><circle key={i} cx={60+10*i} cy={page===3?27:66} r="2.3" fill={C.coal}/>)}
      <g transform="rotate(11 282 47)" stroke={page===2?'#2E616A':C.rustDark}>
        <path fill="none" strokeWidth="2.4" d="M251 30H313V64H251Z"/>
        <text x="282" y="54" fontSize="20" fontFamily={FONT.title} fill="none" strokeWidth="1.4" textAnchor="middle">{mark}</text>
      </g>
    </g>
  </svg>
}

export type Decision='send'|'exchange';
export function ChapterPage({state:s,page,resume}:{state:MatchState;page:number;resume:(choice?:Decision)=>void}){
  const [retry,hint]=useState(false);
  const c=s.inquiry!, me=s.units.find(u=>u.isLocal)!;
  const d=documents[page];
  const ready=mobile(me)&&me.action==='idle';
  const send=ready&&sendPossible(c,me,s.tasks[0]);
  const call=ready&&c.holder!==me.id&&!!exchangePartner(c,me,s.units);
  const close=()=>resume();
  const choice=(label:string,action:()=>void,main=false)=>
    <button className="eev-btn" style={{...(main?enamelPlaque():{border:'1px solid '+C.coal}),fontWeight:800,fontSize:15,flex:'1 1 120px',padding:'10px 5px'}} onClick={action}>{label}</button>;
  const [who,line]=remarks[c.actor];
  return <Overlay title="夜班车 · 现场记录" close={page===2?undefined:close}>
    <article className="ns-record eev-anim-slide eev-scroll" style={paperCard({maxHeight:'100%',overflowY:'auto'})}>
      <header style={{display:'flex',justifyContent:'space-between',alignItems:'center'}}>
        <span style={smallLabel(C.rustDark)}>现场记录</span>
        <small>行动暂停</small>
      </header>
      <aside><Slip page={page}/>
      <span style={smallLabel(C.inkSoft)}>{d.source}</span>
      <h2 style={{fontFamily:FONT.title,fontSize:'clamp(20px,5vw,26px)',margin:'5px 0'}}>{d.title}</h2>
      </aside><section>
      <div style={{...ruledPaper(26,7),fontSize:15,padding:'0 4px 0 14px',lineHeight:'26px'}}>{d.body}</div>
      <div style={{marginBlock:14,lineHeight:1.7,fontSize:14}}>
        {page===1&&<><b>{who}</b>　{line}</>}
        {page===2&&<><b>{paperLabel(c,s.units)}</b>　原件跟持有人一起离站。<br/>
          <span role="status">{retry?'19:40 是周三的客车。装卸记录上写的是周五 20:12。':'调度单只写了车往哪儿开。去电报所查签收，要查哪一班？'}</span></>}
        {page===3&&<><b>{paperLabel(c,s.units)}</b>　{c.paper==='lost'?'回执上只有人数，写着名字的调度单被扣了。先带人出去，把地址记下来再核实。':
          send?'刘老师在学校等。现在可以抄发副本，但电键声会引来校长，发完前不能移动。也可以先带原件走。':'刘老师在学校等。拿到调度单的同伴可以带着原件离站。想发副本，可按 G 招呼他，靠近交接后在电报机旁按 T。'}<br/>货场闸门断电，先到任一处中继恢复供电。</>}
        {page===4&&c.relay&&<><b>{relays[c.relay]}。</b><br/>{c.sent?'学校已收到副本。':c.paper==='held'?'带着调度单离站，还可回电报所另发副本。':'先带还在站区的人出去。'}到任一处出口拉闸，再穿过去。</>}
      </div>
      </section>
      <footer style={{display:'flex',flexWrap:'wrap',gap:8}}>
        {page===2?<>{choice('19:40　客运',()=>hint(true))}{choice(telegram.departure+'　临运',close)}</>:
          <>{page===3&&send&&choice('立即发报',()=>resume('send'),true)}
            {page===3&&call&&choice('联络持有人',()=>resume('exchange'),true)}
            {choice(page===1?'前往仓库':page===4?'准备离站':'先去中继站',close,page!==3||(!send&&!call))}</>}
      </footer>
    </article>
  </Overlay>
}

export function Casebook(){
  const j=readJournal();
  const count=finds.filter((_,i)=>j.finds&(1<<i)).length;
  return <article style={{fontSize:14,lineHeight:1.75}}>
    <div style={{display:'flex',justifyContent:'space-between',alignItems:'center'}}>
      <b style={{fontFamily:FONT.title,fontSize:20}}>夜班车 · 证据册</b>
      <span style={stamp(C.rustDark,-5,{fontSize:12})}>{j.runs?'归档 '+j.runs+' 次':'调查中'}</span>
    </div>
    {(j.pages>0||j.runs>0)&&<section style={{borderBottom:'1px solid '+C.rule,paddingBlock:8}}>
      <span style={smallLabel(C.rustDark)}>原始材料 · 图书室</span>
      <div><b>两张卡，两天日期</b></div>
      <div>注销申请写着{borrowing.noticeDate}离村，事由为外地培训。图书室未盖章。</div>
      <div>借阅卡记着{borrowing.returnedDate}归还{borrowing.item}。经手人林秋，另代留{borrowing.reserved}。</div>
    </section>}
    {documents.slice(0,j.pages+1).map(d=><section key={d.title} style={{borderBottom:'1px solid '+C.rule,paddingBlock:8}}>
      <span style={smallLabel(C.rustDark)}>{d.source}</span>
      <div><b>{d.title}</b></div>{d.body}
    </section>)}
    <h3>站区拾记　{count} / {finds.length}</h3>
    {finds.map((p,i)=><div key={p.name} style={{paddingBlock:6,borderBottom:'1px dashed '+C.rule}}>
      <small>{p.place}</small><br/>
      {j.finds&(1<<i)?<><b>{p.name}</b>　{p.text}</>:<span style={{color:C.inkDim}}>尚未收录 · 靠近金色标记</span>}
    </div>)}
    <h3>清晨纪事　{j.endings.length} / {Object.keys(finales).length}</h3>
    {j.endings.length===0&&'结束一次行动，回看那天清晨发生的事。'}
    {j.endings.map(id=><p key={id}><b>{finales[id].title}</b>　{finales[id].line}</p>)}
  </article>
}
