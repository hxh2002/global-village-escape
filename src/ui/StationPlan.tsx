import {stationPath} from '../world/Worktops';
import { useState } from 'react';
import { BLOCKS, TASKS, EXITS, ROADS, RAIL_Z, WORLD } from '../world/MapData';
import { stairs,rooms } from '../world/Levels';
import type { MatchState } from '../core/GameLogic';
import { stationHint } from '../core/CaseNotes';
import { guideTarget } from '../core/Guide';
import { objectives, jobs, relays } from '../core/Inquiry';
import { mobile, departed, needsHelp } from '../core/Pursuit';
import { Overlay } from './Overlay';
import { C, FONT, alpha, smallLabel, enamelPlaque, paperCard } from './theme';

const sites = [...TASKS, ...EXITS];
const extent = WORLD.max - WORLD.min;
const serial = (i: number) => i < TASKS.length ? String(i + 1) : String.fromCharCode(65 + i - TASKS.length);

export function RouteMap({state,close}:{state:MatchState;close:(id?:string)=>void}){
  return <Overlay title="站区地图" close={()=>close()}>
    <section className="eev-scroll" style={paperCard({width:'min(910px,100%)',maxHeight:'100%',overflowY:'auto',padding:'clamp(10px,2vw,24px)'})}>
      <header style={{display:'flex',justifyContent:'space-between',alignItems:'center',marginBottom:12}}>
        <b style={{fontFamily:FONT.title,fontSize:20}}>夜班车　/　分头行动</b>
        <button className="eev-btn" onClick={()=>close()}>收起地图 ×</button>
      </header>
      <StationPlan state={state} choose={close}/>
    </section>
  </Overlay>
}

export function StationPlan({state:s,choose}:{state?:MatchState;choose?:(id:string)=>void}={}) {
  const me=s?.units.find(u=>u.isLocal);
  const focus=s?.inquiry&&me?guideTarget(me,s)?.site:undefined;
  const [selected, select] = useState(()=>{
    const index=focus?sites.findIndex(t=>t.x===focus.x&&t.z===focus.z):-1;
    return index>=0?index:4;
  });
  const target=sites[selected];
  const route=me&&!departed(me)?[[me.x,me.z],...stationPath(me.x,me.z,target.x,target.z)]:[];
  const available=s?objectives(s.tasks):[];
  const active=(id:string)=>available.some(t=>t.id===id);
  const gate=s?.exits.find(e=>e.id===target.id);
  const distance=route.slice(1).reduce((sum,[x,z],i)=>sum+Math.hypot(x-route[i][0],z-route[i][1]),0);
  const assign=choose&&me&&mobile(me)&&s?.order?.helper!==me.id&&!s?.inquiry?.dispatch&&
    (active(target.id)||gate?.powered);
  return (
    <div className="nc-plan" onKeyDown={e=>{
      if(e.repeat||e.metaKey||e.ctrlKey||e.altKey)return;
      if(e.code==='KeyE'&&assign){e.preventDefault();choose?.(target.id)}
      const step=e.code==='ArrowDown'||e.code==='ArrowRight'?1:e.code==='ArrowUp'||e.code==='ArrowLeft'?-1:0;
      if(step){
        e.preventDefault();
        const i=(selected+step+sites.length)%sites.length;
        select(i);e.currentTarget.querySelectorAll<HTMLButtonElement>('.nc-site')[i].focus();
      }
    }} style={{display:'grid',gridTemplateColumns:'repeat(auto-fit,minmax(min(100%,285px),1fr))',alignItems:'center',gap:12}}>
      <div>
        <div style={{ ...smallLabel(C.inkSoft), display:'flex',justifyContent:'space-between',paddingBottom:8}}>
          <span>第七示范村 · 转运站</span><span>{me&&!departed(me)?Math.ceil(distance)+' m　':''}↑ 北</span>
        </div>
        <svg role="img" aria-label={`转运站平面图，已标出${target.label}`}
          viewBox={`${WORLD.min-3} ${WORLD.north-3} ${extent+6} ${WORLD.south-WORLD.north+6}`}
          style={{display:'block',width:'100%',maxWidth:480,margin:'auto',border:`1px solid ${C.inkDim}`,background:C.paperLight}}>
          <rect x={WORLD.min} y={WORLD.north} width={extent} height={WORLD.south-WORLD.north} fill={alpha(C.olive,.16)} stroke={C.inkDim} strokeWidth={.22}/>
          {ROADS.map(({x0,z0,x1,z1},i)=><rect key={i} x={x0} y={z0} width={x1-x0} height={z1-z0} fill={C.paperLight}/>)}
          <path d={`M-40 ${RAIL_Z}h80`} stroke={C.inkDim} strokeWidth={1.1} strokeDasharray="0.4 1"/>
           {rooms.map(r=><g key={r.name}>
            <rect x={r.x0} y={r.z0} width={r.x1-r.x0} height={r.z1-r.z0} fill={r.level<0?'#8dc0bb':r.level>0?'#edbd77':'#d5cbae'}/>
            {!!r.balcony&&<rect x={r.x0} y={r.z1-r.balcony} width={r.x1-r.x0} height={r.balcony} fill="#f9daa2"/>}
          </g>)}
          {stairs.map((r,i)=><path key={i} d={`M${r.x0+1.5} ${r.z0}v6`} stroke={C.rustDark} strokeWidth={2.7} strokeDasharray=".55 .3"/>)}
          {BLOCKS.map(({x0,z0,x1,z1,blocksSight},i)=>
            <rect key={i} x={x0} y={z0} width={x1-x0} height={z1-z0} fill={blocksSight?'#667973':C.paperDark} stroke={C.coal} strokeWidth={.18}/>)}
          {route.length>1&&<polyline points={route.map(p=>p.join(',')).join(' ')} fill="none" stroke={C.rustDark} strokeWidth=".65" strokeDasharray="1.2 .4"/>}
          {sites.map(({x,z,id},i)=><g key={id} transform={`translate(${x} ${z})`} onClick={()=>select(i)} style={{cursor:'pointer'}}>
            {selected===i&&<circle r={3.6} fill="none" stroke={C.rustDark} strokeWidth={.46}/>}
            <rect x={-2.45} y={-2.45} width={4.9} height={4.9} rx={i<TASKS.length?2.45:.35}
              fill={selected===i?C.rustDark:i<TASKS.length?C.coalDark:C.oliveDark} stroke={C.cream} strokeWidth={.25}/>
            <text x="0" y="1.1" fill={C.cream} fontFamily={FONT.mono} fontSize={3.6} fontWeight="bold" textAnchor="middle">{serial(i)}</text>
          </g>)}
          {s?.units.filter(u=>u.role==='civilian'&&!departed(u)&&(u.isLocal||u.visible&&!u.hidden)).map(u=>
            <g pointerEvents="none" key={u.id} transform={`translate(${u.x} ${u.z})`}>
              {u.isLocal&&<path transform={'rotate('+(-u.rot*180/Math.PI)+')'} d="M-1 1 L0 3.6 L1 1Z" fill="#bd341e" stroke="#fff" strokeWidth=".2"/>}
              <circle r={u.isLocal?1.46:1.14} fill={u.isLocal?'#bd341e':'#068e9a'} stroke="white" strokeWidth=".38"/>
              {s?.inquiry?.holder===u.id&&<circle r="2" stroke="#e19920" fill="none" strokeWidth=".6"/>}
              {needsHelp(u)&&<path d="M-1.7 -3.6h3.4M0 -5.3v3.4" stroke="#bc291b" strokeWidth=".9"/>}
            </g>)}
        </svg>
        <p style={{fontSize:13,lineHeight:1.65}}>{me?'红点是你，青点是同伴。金圈标出持单人，红十字表示需要救援。':''}条纹是楼梯。东楼南梯通往阳台，北梯直达档案室。西泵房在地下，两头都能进出。</p>
        {assign&&<button className="eev-btn" style={enamelPlaque({width:'100%'})} onClick={()=>choose(target.id)}>我去{target.label}　→</button>}
      </div>
      <div>
        <div style={{fontSize:13,marginBottom:6,color:C.inkSoft}}>{s?'已暂停 · 选地点看路线，按 E 确认分工':'选取地名，在图上查找位置。'}</div>
        {sites.map(({id,label},i)=>{
          const t=s?.tasks[i]??s?.exits[i-6];
          const worker=s?.units.find(u=>u.assignment==='task:'+id);
          const status=!t?i<6?'设施':'出口':'open' in t?t.open?'已开':t.powered?'可拉闸':s?.inquiry?.relay?'等放行':'未通电':
            t.done?'已完成':!active(id)?id in relays?'无需再接':'等两份单据':t.lockedFor>0?'封锁 '+Math.ceil(t.lockedFor)+' 秒':(worker?.name??(focus&&t.x===focus.x&&t.z===focus.z?'你':'待认领'))+(t.progress?' '+Math.floor(t.progress*100)+'%':'');
          return <button key={id} className="eev-btn nc-site" data-initial-focus={choose&&i===selected?true:undefined} aria-pressed={i===selected} onClick={()=>select(i)}
            style={{display:'flex',alignItems:'center',gap:8,width:'100%',padding:'0 8px',background:i===selected?C.rustDark:'transparent',
              color:i===selected?C.cream:C.ink,borderBottom:`1px dashed ${C.rule}`,fontSize:14}}>
            <b style={{fontFamily:FONT.mono,fontSize:16}}>{serial(i)}</b>{label}
            <span style={{marginLeft:'auto',fontSize:12}}>{status}</span>
          </button>
        })}
        <div style={{fontSize:14,lineHeight:1.6,padding:'10px 12px',background:'#fff6db91',marginTop:8}} aria-live="polite">
          <b>{jobs[target.id]??(gate?.open?'从这里撤离':'拉闸离开')}</b><br/>{s?.inquiry?stationHint(s,target.id):target.label}
        </div>
      </div>
    </div>
  );
}
