import { useState } from 'react';
import type { MatchState } from '../core/GameLogic';
import { crew, type Investigator } from '../core/Inquiry';
import { family, finds } from '../core/NightShift';
import { friends, nightClock, starts, tonight, watch, type FirstJob } from '../core/CaseNotes';
import familyPhoto from '../art/plates/liu-family.webp';
import { Mark, Portrait } from './Marks';
import { Overlay } from './Overlay';
import './case.css';

export function FamilyPhoto(){
  return <figure className="nc-photo">
    <img alt="学校门前，刘老师抱着书，弟弟刘建平手里拿着扳手" draggable={false} src={familyPhoto}/>
    <figcaption><span>姐姐　{family.sister}</span><span>弟弟　{family.brother}</span></figcaption>
  </figure>;
}

export function RollCall({actor}:{actor:Investigator}){
  return <div className="nc-roll">
    {crew.map((p,i)=><div key={p.name} data-self={i===actor}><Portrait index={i}/>
      <b>{p.name}{actor===i&&<em>你</em>}</b><small>{p.job}</small></div>)}
  </div>;
}

export function Rendezvous({actor,begin,back}:{actor:Investigator;begin:(job:FirstJob)=>void;back:()=>void}){
  const [job,pick]=useState<FirstJob>('task_4');
  const person=crew[actor];
  return <Overlay title="出发前的约定" close={back}>
    <article className="nc-case nc-start eev-anim-slide eev-scroll" onKeyDown={e=>{
      // Let Space and Enter activate the focused route before confirming with E.
      if(e.altKey||e.ctrlKey||e.metaKey||e.repeat)return;
      if(e.code==='KeyE'){e.stopPropagation();begin(job)}
      const index=starts.findIndex(t=>t.id===job);
      const offset=e.code==='ArrowDown'?1:e.code==='ArrowUp'?-1:0;
      if(offset){
        e.preventDefault();
        const next=(index+offset+starts.length)%starts.length;
        pick(starts[next].id);
        e.currentTarget.querySelectorAll<HTMLButtonElement>('.nc-choices button')[next].focus();
      }
    }}>
      <section className="nc-letter">
        <div className="nc-caption"><Mark name="ledger" size={18}/>第七示范村小学<i/>寻人</div>
        <FamilyPhoto/>
        <h1>刘师傅去哪儿了？</h1>
        <p>周五，学校电工刘建平来图书室还书，说要去车站修电机。当晚他没回家。村委却告诉他姐姐，建平周三就坐客车去东镇了。</p>
        <p>车站让刘老师填车号。夜班值班员只肯说，周五还加开过一趟货车。<strong>查清建平上了哪班车，把凭据交给在学校等消息的刘老师。</strong></p>
      </section>
      <section className="nc-depart">
        <div className="nc-caption"><time>21:52</time>转运站侧门<i/>距封站 8 分钟</div>
        <h2>你是{person.name}<small>{person.job}</small></h2>
        <p>十点，单据就要装车。你和读书会的朋友分头找，再去电报所核对车号，给出口放行。</p>
        <RollCall actor={actor}/>
        <div className="nc-choices" role="group" aria-label="选择第一站">
          {starts.map(t=><button className="eev-btn" key={t.id} aria-pressed={job===t.id} onClick={()=>pick(t.id)}>
            <i/>{t.place}<span>{t.name}</span>
          </button>)}
        </div>
        <p className="nc-why" role="status" key={job}>{starts.find(t=>t.id===job)!.why}</p>
        <p className="nc-warning">学校那台叫“校长”的机器今晚在货场巡逻。我们都没带出入证，被抓到就会被扣在登记处。</p>
        <div className="nc-buttons">
          <button className="eev-btn" onClick={back}>返回菜单</button>
          <button data-initial-focus className="eev-btn nc-gold" onClick={()=>begin(job)}>我去{starts.find(t=>t.id===job)!.place}<Mark name="arrow"/></button>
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
