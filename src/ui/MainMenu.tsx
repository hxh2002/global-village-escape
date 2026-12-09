/**
 * MainMenu.tsx — 主菜单覆盖层（绘制在 3D 演示场景之上）
 * 证据册封面 + 电报式开场 + 阵营入口；「行动规则」「新明学会名册」以纸页浮层打开。
 * 文案取自设定集 附录A 与 §4.1/§4.2 的公开内容，不含任何内部设定。
 */
import { useEffect, useRef, useState, type CSSProperties, type ReactNode } from 'react';
import type { Role } from '../core/GameLogic';
import { C, FONT, alpha, paperCard, ruledPaper, stamp, enamelPlaque, backdrop, smallLabel, injectGlobalUIStyles } from './theme';
import { useOrientation } from './useOrientation';

const INTRO = [
  '村历87年。第七示范村。',
  '今晚，最后一班客车已经离站。新明学会的四名成员仍在车站附近。他们想查一份没有寄到家里的通知。',
  '选择平民，与队友完成行动并撤离；或选择人类阵营的监护者，巡查设施、阻止未经许可的行动。',
];
const INTRO_LEN = INTRO.reduce((n, p) => n + p.length, 0);

type Tab = 'main' | 'rules' | 'roster';

// ── 打字机 ───────────────────────────────────────────────────────────
function useTypewriter(total: number, cps: number): [number, () => void] {
  const [n, setN] = useState(0);
  useEffect(() => {
    if (n >= total) return;
    const id = window.setTimeout(() => setN(v => Math.min(total, v + 1)), 1000 / cps);
    return () => window.clearTimeout(id);
  }, [n, total, cps]);
  return [n, () => setN(total)];
}

function Telegram() {
  const reduced = typeof window !== 'undefined' && window.matchMedia?.('(prefers-reduced-motion: reduce)').matches;
  const [n, skip] = useTypewriter(INTRO_LEN, reduced ? 10000 : 38);
  let left = n;
  const done = n >= INTRO_LEN;
  return (
    <div onClick={skip} role="note" aria-label={INTRO.join('')}
      style={{ ...paperCard({ padding: 0, cursor: done ? 'default' : 'pointer' }), overflow: 'hidden' }}>
      <div style={{ display: 'flex', alignItems: 'stretch', borderBottom: `1px solid ${alpha(C.ink, 0.5)}`, fontSize: 11 }}>
        <div style={{ padding: '5px 10px', background: alpha(C.rust, 0.85), color: C.cream, fontFamily: FONT.title, fontWeight: 900, letterSpacing: '0.3em' }}>电报</div>
        <div style={{ padding: '5px 10px', flex: 1, ...smallLabel(C.inkDim), display: 'flex', alignItems: 'center' }}>TELEGRAM · 第七示范村电报所</div>
        <div style={{ padding: '5px 10px', borderLeft: `1px solid ${alpha(C.ink, 0.35)}`, ...smallLabel(C.inkDim), display: 'flex', alignItems: 'center' }}>No.0087</div>
      </div>
      <div aria-hidden="true" style={{ ...ruledPaper(24, 26), padding: '6px 14px 10px 36px', fontSize: 14, lineHeight: '24px', minHeight: 24 * 5 + 16 }}>
        {INTRO.map((p, i) => {
          const show = p.slice(0, Math.max(0, left));
          left -= p.length;
          if (!show && i > 0) return null;
          const typingHere = !done && left < 0 && left + p.length >= 0;
          return (
            <p key={i} style={{ margin: 0, fontWeight: i === 0 ? 700 : 400, letterSpacing: i === 0 ? '0.12em' : '0.02em' }}>
              {show}{typingHere && <span className="eev-caret">▍</span>}
            </p>
          );
        })}
      </div>
    </div>
  );
}

// ── 封面 ─────────────────────────────────────────────────────────────
function LedgerCover({ compact }: { compact: boolean }) {
  const corner = (pos: CSSProperties, clip: string): CSSProperties => ({
    position: 'absolute', width: 34, height: 34, background: `linear-gradient(135deg, ${C.rust}, ${C.rustDark})`, clipPath: clip, opacity: 0.9, ...pos,
  });
  return (
    <div style={{
      position: 'relative', borderRadius: '3px 8px 8px 3px', padding: compact ? '18px 18px 18px 40px' : '26px 26px 26px 50px',
      background:
        'repeating-linear-gradient(45deg, rgba(255,255,255,0.03) 0 2px, transparent 2px 4px),' +
        'repeating-linear-gradient(-45deg, rgba(0,0,0,0.07) 0 2px, transparent 2px 4px),' +
        'radial-gradient(ellipse at 30% 20%, #4A5A4C 0%, #34413A 55%, #232C27 100%)',
      boxShadow: '0 14px 34px rgba(0,0,0,0.6), inset 0 0 0 1px rgba(0,0,0,0.5), inset 0 0 30px rgba(0,0,0,0.35)',
    }}>
      {/* 书脊 */}
      <div aria-hidden="true" style={{
        position: 'absolute', left: 0, top: 0, bottom: 0, width: compact ? 24 : 30, borderRadius: '3px 0 0 3px',
        background: 'linear-gradient(90deg, #1C241F 0%, #2C3730 60%, #1E2621 100%)',
        borderRight: `1px dashed ${alpha(C.paper, 0.35)}`,
      }} />
      <div aria-hidden="true" style={corner({ right: 0, top: 0, borderTopRightRadius: 8 }, 'polygon(0 0, 100% 0, 100% 100%)')} />
      <div aria-hidden="true" style={corner({ right: 0, bottom: 0, borderBottomRightRadius: 8 }, 'polygon(100% 0, 100% 100%, 0 100%)')} />

      <div style={{ ...paperCard({ padding: compact ? '14px 16px' : '20px 24px', textAlign: 'center' }), position: 'relative' }}>
        <div style={{ ...smallLabel(C.inkDim, { fontSize: 11, letterSpacing: '0.3em', textTransform: 'none' }), fontFamily: FONT.body }}>村历87年 · 第七示范村</div>
        <div style={{ height: 1, background: alpha(C.ink, 0.4), margin: '8px 0 10px' }} />
        <h1 style={{
          margin: 0, fontFamily: FONT.title, fontWeight: 900, color: C.ink,
          fontSize: compact ? 'clamp(34px, 11vw, 46px)' : 'clamp(40px, 5.2vw, 60px)', letterSpacing: '0.14em', textIndent: '0.14em', lineHeight: 1.1,
          textShadow: `1px 1px 0 ${alpha(C.paperLight, 0.8)}`,
        }}>逃离地球村</h1>
        <div style={{ ...smallLabel(C.rustDark, { fontSize: compact ? 10 : 12, letterSpacing: '0.24em', marginTop: 8 }) }}>Escape from the Global Village</div>
        <div style={{ display: 'flex', justifyContent: 'space-between', marginTop: 12, ...smallLabel(C.inkDim, { fontSize: 10 }) }}>
          <span>卷 一</span><span>行动记录册</span><span>GV-01</span>
        </div>
      </div>
    </div>
  );
}

// ── 菜单按钮 ─────────────────────────────────────────────────────────
function RoleButton({ title, sub, tag, dark, onClick, autoFocus }: { title: string; sub: string; tag: string; dark: boolean; onClick: () => void; autoFocus?: boolean }) {
  return (
    <button type="button" className="eev-btn" onClick={onClick} autoFocus={autoFocus} style={{
      display: 'flex', alignItems: 'stretch', width: '100%', minHeight: 64, textAlign: 'left', padding: 0, overflow: 'hidden', borderRadius: 3,
      ...(dark
        ? { background: `linear-gradient(180deg, ${C.coal}, ${C.coalDark})`, color: C.cream, border: `1px solid ${alpha(C.cream, 0.55)}`, boxShadow: '0 6px 16px rgba(0,0,0,0.45)' }
        : paperCard()),
    }}>
      <span style={{
        width: 46, flex: 'none', display: 'flex', alignItems: 'center', justifyContent: 'center',
        background: dark ? alpha(C.cyan, 0.22) : alpha(C.olive, 0.85), color: dark ? C.cyan : C.cream,
        borderRight: `1px solid ${dark ? alpha(C.cyan, 0.5) : alpha(C.ink, 0.4)}`,
        fontFamily: FONT.title, fontWeight: 900, fontSize: 15, writingMode: 'vertical-rl', letterSpacing: '0.3em',
      }}>{tag}</span>
      <span style={{ flex: 1, padding: '10px 14px', display: 'flex', flexDirection: 'column', justifyContent: 'center', gap: 3 }}>
        <span style={{ fontSize: 18, fontWeight: 800, letterSpacing: '0.1em' }}>{title}</span>
        <span style={{ fontSize: 12, letterSpacing: '0.15em', color: dark ? alpha(C.cream, 0.7) : C.inkDim }}>{sub}</span>
      </span>
      <span aria-hidden="true" style={{ alignSelf: 'center', padding: '0 14px', fontSize: 20, opacity: 0.6 }}>→</span>
    </button>
  );
}

function SmallButton({ label, onClick }: { label: string; onClick: () => void }) {
  return (
    <button type="button" className="eev-btn" onClick={onClick} style={{
      ...enamelPlaque({ padding: '10px 6px', borderRadius: 4 }), flex: 1, minHeight: 48, fontSize: 14, fontWeight: 600, letterSpacing: '0.08em', whiteSpace: 'nowrap',
    }}>{label}</button>
  );
}

// ── 浮层：规则 / 名册 ─────────────────────────────────────────────────
function Sheet({ title, code, onClose, children }: { title: string; code: string; onClose: () => void; children: ReactNode }) {
  const closeRef = useRef<HTMLButtonElement>(null);
  useEffect(() => {
    closeRef.current?.focus();
    const k = (e: KeyboardEvent) => { if (e.key === 'Escape') { e.stopPropagation(); onClose(); } };
    window.addEventListener('keydown', k);
    return () => window.removeEventListener('keydown', k);
  }, [onClose]);
  return (
    <div className="eev-anim-fade" style={backdrop({ zIndex: 30, alignItems: 'flex-start' })} onClick={onClose}>
      <div role="dialog" aria-modal="true" aria-label={title} className="eev-anim-slide eev-scroll" onClick={e => e.stopPropagation()}
        style={{ ...paperCard({ width: 'min(720px, 100%)', margin: 'auto 0', padding: 0 }), userSelect: 'text' }}>
        <div style={{ display: 'flex', alignItems: 'center', gap: 10, padding: '10px 14px', borderBottom: `2px solid ${C.ink}`, position: 'sticky', top: 0, background: C.paperLight, zIndex: 1 }}>
          <span style={smallLabel(C.rustDark)}>{code}</span>
          <h2 style={{ margin: 0, flex: 1, fontFamily: FONT.title, fontSize: 20, fontWeight: 900, letterSpacing: '0.18em' }}>{title}</h2>
          <button ref={closeRef} type="button" className="eev-btn" onClick={onClose} style={{
            padding: '8px 14px', minHeight: 40, border: `1px solid ${C.ink}`, borderRadius: 3, fontSize: 14, background: alpha(C.paper, 0.6),
          }}>返回</button>
        </div>
        <div style={{ padding: '14px 16px 18px' }}>{children}</div>
      </div>
    </div>
  );
}

const sectionTitle: CSSProperties = { margin: '14px 0 6px', fontSize: 13, fontWeight: 800, letterSpacing: '0.2em', color: C.rustDark, borderBottom: `1px solid ${alpha(C.ink, 0.3)}`, paddingBottom: 3 };

const CONTROLS: [string, string, string][] = [
  ['移动', 'W A S D / 方向键', '左侧摇杆（左半屏任意处按下）'],
  ['奔跑', '按住 Shift', '按住「奔跑」'],
  ['交互 · 出手', 'E 或 空格', '「交互」/「出手」'],
  ['点名（人类）', 'Q', '「点名」'],
  ['封锁（人类）', 'R', '「封锁」'],
  ['暂停', 'Esc', '右上角暂停按钮'],
];

export function ControlsTable({ compact = false }: { compact?: boolean }) {
  const cell: CSSProperties = { padding: compact ? '4px 6px' : '6px 8px', borderBottom: `1px solid ${alpha(C.ink, 0.2)}`, fontSize: compact ? 12 : 13, verticalAlign: 'top' };
  return (
    <table style={{ width: '100%', borderCollapse: 'collapse', border: `1px solid ${alpha(C.ink, 0.5)}` }}>
      <thead>
        <tr style={{ background: alpha(C.ink, 0.08) }}>
          {['操作', '键鼠', '触屏'].map(h => <th key={h} style={{ ...cell, textAlign: 'left', fontWeight: 800, letterSpacing: '0.15em', borderBottom: `1px solid ${alpha(C.ink, 0.5)}` }}>{h}</th>)}
        </tr>
      </thead>
      <tbody>
        {CONTROLS.map(([a, k, t]) => (
          <tr key={a}>
            <td style={{ ...cell, fontWeight: 600, whiteSpace: 'nowrap' }}>{a}</td>
            <td style={{ ...cell, fontFamily: FONT.mono, fontSize: compact ? 11 : 12 }}>{k}</td>
            <td style={cell}>{t}</td>
          </tr>
        ))}
      </tbody>
    </table>
  );
}

function RulesSheet({ onClose }: { onClose: () => void }) {
  return (
    <Sheet title="行动规则" code="附 · 甲" onClose={onClose}>
      <div style={{ display: 'grid', gridTemplateColumns: 'repeat(auto-fit, minmax(240px, 1fr))', gap: 10 }}>
        <div style={{ padding: 10, border: `1px solid ${alpha(C.ink, 0.4)}`, borderLeft: `4px solid ${C.olive}`, background: alpha(C.paperLight, 0.6) }}>
          <div style={{ fontWeight: 800, letterSpacing: '0.2em', marginBottom: 4 }}>平民</div>
          <div style={{ fontSize: 14, lineHeight: 1.7 }}>完成4处设施操作，开启出口。帮助被拘束的队友，尽可能多人撤离。</div>
        </div>
        <div style={{ padding: 10, border: `1px solid ${alpha(C.ink, 0.4)}`, borderLeft: `4px solid ${C.coal}`, background: alpha(C.paperLight, 0.6) }}>
          <div style={{ fontWeight: 800, letterSpacing: '0.2em', marginBottom: 4 }}>人类</div>
          <div style={{ fontSize: 14, lineHeight: 1.7 }}>巡查任务设施，追踪并拘束未经许可进入的平民，阻止其撤离。</div>
        </div>
      </div>

      <h3 style={sectionTitle}>行动要点</h3>
      <ol style={{ margin: 0, paddingLeft: 22, fontSize: 14, lineHeight: 1.8 }}>
        <li>场内有6处设施，任意完成4处后，两处出口通电。</li>
        <li>操作设施时会出现节奏校验：指针进入黄色区域时按下。失误会发出声响。</li>
        <li>在通电的出口拉闸约12秒，闸门开启后即可撤离。</li>
        <li>监护者靠近时，「静电」仪表指针上扬、格数增加，画面边缘出现预警。</li>
        <li>倒地的队友可以扶起；被拘束的队友须在倒计时结束前解救，否则将被转运。</li>
        <li>结算：撤离3–4人，平民胜；2人，平局；0–1人，人类阵营胜。</li>
      </ol>

      <h3 style={sectionTitle}>操作</h3>
      <ControlsTable />
    </Sheet>
  );
}

// ── 名册 ─────────────────────────────────────────────────────────────
type Garb = { body: string; accent: string; kind: 'scarf' | 'plain' | 'apron' | 'coat' | 'unit' };

function Silhouette({ g, size = 64 }: { g: Garb; size?: number }) {
  const tall = g.kind === 'unit';
  const s = size / 64;
  const head = tall ? 12 : 14;
  return (
    <div aria-hidden="true" style={{
      width: 56 * s, height: size, flex: 'none', position: 'relative', borderRadius: 3,
      background: `linear-gradient(180deg, ${alpha(C.coal, 0.18)} 0%, ${alpha(C.coal, 0.32)} 100%)`,
      border: `1px solid ${alpha(C.ink, 0.35)}`, overflow: 'hidden',
    }}>
      <div style={{ position: 'absolute', left: '50%', bottom: 2 * s, width: 40 * s, height: 6 * s, marginLeft: -20 * s, borderRadius: '50%', background: 'rgba(0,0,0,0.25)' }} />
      {/* 躯干 */}
      <div style={{
        position: 'absolute', left: '50%', bottom: 4 * s, width: (tall ? 30 : 34) * s, height: (tall ? 40 : 34) * s, marginLeft: -(tall ? 15 : 17) * s,
        background: g.body, clipPath: 'polygon(18% 0, 82% 0, 100% 100%, 0 100%)', borderRadius: 2,
        boxShadow: 'inset 0 -6px 0 rgba(0,0,0,0.15)',
      }} />
      {g.kind === 'apron' && <div style={{ position: 'absolute', left: '50%', bottom: 4 * s, width: 18 * s, height: 26 * s, marginLeft: -9 * s, background: g.accent }} />}
      {g.kind === 'coat' && <div style={{ position: 'absolute', left: '50%', bottom: 4 * s, width: 3 * s, height: 30 * s, marginLeft: -1.5 * s, background: g.accent }} />}
      {g.kind === 'unit' && <div style={{ position: 'absolute', left: '50%', bottom: 26 * s, width: 10 * s, height: 16 * s, marginLeft: -5 * s, background: C.cream, clipPath: 'polygon(0 0, 100% 0, 50% 100%)' }} />}
      {/* 头 */}
      <div style={{
        position: 'absolute', left: '50%', bottom: (tall ? 44 : 38) * s, width: head * s, height: (tall ? 15 : 14) * s, marginLeft: -head / 2 * s,
        borderRadius: tall ? 3 * s : '50%', background: tall ? C.coalDark : '#B39C7C', border: tall ? `1px solid ${alpha(C.cream, 0.6)}` : undefined,
      }}>
        {tall && <div style={{ position: 'absolute', left: 2 * s, right: 2 * s, top: 6 * s, height: 2 * s, background: C.cyan }} />}
      </div>
      {g.kind === 'scarf' && <div style={{ position: 'absolute', left: '50%', bottom: 34 * s, width: 20 * s, height: 6 * s, marginLeft: -10 * s, background: g.accent, borderRadius: 2 }} />}
      {g.kind === 'scarf' && <div style={{ position: 'absolute', left: '50%', bottom: 22 * s, width: 5 * s, height: 13 * s, marginLeft: 3 * s, background: g.accent }} />}
    </div>
  );
}

const MEMBERS: { name: string; job: string; reason: string; garb: Garb; no: string }[] = [
  { no: '01', name: '林秋', job: '图书管理员', reason: '一位读者失踪后，发现借阅册与注销申请的时间对不上。', garb: { body: '#ECE0C8', accent: '#3A4E6A', kind: 'scarf' } },
  { no: '02', name: '玛拉·戴维斯', job: '电报员', reason: '被要求撤销一份自己确认无误的到站回执。', garb: { body: '#77816B', accent: '#77816B', kind: 'plain' } },
  { no: '03', name: '陈守时', job: '修表匠', reason: '经手修好的一批计时器在转运途中被无故退回，邻居因此丢了工作。', garb: { body: '#6B6050', accent: '#A45D48', kind: 'apron' } },
  { no: '04', name: '伊莱亚斯·科斯塔', job: '医务员', reason: '收到一份与实际病情对不上的转诊通知。', garb: { body: '#ECE8DC', accent: '#78B8B5', kind: 'coat' } },
];

function RosterSheet({ onClose }: { onClose: () => void }) {
  return (
    <Sheet title="新明学会名册" code="附 · 乙" onClose={onClose}>
      <p style={{ margin: '0 0 10px', fontSize: 13, lineHeight: 1.7, color: C.inkSoft }}>
        第七示范村分会。地方读书学习小组，活动包括朗读、旧书整理、识字辅导与社区公益。成员之间早有职业或邻里联系。
      </p>
      <div style={{ display: 'grid', gridTemplateColumns: 'repeat(auto-fit, minmax(260px, 1fr))', gap: 10 }}>
        {MEMBERS.map(m => (
          <div key={m.no} style={{ ...ruledPaper(22, 0), display: 'flex', gap: 10, padding: 10, border: `1px solid ${alpha(C.ink, 0.45)}`, position: 'relative' }}>
            <Silhouette g={m.garb} />
            <div style={{ minWidth: 0 }}>
              <div style={{ display: 'flex', alignItems: 'baseline', gap: 8 }}>
                <span style={smallLabel(C.rustDark)}>No.{m.no}</span>
                <span style={{ fontSize: 16, fontWeight: 800, letterSpacing: '0.06em' }}>{m.name}</span>
              </div>
              <div style={{ fontSize: 12, color: C.inkDim, letterSpacing: '0.15em', margin: '2px 0 4px' }}>{m.job}</div>
              <div style={{ fontSize: 13, lineHeight: 1.6 }}>{m.reason}</div>
            </div>
          </div>
        ))}
      </div>

      <h3 style={sectionTitle}>巡查记录 · 已登记监护设备</h3>
      <div style={{
        display: 'flex', gap: 12, padding: 12, background: `linear-gradient(180deg, ${C.coal}, ${C.coalDark})`, color: C.cream,
        border: `1px solid ${alpha(C.cream, 0.5)}`, borderLeft: `4px solid ${C.cyan}`,
      }}>
        <Silhouette g={{ body: '#26313A', accent: C.cyan, kind: 'unit' }} size={76} />
        <div style={{ minWidth: 0 }}>
          <div style={{ display: 'flex', alignItems: 'baseline', gap: 8, flexWrap: 'wrap' }}>
            <span style={{ fontSize: 18, fontWeight: 800, letterSpacing: '0.1em' }}>「校长」</span>
            <span style={{ fontSize: 12, color: C.cyan, letterSpacing: '0.12em' }}>教育监护单元 · 人类阵营</span>
          </div>
          <div style={{ fontSize: 13, lineHeight: 1.7, marginTop: 4, color: alpha(C.cream, 0.88) }}>
            当地人对一台区域教育与监护设备的称呼。长期在学校礼堂办公，也会在邻近运输站协助处置未经授权的人员。讲话简洁，尊重程序，能准确记得预约与手续。
          </div>
          <div style={{ fontSize: 13, marginTop: 6, fontFamily: FONT.title, color: C.paper }}>「请出示出入证。」</div>
        </div>
      </div>
    </Sheet>
  );
}

// ── 主组件 ───────────────────────────────────────────────────────────
export function MainMenu(props: { onStart: (role: Role) => void; onSettings: () => void }): JSX.Element {
  injectGlobalUIStyles();
  const { onStart, onSettings } = props;
  const { portrait, w, safe } = useOrientation();
  const [tab, setTab] = useState<Tab>('main');
  const compact = portrait || w < 900;
  const back = () => setTab('main');

  const menu = (
    <nav aria-label="主菜单" className="eev-anim-slide" style={{ display: 'flex', flexDirection: 'column', gap: 10, width: portrait ? '100%' : 340, flex: 'none', animationDelay: '0.15s' }}>
      <div style={{ ...smallLabel(alpha(C.cream, 0.7)), marginBottom: 2 }}>选择身份 · SELECT</div>
      <RoleButton title="以平民身份行动" sub="潜入 · 操作设施 · 撤离" tag="平民" dark={false} onClick={() => onStart('civilian')} autoFocus />
      <RoleButton title="以人类阵营巡查" sub="巡查 · 追踪 · 拘束" tag="人类" dark onClick={() => onStart('custodian')} />
      <div style={{ display: 'flex', gap: 8, marginTop: 6 }}>
        <SmallButton label="行动规则" onClick={() => setTab('rules')} />
        <SmallButton label="学会名册" onClick={() => setTab('roster')} />
        <SmallButton label="设置" onClick={onSettings} />
      </div>
    </nav>
  );

  return (
    <div className="eev-root eev-scroll" style={{
      position: 'fixed', inset: 0, zIndex: 20, pointerEvents: 'auto', overflowY: 'auto', fontFamily: FONT.body, color: C.cream,
      background: portrait
        ? `linear-gradient(180deg, ${alpha(C.shadow, 0.55)} 0%, transparent 30%, ${alpha(C.shadow, 0.35)} 55%, ${alpha(C.shadow, 0.9)} 100%)`
        : `radial-gradient(ellipse at 62% 45%, transparent 0%, ${alpha(C.shadow, 0.2)} 40%, ${alpha(C.shadow, 0.85)} 100%), linear-gradient(90deg, ${alpha(C.shadow, 0.55)} 0%, transparent 55%)`,
    }}>
      <div style={{
        minHeight: '100%', display: 'flex', flexDirection: portrait ? 'column' : 'row',
        alignItems: portrait ? 'stretch' : 'center', justifyContent: portrait ? 'flex-start' : 'space-between',
        gap: portrait ? 14 : 32,
        padding: `${safe.top + (portrait ? 18 : 22)}px ${safe.right + (portrait ? 16 : 40)}px ${safe.bottom + 34}px ${safe.left + (portrait ? 16 : 40)}px`,
        maxWidth: portrait ? 520 : 1180, margin: '0 auto',
      }}>
        <div className="eev-anim-slide" style={{ display: 'flex', flexDirection: 'column', gap: 14, width: portrait ? '100%' : 'min(520px, 52vw)' }}>
          <LedgerCover compact={compact} />
          <Telegram />
        </div>
        {portrait && <div style={{ flex: 1, minHeight: 4 }} />}
        {menu}
      </div>

      <div style={{ position: 'fixed', right: safe.right + 14, bottom: safe.bottom + 10, ...smallLabel(alpha(C.cream, 0.55)), pointerEvents: 'none' }}>GV-01 · v1.0</div>
      <div aria-hidden="true" style={{ position: 'fixed', left: safe.left + 14, bottom: safe.bottom + 10, ...stamp(alpha(C.cream, 0.4), -3, { fontSize: 10, padding: '1px 6px', borderWidth: 2, mixBlendMode: 'normal' }), pointerEvents: 'none' }}>
        示范村
      </div>

      {tab === 'rules' && <RulesSheet onClose={back} />}
      {tab === 'roster' && <RosterSheet onClose={back} />}
    </div>
  );
}
