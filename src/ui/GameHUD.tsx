import { stoneLabel } from '../core/Stones';
/**
 * GameHUD.tsx — 对局内 HUD（DOM 覆盖层）
 * 父组件每秒刷新约 20 次，校验和输入即时刷新：所有子块都只接收原始值并用 memo 隔离；
 * 摇杆直接操作 DOM 与 input，不经过 React state。
 *
 * 根节点 pointer-events: none，只有按钮 / 摇杆区 / 校验仪表可点。
 */
import { memo, useEffect, useRef, useState, type CSSProperties, type PointerEvent as RPointerEvent, type MouseEvent as RMouseEvent, type KeyboardEvent as RKeyboardEvent } from 'react';
import type { MatchState, Unit, Role, CivState } from '../core/GameLogic';
import type { FieldRun } from '../core/FieldRun';
import { Mark, Portrait, type MarkName } from './Marks';
import { FieldGuide, contextKey } from './FieldGuide';
import { needsHelp, mobile, departed } from '../core/Pursuit';
import { crew, sendPossible, exchangePartner, withinReach } from '../core/Inquiry';
import { input } from '../core/InputState';
import { SkillDial } from './SkillDial';
import { C, FONT, alpha, fmtClock, injectGlobalUIStyles, useSettings } from './theme';
import { useOrientation, type SafeInsets } from './useOrientation';

// ── 常量 ─────────────────────────────────────────────────────────────
const STATE_LABEL: Record<CivState, string> = {
  healthy: '健康', injured: '受伤', down: '倒地', carried: '被带走',
  restrained: '拘束中', removed: '已转运', escaped: '已撤离',
};
const STATE_COLOR: Record<CivState, string> = {
  healthy: C.cream, injured: C.warn, down: '#D98A6E', carried: '#D98A6E',
  restrained: C.cyan, removed: '#8C8A84', escaped: '#AFC08F',
};
const clamp01 = (v: number) => Math.min(1,Math.max(0,v));
const DEADZONE = 0.09;
const JOY_R = 56;

const q = (v: number, step: number) => Math.round(v / step) * step;
/** 点按：指针按下即触发；键盘激活（click detail=0）也触发，避免鼠标双触发 */
function tapHandlers(fire: () => void) {
  return {
    onPointerDown: (e: RPointerEvent<HTMLElement>) => {
      if (e.pointerType === 'mouse' && e.button !== 0) return;
      e.preventDefault();
      fire();
    },
    onClick: (e: RMouseEvent<HTMLElement>) => { if (e.detail === 0) fire(); },
    onContextMenu: (e: RMouseEvent<HTMLElement>) => e.preventDefault(),
  };
}

// ── 小图标 ──────────────────────────────────────────────────────────
const StateIcon = memo(function StateIcon({ s, size = 16, color }: { s: CivState | 'unknown'; size?: number; color: string }) {
  const sw = 1.8;
  let body: JSX.Element;
  switch (s) {
    case 'healthy': body = <><circle cx="10" cy="10" r="7" fill="none" stroke={color} strokeWidth={sw} /><circle cx="10" cy="10" r="2.6" fill={color} /></>; break;
    case 'injured': body = <><circle cx="10" cy="10" r="7" fill="none" stroke={color} strokeWidth={sw} /><path d="M10 3 A7 7 0 0 1 10 17 Z" fill={color} /></>; break;
    case 'down': body = <><path d="M3 14 H17" stroke={color} strokeWidth={2.4} strokeLinecap="round" /><circle cx="5" cy="10" r="2.4" fill={color} /><path d="M9 10 H16" stroke={color} strokeWidth={sw} strokeLinecap="round" /></>; break;
    case 'carried': body = <path d="M4 5 L10 10 L4 15 M10 5 L16 10 L10 15" fill="none" stroke={color} strokeWidth={sw} strokeLinecap="round" strokeLinejoin="round" />; break;
    case 'restrained': body = <><rect x="4" y="4" width="12" height="12" fill="none" stroke={color} strokeWidth={sw} /><path d="M8 4 V16 M12 4 V16" stroke={color} strokeWidth={1.4} /></>; break;
    case 'removed': body = <><rect x="3.5" y="3.5" width="13" height="13" fill="none" stroke={color} strokeWidth={1.4} /><path d="M6.5 6.5 L13.5 13.5 M13.5 6.5 L6.5 13.5" stroke={color} strokeWidth={sw} strokeLinecap="round" /></>; break;
    case 'escaped': body = <><path d="M9 3.5 H4 V16.5 H9" fill="none" stroke={color} strokeWidth={1.4} /><path d="M8 10 H17 M13.5 6.5 L17 10 L13.5 13.5" fill="none" stroke={color} strokeWidth={sw} strokeLinecap="round" strokeLinejoin="round" /></>; break;
    default: body = <path d="M5 10 H15" stroke={color} strokeWidth={sw} strokeLinecap="round" />;
  }
  return <svg width={size} height={size} viewBox="0 0 20 20" aria-hidden="true" style={{ flex: 'none', display: 'block' }}>{body}</svg>;
});

// 只展示当前身份可知的队友信息。
const assignments:Record<string,string>={
  task_4:'查名册',task_1:'查货单',task_0:'查回电',task_2:'接信号',task_3:'接电源',task_5:'放铃',
  meet:'来交接',heal:'包扎',rescue:'救人',patrol:'接应',flee:'躲避',lever:'拉闸',escape:'撤离',send:'发报',hide:'藏身'
};
function Crew({state:s,me}:{state:MatchState;me:Unit}) {
  return <div className="fg-crew" aria-label="同行者">
    {s.units.filter(u=>u.role==='civilian').map(u=>{
      const guard=me.role==='custodian';
      const unknown=guard&&!u.visible&&!u.revealed&&!['restrained','removed','escaped','carried'].includes(u.state);
      const state=unknown?'unknown':u.state;
      const color=state==='unknown'?'#a3abba':STATE_COLOR[state];
      const [kind,id]=u.assignment?.split(':')??[];
      const task=kind==='task'?s.tasks.find(t=>t.id===id):undefined;
      const intent=task?assignments[id]+(u.action==='work'?' '+Math.floor(100*task.progress)+'%':''):assignments[kind];
      const label=!guard&&u.action==='send'?'发报 '+Math.floor(100*u.actionProgress)+'%':!guard&&u.action==='lever'?'拉闸 '+Math.floor(100*u.actionProgress)+'%':state==='unknown'?'未知':state==='restrained'?'拘束 '+Math.ceil(u.restraintLeft)+'s':
        guard&&u.revealed>0?'点名':!guard&&u.hidden?'藏匿':!guard&&state==='healthy'&&intent?intent:STATE_LABEL[state];
      return <div key={u.id} className={u.isLocal?'fg-you':''} data-state={state} style={{color}}>
        <Portrait index={u.charIndex}/>
        <span>{s.inquiry?.holder===u.id&&<svg viewBox="0 0 14 17" width="12" height="14" style={{verticalAlign:'middle',marginRight:2}} aria-label="原件" role="img">
          <path fill="#ffdf9a" d="M1 1H9L13 5V16H1Z"/><path fill="#95381c" d="M3 7H11V9H3ZM8 1H9V16H8Z"/>
        </svg>}{u.name}{u.isLocal&&<em>你</em>}</span>
        <small aria-label={label}><StateIcon s={state} size={12} color={color}/>{label}</small>
        {u.isLocal&&<i aria-label="体力" style={{width:Math.round(100*u.stamina)+'%'}}/>}
      </div>
    })}
  </div>
}

// ── 静电预警 ─────────────────────────────────────────────────────────
const ThreatVignette = memo(function ThreatVignette({ t, flashes }: { t: number; flashes: boolean }) {
  if (t < 0.03) return null;
  const dur = (2.4 - 1.1 * t).toFixed(2);
  return (
    <div aria-hidden="true" className={flashes ? 'eev-motion' : undefined} style={{
      position: 'absolute', inset: 0, pointerEvents: 'none',
      boxShadow: `inset 0 0 ${12 + 34 * t}px ${1 + 5 * t}px ${alpha(C.cyan, 0.12 + 0.25 * t)}`,
      border: `${Math.round(1 + 3 * t)}px solid ${alpha(C.cyan, 0.15 + 0.4 * t)}`,
      animation: flashes ? `eev-pulse ${dur}s ease-in-out infinite` : undefined,
      opacity: flashes ? undefined : 0.85,
    }} />
  );
});

function SkillGauge({ t, z0, z1, size }: { t: number; z0: number; z1: number; size: number }) {
  const fire = () => { input.interactQueued = true; };
  return (
    <button type="button" className="eev-btn eev-touch eev-anim-fade" aria-label="节奏校验：指针进入黄色区域时按下"
      {...tapHandlers(fire)}
      style={{ pointerEvents: 'auto', zIndex: 1, display: 'flex', flexDirection: 'column', alignItems: 'center', padding: 4, borderRadius: 12 }}>
      <SkillDial t={t} z0={z0} z1={z1} size={size} />
    </button>
  );
}

// ── 本地状态覆盖 ──────────────────────────────────────────────────────
function LocalOverlay({me}:{me:Unit}){
  if(!me.hidden&&me.state!=='down'&&me.state!=='carried'&&me.state!=='restrained')return null;
  return <div aria-hidden style={{position:'absolute',inset:0,background:'radial-gradient(ellipse,transparent 30%,#020919c7)'}}/>
}

// ── 触屏控件 ─────────────────────────────────────────────────────────
const Joystick = memo(function Joystick({ portrait, safe }: { portrait: boolean; safe: SafeInsets }) {
  const baseRef = useRef<HTMLDivElement>(null);
  const knobRef = useRef<HTMLDivElement>(null);
  const active = useRef<{ id: number; ox: number; oy: number } | null>(null);
  const homeLeft = safe.left + (window.innerWidth < 360 ? 12 : 28), homeBottom = safe.bottom + (portrait ? 40 : window.innerHeight<390?12:28);

  const placeBase = (x: number | null, y: number | null) => {
    const b = baseRef.current; if (!b) return;
    if (x === null || y === null) {
      b.style.left = `${homeLeft}px`; b.style.top = ''; b.style.bottom = `${homeBottom}px`; b.style.opacity = '0.45';
    } else {
      b.style.left = `${x - JOY_R}px`; b.style.top = `${y - JOY_R}px`; b.style.bottom = ''; b.style.opacity = '1';
    }
  };
  const setKnob = (dx: number, dy: number) => { if (knobRef.current) knobRef.current.style.transform = `translate(${dx}px, ${dy}px)`; };
  const release = () => {
    active.current = null; input.mx = 0; input.mz = 0; setKnob(0, 0); placeBase(null, null);
  };

  useEffect(()=>{
    window.addEventListener('blur',release);
    window.addEventListener('resize',release);
    return ()=>{window.removeEventListener('blur',release);window.removeEventListener('resize',release);input.mx=input.mz=0};
  },[homeLeft,homeBottom]);

  const onDown = (e: RPointerEvent<HTMLDivElement>) => {
    if (active.current) return;
    if (e.pointerType === 'mouse' && e.button !== 0) return;
    e.preventDefault();
    try { e.currentTarget.setPointerCapture(e.pointerId); } catch { /* 部分浏览器在合成事件中不支持 */ }
    active.current = { id: e.pointerId, ox: e.clientX, oy: e.clientY };
    placeBase(e.clientX, e.clientY); setKnob(0, 0);
  };
  const onMove = (e: RPointerEvent<HTMLDivElement>) => {
    const a = active.current; if (!a || a.id !== e.pointerId) return;
    let dx = e.clientX - a.ox, dy = e.clientY - a.oy;
    const len = Math.hypot(dx, dy);
    if (len > JOY_R) {
      dx=dx/len*JOY_R;dy=dy/len*JOY_R;
      // Follow long thumb drags so that reversing never has to retrace them.
      a.ox=e.clientX-dx; a.oy=e.clientY-dy;
      placeBase(a.ox,a.oy);
    }
    setKnob(dx, dy);
    const mag = Math.min(1, len / JOY_R);
    if (mag < DEADZONE || len === 0) { input.mx = 0; input.mz = 0; return; }
    const m = .1+.9*(mag-DEADZONE)/(1-DEADZONE);
    // dx/dy 已截断到半径内，方向单位化后乘以去死区幅度 m（≤ 1）
    const dl = Math.hypot(dx, dy);
    input.mx = (dx / dl) * m;
    input.mz = (dy / dl) * m;
  };
  const onUp = (e: RPointerEvent<HTMLDivElement>) => { if (active.current?.id === e.pointerId) release(); };

  return (
    <>
      <div className="eev-touch" aria-hidden="true"
        onPointerDown={onDown} onPointerMove={onMove} onPointerUp={onUp} onPointerCancel={onUp} onLostPointerCapture={onUp}
        onContextMenu={e => e.preventDefault()}
        style={{ position: 'absolute', left: 0, bottom: 0, width: '50%', top: portrait ? '30%' : '22%', pointerEvents: 'auto' }} />
      <div ref={baseRef} className="fg-stick" aria-hidden="true" style={{
        position: 'absolute', left: homeLeft, bottom: homeBottom, width: JOY_R * 2, height: JOY_R * 2, borderRadius: '50%', opacity: 0.45,
        border: `2px solid ${alpha(C.cream, 0.55)}`, background: `radial-gradient(circle, ${alpha(C.coal, 0.35)} 0%, ${alpha(C.shadow, 0.55)} 100%)`,
        boxShadow: `inset 0 0 0 6px ${alpha(C.cream, 0.06)}`, pointerEvents: 'none',
        display: 'flex', alignItems: 'center', justifyContent: 'center',
      }}>
        <div ref={knobRef} style={{
          width: 50, height: 50, borderRadius: '50%',
          background: `radial-gradient(circle at 38% 32%, #F4ECD8 0%, ${C.paper} 55%, ${C.paperDark} 100%)`,
          border: `2px solid ${C.ink}`, boxShadow: '0 3px 8px rgba(0,0,0,0.5)',
        }} />
      </div>
    </>
  );
});

function CircleButton({ size, label, sub, face, ink, border, children, ...rest }: {
  size: number; label: string; sub?: string; face: string; ink: string; border: string; children?: React.ReactNode;
} & React.ButtonHTMLAttributes<HTMLButtonElement>) {
  return (
    <button type="button" className="eev-btn eev-touch fg-orb" {...rest} style={{
      width: size, height: size, borderRadius: '50%', position: 'relative', overflow: 'hidden', pointerEvents: 'auto',
      background: face, color: ink, border: `2px solid ${border}`,
      boxShadow: `inset 0 0 0 3px ${alpha('#000000', 0.18)}, inset 0 2px 0 rgba(255,255,255,0.25), 0 4px 12px rgba(0,0,0,0.5)`,
      display: 'flex', flexDirection: 'column', alignItems: 'center', justifyContent: 'center',
      fontFamily: FONT.body, ...rest.style,
    }}>
      <span aria-hidden style={{position:'absolute',inset:5,borderRadius:'50%',border:'1px dashed currentColor',opacity:.56}}/>
      {children}
      <span style={{ position: 'relative', fontSize: size > 80 ? 18 : 15, fontWeight: 800, letterSpacing: '0.12em', textIndent: '0.12em', lineHeight: 1 }}>{label}</span>
      {sub && <span style={{ position: 'relative', fontSize: 10, marginTop: 3, fontFamily: FONT.mono, opacity: 0.75 }}>{sub}</span>}
    </button>
  );
}

const SkillButton = memo(function SkillButton({ label, keyHint, cd, max, size, which }: {
  label: string; keyHint: string; cd: number; max: number; size: number; which: 1 | 2;
}) {
  const f = max > 0 ? clamp01(cd / max) : 0;
  const ready = cd <= 0;
  const fire = () => { if (which === 1) input.skill1Queued = true; else input.skill2Queued = true; };
  return (
    <CircleButton size={size} label={label} sub={ready ? `${keyHint} · 就绪` : `${Math.ceil(cd)}s`}
      aria-label={`${label}（${keyHint}）${ready ? '就绪' : `冷却 ${Math.ceil(cd)} 秒`}`}
      face={`radial-gradient(circle at 40% 30%, #3E4B55 0%, ${C.coal} 60%, ${C.coalDark} 100%)`}
      ink={C.cream} border={ready ? C.cyan : alpha(C.cream, 0.5)}
      {...tapHandlers(fire)}>
      {!ready && <span aria-hidden="true" style={{ position: 'absolute', inset: 0, borderRadius: '50%', background: `conic-gradient(${alpha(C.shadow, 0.78)} 0 ${(f * 360).toFixed(1)}deg, transparent ${(f * 360).toFixed(1)}deg 360deg)` }} />}
      {ready && <span aria-hidden="true" style={{ position: 'absolute', inset: 4, borderRadius: '50%', border: `1px solid ${alpha(C.cyan, 0.6)}` }} />}
    </CircleButton>
  );
});

function SprintButton({ size, stamina }: { size: number; stamina: number }) {
  const pointer=useRef<number>();
  const set = (v: boolean) => { input.sprint = v; };
  const release=(e:RPointerEvent<HTMLButtonElement>)=>{
    if(pointer.current!==e.pointerId)return;
    pointer.current=undefined;set(false);
  };
  useEffect(() => () => { input.sprint = false; }, []);
  const pct = Math.round(stamina * 100);
  return (
    <CircleButton size={size} label="奔跑" sub="按住" aria-label="奔跑（按住）"
      face={`linear-gradient(to top, #135c66ea 0 ${pct}%, #071727e0 ${pct}% 100%)`}
      ink={C.cream} border="#70dfde"
      onPointerDown={e=>{
        if(pointer.current!==undefined||e.button!==0)return;
        e.preventDefault();pointer.current=e.pointerId;
        try{e.currentTarget.setPointerCapture(e.pointerId)}catch{ /* synthetic event */ }
        set(true);
      }}
      onPointerUp={release} onPointerCancel={release} onLostPointerCapture={release}
      onKeyDown={(e: RKeyboardEvent<HTMLButtonElement>) => { if (e.key === 'Enter' || e.key === ' ') { e.preventDefault(); set(true); } }}
      onKeyUp={(e: RKeyboardEvent<HTMLButtonElement>) => { if (e.key === 'Enter' || e.key === ' ') set(false); }}
      onBlur={()=>{pointer.current=undefined;set(false)}}
      onContextMenu={e => e.preventDefault()} />
  );
}

function TouchControls({ role, portrait, safe, stamina, cd, keyFace, busy }: {
  keyFace:string; busy:boolean;
  role: Role; portrait: boolean; safe: SafeInsets; stamina: number;
  cd: MatchState['cd'];
}) {
  const R = safe.right + 18, B = safe.bottom + (portrait ? 34 : 20);
  const narrow = portrait ? window.innerWidth < 360 : window.innerWidth < 600;
  const big = narrow ? 78 : portrait ? 92 : 86, small = narrow ? 60 : portrait ? 68 : 64, gap = narrow ? 8 : 14;
  const abs = (right: number, bottom: number): CSSProperties => ({ position: 'absolute', right, bottom });
  const fireInteract = () => { input.interactQueued = true; };
  return (
    <>
      <Joystick portrait={portrait} safe={safe} />
      <div style={abs(R, B)}>
        {role === 'civilian'
          ? <CircleButton size={big} label={keyFace} aria-label={'交互（E） · '+keyFace}
            data-ready={keyFace!=='交互'&&!busy} disabled={busy}
            face={"radial-gradient(circle at 40% 30%, #ffecc2 0%, #ffc67a 55%, #d37e38 100%)"} ink={C.ink} border="#ffc474"
            {...tapHandlers(fireInteract)} />
          : <CircleButton size={big} label="出手" aria-label="出手（E）"
            face={`radial-gradient(circle at 40% 30%, #C27760 0%, ${C.rust} 55%, ${C.rustDark} 100%)`} ink={C.cream} border={alpha(C.cream, 0.85)}
            {...tapHandlers(fireInteract)} />}
      </div>
      {role === 'civilian' && (
        <div style={abs(R + big + gap, B - 4)}><SprintButton size={small} stamina={q(stamina, 0.05)} /></div>
      )}
      {role === 'custodian' && (<>
        <div style={abs(R + big + gap, B - 4)}><SkillButton label="点名" keyHint="Q" cd={q(cd.scan, 0.1)} max={cd.scanMax} size={small} which={1} /></div>
        <div style={abs(R + (big - small) / 2, B + big + gap)}><SkillButton label="封锁" keyHint="R" cd={q(cd.lock, 0.1)} max={cd.lockMax} size={small} which={2} /></div>
      </>)}
    </>
  );
}

function PauseButton({ onPause }: { onPause: () => void }) {
  return (
    <button type="button" className="eev-btn fg-pause" onClick={onPause} aria-label="暂停" title="暂停（Esc）">
      <svg width="44" height="44" viewBox="0 0 44 44" aria-hidden>
        <circle cx="22" cy="22" r="20" stroke="#ffce83" fill="#0a152ad9"/>
        <circle cx="22" cy="22" r="17" stroke="#ad8147" fill="none" strokeDasharray="1 4.34"/>
        <path fill="#ffe3a7" d="M16 15h4v14h-4zM24 15h4v14h-4z"/>
      </svg>
    </button>
  );
}

function Command({hotkey,label,fire,disabled=false}:{
  hotkey:MarkName;label:string;fire:()=>void;disabled?:boolean;
}){
  return <button className="eev-btn fg-cmd" data-code={hotkey} {...tapHandlers(fire)} disabled={disabled}>
    <Mark name={hotkey} size={19}/><span>{label}</span><kbd>{hotkey}</kbd>
  </button>;
}

function TeamControls({me,state:s}:{me:Unit;state:MatchState}){
  if(departed(me))return <Command hotkey="F" label="快进至结算" fire={()=>input.skip=true}/>;
  const c=s.inquiry;
  const partner=c&&exchangePartner(c,me,s.units);
  const holder=c&&s.units.find(u=>u.id===c.holder);
  const helping=s.units.some(needsHelp);
  const help=s.order?(s.order.helper===me.id||!mobile(me)?'取消指令':'我去救'):mobile(me)?'派人救援':'呼救';
  const available=mobile(me)&&!['send','work','lever','rescue','heal','vault'].includes(me.action);
  return <>
    {(available||helping||c&&mobile(me))&&<div className="fg-commands">
      {c&&available&&s.tasks[0].done&&!c.sent&&holder&&(c.dispatch||mobile(holder))&&<Command hotkey="T"
        label={sendPossible(c,me,s.tasks[0])?'发报':c.dispatch?'取消发报':c.holder===me.id?'去发报':'请队友发报'} fire={()=>input.send=true}/>}
      {c&&available&&c.paper==='held'&&partner&&<Command hotkey="G" label={withinReach(partner,me)?(c.holder===me.id?'交给'+partner.name:'取回'):c.call?'取消召集':'召集'+partner.name} fire={()=>input.exchange=true}/>}
      {c&&mobile(me)&&<Command hotkey="X" label={crew[c.actor].skill+(c.effect>0?' '+Math.ceil(c.effect)+'s':c.checks?' ×'+c.checks:c.skillCd>0?' '+Math.ceil(c.skillCd)+'s':'')} fire={()=>input.ability=true} disabled={c.skillCd>0}/>}
      {available&&<Command hotkey="Q" label={stoneLabel(s.stones)} disabled={!!s.stones.flight} fire={()=>input.skill1Queued=true}/>}
      {s.canVault&&<Command hotkey="V" label="翻越" fire={()=>input.vault=true}/>}
      {helping&&<Command hotkey="R" label={help} fire={()=>input.skill2Queued=true}/>}
    </div>}
  </>;
}

// ── 主组件 ───────────────────────────────────────────────────────────
export function GameHUD(props: { onRead?:()=>void; run?: FieldRun | null; state: MatchState; onPause: () => void; onPlan?:()=>void; onNotes?:()=>void; forceTouch?: boolean }): JSX.Element {
  injectGlobalUIStyles();
  const { state, onPause, run } = props;
  const o = useOrientation();
  const settings = useSettings();
  const me = state.units.find(u => u.isLocal);
  const role: Role = me?.role ?? 'civilian';
  const [hasTouch] = useState(() => typeof window !== 'undefined' && ('ontouchstart' in window || navigator.maxTouchPoints > 0));
  const touch = !!props.forceTouch || hasTouch || o.w < 760;
  const portrait = o.portrait;
  const { safe } = o;

  if(!me)return <></>;
  const isCiv = role === 'civilian';
  const active = !departed(me);
  const threat = isCiv ? q(state.threat, 0.05) : 0;
  const R = safe.right + 10, B = safe.bottom + 12;
  const sc = state.skillCheck;
  const centerBottom = touch ? (portrait ? B + (sc ? 130 : 136) : B + 6) : B + 8;
  const gaugeSize = Math.min(Math.max(104,o.h*.31),touch?(portrait?160:140):150);
  const busy=['send','work','heal','rescue','lever'].includes(me.action);
  const keyFace=contextKey(state,me);
  const clock = run ? fmtClock(Math.floor(state.time)) : fmtClock(state.timeLeft);
  const strength = Math.ceil(threat*5);

  return (
    <div className="eev-root fg-hud" data-control={touch?'touch':'keyboard'} style={{fontFamily:FONT.body,color:C.cream}}>
      {isCiv&&<ThreatVignette t={threat} flashes={settings.flashes}/>}
      {isCiv&&<LocalOverlay me={me}/>}
      <div className="fg-people">
        <div className="fg-time" data-urgent={!run&&state.timeLeft<60}>
          <PauseButton onPause={onPause}/>
          <div>
            {state.inquiry&&<div className="fg-until">距封站</div>}
            <time role="timer" aria-label={(run?'用时 ':'剩余时间 ')+clock} style={{color:!run&&state.timeLeft<60?'#ff915d':C.cream}}>{clock}</time>
            {run?<span>实习用时</span>:isCiv&&
              <div className="fg-static" style={{color:strength>3?'#ff9865':'#95e4e1'}} role="meter" aria-label="静电预警" aria-valuemin={0} aria-valuemax={5} aria-valuenow={strength}>
                静电 {Array.from({length:5},(_,i)=><i key={i} style={{height:4+i*2,opacity:i<strength?1:.28}}/>)}
              </div>}
          </div>
        </div>
        <Crew state={state} me={me}/>
        {props.onPlan&&<div className="fg-files"><button type="button" aria-label="站区地图" onClick={props.onPlan} className="fg-map"><Mark name="compass" size={17}/>地图{!touch&&<kbd>M</kbd>}</button>
          <button type="button" aria-label="寻人手记" onClick={props.onNotes} className="fg-map"><Mark name="ledger" size={17}/>手记{!touch&&<kbd>J</kbd>}</button>
        </div>}
      </div>
      <FieldGuide onRead={props.onRead} run={run} state={state} me={me} touch={touch} hints={settings.showHints}/>
      <div className={touch&&!sc?'fg-tools fg-hand':'fg-tools'} style={{bottom:centerBottom}}>
        {sc&&state.inquiry?.actor===0&&!state.inquiry.skillCd&&<div className="fg-proof">
          <Command hotkey="X" label="校订" fire={()=>input.ability=true}/>
        </div>}
        {sc&&isCiv&&<SkillGauge t={sc.t} z0={sc.z0} z1={sc.z1} size={gaugeSize}/>}
        {isCiv&&!run&&!sc&&<TeamControls me={me} state={state}/>}
      </div>

      {/* 桌面监护者技能 */}
      {!touch && role === 'custodian' && (
        <div style={{ position: 'absolute', right: R + 6, bottom: B + 6, display: 'flex', gap: 12 }}>
          <SkillButton label="点名" keyHint="Q" cd={q(state.cd.scan, 0.1)} max={state.cd.scanMax} size={70} which={1} />
          <SkillButton label="封锁" keyHint="R" cd={q(state.cd.lock, 0.1)} max={state.cd.lockMax} size={70} which={2} />
        </div>
      )}

      {!touch&&isCiv&&active&&!sc&&keyFace!=='交互'&&!busy&&me.state!=='down'&&(me.hidden||state.prompt)&&
        <button className="eev-btn fg-press" {...tapHandlers(()=>input.interactQueued=true)}>
          <kbd>E</kbd>{me.hidden?'离开储物柜':state.prompt}</button>}
      {touch && active && me.state !== 'restrained' && me.state !== 'carried' && (
        <TouchControls keyFace={keyFace} busy={isCiv&&!sc&&(busy||me.state==='down'||me.action==='vault')} role={role} portrait={portrait} safe={safe} stamina={me?.stamina ?? 1} cd={state.cd} />
      )}
    </div>
  );
}
