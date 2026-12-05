/**
 * MainMenu.tsx — 主菜单界面
 * 公共服务终端 × 私人证据册 双重视觉
 * 竖屏优先布局，适配横屏
 */
import React, { useState } from 'react';
import { HEX } from '../style/palette';
import { injectHUDStyles } from './HUD';

const T = {
  paper:  HEX.uiPaper,
  ink:    HEX.uiInk,
  border: HEX.uiBorder,
  dim:    HEX.uiDim,
  red:    HEX.uiRed,
  cyan:   HEX.coldCyan,
  yellow: HEX.warnYellow,
  shadow: HEX.deepShadow,
};

export function MainMenu({ onStart, onHowTo }: {
  onStart: (role: 'civilian' | 'custodian') => void;
  onHowTo: () => void;
}) {
  const [tab, setTab] = useState<'main' | 'howto' | 'roster'>('main');
  injectHUDStyles();

  const frame: React.CSSProperties = {
    width: '100vw', height: '100vh',
    background: `linear-gradient(180deg, ${T.shadow} 0%, #1E2530 55%, #10141A 100%)`,
    display: 'flex', flexDirection: 'column', alignItems: 'center',
    fontFamily: '"Noto Sans SC", sans-serif', position: 'relative', overflow: 'hidden',
  };

  const card: React.CSSProperties = {
    background: `linear-gradient(180deg, ${T.paper}F5, ${T.paper}E0)`,
    border: `3px solid ${T.border}`,
    borderRadius: 6, color: T.ink,
    boxShadow: '0 4px 16px rgba(0,0,0,0.5)',
  };

  return (
    <div style={frame}>
      {/* 标题：证据册封面风 */}
      <div style={{ marginTop: '8vh', textAlign: 'center' }}>
        <div style={{
          ...card, padding: '28px 36px', transform: 'rotate(-0.5deg)',
        }}>
          <div style={{ fontSize: 11, color: T.dim, letterSpacing: 4, marginBottom: 8 }}>
            村历87年 · 第七示范村
          </div>
          <h1 style={{ fontSize: 34, fontWeight: 900, letterSpacing: 6, margin: 0 }}>
            逃离地球村
          </h1>
          <div style={{ fontSize: 10, color: T.dim, marginTop: 10, letterSpacing: 1 }}>
            ESCAPE FROM THE GLOBAL VILLAGE
          </div>
          <div style={{
            borderTop: `1px dashed ${T.border}`, marginTop: 12, paddingTop: 8,
            fontSize: 11, color: T.dim,
          }}>
            新明学会 · 读书记录（存档）
          </div>
        </div>
      </div>

      {/* 装饰：终端扫描线氛围 */}
      <div style={{
        position: 'absolute', top: 0, left: 0, right: 0, bottom: 0,
        background: 'repeating-linear-gradient(180deg, transparent 0 3px, rgba(0,0,0,0.03) 3px 4px)',
        pointerEvents: 'none',
      }} />

      {/* 主菜单按钮 */}
      {tab === 'main' && (
        <div style={{ marginTop: '6vh', display: 'flex', flexDirection: 'column', gap: 14, width: 'min(320px, 80vw)' }}>
          <MenuBtn primary label="选择平民" sub="潜入 · 查证 · 撤离" onClick={() => onStart('civilian')} />
          <MenuBtn primary label="选择人类阵营" sub="巡查 · 追踪 · 拘束" onClick={() => onStart('custodian')} color={T.red} />
          <MenuBtn label="行动规则" sub="对局说明" onClick={onHowTo} />
          <MenuBtn label="成员名册" sub="新明学会" onClick={() => setTab('roster')} />
        </div>
      )}

      {/* 规则页 */}
      {tab === 'howto' && (
        <div style={{ ...card, marginTop: '5vh', padding: 20, width: 'min(340px, 85vw)', maxHeight: '50vh', overflowY: 'auto' }}>
          <h2 style={{ fontSize: 16, borderBottom: `2px solid ${T.border}`, paddingBottom: 6 }}>行动规则</h2>
          <p style={{ fontSize: 12, lineHeight: 1.8, marginTop: 10 }}>
            <b>平民</b>：四名成员夜间进入转运站。完成 6 处设施操作中的任意 4 处，
            两个撤离出口即进入可启动状态。被拘束的队友可以被救援。
            逃出 3—4 人为胜，2 人平局。
          </p>
          <p style={{ fontSize: 12, lineHeight: 1.8, marginTop: 8 }}>
            <b>人类阵营</b>：巡查任务设施，追踪未经许可的平民并予以拘束。
            当剩余可行动平民不超过 1 人时获胜。
          </p>
          <p style={{ fontSize: 11, color: T.dim, marginTop: 10 }}>
            接收器静电增强代表监护设备正在接近——声音与画面边缘同时提示。
          </p>
          <MenuBtn label="返回" onClick={() => setTab('main')} small />
        </div>
      )}

      {/* 名册页 */}
      {tab === 'roster' && (
        <div style={{ ...card, marginTop: '5vh', padding: 20, width: 'min(340px, 85vw)' }}>
          <h2 style={{ fontSize: 16, borderBottom: `2px solid ${T.border}`, paddingBottom: 6 }}>新明学会·成员</h2>
          {[
            ['林秋', '图书管理员', '借阅册上少了一个名字'],
            ['玛拉·戴维斯', '电报员', '一份被要求撤销的回执'],
            ['陈守时', '修表匠', '被退回的计时器'],
            ['伊莱亚斯·科斯塔', '医务员', '对不上的转诊单'],
          ].map(([n, job, hook]) => (
            <div key={n} style={{
              display: 'flex', alignItems: 'baseline', gap: 8,
              padding: '8px 0', borderBottom: `1px dashed ${T.border}`,
            }}>
              <b style={{ fontSize: 13, width: 90 }}>{n}</b>
              <span style={{ fontSize: 11, color: T.dim, flex: 1 }}>{job}</span>
              <span style={{ fontSize: 10, color: T.dim, fontStyle: 'italic' }}>{hook}</span>
            </div>
          ))}
          <MenuBtn label="返回" onClick={() => setTab('main')} small />
        </div>
      )}

      {/* 底部版本信息 */}
      <div style={{
        position: 'absolute', bottom: 16, fontSize: 10, color: '#5A6470',
        letterSpacing: 2, fontFamily: 'monospace',
      }}>
        GV-01 · ART BUILD 0.2
      </div>
    </div>
  );
}

function MenuBtn({ label, sub, onClick, primary, small, color }: {
  label: string; sub?: string; onClick: () => void;
  primary?: boolean; small?: boolean; color?: string;
}) {
  const [hover, setHover] = useState(false);
  const T2 = { ink: HEX.uiInk, border: HEX.uiBorder, paper: HEX.uiPaper, dim: HEX.uiDim };
  return (
    <button
      onClick={onClick}
      onMouseEnter={() => setHover(true)}
      onMouseLeave={() => setHover(false)}
      style={{
        background: hover
          ? `linear-gradient(180deg, ${color ?? T2.ink}33, ${color ?? T2.ink}22)`
          : 'rgba(255,255,255,0.06)',
        border: `2px solid ${color ?? (primary ? T2.ink : T2.border)}`,
        borderRadius: 4,
        padding: small ? '8px 16px' : '14px 20px',
        color: color ?? T2.ink,
        fontFamily: 'inherit',
        fontSize: small ? 12 : 16,
        fontWeight: primary ? 800 : 500,
        letterSpacing: 4,
        cursor: 'pointer',
        display: 'flex', justifyContent: 'space-between', alignItems: 'baseline',
        transform: hover ? 'translateX(4px)' : 'none',
        transition: 'all 0.15s ease',
        backdropFilter: 'blur(2px)',
      } as React.CSSProperties}
    >
      <span>{label}</span>
      {sub && <span style={{ fontSize: 9, letterSpacing: 1, opacity: 0.65 }}>{sub}</span>}
    </button>
  );
}
