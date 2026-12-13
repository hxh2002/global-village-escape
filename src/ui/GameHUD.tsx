/**
 * GameHUD.tsx — 对局内 HUD（DOM 覆盖层）
 * 父组件约每秒重渲染 ~15 次：所有子块都只接收原始值并用 memo 隔离；
 * 摇杆直接操作 DOM 与 input，不经过 React state。
 *
 * 根节点 pointer-events: none，只有按钮 / 摇杆区 / 校验仪表可点。
 */
import { memo, useEffect, useRef, useState, type CSSProperties, type PointerEvent as RPointerEvent, type MouseEvent as RMouseEvent, type KeyboardEvent as RKeyboardEvent } from 'react';
import type { MatchState, Unit, Role, CivState, Action, ExitPoint, TaskPoint } from '../core/GameLogic';
import type { FieldRun } from '../core/FieldRun';
import { guideTarget } from '../core/Guide';
import { needsHelp, waypoint, mobile, departed } from '../core/Pursuit';
import { fieldLine } from '../core/NightShift';
import { paperLabel, progressTitle, bypass } from '../core/Inquiry';
import { crew, sendPossible, exchangePartner, withinReach } from '../core/Inquiry';
import { input } from '../core/InputState';
import { SkillDial } from './SkillDial';
import { CAM_YAW } from '../core/GameView';
import { C, FONT, alpha, fmtClock, hudPanel, enamelPlaque, injectGlobalUIStyles, useSettings } from './theme';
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
const ACTION_LABEL: Partial<Record<Action, string>> = { send:'发送副本', work: '操作设施', rescue: '解救', heal: '包扎', lever: '拉闸' };
const DEADZONE = 0.12;
const JOY_R = 56;

const q = (v: number, step: number) => Math.round(v / step) * step;
const clamp01 = (v: number) => (v < 0 ? 0 : v > 1 ? 1 : v);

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

/** 圆形倒计时环（拘束剩余） */
const Ring = memo(function Ring({ frac, size, color, children }: { frac: number; size: number; color: string; children?: React.ReactNode }) {
  const r = size / 2 - 2.5, circ = 2 * Math.PI * r;
  return (
    <span style={{ position: 'relative', width: size, height: size, flex: 'none', display: 'inline-flex', alignItems: 'center', justifyContent: 'center' }}>
      <svg width={size} height={size} style={{ position: 'absolute', inset: 0, transform: 'rotate(-90deg)' }} aria-hidden="true">
        <circle cx={size / 2} cy={size / 2} r={r} fill="none" stroke={alpha(color, 0.25)} strokeWidth={3} />
        <circle cx={size / 2} cy={size / 2} r={r} fill="none" stroke={color} strokeWidth={3} strokeDasharray={circ} strokeDashoffset={circ * (1 - clamp01(frac))} />
      </svg>
      {children}
    </span>
  );
});

// ── 像素 LED 时钟 + 设施灯 ───────────────────────────────────────────
/** 7-segment LED digit — SVG paths for 0-9 and colon */
const SEG_PATHS: Record<string, string> = {
  '0': 'M2 1h6 M9 2v5 M9 9v5 M2 15h6 M1 9v5 M1 2v5',
  '1': 'M8 2v5 M8 9v5',
  '2': 'M2 1h6 M9 2v5 M2 8h6 M1 9v5 M2 15h6',
  '3': 'M2 1h6 M9 2v5 M2 8h6 M9 9v5 M2 15h6',
  '4': 'M1 2v5 M9 2v5 M2 8h6 M9 9v5',
  '5': 'M2 1h6 M1 2v5 M2 8h6 M9 9v5 M2 15h6',
  '6': 'M2 1h6 M1 2v5 M2 8h6 M9 9v5 M2 15h6 M1 9v5',
  '7': 'M2 1h6 M9 2v5 M9 9v5',
  '8': 'M2 1h6 M9 2v5 M9 9v5 M2 15h6 M1 9v5 M1 2v5 M2 8h6',
  '9': 'M2 1h6 M9 2v5 M9 9v5 M2 15h6 M1 2v5 M2 8h6',
  ':': 'M4 5h2v2h-2z M4 10h2v2h-2z',
};

function LedChar({ ch, color, dim }: { ch: string; color: string; dim: string }) {
  return (
    <svg width={ch === ':' ? 10 : 14} height={20} viewBox="-1 -1 12 18" aria-hidden="true">
      {/* ghost segments */}
      {ch !== ':' && <path d={SEG_PATHS['8']} fill="none" stroke={dim} strokeWidth="2.2" strokeLinecap="square" />}
      {/* lit segments */}
      <path d={SEG_PATHS[ch] ?? ''} fill="none" stroke={color} strokeWidth="2.2" strokeLinecap="square" />
    </svg>
  );
}

const Clock = memo(function Clock({ sec, compact }: { sec: number; compact: boolean }) {
  const urgent = sec <= 60;
  const str = fmtClock(sec);
  const col = urgent ? C.warn : '#A4DACD';
  const ghost = alpha(urgent ? C.warn : '#48a0a8', 0.18);
  return (
    <div style={{
      ...enamelPlaque({ padding: compact ? '3px 10px' : '4px 14px' }),
      display: 'flex', alignItems: 'center', gap: 2,
      imageRendering: 'pixelated',
    }} role="timer" aria-label={`剩余时间 ${str}`}>
      <span style={{ fontFamily: FONT.mono, fontSize: 11, letterSpacing: '0.12em', color: C.cream, marginRight: 4 }}>剩余</span>
      {str.split('').map((ch, i) => <LedChar key={i} ch={ch} color={col} dim={ghost} />)}
    </div>
  );
});

/** 方块 LED 设施灯 — 像素化进度条替代圆形渐变球 */
const Lamp = memo(function Lamp({ p, done, locked }: { p: number; done: boolean; locked: boolean }) {
  const segs = 6;
  const lit = done ? segs : Math.round(p * segs);
  const col = C.warn;
  if (locked) return <span style={{ fontWeight: 700, color: C.cyan, width: 7, textAlign: 'center' }} aria-label="已封锁">×</span>;
  return (
    <span style={{ display: 'flex', flexDirection: 'column', gap: 1, alignItems: 'center' }} aria-hidden="true">
      {Array.from({ length: segs }, (_, i) => {
        const on = done || (segs - 1 - i) < lit;
        return (
          <span key={i} style={{
            width: 7, height: 3,
            background: on ? col : alpha(col, 0.22),
          }} />
        );
      })}
    </span>
  );
});

function TaskLamps({ tasks, done, needed }: { tasks: TaskPoint[]; done: number; needed: number }) {
  return (
    <div style={hudPanel({ display: 'flex', alignItems: 'center', gap: 6, padding: '4px 10px', borderRadius: 3 })}
      aria-label={`设施 ${Math.min(done, needed)} / ${needed}`}>
      <span style={{ fontSize: 11, letterSpacing: '0.12em', whiteSpace: 'nowrap' }}>设施</span>
      {tasks.map(t => <Lamp key={t.id} p={q(t.progress, 0.05)} done={t.done} locked={t.lockedFor > 0} />)}
      <span style={{ fontSize: 13, marginLeft: 4, fontFamily: FONT.mono, letterSpacing: '0.08em', whiteSpace: 'nowrap', color: alpha(C.cream, 0.85) }}>
        {Math.min(done, needed)}/{needed}
      </span>
    </div>
  );
}

const ExitRow = memo(function ExitRow({ label, p, open }: { label: string; p: number; open: boolean }) {
  const segs = 10;
  const lit = open ? segs : Math.round(p * segs);
  return (
    <div style={{ display: 'flex', alignItems: 'center', gap: 6, fontSize: 11 }}>
      <span style={{ whiteSpace: 'nowrap', minWidth: 60, fontFamily: FONT.mono, fontSize: 10 }}>{label}</span>
      {open
        ? <span style={{ color: '#78e090', fontWeight: 700, letterSpacing: '0.12em', fontFamily: FONT.mono, fontSize: 10 }}>▶▶ 已开启</span>
        : <>
          <span style={{ display: 'flex', gap: 2, flex: 1 }}>
            {Array.from({ length: segs }, (_, i) => (
              <span key={i} style={{ flex: 1, height: 6, background: i < lit ? C.warn : alpha(C.warn, 0.12) }} />
            ))}
          </span>
          <span style={{ fontFamily: FONT.mono, fontSize: 10, color: alpha(C.cream, 0.7), minWidth: 28, textAlign: 'right' }}>{Math.round(p * 100)}%</span>
        </>}
    </div>
  );
});

function ExitStatus({ exits }: { exits: ExitPoint[] }) {
  return (
    <div style={hudPanel({ padding: '5px 8px', display: 'flex', flexDirection: 'column', gap: 5, width: 202, maxWidth: '100%', minWidth: 0 })}>
      {exits.map(e => <ExitRow key={e.id} label={e.label} p={q(e.progress, 0.02)} open={e.open} />)}
    </div>
  );
}

const PoweredBanner = memo(function PoweredBanner({ role }: { role: Role }) {
  return (
    <div className="eev-anim-slide" role="status" style={{
      ...enamelPlaque({ padding: '8px 22px', borderColor: C.warn }),
      fontFamily: FONT.title, fontSize: 20, fontWeight: 900, letterSpacing: '0.35em', textIndent: '0.35em',
      color: C.warn, whiteSpace: 'nowrap',
    }}>
      出口已通电
      <div style={{ fontFamily: FONT.body, fontSize: 11, fontWeight: 400, letterSpacing: '0.12em', textIndent: 0, color: C.cream, textAlign: 'center', marginTop: 2 }}>
        {role === 'civilian' ? '前往出口拉闸 · 约 12 秒开启' : '巡查两处出口，阻止人员离站'}
      </div>
    </div>
  );
});

// ── 队伍名单 ─────────────────────────────────────────────────────────
interface RosterEntry { id: string; name: string; s: CivState | 'unknown'; local: boolean; rFrac: number; rLeft: number; marked: boolean }

const RosterCard = memo(function RosterCard({ e, compact, stamina }: { e: RosterEntry; compact: boolean; stamina: number }) {
  const col = e.s === 'unknown' ? alpha(C.cream, 0.55) : STATE_COLOR[e.s];
  const label = e.s === 'unknown' ? '未知' : compact && e.s === 'restrained' ? '拘束' : STATE_LABEL[e.s];
  const dim = e.s === 'removed';
  const icon = e.s === 'restrained'
    ? <Ring frac={e.rFrac} size={compact ? 18 : 20} color={C.cyan} />
    : <StateIcon s={e.s} size={compact ? 15 : 17} color={col} />;
  return (
    <div style={hudPanel({
      padding: compact ? '3px 3px' : '4px 8px',
      borderLeft: e.local ? `3px solid ${C.warn}` : `3px solid ${alpha(C.paper, 0.2)}`,
      opacity: dim ? 0.62 : 1,
      minWidth: 0, flex: compact ? 1 : undefined,
    })}>
      <div style={{ display: 'flex', alignItems: 'center', gap: compact ? 4 : 7, minWidth: 0 }}>
        {(!compact || window.innerWidth >= 360) && icon}
        <div style={{ minWidth: 0, flex: 1 }}>
          <div style={{ fontSize: compact ? 12 : 13, fontWeight: 700, whiteSpace: 'nowrap', overflow: 'hidden', textOverflow: 'ellipsis', display: 'flex', alignItems: 'center', gap: 4 }}>
            <span style={{ minWidth: 0, textOverflow: 'ellipsis', overflow: 'hidden' }}>{e.name}</span>
            {e.local && <span style={{ fontSize: 9, padding: '0 3px', border: `1px solid ${C.warn}`, color: C.warn, borderRadius: 2, fontWeight: 400 }}>你</span>}
            {e.marked && !compact && <span style={{ fontSize: 9, padding: '0 3px', border: `1px solid ${C.cyan}`, color: C.cyan, borderRadius: 2, fontWeight: 400 }}>点名</span>}
          </div>
          <div style={{ fontSize: 11, color: col, whiteSpace: 'nowrap', lineHeight: 1.25 }}>
            {e.marked && compact ? '已点名' : label}{e.s === 'restrained' && <span style={{ fontFamily: FONT.mono }}> {Math.ceil(e.rLeft)}s</span>}
          </div>
        </div>
      </div>
      {e.local && stamina >= 0 && (
        <div aria-label="体力" style={{ marginTop: 3, height: 4, background: alpha(C.shadow, 0.8), border: `1px solid ${alpha(C.cream, 0.25)}` }}>
          <div style={{ height: '100%', width: `${Math.round(stamina * 100)}%`, background: stamina < 0.2 ? C.rust : C.paper }} />
        </div>
      )}
    </div>
  );
});

function buildRoster(units: Unit[], role: Role): RosterEntry[] {
  const out: RosterEntry[] = [];
  for (const u of units) {
    if (u.role !== 'civilian') continue;
    let s: CivState | 'unknown' = u.state;
    if (role === 'custodian') {
      const known = u.visible || u.revealed > 0 || u.state === 'restrained' || u.state === 'removed' || u.state === 'escaped' || u.state === 'carried';
      if (!known) s = 'unknown';
    }
    out.push({
      id: u.id, name: u.name, s, local: u.isLocal,
      rFrac: u.restraintMax > 0 ? q(u.restraintLeft / u.restraintMax, 0.02) : 0,
      rLeft: Math.ceil(u.restraintLeft), marked: role === 'custodian' && u.revealed > 0,
    });
  }
  return out;
}

function Roster({ entries, role, portrait, stamina }: { entries: RosterEntry[]; role: Role; portrait: boolean; stamina: number }) {
  const title = role === 'custodian' ? '行动人员' : '队员';
  return (
    <div style={{ display: 'flex', flexDirection: portrait ? 'row' : 'column', gap: portrait ? 5 : 4, width: portrait ? '100%' : 158 }}>
      {!portrait && <div style={{ fontSize: 10, letterSpacing: '0.25em', color: alpha(C.cream, 0.75), textShadow: '0 1px 2px #000', paddingLeft: 2 }}>{title}</div>}
      {entries.map(e => <RosterCard key={e.id} e={e} compact={portrait} stamina={e.local ? q(stamina, 0.02) : -1} />)}
    </div>
  );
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

const StaticDial = memo(function StaticDial({ t }: { t: number }) {
  const bars = Math.ceil(t * 5 - 0.001);
  const word = t < 0.03 ? '平稳' : t < 0.35 ? '微弱' : t < 0.7 ? '增强' : '强烈';
  const a = (-70 + 140 * t) * Math.PI / 180;
  const nx = 22 + Math.sin(a) * 15, ny = 24 - Math.cos(a) * 15;
  return (
    <div role="meter" aria-label={`静电预警 ${word}`} aria-valuemin={0} aria-valuemax={5} aria-valuenow={bars}
      style={hudPanel({ display: 'flex', alignItems: 'center', gap: 6, padding: '3px 8px 3px 5px', borderColor: t > 0.03 ? alpha(C.cyan, 0.4 + 0.5 * t) : alpha(C.paper, 0.35) })}>
      <svg width="44" height="28" viewBox="0 0 44 28" aria-hidden="true">
        <rect x="1" y="1" width="42" height="26" rx="3" fill={C.paperLight} stroke={C.ink} strokeWidth="1" />
        <path d="M8.5 19 A15 15 0 0 1 35.5 19" fill="none" stroke={C.ink} strokeWidth="0.8" />
        {[0, 0.25, 0.5, 0.75, 1].map(k => {
          const aa = (-70 + 140 * k) * Math.PI / 180;
          return <line key={k} x1={22 + Math.sin(aa) * 13} y1={24 - Math.cos(aa) * 13} x2={22 + Math.sin(aa) * 16} y2={24 - Math.cos(aa) * 16} stroke={C.ink} strokeWidth="1" />;
        })}
        <path d="M27 8 A15 15 0 0 1 35.5 19" fill="none" stroke={C.rust} strokeWidth="2" />
        <line x1="22" y1="24" x2={nx} y2={ny} stroke={C.rustDark} strokeWidth="1.6" strokeLinecap="round" />
        <circle cx="22" cy="24" r="2" fill={C.ink} />
      </svg>
      <div style={{ lineHeight: 1.1, whiteSpace: 'nowrap' }}>
        <div style={{ fontSize: 12, fontWeight: 700, letterSpacing: '0.15em' }}>静电 <span style={{ fontWeight: 400, fontSize: 11, color: t > 0.03 ? C.cyan : alpha(C.cream, 0.6) }}>{word}</span></div>
        <div style={{ display: 'flex', alignItems: 'flex-end', gap: 2, height: 11, marginTop: 2 }}>
          {[0, 1, 2, 3, 4].map(i => (
            <span key={i} style={{ width: 4, height: 3 + i * 2, background: i < bars ? C.cream : 'transparent', border: `1px solid ${alpha(C.cream, 0.6)}` }} />
          ))}
        </div>
      </div>
    </div>
  );
});

// ── 动作进度 / 技能校验 ───────────────────────────────────────────────
const ActionBar = memo(function ActionBar({ label, p }: { label: string; p: number }) {
  const segs = 20;
  const lit = Math.round(p * segs);
  return (
    <div className="eev-anim-fade" role="progressbar" aria-label={label} aria-valuemin={0} aria-valuemax={100} aria-valuenow={Math.round(p * 100)}
      style={hudPanel({ padding: '5px 10px', width: 220, maxWidth: '70vw', borderRadius: 3 })}>
      <div style={{ display: 'flex', justifyContent: 'space-between', fontSize: 11, marginBottom: 4, fontFamily: FONT.mono, letterSpacing: '0.1em' }}>
        <span>{label}</span>
        <span style={{ color: C.warn }}>{Math.round(p * 100)}%</span>
      </div>
      <div style={{ display: 'flex', gap: 2 }}>
        {Array.from({ length: segs }, (_, i) => (
          <span key={i} style={{ flex: 1, height: 7, background: i < lit ? C.warn : alpha(C.warn, 0.12), boxShadow: i < lit ? `0 0 3px ${alpha(C.warn, 0.5)}` : 'none' }} />
        ))}
      </div>
    </div>
  );
});

function SkillGauge({ t, z0, z1, size, touch }: { t: number; z0: number; z1: number; size: number; touch: boolean }) {
  const fire = () => { input.interactQueued = true; };
  return (
    <button type="button" className="eev-btn eev-touch eev-anim-fade" aria-label="节奏校验：指针进入黄色区域时按下"
      {...tapHandlers(fire)}
      style={{ pointerEvents: 'auto', zIndex: 1, display: 'flex', flexDirection: 'column', alignItems: 'center', padding: touch ? 10 : 4, borderRadius: 12 }}>
      <SkillDial t={t} z0={z0} z1={z1} size={size} />
      <span style={{ ...hudPanel({ padding: '2px 12px', borderRadius: 12 }), fontSize: 12, letterSpacing: '0.12em', marginTop: -6 }}>
        {touch ? '指针进入黄区时点按' : '指针进入黄区时按 E'}
      </span>
    </button>
  );
}

// ── 本地状态覆盖 ──────────────────────────────────────────────────────
function LocalOverlay({ me, portrait }: { me: Unit; portrait: boolean }) {
  const s = me.state;
  const top = portrait ? 'max(33%, 182px)' : 'max(24%, 127px)';
  const msgBox = (title: string, sub: string | null, extra?: JSX.Element) => (
    <div className="eev-anim-slide" role="status" style={{ position: 'absolute', left: '50%', top, transform: 'translateX(-50%)', textAlign: 'center', width: 'min(86vw, 360px)' }}>
      <div style={{ ...hudPanel({ padding: '10px 16px' }), fontSize: 17, fontWeight: 700, letterSpacing: '0.18em' }}>
        {title}
        {sub && <div style={{ fontSize: 12, fontWeight: 400, letterSpacing: '0.08em', color: alpha(C.cream, 0.78), marginTop: 4 }}>{sub}</div>}
        {extra}
      </div>
    </div>
  );

  if (me.hidden) return (
    <>
      <div aria-hidden="true" style={{ position: 'absolute', inset: 0, background: `radial-gradient(ellipse at 50% 50%, transparent 30%, ${alpha(C.shadow, 0.75)} 100%)` }} />
      {msgBox('藏匿中', '储物柜 · 移动或交互即可离开')}
    </>
  );

  if (s === 'down') return (
    <>
      <div aria-hidden="true" style={{ position: 'absolute', inset: 0, background: '#808080', mixBlendMode: 'saturation', opacity: 0.75 }} />
      <div aria-hidden="true" style={{ position: 'absolute', inset: 0, background: `radial-gradient(ellipse at 50% 50%, transparent 25%, ${alpha(C.shadow, 0.82)} 100%)` }} />
      {msgBox('你倒下了 · 等待队友', '可缓慢爬行，靠近队友更易被扶起')}
    </>
  );

  if (s === 'carried') return (
    <>
      <div aria-hidden="true" style={{ position: 'absolute', inset: 0, background: `radial-gradient(ellipse at 50% 50%, transparent 30%, ${alpha(C.shadow, 0.7)} 100%)` }} />
      {msgBox('正在被带走 · 挣脱中', null,
        <div style={{ marginTop: 8, height: 8, background: alpha(C.shadow, 0.85), border: `1px solid ${alpha(C.cream, 0.4)}` }}>
          <div style={{ height: '100%', width: `${Math.round(clamp01(me.actionProgress) * 100)}%`, background: C.warn }} />
        </div>)}
    </>
  );

  if (s === 'restrained') return (
    <>
      <div aria-hidden="true" style={{ position: 'absolute', inset: 0, background: `radial-gradient(ellipse at 50% 50%, transparent 35%, ${alpha(C.coalDark, 0.75)} 100%)` }} />
      {msgBox('拘束中 · 等待解救', '转运倒计时结束前，队友可前来解救',
        <div style={{ display: 'flex', justifyContent: 'center', marginTop: 8 }}>
          <Ring frac={me.restraintMax > 0 ? q(me.restraintLeft / me.restraintMax, 0.01) : 0} size={56} color={C.cyan}>
            <span style={{ fontFamily: FONT.mono, fontSize: 18, fontWeight: 700 }}>{Math.ceil(me.restraintLeft)}</span>
          </Ring>
        </div>)}
    </>
  );

  if (s === 'removed') return (
    <>
      <div aria-hidden="true" style={{ position: 'absolute', inset: 0, background: '#808080', mixBlendMode: 'saturation', opacity: 0.6 }} />
      {msgBox('你已被转运 · 观察队友', '本局失去行动资格')}
    </>
  );

  if (s === 'escaped') return msgBox('你已撤离', '等待其余队员结算');
  return null;
}

// ── 触屏控件 ─────────────────────────────────────────────────────────
const Joystick = memo(function Joystick({ portrait, safe }: { portrait: boolean; safe: SafeInsets }) {
  const baseRef = useRef<HTMLDivElement>(null);
  const knobRef = useRef<HTMLDivElement>(null);
  const active = useRef<{ id: number; ox: number; oy: number } | null>(null);
  const homeLeft = safe.left + 28, homeBottom = safe.bottom + (portrait ? 40 : 28);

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

  useEffect(() => () => { input.mx = 0; input.mz = 0; }, []);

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
    if (len > JOY_R) { dx = dx / len * JOY_R; dy = dy / len * JOY_R; }
    setKnob(dx, dy);
    const mag = Math.min(1, len / JOY_R);
    if (mag < DEADZONE || len === 0) { input.mx = 0; input.mz = 0; return; }
    const m = (mag - DEADZONE) / (1 - DEADZONE);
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
      <div ref={baseRef} aria-hidden="true" style={{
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
    <button type="button" className="eev-btn eev-touch" {...rest} style={{
      width: size, height: size, borderRadius: '50%', position: 'relative', overflow: 'hidden', pointerEvents: 'auto',
      background: face, color: ink, border: `2px solid ${border}`,
      boxShadow: `inset 0 0 0 3px ${alpha('#000000', 0.18)}, inset 0 2px 0 rgba(255,255,255,0.25), 0 4px 12px rgba(0,0,0,0.5)`,
      display: 'flex', flexDirection: 'column', alignItems: 'center', justifyContent: 'center',
      fontFamily: FONT.body, ...rest.style,
    }}>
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
  const set = (v: boolean) => { input.sprint = v; };
  useEffect(() => () => { input.sprint = false; }, []);
  const pct = Math.round(stamina * 100);
  return (
    <CircleButton size={size} label="奔跑" sub="按住" aria-label="奔跑（按住）"
      face={`linear-gradient(to top, ${alpha(C.olive, 0.95)} 0 ${pct}%, ${C.oliveDark} ${pct}% 100%)`}
      ink={C.cream} border={alpha(C.cream, 0.7)}
      onPointerDown={e => { if (e.pointerType === 'mouse' && e.button !== 0) return; e.preventDefault(); try { e.currentTarget.setPointerCapture(e.pointerId); } catch { /* noop */ } set(true); }}
      onPointerUp={() => set(false)} onPointerCancel={() => set(false)} onLostPointerCapture={() => set(false)}
      onKeyDown={(e: RKeyboardEvent<HTMLButtonElement>) => { if (e.key === 'Enter' || e.key === ' ') { e.preventDefault(); set(true); } }}
      onKeyUp={(e: RKeyboardEvent<HTMLButtonElement>) => { if (e.key === 'Enter' || e.key === ' ') set(false); }}
      onBlur={() => set(false)}
      onContextMenu={e => e.preventDefault()} />
  );
}

function TouchControls({ role, portrait, safe, stamina, cd, prompt }: {
  role: Role; portrait: boolean; safe: SafeInsets; stamina: number;
  cd: MatchState['cd']; prompt: string | null;
}) {
  const R = safe.right + 18, B = safe.bottom + (portrait ? 34 : 20);
  const narrow = portrait && window.innerWidth < 360;
  const big = narrow ? 78 : portrait ? 92 : 86, small = narrow ? 60 : portrait ? 68 : 64, gap = narrow ? 8 : 14;
  const abs = (right: number, bottom: number): CSSProperties => ({ position: 'absolute', right, bottom });
  const fireInteract = () => { input.interactQueued = true; };
  const promptBottom = role === 'custodian' ? B + big + gap + small + 10 : B + big + 12;

  return (
    <>
      <Joystick portrait={portrait} safe={safe} />
      {prompt && (
        <div className="eev-anim-fade" style={{ position: 'absolute', right: R - 4, bottom: promptBottom, maxWidth: '62vw', ...hudPanel({ padding: '5px 12px', borderRadius: 14, borderColor: alpha(C.warn, 0.6) }), fontSize: 13, whiteSpace: 'nowrap', overflow: 'hidden', textOverflow: 'ellipsis' }}>
          {prompt}
        </div>
      )}
      <div style={abs(R, B)}>
        {role === 'civilian'
          ? <CircleButton size={big} label="交互" aria-label="交互（E）"
            face={`radial-gradient(circle at 40% 30%, #F4ECD8 0%, ${C.paper} 55%, ${C.paperDark} 100%)`} ink={C.ink} border={C.ink}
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
    <button type="button" className="eev-btn" onClick={onPause} aria-label="暂停" title="暂停（Esc）"
      style={{ ...hudPanel({ width: 44, height: 44, display: 'flex', alignItems: 'center', justifyContent: 'center', gap: 5 }), pointerEvents: 'auto' }}>
      <span style={{ width: 5, height: 16, background: C.cream }} /><span style={{ width: 5, height: 16, background: C.cream }} />
    </button>
  );
}

function Command({hotkey,label,fire,disabled=false}:{
  hotkey:string;label:string;fire:()=>void;disabled?:boolean;
}){
  return <button className="eev-btn" {...tapHandlers(fire)} disabled={disabled}
    style={hudPanel({pointerEvents:'auto',fontSize:13,padding:'4px 9px',whiteSpace:'nowrap',background:'#061724dc'})}>
    <b style={{color:C.warn,fontFamily:FONT.mono}}>{hotkey}</b>　{label}
  </button>;
}

function TeamControls({me,state:s}:{me:Unit;state:MatchState}){
  if(departed(me))return <Command hotkey="F" label="快进至结算" fire={()=>input.skip=true}/>;
  const c=s.inquiry;
  const partner=c&&exchangePartner(c,me,s.units);
  const helping=s.units.some(needsHelp);
  const help=s.order?(s.order.helper===me.id||!mobile(me)?'取消指令':'我去救'):mobile(me)?'派人救援':'呼救';
  const available=mobile(me)&&!['send','work','lever','rescue','heal','vault'].includes(me.action);
  return <>
    {s.message && <div role="status" style={hudPanel({color:C.warn,padding:'6px 9px',fontSize:13})}>{s.message}</div>}
    {s.order && !s.message && <div style={hudPanel({padding:'4px 8px',fontSize:12})}>
      {s.units.find(u=>u.id===s.order?.helper)?.name} → 救援 {s.units.find(u=>u.id===s.order?.target)?.name}
    </div>}
    {(available||helping||c&&mobile(me))&&<div style={{display:'flex',justifyContent:'center',gap:4,flexWrap:'wrap',width:'min(96vw,450px)',maxWidth:window.innerWidth>window.innerHeight&&window.innerHeight<520?'calc(100vw - 328px)':undefined}}>
      {c&&available&&sendPossible(c,me,s.tasks[0])&&<Command hotkey="T" label="发副本" fire={()=>input.send=true}/>}
      {c&&available&&c.paper==='held'&&partner&&<Command hotkey="G" label={withinReach(partner,me)?(c.holder===me.id?'交给'+partner.name:'取回'):'召集'} fire={()=>input.exchange=true}/>}
      {c&&mobile(me)&&<Command hotkey="X" label={crew[c.actor].skill+(c.effect>0?' '+Math.ceil(c.effect)+'s':c.checks?' ×'+c.checks:c.skillCd>0?' '+Math.ceil(c.skillCd)+'s':'')} fire={()=>input.ability=true} disabled={c.skillCd>0}/>}
      {available&&<Command hotkey="Q" label={s.lureCd>0?'响片 '+Math.ceil(s.lureCd)+'s':'投响片'} disabled={s.lureCd>0} fire={()=>input.skill1Queued=true}/>}
      {s.canVault&&<Command hotkey="V" label="翻越" fire={()=>input.vault=true}/>}
      {helping&&<Command hotkey="R" label={help} fire={()=>input.skill2Queued=true}/>}
    </div>}
  </>;
}

function DirectionSign({me,state}:{me:Unit;state:MatchState}){
  const choice=guideTarget(me,state);
  if(!choice)return null;
  const {site,label,verb:action}=choice;
  const civ=me.role==='civilian';
  const {metres,bearing}=waypoint(me,site);
  const angle=bearing+CAM_YAW;
  return (
    <div style={hudPanel({ display: 'flex', gap: 8, alignItems: 'center', padding: '6px 12px', whiteSpace: 'nowrap',
      fontSize: 13, borderColor: alpha(C.paper, 0.45) })}>
      <svg aria-hidden="true" width="17" height="17" viewBox="-10 -10 20 20" style={{ transform: `rotate(${angle}rad)` }}>
        <path d="M0 -9L7 8 0 5 -7 8Z" fill={civ ? C.warn : C.cyan} />
      </svg>
      <span style={{ color: civ ? C.warn : C.cyan }}>{action}</span>
      <b>{label}</b>
      <span style={{ fontFamily: FONT.mono }}>{Math.ceil(metres)} m</span>
    </div>
  );
}

function ChapterHUD({state:s,me,touch,hints,onPause}:{state:MatchState;me:Unit;touch:boolean;hints:boolean;onPause:()=>void}){
  const c=s.inquiry!,pick=s.tasks[0].done&&!c.relay;
  const grid=c.outage>0?(bypass(c)?'备用供电':'停电 '+Math.ceil(c.outage)+'s'):c.nextOutage<7?'停电倒计时 '+Math.ceil(c.nextOutage)+'s':'';
  const strength=Math.ceil(s.threat*5);
  const line=fieldLine(s);
  const counsel=s.time===0?
    (touch?'拖动左侧摇杆出发。到达后停下，点「交互」。':'用 WASD 或方向键出发，按住 Shift 奔跑。靠近设施后停下按 E。'):
    me.action==='work'&&!s.tasksDone?(touch?'指针进入黄区，点一下仪表。':'指针进入黄区，再按一次 E。'):'';
  const progress=s.tasks.reduce((max,t)=>t.done?max:Math.max(t.progress,max),0);
  const Goal=pick?'button':'div';
  return <div className="ns-hud">
    <div className="ns-status">
      <Goal className="ns-goal" onClick={pick?()=>input.route=true:undefined}>
        <div className="ns-label">01　夜班车 <span>{s.tasksDone} / 4</span>
          <i><em style={{width:(s.tasksDone+progress)*25+'%'}}/></i></div>
        <b>{pick?(touch?'切换 · ':'B · '):''}{progressTitle(s.tasks,c)}</b>
        <div className="ns-evidence">{c.paper==='missing'?crew[c.actor].job+' · '+me.name:paperLabel(c,s.units)}
          {c.sent?'　副本已送达':''}{grid&&<strong>　{grid}</strong>}</div>
      </Goal>
      <div className="ns-timer">
        <div>
          <time role="timer" aria-label={'剩余时间 '+fmtClock(s.timeLeft)} style={{color:s.timeLeft<60?C.warn:C.cream}}>{fmtClock(s.timeLeft)}</time>
          <div className="ns-threat" style={{color:strength>3?'#ff946c':C.warn}}>静电 {Array.from({length:5},(_,i)=><i key={i} style={{height:5+i*2,opacity:i<strength?1:.26}}/>)}</div>
        </div>
        <PauseButton onPause={onPause}/>
      </div>
    </div>
    <div className="ns-crew">{s.units.filter(u=>u.role==='civilian').map(u=>
      <div key={u.id} style={{color:STATE_COLOR[u.state]}}>
        <span><StateIcon s={u.state} size={13} color={STATE_COLOR[u.state]}/>{u.name}</span>
        <small>{u.isLocal?'你 · ':''}{u.hidden?'藏匿':STATE_LABEL[u.state]}{u.state==='restrained'?' '+Math.ceil(u.restraintLeft)+'s':''}</small>
        {u.isLocal&&<i style={{width:100*u.stamina+'%'}}/>}
      </div>)}</div>
    {!s.skillCheck&&!departed(me)&&((hints&&counsel)||line)&&<div className="ns-subtitle" role="status">
      {hints&&counsel||line}
      {s.time===0&&<div>{touch?'点':'按 X 使用'}「{crew[c.actor].skill}」　{crew[c.actor].detail}</div>}
    </div>}
  </div>
}

// ── 主组件 ───────────────────────────────────────────────────────────
export function GameHUD(props: { run?: FieldRun | null; state: MatchState; onPause: () => void; forceTouch?: boolean }): JSX.Element {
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

  // 「出口已通电」横幅只显示一次
  const powered = state.exits.some(e => e.powered) || state.tasksDone >= state.tasksNeeded;
  const [banner, setBanner] = useState(false);
  const bannerShown = useRef(false);
  useEffect(() => {
    if (!powered || bannerShown.current) return;
    bannerShown.current = true; setBanner(true);
    const id = window.setTimeout(() => setBanner(false), 4500);
    return () => window.clearTimeout(id);
  }, [powered]);

  const roster = buildRoster(state.units, role);
  const isCiv = role === 'civilian';
  const active = me && me.state !== 'removed' && me.state !== 'escaped';
  const canAct = active && (me.state === 'healthy' || me.state === 'injured') && !me.hidden;
  const threat = isCiv ? q(state.threat, 0.05) : 0;
  const actLabel = me && me.actionProgress > 0 ? ACTION_LABEL[me.action] : undefined;
  const prompt = settings.showHints && !actLabel && me?.state !== 'down' ? state.prompt : null;
  const top = safe.top + 8, L = safe.left + 10, R = safe.right + 10, B = safe.bottom + 12;
  const sc = state.skillCheck;

  // 底部中轴：动作进度 + 校验仪表 + （桌面）情境提示
  const centerBottom = touch ? (portrait ? B + (sc ? 130 : 153) : B + 6) : B + 8;
  const gaugeSize = touch ? (portrait ? 160 : 140) : 150;

  if (run && me) return <div className="eev-root" style={{position:'fixed',inset:0,pointerEvents:'none',zIndex:10,fontFamily:FONT.body,color:C.cream}}>
    <div style={{position:'absolute',top,left:L,right:R,display:'flex',alignItems:'start',gap:8}}>
      <div style={hudPanel({padding:'8px 13px',fontSize:14,maxWidth:'calc(100% - 54px)'})}>
        <b style={{color:C.cyan}}>{run.route.name}</b>　{state.time.toFixed(1)} 秒
        <div style={{display:'flex',alignItems:'center',marginTop:6,gap:8}}>
          {run.route.tasks.map((task,i)=><span key={task} style={{border:'1px solid '+C.paperDark,padding:'1px 5px',fontSize:12,
            color:i<state.tasksDone?C.ink:C.cream,background:i<state.tasksDone?C.warn:'transparent'}}>{i<state.tasksDone?'✓':i+1}</span>)}
          <span>失误 {run.misses}</span>
        </div>
      </div>
      <div style={{marginLeft:'auto'}}><PauseButton onPause={onPause}/></div>
    </div>
    <div style={{position:'absolute',left:'50%',transform:'translateX(-50%)',bottom:centerBottom,display:'grid',justifyItems:'center',gap:8}}>
      {run.note && <div role="status" style={hudPanel({padding:'5px 10px',whiteSpace:'nowrap',fontSize:13,color:C.cyan})}>{run.note}</div>}
      {sc ? <SkillGauge t={sc.t} z0={sc.z0} z1={sc.z1} size={gaugeSize} touch={touch}/> :
        me.action==='lever' ? <ActionBar label="拉闸" p={me.actionProgress}/> :
        <div style={hudPanel({display:'flex',alignItems:'center',gap:8,padding:'8px 14px',fontSize:14,whiteSpace:'nowrap'})}>
          {state.prompt ? <b style={{color:C.warn}}>{touch?'点交互':'按 E'} · {state.prompt}</b> : <>
            <svg width="20" height="20" viewBox="-10 -10 20 20" style={{transform:`rotate(${run.bearing+CAM_YAW}rad)`}}>
              <path d="M0 -9L7 8 0 5 -7 8Z" fill={C.warn}/>
            </svg>
            <b>{run.target.label}</b><span>{Math.ceil(run.distance)} m</span>
          </>}
        </div>}
    </div>
    {touch && <TouchControls role="civilian" portrait={portrait} safe={safe} stamina={me.stamina} cd={state.cd} prompt={null}/>}
  </div>;

  const topCenter = (
    <div style={{ position: 'absolute', top, left: '50%', transform: 'translateX(-50%)', display: 'flex', flexDirection: 'column', alignItems: 'center', gap: 5 }}>
      <Clock sec={Math.ceil(state.timeLeft)} compact={portrait} />
      <TaskLamps tasks={state.tasks} done={state.tasksDone} needed={state.tasksNeeded} />
      {powered && !portrait && <ExitStatus exits={state.exits} />}
    </div>
  );

  return (
    <div className="eev-root" style={{ position: 'fixed', inset: 0, pointerEvents: 'none', zIndex: 10, fontFamily: FONT.body, color: C.cream, overflow: 'hidden' }}>
      {isCiv && <ThreatVignette t={threat} flashes={settings.flashes} />}
      {me && isCiv && <LocalOverlay me={me} portrait={portrait} />}

      {state.inquiry&&me?<ChapterHUD state={state} me={me} onPause={onPause} touch={touch} hints={settings.showHints}/>:<>
      {topCenter}
      {/* 名单 */}
      {portrait ? (
        <div style={{ position: 'absolute', left: L, right: R, top: top + 78 }}>
          <Roster entries={roster} role={role} portrait stamina={me?.stamina ?? 1} />
          <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'flex-start', marginTop: 6, gap: 6 }}>
            {isCiv && active ? <StaticDial t={threat} /> : <span />}
            {powered && <ExitStatus exits={state.exits} />}
          </div>
        </div>
      ) : (
        <div style={{ position: 'absolute', left: L, top }}>
          <Roster entries={roster} role={role} portrait={false} stamina={me?.stamina ?? 1} />
        </div>
      )}

      {/* 右上：暂停 + 静电（横屏） */}
      <div style={{ position: 'absolute', top, right: R, display: 'flex', flexDirection: 'column', alignItems: 'flex-end', gap: 6 }}>
        <PauseButton onPause={onPause} />
        {!portrait && isCiv && active && <StaticDial t={threat} />}
      </div>

      </>}

      {banner && !state.inquiry && canAct && !sc && (
        <div style={{ position: 'absolute', left: '50%', top: portrait ? 'max(26%, 188px)' : 'max(23%, 126px)', transform: 'translateX(-50%)' }}>
          <PoweredBanner role={role} />
        </div>
      )}

      <div style={{ position: 'absolute', left: '50%', bottom: centerBottom, zIndex: 1, transform: 'translateX(-50%)', display: 'flex', flexDirection: 'column', alignItems: 'center', gap: 8 }}>
        {me && active && isCiv && me.revealed > 0 && (
          <div role="status" style={hudPanel({ color: C.cyan, padding: '5px 12px', fontSize: 14 })}>已被点名 · {Math.ceil(me.revealed)} 秒</div>
        )}
        {canAct && settings.showHints && !prompt && !actLabel && !sc &&
          <DirectionSign me={me} state={state} />}
        {actLabel && <ActionBar label={actLabel} p={q(clamp01(me!.actionProgress), 0.01)} />}
        {sc && isCiv && <SkillGauge t={sc.t} z0={sc.z0} z1={sc.z1} size={gaugeSize} touch={touch} />}
        {prompt && (
          <div className="eev-anim-fade" style={{ ...hudPanel({ padding: '6px 16px', borderRadius: 16, borderColor: alpha(C.warn, 0.6) }), fontSize: 14, letterSpacing: '0.05em', whiteSpace: 'nowrap' }}>
            {!prompt.includes('已被封锁') && <b style={{ fontFamily: FONT.mono, color: C.warn, padding: '0 6px', border: `1px solid ${alpha(C.warn, 0.7)}`, borderRadius: 3, marginRight: 8 }}>{touch?'交互':'E'}</b>}
            {prompt}
          </div>
        )}
        {isCiv&&me&&!sc&&<TeamControls me={me} state={state}/>}
      </div>

      {/* 桌面监护者技能 */}
      {!touch && role === 'custodian' && (
        <div style={{ position: 'absolute', right: R + 6, bottom: B + 6, display: 'flex', gap: 12 }}>
          <SkillButton label="点名" keyHint="Q" cd={q(state.cd.scan, 0.1)} max={state.cd.scanMax} size={70} which={1} />
          <SkillButton label="封锁" keyHint="R" cd={q(state.cd.lock, 0.1)} max={state.cd.lockMax} size={70} which={2} />
        </div>
      )}

      {touch && active && me.state !== 'restrained' && me.state !== 'carried' && (
        <TouchControls role={role} portrait={portrait} safe={safe} stamina={me?.stamina ?? 1} cd={state.cd} prompt={null} />
      )}
    </div>
  );
}
