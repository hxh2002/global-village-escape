/**
 * HUD.ts — 局内HUD界面（纸面/表格工业风）
 * React组件层，脱离Three.js渲染，纯DOM+CSS
 * 民用与监护者两套布局，横竖屏自适应
 */
import React, { useEffect, useState } from 'react';
import { HEX } from '../style/palette';

// ── 设计令牌（与3D色板同源）─────────────────────────────────────
const T = {
  paper:  HEX.uiPaper,
  ink:    HEX.uiInk,
  border: HEX.uiBorder,
  dim:    HEX.uiDim,
  red:    HEX.uiRed,
  cyan:   HEX.coldCyan,
  yellow: HEX.warnYellow,
  green:  HEX.safeGreen,
};

// ── 主HUD ───────────────────────────────────────────────────────

export interface HUDState {
  role: 'civilian' | 'custodian';
  tasksTotal: number;
  tasksDone: number;
  exitA: boolean; // 出口A激活
  exitB: boolean;
  captured: number;      // 被拘束平民数
  rescued: number;
  timeLeft: number;      // 秒
  staticWarning: number; // 0-1 监护者静电预警强度
  teammates: { name: string; state: 'ok' | 'down' | 'captured' }[];
}

export function HUD({ state }: { state: HUDState }) {
  const isCiv = state.role === 'civilian';
  const [flash, setFlash] = useState(false);

  // 静电预警视觉脉冲（弱听玩家等效提示）
  useEffect(() => {
    if (state.staticWarning > 0.05) {
      const id = setInterval(() => setFlash(f => !f), 350);
      return () => clearInterval(id);
    }
    setFlash(false);
  }, [state.staticWarning > 0.05]);

  const mm = String(Math.floor(state.timeLeft / 60)).padStart(2, '0');
  const ss = String(Math.floor(state.timeLeft % 60)).padStart(2, '0');

  const card: React.CSSProperties = {
    background: `linear-gradient(180deg, ${T.paper}F2, ${T.paper}D9)`,
    border: `2px solid ${T.border}`,
    borderRadius: 4,
    color: T.ink,
    fontFamily: '"Noto Sans SC", sans-serif',
    boxShadow: '0 2px 8px rgba(0,0,0,0.35)',
  };

  const stateColor = (s: string) =>
    s === 'ok' ? T.green : s === 'down' ? T.yellow : T.red;

  return (
    <div style={{ position: 'fixed', inset: 0, pointerEvents: 'none', zIndex: 50 }}>
      {/* 顶部：计时 + 任务进度 */}
      <div style={{
        position: 'absolute', top: 8, left: '50%', transform: 'translateX(-50%)',
        ...card, padding: '6px 14px', display: 'flex', gap: 14, alignItems: 'center',
      }}>
        <span style={{ fontFamily: 'monospace', fontSize: 18, fontWeight: 700 }}>{mm}:{ss}</span>
        <span style={{ fontSize: 11, color: T.dim }}>任务</span>
        <span style={{ fontFamily: 'monospace', fontSize: 15 }}>
          {state.tasksDone}/{state.tasksTotal}
        </span>
        {[0,1,2,3].map(i => (
          <span key={i} style={{
            width: 9, height: 9, display: 'inline-block',
            background: i < state.tasksDone ? T.ink : 'transparent',
            border: `1.5px solid ${T.ink}`,
          }} />
        ))}
      </div>

      {/* 左上：阵营标识 */}
      <div style={{
        position: 'absolute', top: 8, left: 8,
        ...card, padding: '4px 10px', fontSize: 11, letterSpacing: 2,
      }}>
        {isCiv ? '平民' : '人类'}·{isCiv ? 'CIV' : 'CST'}
        <span style={{ color: isCiv ? T.ink : T.red, fontWeight: 700 }}> </span>
      </div>

      {/* 队友状态（平民显示） */}
      {isCiv && (
        <div style={{
          position: 'absolute', top: 44, left: 8,
          ...card, padding: '6px 10px', display: 'flex', flexDirection: 'column', gap: 4,
        }}>
          {state.teammates.map(t => (
            <div key={t.name} style={{ display: 'flex', alignItems: 'center', gap: 6, fontSize: 11 }}>
              <span style={{
                width: 8, height: 8, borderRadius: '50%',
                background: stateColor(t.state),
                animation: t.state !== 'ok' ? 'pulse 1s infinite' : 'none',
              }} />
              <span>{t.name}</span>
            </div>
          ))}
        </div>
      )}

      {/* 静电预警边框（监护者接近） */}
      {state.staticWarning > 0.05 && (
        <div style={{
          position: 'absolute', inset: 0,
          border: `${3 + state.staticWarning * 5}px solid ${T.cyan}`,
          opacity: flash ? 0.15 + state.staticWarning * 0.3 : 0.05 + state.staticWarning * 0.1,
          transition: 'opacity 0.3s',
        }} />
      )}

      {/* 底部：出口状态 + 拘束计数 */}
      <div style={{
        position: 'absolute', bottom: 8, left: '50%', transform: 'translateX(-50%)',
        ...card, padding: '5px 12px', display: 'flex', gap: 12, fontSize: 11, alignItems: 'center',
      }}>
        <span style={{ color: T.dim }}>出口</span>
        <span style={{ fontFamily: 'monospace', color: state.exitA ? T.green : T.dim }}>A {state.exitA ? '开' : '—'}</span>
        <span style={{ fontFamily: 'monospace', color: state.exitB ? T.green : T.dim }}>B {state.exitB ? '开' : '—'}</span>
        <span style={{ borderLeft: `1px solid ${T.border}`, paddingLeft: 12, color: T.dim }}>拘束</span>
        <span style={{ fontFamily: 'monospace', color: state.captured > 0 ? T.red : T.dim }}>{state.captured}</span>
      </div>

      {/* 监护者专属：右下扫描/封锁技能按钮（占位可点） */}
      {!isCiv && (
        <div style={{
          position: 'absolute', bottom: 60, right: 10,
          display: 'flex', flexDirection: 'column', gap: 8, pointerEvents: 'auto',
        }}>
          <SkillBtn label="点名" hint="标记奔跑者" />
          <SkillBtn label="封锁" hint="关闭闸门" />
        </div>
      )}
    </div>
  );
}

function SkillBtn({ label, hint }: { label: string; hint: string }) {
  const [cooling, setCooling] = useState(0);
  return (
    <button
      onClick={() => { if (!cooling) { setCooling(1); setTimeout(() => setCooling(0), 5000); } }}
      style={{
        ...{ background: `linear-gradient(180deg, ${T.paper}F2, ${T.paper}D9)`,
            border: `2px solid ${T.border}`, borderRadius: 4,
            width: 64, height: 64, color: T.ink, fontFamily: '"Noto Sans SC", sans-serif',
            fontSize: 13, fontWeight: 700, display: 'flex', flexDirection: 'column',
            alignItems: 'center', justifyContent: 'center', gap: 2,
            opacity: cooling ? 0.4 : 1, boxShadow: '0 2px 6px rgba(0,0,0,0.4)' } as React.CSSProperties,
      }}
    >
      <span>{label}</span>
      <span style={{ fontSize: 8, color: T.dim }}>{cooling ? '冷却中' : hint}</span>
    </button>
  );
}

// CSS动画注入（一次）
let cssInjected = false;
export function injectHUDStyles() {
  if (cssInjected) return;
  cssInjected = true;
  const style = document.createElement('style');
  style.textContent = `
    @keyframes pulse {
      0%, 100% { opacity: 1; }
      50% { opacity: 0.3; }
    }
  `;
  document.head.appendChild(style);
}
