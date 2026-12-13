import { useEffect, useRef, useState } from 'react';
import { crew, type Investigator } from '../core/Inquiry';
import { ending, finales } from '../core/NightShift';
import type { MatchState } from '../core/GameLogic';
import { Platform } from './Platform';
import { useOrientation } from './useOrientation';

export type Film='opening'|'wire'|'morning';
type Shot={scene:'book'|'parcel'|'platform'|'tape'|'day'; place:string; who:string; text:string};
type Cue='radio'|'note'|'school'|'power';

function shots(kind:Film,a:Investigator,s:MatchState|null):Shot[]{
  if(kind==='opening')return [
    {scene:'book',place:'10 月 19 日　·　图书室',who:'林秋',text:'周五，刘先生来还《铁路沿线植物图册》。他叫我把下一本留到星期一。'},
    {scene:'parcel',place:'次日傍晚　·　闭馆前',who:'刘老师',text:'可村里说，弟弟周三就坐客车去培训了。林秋，你瞧，连药他都没拿。'},
    {scene:'book',place:'次日傍晚　·　图书室',who:'林秋',text:'我把注销单压回抽屉。第三十七页的水渍，是我和他昨天一起擦的。'},
    {scene:'platform',place:'当晚　·　第七示范村转运站',who:crew[a].name,text:[
      '我答应过给他留书。今晚，我得去看看那张客运名册。',
      '我留了一卷没剪断的纸带。林秋，先跟我去找名册。',
      '他们用的是我修过的钟。只要有名册，我能对出发车时间。',
      '我替他拿着药。林秋，我们一起去核对名册。'
    ][a]}
  ];
  if(kind==='wire')return [
    {scene:'tape',place:'站内电报所　·　回收袋',who:'玛拉 · 值班记录',text:'先来的那封写着「人员已交接」。六分钟以后，又来了一封，要我撤销。'},
    {scene:'tape',place:'纸带 0719　·　21 时 06 分',who:'林秋 · 手记',text:'蓝章下的字露出来了。南岸，沿河路七号。刘老师等的就是这个地址。'}
  ];
  const c=s!.inquiry!,last=ending(c,s!.stats.escaped);
  const back=s!.units.find(u=>u.charIndex===0)?.state==='escaped';
  const safe=c.sent||c.paper==='safe';
  return [
    {scene:safe?'day':'platform',place:'次日　·　清晨',who:finales[last].title,text:finales[last].line},
    {scene:'book',place:'图书室　·　借阅卡背面',who:back?'林秋':'林秋 · 出发前的留言',
      text:back?(safe?'我在借阅卡上加了一行。替刘先生保留，归期不限。去南岸的时候，我要带上这本书。':'我把他的借阅卡放回原处。今晚，再去一趟车站。'):
        '如果我没赶回来，麻烦帮我把书留在窗边。刘先生记得那个位置。'}
  ];
}

// 特写中的退书卡、药包和收报机都由分层矢量部件绘制。
function Insert({scene,morning}:{scene:Shot['scene'];morning:boolean}){
  const {portrait}=useOrientation();
  const tape=scene==='tape';
  return <svg className="ns-art ns-insert" viewBox={portrait?'372 0 456 740':'0 0 1200 740'} preserveAspectRatio="xMidYMid slice" aria-hidden>
    <defs>
      <radialGradient id="desk"><stop stopColor="#c38145"/><stop offset=".45" stopColor="#683e29"/><stop offset="1" stopColor="#0d1921"/></radialGradient>
      <radialGradient id="bulb"><stop stopColor="#fff6ca"/><stop offset=".28" stopColor="#ed9a42" stopOpacity=".6"/><stop offset="1" stopColor="#f8a334" stopOpacity="0"/></radialGradient>
      <linearGradient id="paper" x2=".8" y2="1">
        <stop stopColor="#fff0c4"/><stop offset=".55" stopColor="#f3d49a"/><stop offset="1" stopColor="#bd9363"/>
      </linearGradient>
      <linearGradient id="binding" x2="1" y2=".35">
        <stop stopColor="#122135"/><stop offset=".07" stopColor="#327077"/><stop offset=".11" stopColor="#182734"/>
        <stop offset=".19" stopColor="#1d5259"/><stop offset="1" stopColor="#081e2b"/>
      </linearGradient>
    </defs>
    <rect width="1200" height="740" fill="url(#desk)" opacity=".12"/>
    {tape?<g>
      <rect x="327" y="118" width="546" height="325" rx="27" fill="#08141c" stroke="#b7874c" strokeWidth="6"/>
      <rect x="359" y="146" width="482" height="264" rx="12" fill="#233038" stroke="#735339" strokeWidth="4"/>
      {[485,715].map(x=><g transform={'translate('+x+' 265)'} key={x}>
        <circle r="92" fill="#131d22" stroke="#b97d45" strokeWidth="6"/>
        <g className="ns-spool">{[0,60,120,180,240,300].map(i=><g key={i} transform={'rotate('+i+')'}>
          <circle cx="55" r="22" fill="#b49d70"/><path d="M10 0H90" stroke="#14232a" strokeWidth="6"/>
        </g>)}</g><circle r="16" fill="#bf8c51"/><circle r="8" fill="#584336"/>
      </g>)}
      <circle cx="600" cy="156" r="10" fill="#ffe195"/><circle className="ns-lamp" cx="600" cy="156" r="90" fill="url(#bulb)"/>
      <g className="ns-feed">
        <path d="M-100 366H1800V428H-100Z" fill="#edd399"/>
        {Array.from({length:96},(_,i)=><g key={i} fill="#342b21">
          <circle cx={16*i} cy="397" r="2.7"/><circle cx={16*i} cy={i%3===0||i%7===2?378:413} r="5.1"/>
        </g>)}
      </g>
      <rect x="461" y="451" width="278" height="45" rx="3" stroke="#ddae66" fill="#081926"/>
      <text x="600" y="482" fill="#ffe69b" fontSize="24" fontFamily="monospace" textAnchor="middle" letterSpacing="7">0719 / 21:06</text>
    </g>:<>
      <g transform="rotate(-9 600 340)">
        <rect x="343" y="100" width="509" height="377" rx="10" fill="#101c23"/>
        <rect x="330" y="78" width="505" height="374" rx="6" fill="url(#binding)" stroke="#493426" strokeWidth="6"/>
        <rect x="354" y="97" width="457" height="332" fill="none" stroke="#b89860" strokeWidth="3"/>
        <path d="M387 81V449" stroke="#101a20" strokeWidth="7"/>
      </g>
      <g className="ns-card" fill="#352517">
        <path fill="#050c19" opacity=".58" d="M430 136h358v342H430z"/>
        <path fill="url(#paper)" d="M421 126h358v341H421z"/>
        <path stroke="#84522f" fill="none" opacity=".48" d="M429 134h342v325H429z"/>
        <circle cx="600" cy="142" r="5" fill="#182734" stroke="#ca995e" strokeWidth="3"/>
        <path d="M440 210H758M440 266H758M440 322H758M440 378H758M440 434H758M547 211V434" stroke="#855038" fill="none"/>
        <text x="600" y="187" textAnchor="middle" fontSize="31" letterSpacing="13">借阅记录</text>
        <g fontSize="21">
          <text x="450" y="247">10 月 19</text><text x="565" y="247">归还　刘先生</text>
          <text x="450" y="302">附记</text><text x="565" y="302">第 37 页　水渍</text>
          <text x="450" y="357">留书</text><text x="565" y="357">家用电机维修</text>
          <text x="450" y="412">经手</text><text x="565" y="412">林秋</text>
        </g>
        <g className="ns-seal" fill="#943825" transform="rotate(-13 695 411)">
          <rect x="645" y="383" width="100" height="57" fill="none" stroke="#983e26" strokeWidth="5"/>
          <text x="664" y="422" fontSize="29" letterSpacing="5">{morning?'保留':'已还'}</text>
        </g>
      </g>
      {scene==='parcel'&&<g className="ns-parcel">
        <path d="M466 195H753L772 394H460Z" fill="#3c231c"/>
        <path d="M462 185H743L757 374H450Z" fill="#ca8b48"/>
        <path d="M462 185L594 293L743 185M450 374L555 266M757 374L657 266" fill="#db9c55" stroke="#88531d" strokeWidth="3"/>
        <path d="M602 185V379M458 284H754M602 283Q513 218 544 266T602 283Q646 225 653 258T602 283" fill="none" stroke="#98371e" strokeWidth="6"/>
        <rect x="628" y="220" width="76" height="120" fill="#f8da9a"/>
        <text x="650" y="264" fontSize="31" fill="#532e23">饭<tspan x="650" dy="40">后</tspan></text>
      </g>}
    </>}
    <ellipse cx="378" cy="100" rx="410" ry="336" opacity=".34" fill="url(#bulb)"/>
  </svg>
}

export function StoryFilm({kind,actor,state,done,cue}:{kind:Film;actor:Investigator;state:MatchState|null;done:()=>void;cue:(key:Cue)=>void}){
  const [i,set]=useState(0),[paused,pause]=useState(false);
  const reel=shots(kind,actor,state),shot=reel[i];
  const last=i===reel.length-1;
  const sound=useRef(cue);
  const advance=()=>last?done():set(i+1);
  useEffect(()=>{sound.current(shot.scene==='tape'?'radio':shot.scene==='platform'?'power':'note')},[i,shot.scene]);
  useEffect(()=>{
    if(paused||last)return;
    const timer=setTimeout(()=>set(i+1),5600);
    return ()=>clearTimeout(timer);
  },[paused,i,last]);
  useEffect(()=>{
    const key=(e:KeyboardEvent)=>{
      if(!['Escape','Space','Enter','KeyE','KeyP'].includes(e.code))return;
      if(e.target instanceof HTMLButtonElement&&(e.code==='Enter'||e.code==='Space')){
        e.stopImmediatePropagation();return;
      }
      e.preventDefault();e.stopImmediatePropagation();
      if(e.repeat)return;
      if(e.code==='KeyP')pause(v=>!v);
      else if(e.code==='Escape')done();
      else advance();
    };
    window.addEventListener('keydown',key,true);
    return ()=>window.removeEventListener('keydown',key,true);
  });
  const empty=kind==='morning'&&state?.units[0].state!=='escaped';
  return <section className={'ns-film'+(paused?' is-paused':'')} role="dialog" aria-label="夜班车 · 过场">
    <div key={i} className={'ns-shot'+(shot.scene==='platform'||shot.scene==='day'?'':' ns-desk')}>
      {shot.scene==='platform'||shot.scene==='day'?<Platform depart={kind==='opening'} dawn={shot.scene==='day'} empty={empty}/>:<Insert scene={shot.scene} morning={kind==='morning'}/>}
    </div>
    <header className="ns-row"><span>{shot.place}</span>
      <div className="ns-links">
        <button onClick={()=>pause(v=>!v)} aria-label={paused?'播放动画':'暂停动画'}>{paused?'▷':'Ⅱ'}</button>
        <button onClick={done}>跳过动画</button>
      </div>
    </header>
    <footer>
      <div key={i} className="eev-anim-fade" aria-live="polite">
        <b>{shot.who}</b><p>{shot.text}</p>
      </div>
      <div className="ns-row">
        <span className="ns-frames">{reel.map((_,j)=><i key={j} className={j<=i?'lit':''}/>)}</span>
        <button className="ns-text" onClick={advance}>{last?kind==='opening'?'进入站区':kind==='wire'?'核对回执':'查看结案':'下一幕'}　→</button>
      </div>
    </footer>
  </section>
}
