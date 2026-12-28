import { memo } from 'react';
import type { Action, MatchState, Unit } from '../core/GameLogic';
import type { FieldRun } from '../core/FieldRun';
import { guideTarget } from '../core/Guide';
import { departed, mobile, visibleThreat, waypoint } from '../core/Pursuit';
import { place } from '../world/Levels';
import { objectives, bypass, crew, currentTask, jobs, paperLabel, progressTitle, sendPossible } from '../core/Inquiry';
import { investigation, reasons } from '../core/CaseNotes';
import { fieldLine } from '../core/NightShift';
import { input } from '../core/InputState';
import { Mark } from './Marks';
import { CAM_YAW } from '../core/GameView';
import './field-guide.css';

const actions: Partial<Record<Action,string>> = {
  send:'发送副本', work:'操作设施', rescue:'解救', heal:'包扎', lever:'拉闸',
};
const jobIndex:Record<string,number>={task_4:0,task_1:1,task_0:2};
const bearings = ['上','右上','右','右下','下','左下','左','左上'];

const Compass = memo(function Compass({angle,danger}:{angle:number;danger:number|null}) {
  const name=bearings[(Math.round(angle*4/Math.PI)+8)%8];
  const warning=danger===null?'':'，校长在屏幕'+bearings[(Math.round(danger*4/Math.PI)+8)%8]+'方';
  return <svg className="fg-compass" role="img" aria-label={'朝屏幕'+name+'方'+warning} viewBox="-38 -38 76 76">
    <circle r="31" fill="#091528" stroke="#c18c55" strokeWidth="1.4"/>
    <circle r="27" fill="#132c3f" stroke="#8cd0d4" strokeOpacity=".4"/>
    {Array.from({length:24},(_,i)=><path key={i} transform={'rotate('+15*i+')'}
      d={i%6===0?'M0 -36L3 -31L0 -26L-3 -31Z':i%3===0?'M-1 -28h2v6h-2Z':'M-.6 -28h1.2v3H-.6Z'}
      fill={i%6===0?'#ffdf99':'#94a7a9'}/>)}
    {danger!==null&&<g transform={'rotate('+(danger*180/Math.PI)+')'}>
      <path d="M-18 -31Q0 -42 18 -31L14 -25Q0 -33 -14 -25Z" fill="#ff6339" stroke="#230e0c" />
      <path d="M-6 -34L0 -25L6 -34Z" fill="#fff9e6"/>
    </g>}
    <g transform={'rotate('+(angle*180/Math.PI)+')'}>
      <path fill="#ed6a40" d="M0 22L-5 5L0 2L5 5Z"/>
      <path fill="#ffe5a1" d="M0 -24L10 6L0 2L-10 6Z"/>
      <path fill="#ffa144" d="M0 -24V2L10 6Z"/>
      <circle r="3.5" fill="#091528" stroke="#fff4d3" strokeWidth="2"/>
    </g>
  </svg>;
});

function personalStatus(u:Unit){
  if(u.hidden)return '藏匿中 · 移动或交互可离开';
  switch(u.state){
    case 'down': return '倒地 · 可爬向队友等待救助';
    case 'carried': return '正在被带走 · 挣脱中';
    case 'restrained': return '拘束中 · '+Math.ceil(u.restraintLeft)+' 秒后转运';
    case 'removed': return '已被转运 · 观察队友';
    case 'escaped': return '你已撤离 · 观察队友';
    default: return '';
  }
}

const unavailable=(prompt:string)=>/已被封锁|等待复电/.test(prompt);
export function contextKey(s:MatchState,me:Unit){
  if(s.skillCheck)return '校验';
  if(me.hidden)return '离开';
  if(me.state==='down')return '倒地';
  if(me.action==='vault')return '翻越';
  if(actions[me.action])return '进行中';
  const p=s.prompt;
  if(!p||unavailable(p))return '交互';
  for(const word of ['解救','扶起','包扎','拉闸','校验'])if(p.includes(word))return word;
  if(p.includes('储物柜'))return '躲藏';
  if(p.includes('接电'))return '接电';
  return p.includes('操作')?'操作':'查阅';
}

const workSteps:Record<string,string[]>={
  task_4:['翻到周三那页','核对二十八个签名','再数一遍人数'],
  task_1:['翻找周五的货单','查看随车人员栏','核对签名'],
  task_0:['按车次找纸带','核对收报时间','拨动放行开关']
};
type Props = {
  onRead?:()=>void;
  state: MatchState; me: Unit; touch: boolean; hints: boolean; run?: FieldRun|null;
};
export function FieldGuide({state:s,me,touch,hints,run,onRead}:Props){
  const c=s.inquiry, civ=me.role==='civilian';
  const powered=s.exits.some(e=>e.powered);
  const rescue=c&&s.order?.helper===me.id?s.units.find(u=>u.id===s.order?.target):undefined;
  const pick=c&&!rescue&&objectives(s.tasks).length>1&&mobile(me)&&!c.dispatch&&!actions[me.action];
  const task=c&&currentTask(s.tasks,c);
  const working=me.action==='work'?me.assignment?.slice(5):undefined;
  const focus=working||task?jobIndex[working??task!.id]??3:-1;
  const completed=[s.tasks[4].done,s.tasks[1].done,s.tasks[0].done,!!c?.relay];
  const carrier=c&&s.units.find(u=>u.id===c.holder);
  const canSend=c&&mobile(me)&&sendPossible(c,me,s.tasks[0]);
  const status=personalStatus(me);
  const action=run&&me.action==='work'?undefined:actions[me.action];
  const guide=!status&&!action&&me.action!=='vault'&&!s.skillCheck&&(!!run||hints);
  const target=guide&&!run?guideTarget(me,s):null;
  const trail=s.trail;
  const aim=guide&&trail?trail:guide&&run?{bearing:run.bearing,metres:run.distance}:target?waypoint(me,target.site):null;
  const prompt=guide?s.prompt:null;
  const guard=civ?visibleThreat(me,s.units.find(u=>u.role==='custodian')):null;
  const danger=guard?Math.atan2(guard.x-me.x,me.z-guard.z)+CAM_YAW:null;
  const press=touch?(civ?contextKey(s,me):'出手'):'E';
  const locked=prompt&&unavailable(prompt);
  const title=run?run.route.name:departed(me)?'等待同行者离站':c?
    rescue?'救援'+rescue.name:
    me.action==='work'&&me.assignment?jobs[me.assignment.slice(5)]:
    me.action==='send'?'向学校发报':me.action==='heal'?'照顾同伴':me.action==='rescue'?'解开拘束带':
    target?.verb==='撤离'?'穿过闸门离站':progressTitle(s.tasks,c):
    powered?(civ?'离开站区':'守住出口'):(civ?'恢复供电':'巡查设施');
  const grid=c&&(c.outage>0?(bypass(c)?'备用供电':'停电 '+Math.ceil(c.outage)+'s'):
    c.nextOutage<7?'即将停电 '+Math.ceil(c.nextOutage)+'s':'');
  const line=c&&!departed(me)?fieldLine(s):'';
  const order=s.order&&s.units.find(u=>u.id===s.order?.helper)?.name+' → 救援 '+s.units.find(u=>u.id===s.order?.target)?.name;
  const call=c?.call&&s.units.find(u=>u.id===c.call);
  const alert=run?.note||s.message||order||(call&&call.name+'赶来交接 · '+Math.ceil(c!.callLeft)+' 秒');
  const intro=c&&s.time===0&&hints;
  // Reserve a single feedback slot during pursuit. A command failure or
  // exposure takes precedence over chatter; discoveries remain in the book.
  const exposed=civ&&me.revealed>0&&!departed(me);
  const feedback=s.scanWarning?'校长点名 · 停步避开　'+s.scanWarning.toFixed(1)+' 秒':exposed?'已被点名 · '+Math.ceil(me.revealed)+' 秒':danger!==null?'校长在'+bearings[(Math.round(danger*4/Math.PI)+8)%8]+'方 · '+(s.canVault?'贴墙翻越':s.stones.held?'可扔石子':s.stones.nearby?'可捡石子':'绕过街角'):alert;
  const check=s.skillCheck;
  const work=working&&workSteps[working];
  const step=work?work[Math.min(2,Math.floor(me.actionProgress*3))]:
    me.action==='send'?(me.actionProgress<.5?'拍发车号与签名':'拍发地址，等待收报'):action||'挣脱';
  const follow=!!trail?.following;
  const canWalk=trail&&!trail.unsafe&&!trail.arrived&&trail.path.length>0;
  const walkLabel=follow?'停步':'带路';
  const pct=Math.round(Math.min(1,me.actionProgress)*100);
  const Goal=pick?'button':'div';
  return <aside className="fg-mission" aria-label="任务与方向">
    <div className="fg-board">
      {c?<div className="fg-investigation">
        <div><b>{investigation(s)}</b><span>{place(me.x,me.z)}</span></div>
        <ol aria-label="离站条件">
          {['客车','货单','回电','接电'].map((label,i)=>{
            const done=completed[i];
            return <li key={label} data-done={done} aria-current={focus===i&&!c.dispatch&&!rescue?'step':undefined}>
              <span aria-hidden>{done?'✓':'◇'}</span>{label}
            </li>
          })}
        </ol>
      </div>:<div className="fg-strip">
        <span>{run?'站区实习':'无限模式'}</span>
        <span className="fg-track" aria-hidden>
          {Array.from({length:s.tasksNeeded},(_,i)=><i className={i<s.tasksDone?'fg-on':''} key={i}/>)}
        </span>
        <span>{Math.min(s.tasksDone,s.tasksNeeded)} / {s.tasksNeeded}</span>
      </div>}
      <div className="fg-content">
        <div className="fg-route">
          <Goal className="fg-goal" onClick={pick?()=>input.route=true:undefined}>
            <b>{title}</b>{pick&&<small>{touch?'换路':'B'} ↻</small>}
          </Goal>
          {aim&&<div className="fg-destination">
            <span>{target?.verb??(powered?'拉闸':'前往')} {run?.target.label??target?.label}</span>
            <b>{trail?.arrived?'已到达':Math.ceil(aim.metres)+' m'}</b>
          </div>}
          {status&&<strong>{status}</strong>}
        </div>
        {aim&&(canWalk?<button type="button" aria-label={follow?'停止带路':'沿路线行走'} aria-pressed={follow}
          className="eev-btn fg-follow" title="沿路线行走（C），手动移动可中断"
          onClick={()=>input.follow=true}>
          <Compass angle={aim.bearing+CAM_YAW} danger={danger}/>
          <small>{!touch&&'C · '}{walkLabel}</small>
        </button>:trail?.arrived?<span className="fg-pin"><Mark name="compass" size={32}/></span>:
          <Compass angle={aim.bearing+CAM_YAW} danger={danger}/>)}
      </div>
      {c&&(intro||c.paper!=='missing'||grid||c.relay)&&<div className="fg-paper">
        {c.dispatch?<span>{carrier===me?'带原件到电报机旁，再按发报':carrier?.name+(carrier?.action==='send'?'正在发报':carrier&&mobile(carrier)?'正赶往电报所':'脱险后才能发报')}</span>:c.paper==='missing'?
          <span>{intro?crew[c.actor].job+' · '+me.name:c.relay?'出口有电，等电报所放行':''}</span>:
          <span>{paperLabel(c,s.units)}{c.sent?' · 学校已收报':''}</span>}
        {grid?<strong>{grid}</strong>:carrier&&powered&&!c.sent&&!c.dispatch&&<strong>护送交接单离站</strong>}
      </div>}
      {run&&<div className="fg-paper">校验失误　{run.misses}</div>}
      {!c&&!run&&<div className="fg-systems">
        {powered?s.exits.map(e=><span key={e.id}>{e.label} {e.open?'已开启':Math.round(e.progress*100)+'%'}</span>):
          s.tasks.map((t,i)=><span key={t.id} title={t.label} aria-label={t.label+' '+Math.round(t.progress*100)+'%'}>
            <i style={{width:t.progress*100+'%'}}/>{t.lockedFor>0?'×':t.done?'✓':['电报','交接','信号','泵房','名册','广播'][i]}
          </span>)}
      </div>}
      {(action||me.state==='carried')&&<div className="fg-work" role="progressbar" aria-label={action||'挣脱'} aria-valuenow={pct}>
        <b>{step}</b><span>{pct}%</span><i style={{width:pct+'%'}}/>
      </div>}
      {canSend&&!status&&!action&&<button className="eev-btn fg-prompt" onClick={()=>input.send=true}><kbd>{touch?'发报':'T'}</kbd>发往学校 · {me.charIndex===1?4:6} 秒</button>}
      {prompt&&(touch||locked||!civ)&&<button className="eev-btn fg-prompt" disabled={!!locked} onClick={()=>input.interactQueued=true}>
        {!locked&&<kbd>{press}</kbd>}{prompt}</button>}
    </div>
    {intro&&<div className="fg-help">
      <b>{touch?'轻推慢走 · 点罗盘带路':'WASD 移动　Shift 奔跑　E 交互'}</b>
      <div>{task&&reasons[task.id]}</div>
      <div>{touch?'靠近后点亮起的操作键。':'按 C 带路，手动移动可随时接管。'}</div>
    </div>}
    {!!s.pendingPage&&<button className="eev-btn fg-pending" onClick={onRead}><Mark name="ledger" size={18}/>
      {s.pendingPage===2?'单据到齐 · 核对车次':'收到回电 · 查看去向'}{!touch&&<kbd>N</kbd>}</button>}
    {s.checkSoon&&hints&&<div className="fg-help"><b>准备校验　·　等指针进入黄区</b></div>}
    {working&&hints&&c&&!s.checkSoon&&!check&&!c.skillCd&&!c.checks&&!grid&&
      <div className="fg-help"><b>{!touch&&'X · '}{crew[c.actor].skill}</b>　{crew[c.actor].detail}</div>}
    {check&&(hints||run)&&<div className="fg-help"><b>{touch?'指针进入黄区时点仪表':'指针进入黄区时按 E'}</b></div>}
    {feedback?<div className="fg-alert" role="status">{feedback}</div>:
      line&&!s.skillCheck&&<div className="fg-line" role="status">{line}</div>}
  </aside>;
}
