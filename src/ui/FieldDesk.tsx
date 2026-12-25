import type { ReactNode } from 'react';
import { type FieldRun, routes } from '../core/FieldRun';
import { Overlay } from './Overlay';
import { C, FONT, alpha, enamelPlaque, paperCard, smallLabel, stamp } from './theme';

const stopNames = ['电报机','乙仓','信号箱','地下室','东楼 2F','广播塔'];

type Actions = { onStart:(line:0|1)=>void; onClose:()=>void };

function Slip({children,onClose,title}:{children:ReactNode;onClose:()=>void;title:string}) {
  return <Overlay title={title} close={onClose}>
    <section className="eev-scroll eev-anim-slide" style={paperCard({width:'min(490px,100%)',maxHeight:'100%',overflowY:'auto',padding:'18px 20px'})}>
      <header style={{display:'flex',alignItems:'center',gap:12,borderBottom:'2px solid '+C.ink,paddingBottom:8}}>
        <h2 style={{margin:0,fontFamily:FONT.title,fontSize:24,letterSpacing:'.13em'}}>{title}</h2>
        <span style={{marginLeft:'auto',...smallLabel(C.inkSoft)}}>GV-07</span>
        <button className="eev-btn" onClick={onClose} style={{padding:'0 10px',border:'1px solid '+C.ink}}>返回</button>
      </header>
      {children}
    </section>
  </Overlay>;
}

export function FieldDesk({onStart,onClose}:Actions) {
  return <Slip title="站区实习" onClose={onClose}>
    <p style={{fontSize:14,lineHeight:1.8}}>一个人跑完夜班路线，无人追赶。按 C 或点罗盘沿路线走，随时可以自己改向。靠近设施按 E 或点亮起的操作键。指针进入黄区时再按一次。集齐三枚印章，到出口拉闸。</p>
    <div style={{display:'grid',gap:12}}>
      {routes.map((route,i)=><button key={route.name} className="eev-btn" onClick={()=>onStart(i===0?0:1)}
        style={enamelPlaque({textAlign:'left',padding:'13px 16px',borderColor:i?C.warn:C.cyan})}>
        <div style={{display:'flex',gap:8,alignItems:'center',fontFamily:FONT.title,fontWeight:900,fontSize:18}}>
          {route.name}<span style={{marginLeft:'auto',...smallLabel(i?C.warn:C.cyan)}}>出发　→</span>
        </div>
        <div style={{display:'flex',marginTop:12,gap:7,alignItems:'center'}}>
          {[...route.tasks, -1].map((stop,j)=><div key={stop} style={{flex:1,position:'relative',paddingTop:10,fontSize:12,
            textAlign:'center',borderTop:'1px solid '+C.paperDark}}>
            <span style={{position:'absolute',top:-5,left:'48%',width:9,height:9,background:j===3?C.warn:C.cream,borderRadius:j===3?0:6}}/>
            {stop===-1?(route.gate?'公路闸':'货运门'):stopNames[stop]}
          </div>)}
        </div>
      </button>)}
    </div>
    <p style={{marginBottom:0,color:C.inkSoft,fontSize:13,lineHeight:1.75}}>用 WASD、方向键或摇杆移动。实习不设时限，校验可以重试。拉闸练习缩短为 3 秒，正式行动需要 12 秒。</p>
  </Slip>;
}

export function FieldReceipt({run,onStart,onClose}:Actions & {run:FieldRun}) {
  return <Slip title="夜班回执" onClose={onClose}>
    <div style={{margin:'16px 0',display:'flex',alignItems:'center',justifyContent:'space-between'}}>
      <strong>{run.route.name}</strong><span style={stamp(C.rustDark,-5)}>交班完成</span>
    </div>
    <div style={{display:'flex',flexWrap:'wrap',gap:8}}>
      {run.route.tasks.map(i=><span key={i} style={{fontSize:13,padding:6,border:'1px solid '+C.oliveDark,color:C.oliveDark}}>✓ {stopNames[i]}</span>)}
    </div>
    <p style={{background:alpha(C.rule,.38),padding:12,fontFamily:FONT.mono}}>用时 {run.state.time.toFixed(1)} 秒　校验失误 {run.misses} 次</p>
    <div style={{display:'flex',gap:10}}>
      <button className="eev-btn" style={enamelPlaque({flex:1})} onClick={()=>onStart(run.line)}>重跑本线</button>
      <button className="eev-btn" style={enamelPlaque({flex:1})} onClick={()=>onStart(run.line?0:1)}>换一条线</button>
    </div>
  </Slip>;
}
