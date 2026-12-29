import { useLayoutEffect, useState } from 'react';
import type { MatchState } from '../core/GameLogic';
import { crew, type Investigator } from '../core/Inquiry';
import { family, finds } from '../core/NightShift';
import { friends, nightClock, starts, tonight, watch, type FirstJob } from '../core/CaseNotes';
import familyPhoto from '../art/plates/liu-family.webp';
import { Mark, Portrait } from './Marks';
import { Overlay } from './Overlay';
import './case.css';
import './survey.css';

export function FamilyPhoto(){
  return <figure className="nc-photo">
    <img alt="学校门前，刘老师抱着书，弟弟刘建平手里拿着扳手" draggable={false} src={familyPhoto}/>
    <figcaption><span>姐姐　{family.sister}</span><span>弟弟　{family.brother}</span></figcaption>
  </figure>;
}

const siteMark={task_4:'registry',task_1:'freight',task_3:'power'} as const;
const floorCode={task_4:'2F',task_1:'1F',task_3:'B1'} as const;

export function Rendezvous({actor,begin,back,preview,ready}:{
  actor:Investigator;begin:(job:FirstJob)=>void;back:()=>void;
  preview:(job?:FirstJob)=>void;ready:boolean;
}){
  const [job,pick]=useState<FirstJob>('task_4');
  const person=crew[actor], route=starts.find(t=>t.id===job)!;
  useLayoutEffect(()=>{preview(job)},[preview,job]);
  useLayoutEffect(()=>()=>preview(),[preview]);
  return <Overlay title="出发前的约定" close={back}>
    <article className="survey" data-site={job} onKeyDown={e=>{
      if(e.altKey||e.ctrlKey||e.metaKey||e.repeat)return;
      if(e.code==='KeyE'){e.stopPropagation();begin(job);return}
      const index=starts.findIndex(t=>t.id===job);
      const offset=e.code==='ArrowDown'||e.code==='ArrowRight'?1:e.code==='ArrowUp'||e.code==='ArrowLeft'?-1:0;
      if(offset){
        e.preventDefault();
        const next=(index+offset+starts.length)%starts.length;
        pick(starts[next].id);
        e.currentTarget.querySelectorAll<HTMLButtonElement>('.nc-choices button')[next].focus();
      }
    }}>
      <header className="survey-header">
        <button className="eev-btn" aria-label="返回菜单" onClick={back}><Mark name="back" size={20}/>返回</button>
        <span><b>转运站</b><time>21:52</time><i/>距封站 8 分钟</span>
      </header>
      <aside className="survey-caption" key={job} aria-live="polite">
        {ready?<><small>第七示范村　 /　{floorCode[job]}</small><h2>{route.place}</h2><p>{route.why}</p></>:<p>正在查看站区…</p>}
      </aside>
      <section className="survey-deck">
        <div className="survey-actor">
          <Portrait index={actor}/><b>{person.name}</b><small>{person.job}</small>
          <div className="survey-peers" aria-label="同行者">
            {crew.map((p,i)=>i!==actor&&<span key={p.name} title={p.name+' · '+p.job} aria-label={p.name}><Portrait index={i}/></span>)}
          </div>
        </div>
        <h1>刘师傅上了哪班车？</h1>
        <p>选一处先查，朋友们会分头去另外两处。</p>
        <div className="nc-choices" role="group" aria-label="选择第一站">
          {starts.map(t=><button className="eev-btn" key={t.id} aria-pressed={job===t.id} onClick={()=>pick(t.id)}>
            <Mark name={siteMark[t.id]} size={22}/><b>{t.place}</b><span>{t.name}</span><i/>
          </button>)}
        </div>
        <div className="survey-submit">
          <small>避开巡逻的“校长”，带着凭据回学校。</small>
          <button data-initial-focus className="eev-btn" onClick={()=>begin(job)}>
            我去{route.place}<Mark name="arrow" size={23}/>
          </button>
        </div>
      </section>
    </article>
  </Overlay>;
}

export function Notes({state:s,close,plan}:{state:MatchState;close:()=>void;plan:()=>void}){
  const [tab,show]=useState(0);
  const c=s.inquiry!, now=tonight(s), found=finds.filter((_,i)=>c.finds&(1<<i));
  const me=s.units.find(u=>u.isLocal)!;
  const out=me.state==='escaped'||me.state==='removed';
  return <Overlay title="寻人手记" close={close}>
    <article className="nc-case nc-book eev-anim-slide">
      <header className="nc-caption"><Mark name="ledger"/>寻人手记<i/><time>{nightClock(s.time)}</time>已暂停
        <button className="eev-btn" data-initial-focus onClick={close}>继续<Mark name="close" size={17}/></button></header>
      <section className="nc-now">
        <h2>{now.stage}</h2>
        <p>{now.delivery}</p>
        {!out&&<><b>{now.job}</b><p>{now.next}</p></>}
        <button className="eev-btn" onClick={plan}><Mark name="compass" size={18}/>查看地图与分工</button>
      </section>
      <section className="nc-letter">
        <nav aria-label="手记分类">{['经过','人物','行动记录','拾记 '+found.length].map((t,i)=>
          <button key={i} className="eev-btn" aria-pressed={i===tab} onClick={()=>show(i)}>{t}</button>)}</nav>
        <div key={tab} className="nc-pages eev-scroll">
          {tab===0&&[...now.entries].reverse().map(e=><div key={e.source}>
            <small>{e.source}</small><h3>{e.title}</h3><p>{e.body}</p>
          </div>)}
          {tab===1&&<>
            <FamilyPhoto/>
            <p>小学电工刘建平失踪了。刘老师是他姐姐，也是第一个来图书室找他的人。</p>
            <h3>新明学会 · 村里的读书会</h3>
            {crew.map((person,i)=><div className="nc-bio" key={person.name}>
              <Portrait index={i}/><div><strong>{person.name}{c.actor===i?'（你）':''}</strong>　{person.job}
                <p>“{friends[i]}”</p><small>{person.skill}　{person.detail}</small></div>
            </div>)}
            <h3>站内巡查</h3><p>{watch}</p>
          </>}
          {tab===2&&(!c.log.length?<p>同伴会分头查车次、接通电源。有人找到线索或遇险时，这里会记下时间和经过。</p>:
            [...c.log].reverse().map((item,i)=><div key={i}><small>{nightClock(item.at)}</small><h3>{item.title}</h3><p>{item.detail}</p></div>))}
          {tab===3&&(!found.length?<p>路过有金色标记的物件时，会自动记下看见的细节。拾记不影响开闸。</p>:
            found.map(f=><div key={f.name}><small>{f.place}</small><h3>{f.name}</h3><p>{f.text}</p></div>))}
        </div>
      </section>
    </article>
  </Overlay>;
}
