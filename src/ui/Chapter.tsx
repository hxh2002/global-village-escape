import { useState } from 'react';
import { type MatchState } from '../core/GameLogic';
import { mobile } from '../core/Pursuit';
import { sendPossible, paperLabel } from '../core/Inquiry';
import { borrowing, documents, finales, finds, readJournal, telegram } from '../core/NightShift';
import { nightClock, replyAddress } from '../core/CaseNotes';
import { Mark } from './Marks';
import { Overlay } from './Overlay';
import { replies } from '../south/Records';
import { returns } from '../platform/Letters';
import { C, FONT, smallLabel, stamp } from './theme';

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

export type Decision='send';
export function ChapterPage({state:s,page,resume}:{state:MatchState;page:number;resume:(choice?:Decision)=>void}){
  const [retry,hint]=useState(false);
  const c=s.inquiry!, me=s.units.find(u=>u.isLocal)!;
  const carrier=s.units.find(u=>u.id===c.holder);
  const ready=mobile(me)&&!['work','heal','rescue','send','lever','vault'].includes(me.action);
  const send=sendPossible(c,me,s.tasks[0]);
  const canOrder=ready&&carrier&&mobile(carrier)&&!c.sent;
  const close=()=>resume();
  const compare=page===2;
  const risk=c.sent?'学校已经收到电报。带回原件，就能让家属当面核对签名。':
    c.paper==='safe'?'原件已经带出站。先带其他人回去。':!carrier?'交接单被扣了，发报时没法核对印章。把车号记牢，回去给刘老师写下来。':
    !ready?'你暂时腾不出手。恢复行动后，可在下方选择发报，或护送交接单离站。':
    carrier.hidden?carrier.name+'带着交接单躲在柜子里。等同伴出来，就能请对方发报。':
    !mobile(carrier)?carrier.name+'带着交接单，正处在危险中。先去救人，脱险后再发报。':
    '电报所只凭盖章原件转发。发一份到学校，哪怕单子被扣，刘老师也能拿电报去查。电键声会引来校长，直接带单走更安静。';
  return <Overlay title="夜班车 · 现场记录" close={compare?undefined:close}>
    <article className="nc-case nc-decision eev-anim-slide eev-scroll" onKeyDown={e=>{
      if(e.repeat||e.ctrlKey||e.metaKey||e.altKey)return;
      if(e.code==='ArrowLeft'||e.code==='ArrowRight'){
        const options=e.currentTarget.querySelectorAll<HTMLButtonElement>('button');
        options[e.code==='ArrowLeft'?0:options.length-1]?.focus();e.preventDefault();
      }
      if(e.code==='KeyE'&&e.target instanceof HTMLButtonElement){e.preventDefault();e.target.click()}
    }}>
      <header className="nc-caption"><Mark name={compare?'ledger':'T'}/>现场记录　/　{compare?'核对车次':'查明去向'}<i/><time>{nightClock(s.time)}</time>行动暂停</header>
      <div className="nc-letter">
        {compare?<><h2>刘建平跟哪班车走了？</h2>
          <p>玛拉留下的回电只写了车号，没写人名。哪张单子能把刘建平和车号对上？</p>
          <div className="nc-tickets">
            {[1,2].map(i=><button key={i} className="eev-btn" data-rejected={retry&&i===1}
                onClick={i===1?e=>{hint(true);(e.currentTarget.nextElementSibling as HTMLButtonElement)?.focus()}:close}>
              <small>{documents[i].source}</small>
              <Slip page={i}/>
              <h3>{documents[i].title}</h3>
              <p>{documents[i].body}</p>
              <b>{retry&&i===1?'名单上没有他':i===1?'查这班客车':'查这班货车'}<Mark name="arrow" size={18}/></b>
            </button>)}
          </div>
          <div role="status" className="nc-retry">{retry?'这班车上的二十八个人都签了名。再看看，哪张单子上有“刘建平”？':paperLabel(c,s.units)}</div>
        </>:<>
          <h2>{replyAddress}</h2>
          <p>周五晚，刘建平在 {telegram.number} 次货车的交接单上签了字。南岸的回电写的是同一趟车。</p>
          <div className="nc-tape">{documents[3].body}</div>
          <p><strong>南岸签收了一个人。六分钟后，本站叫玛拉把这条记录划掉。</strong> 没人说他后来去了哪儿。</p>
        </>}
      </div>
      {!compare&&<section>
        <div className="nc-caption">{paperLabel(c,s.units)}<i/>学校值班室等回信</div>
        <p>{risk}</p>
        <div className="nc-buttons">
          {canOrder&&<button className="eev-btn nc-gold" onClick={()=>resume('send')}>
            {send?'立即发报':carrier===me?'带交接单去发报':'请'+carrier.name+'发报'}<Mark name="T"/>
          </button>}
          <button className="eev-btn" onClick={close}>{c.sent?'继续行动':!carrier?'带同伴离开':!canOrder?'继续行动':'先不发报'}</button>
        </div>
        <small>电报所已放行。{c.relay?'出口有电，拉闸就能走。':'信号箱、泵房、广播塔，接通一处电源就能拉闸。'}</small>
      </section>}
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
    {(j.pages>0||!!j.documents||j.runs>0)&&<section style={{borderBottom:'1px solid '+C.rule,paddingBlock:8}}>
      <span style={smallLabel(C.rustDark)}>原始材料 · 图书室</span>
      <div><b>同一个人，两个日期</b></div>
      <div>注销申请写着{borrowing.noticeDate}离村，事由为外地培训。图书室未盖章。</div>
      <div>借阅卡记着{borrowing.returnedDate}归还{borrowing.item}。经手人林秋，另代留{borrowing.reserved}。</div>
    </section>}
    {documents.filter((_,i)=>i===0||((j.documents??((1<<j.pages)-1))&(1<<(i-1)))).map(d=><section key={d.title} style={{borderBottom:'1px solid '+C.rule,paddingBlock:8}}>
      <span style={smallLabel(C.rustDark)}>{d.source}</span>
      <div><b>{d.title}</b></div><span style={{whiteSpace:'pre-line'}}>{d.body}</span>
    </section>)}
    <h3>站区拾记　{count} / {finds.length}</h3>
    {finds.map((p,i)=><div key={p.name} style={{paddingBlock:6,borderBottom:'1px dashed '+C.rule}}>
      <small>{p.place}</small><br/>
      {j.finds&(1<<i)?<><b>{p.name}</b>　{p.text}</>:<span style={{color:C.inkDim}}>尚未收录 · 靠近金色标记</span>}
    </div>)}
    <h3>清晨纪事　{j.endings.length} / {Object.keys(finales).length}</h3>
    {j.endings.length===0&&'结束一次行动，回看那天清晨发生的事。'}
    {j.endings.map(id=><p key={id}><b>{finales[id].title}</b>　{finales[id].line}</p>)}
    {j.cleared>=1&&<><h3>南岸　·　沿河路七号</h3>
      {!j.replies&&<p>刘老师在七号门等消息。回到主菜单，跟玛拉去查当晚的值班簿。</p>}
      {replies.map((item,i)=>(j.replies??0)&(1<<i)?<p key={i}><b>{item.title}</b>　{item.line}</p>:null)}
    </>}
    {j.cleared>=2&&<><h3>旧站台　·　周一</h3>
      {!j.returns&&<p>刘师傅还在泵房。去旧站台，接他回来。</p>}
      {returns.map((item,i)=>(j.returns??0)&(1<<i)?<p key={i}><b>{item.title}</b>　{item.text}</p>:null)}
    </>}
  </article>
}
