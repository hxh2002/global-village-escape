import { useCallback, useEffect, useReducer, useRef, useState } from 'react';
import { createSkillCheck } from '../core/SkillCheck';
import { Overlay } from './Overlay';
import { SkillDial, needleRotation } from './SkillDial';
import { C, FONT, alpha, enamelPlaque, paperCard, smallLabel } from './theme';
import { useOrientation } from './useOrientation';

// 每局接收五字。只保存本机最高分，不读写正式对局或人物档案。
const LINES = ['末班车已发', '候车室熄灯', '北站台检修', '请保留票根', '明晨七时开'];
const BEST_KEY = 'eev.telegraph.best.v1';
const REST_MS = 1250;
type Phase = 'ready' | 'active' | 'receipt' | 'done';

function newSession() {
  let best = 0;
  try {
    const saved = Number(localStorage.getItem(BEST_KEY));
    if (Number.isInteger(saved) && saved >= 0 && saved <= 850) best = saved;
  } catch { /* 禁止存储时只保留当前练习台的最高分 */ }
  return {
    phase: 'ready' as Phase, since: 0, t: 0, check: createSkillCheck(Math.random()),
    line: Math.floor(Math.random() * LINES.length), tape: [] as boolean[],
    score: 0, combo: 0, hits: 0, best, record: false, feedback: '', persistent: true,
  };
}

function TelegraphKey() {
  return (
    <svg aria-hidden="true" width="42" height="30" viewBox="0 0 42 30" fill="none" stroke="currentColor" strokeWidth="2">
      <path d="M1 25h40M8 24v-5h6v5M25 24l4-11 4 11M3 16l35-6M11 14V9"/>
      <path d="M4 5h14v4H4z" fill="currentColor" strokeLinejoin="round"/>
      <circle cx="29" cy="12" r="3" fill={C.coalDark}/>
    </svg>
  );
}

export function PracticeButton({ onClick }: { onClick: () => void }) {
  return (
    <button type="button" className="eev-btn" onClick={onClick}
      style={enamelPlaque({ display: 'flex', alignItems: 'center', gap: 12, padding: '5px 12px',
        borderWidth: 1, borderColor: C.cyan, fontSize: 15, letterSpacing: '0.1em' })}>
      <TelegraphKey/><b>电报校验</b>
      <span style={{ ...smallLabel(C.cyan), marginLeft: 'auto', fontSize: 12 }}>新手练习　→</span>
    </button>
  );
}

export function Telegraph({ onClose }: { onClose: () => void }) {
  const { w, h } = useOrientation();
  const wide = w >= 610 && w > h;
  const size = wide ? Math.min(240, Math.max(148, h - 176)) : Math.min(235, w - 100, Math.max(145, h - 395));
  const needle = useRef<SVGGElement>(null);
  const [session] = useState(newSession);
  const phase = session.phase;
  // 只有开始、判定及换字时更新 React，逐帧只改 SVG 指针。
  const [, refresh] = useReducer((n: number) => n + 1, 0);
  const next = useCallback(() => {
    session.check = createSkillCheck(Math.random());
    session.phase = 'active';
    session.t = 0;
    session.since = performance.now();
    refresh();
  }, [session]);

  const press = useCallback(() => {
    const s = session;
    if (s.phase === 'receipt' || document.hidden) return;
    if (s.phase === 'done' || s.phase === 'ready') {
      if (s.phase === 'done') s.line = (s.line + 1 + Math.floor(Math.random() * (LINES.length - 1))) % LINES.length;
      s.tape.length = 0;
      s.score = s.combo = s.hits = 0;
      s.record = false;
      next();
      return;
    }
    const now = performance.now();
    const { z0, z1, dur } = s.check;
    const t = (now - s.since) / (1000 * dur);
    s.t = Math.min(1, t);
    const ok = t >= z0 && t <= z1;
    const ms = Math.round((t - (z0 + z1) / 2) * dur * 1000);
    s.tape.push(ok);
    if (ok) {
      const perfect = Math.abs(ms) <= 25;
      const points = (perfect ? 150 : 100) + s.combo * 10;
      s.score += points;
      s.combo++;
      s.hits++;
      s.feedback = `${perfect ? '正中' : '收到'} +${points}　${s.combo} 连中`;
    } else {
      s.combo = 0;
      s.feedback = t >= 1 ? '漏收 · 下次记得按键' : `${ms < 0 ? '偏早' : '偏晚'} · 距中心 ${Math.abs(ms)} 毫秒`;
    }
    s.phase = s.tape.length === LINES[s.line].length ? 'done' : 'receipt';
    if (s.phase === 'done' && s.score > s.best) {
      s.record = true;
      s.best = s.score;
      try { localStorage.setItem(BEST_KEY, String(s.best)); }
      catch { s.persistent = false; }
    }
    s.since = now;
    refresh();
  }, [session, next]);

  useEffect(() => {
    const s = session;
    let raf = 0, hiddenAt = 0;
    const tick = () => {
      if (document.hidden) return;
      const elapsed = performance.now() - s.since;
      if (s.phase === 'active') {
        s.t = Math.min(1, elapsed / (1000 * s.check.dur));
        needle.current?.setAttribute('transform', needleRotation(s.t));
        if (s.t >= 1) press();
      } else if (s.phase === 'receipt' && elapsed >= REST_MS) next();
      if (s.phase === 'active' || s.phase === 'receipt') raf = requestAnimationFrame(tick);
    };
    const visibility = () => {
      cancelAnimationFrame(raf);
      if (document.hidden) hiddenAt = performance.now();
      else {
        if (hiddenAt) s.since += performance.now() - hiddenAt;
        hiddenAt = 0;
        raf = requestAnimationFrame(tick);
      }
    };
    raf = requestAnimationFrame(tick);
    document.addEventListener('visibilitychange', visibility);
    return () => { cancelAnimationFrame(raf); document.removeEventListener('visibilitychange', visibility); };
  }, [session, phase, press, next]);

  const { score, best, tape, line, check, feedback, hits, record } = session;
  const ready = phase === 'ready', active = phase === 'active', done = phase === 'done';
  const keyLabel = ready ? '开始练习' : done ? '再收一封' : active ? '按下电键' : '准备下一字';
  const tip = ready ? '指针进入两根黑线间的黄区时按键。连续收五字，每字只有一次机会。'
    : done ? `${record ? '新纪录！' : ''}收到 ${hits} / 5 字　原文「${LINES[line]}」`
      : active ? `第 ${tape.length + 1} 字　进入黄区时按下` : '指针即将重新出发';
  return (
    <Overlay title="电报校验" close={onClose} action={press}>
      <section className="eev-scroll" style={paperCard({ width: wide ? 'min(660px, 100%)' : 'min(390px, 100%)',
        maxHeight: '100%', overflowY: 'auto', padding: '10px 14px 14px' })}>
        <header style={{ display: 'flex', alignItems: 'center', justifyContent: 'space-between', marginBottom: 8 }}>
          <div>
            <div style={smallLabel(C.rustDark)}>GV-07　电报所 · 练习台</div>
            <b style={{ fontFamily: FONT.title, fontSize: 20, letterSpacing: '.2em' }}>电报校验</b>
          </div>
          <button type="button" className="eev-btn" onClick={onClose} style={{ padding: '0 12px', border: `1px solid ${C.inkDim}`, fontSize: 14 }}>返回</button>
        </header>
        <div style={{ display: 'grid', alignItems: 'center', gridTemplateColumns: wide ? '44% 1fr' : '1fr', gap: 10 }}>
          <button type="button" className="eev-btn eev-touch" data-initial-focus aria-label={keyLabel}
            onPointerDown={e => { if (e.isPrimary && e.button === 0) { e.preventDefault(); press(); } }}
            onClick={e => { if (!e.detail) press(); }}
            style={enamelPlaque({ display: 'grid', justifyItems: 'center', alignContent: 'center',
              padding: '6px 10px 12px', width: '100%', borderColor: C.coalDark, cursor: 'pointer' })}>
            <SkillDial z0={check.z0} z1={check.z1} t={session.t} size={size} needle={needle} />
            <span style={{ display: 'flex', alignItems: 'center', justifyContent: 'center', minHeight: 44, gap: 10,
              width: '94%', background: C.paperLight, borderRadius: 4, boxShadow: '0 4px #998360', color: C.ink }}>
              <TelegraphKey /><b style={{ fontSize: 16, letterSpacing: '.14em' }}>{keyLabel}</b>
            </span>
          </button>
          <div>
            <div style={{ display: 'flex', justifyContent: 'space-between', fontSize: 13, color: C.inkSoft }}>
              <span>得分　<b>{score}</b></span><span>{session.persistent ? '本机' : '本次'}最高　<b>{best}</b></span>
            </div>
            <div aria-label="收报纸带" style={{ margin: '8px 0', padding: '9px 4px', display: 'flex', justifyContent: 'space-evenly',
              border: `1px dashed ${C.inkDim}`, background: `radial-gradient(${alpha(C.ink, .35)} 1.5px, transparent 1.8px) left 0 top 0/12px 8px repeat-x, ${C.cream}` }}>
              {Array.from(LINES[line], (ch, i) => (
                <span key={i} style={{ textAlign: 'center', width: '17%', letterSpacing: '.04em', fontFamily: FONT.title,
                  fontSize: 22, fontWeight: 900, color: tape[i] === false ? C.rustDark : C.ink,
                  borderBottom: `2px solid ${active && i === tape.length ? C.rust : C.rule}` }}>
                  {tape[i] ? ch : tape[i] === false ? '×' : '·'}
                </span>
              ))}
            </div>
            <div aria-live="polite" style={{ fontSize: 14, lineHeight: 1.6, minHeight: 68 }}>
              <b style={{ color: C.rustDark }}>{ready ? '点按仪表或按 E / 空格' : active ? '接收中' : feedback}</b>
              <div>{tip}</div>
            </div>
            <div style={{ fontSize: 12, lineHeight: 1.5, color: C.inkSoft, borderTop: `1px solid ${C.rule}`, paddingTop: 6 }}>
              命中 100 分，正中 150 分。连中每字加 10 分。
            </div>
          </div>
        </div>
      </section>
    </Overlay>
  );
}
