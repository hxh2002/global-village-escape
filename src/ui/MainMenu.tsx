/**
 * MainMenu.tsx — 主菜单覆盖层（绘制在 3D 演示场景之上）
 * 证据册封面 + 电报式开场 + 阵营入口；「行动规则」「新明学会名册」以纸页浮层打开。
 * 文案取自设定集 附录A 与 §4.1/§4.2 的公开内容，不含任何内部设定。
 */
import { useState, type CSSProperties, type ReactNode } from 'react';
import type { Role } from '../core/GameLogic';
import { C, FONT, alpha, paperCard, ruledPaper, stamp, enamelPlaque, smallLabel, injectGlobalUIStyles } from './theme';
import { useOrientation } from './useOrientation';
import { Overlay } from './Overlay';
import { Station } from './Station';
import { PracticeButton, Telegraph } from './Telegraph';
import { InquiryDesk } from './InquiryDesk';
import type { Investigator } from '../core/Inquiry';
import { FieldDesk } from './FieldDesk';
import { StationPlan } from './StationPlan';

type Tab = 'case' | 'main' | 'rules' | 'archive' | 'practice' | 'field';

function Telegram() {
  return (
    <div role="note" style={paperCard({ overflow: 'hidden' })}>
      <div style={{ display: 'flex', alignItems: 'center', gap: 8, borderBottom: `1px solid ${alpha(C.ink, 0.5)}` }}>
        <b style={{ padding: '5px 12px', background: C.rustDark, color: C.cream, letterSpacing: '0.18em', fontSize: 12 }}>电报</b>
        <span style={smallLabel(C.inkSoft)}>第七示范村电报所</span>
        <span style={smallLabel(C.inkSoft, { marginLeft: 'auto', marginRight: 14 })}>No.0087</span>
      </div>
      <div style={{ ...ruledPaper(24, 21), padding: '0 16px 9px 30px', fontSize: 14, lineHeight: '24px' }}>
        末班车已离站。新明学会的四名成员仍在站外，想查一份没有寄到家里的通知。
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
      position: 'relative', borderRadius: '3px 8px 8px 3px', padding: compact ? '12px 12px 12px 30px' : '20px 20px 20px 42px',
      background:
        'repeating-linear-gradient(45deg, rgba(255,255,255,0.03) 0 2px, transparent 2px 4px),' +
        'repeating-linear-gradient(-45deg, rgba(0,0,0,0.07) 0 2px, transparent 2px 4px),' +
        'radial-gradient(ellipse at 30% 20%, #1e3a35 0%, #142820 55%, #0a1a16 100%)',
      boxShadow: '0 14px 34px rgba(0,0,0,0.6), inset 0 0 0 1px rgba(0,0,0,0.5), inset 0 0 30px rgba(0,0,0,0.35)',
    }}>
      {/* 书脊 */}
      <div aria-hidden="true" style={{
        position: 'absolute', left: 0, top: 0, bottom: 0, width: compact ? 20 : 28, borderRadius: '3px 0 0 3px',
        background: 'linear-gradient(90deg, #0a1612 0%, #132220 60%, #0c1a16 100%)',
        borderRight: `1px dashed ${alpha(C.paper, 0.35)}`,
      }} />
      <div aria-hidden="true" style={corner({ right: 0, top: 0, borderTopRightRadius: 8 }, 'polygon(0 0, 100% 0, 100% 100%)')} />
      <div aria-hidden="true" style={corner({ right: 0, bottom: 0, borderBottomRightRadius: 8 }, 'polygon(100% 0, 100% 100%, 0 100%)')} />

      <div style={{ ...paperCard({ padding: compact ? '12px' : '16px 20px', textAlign: 'center', containerType: 'inline-size' }), position: 'relative' }}>
        <div style={{ ...smallLabel(C.inkDim, { fontSize: 11, letterSpacing: '0.3em', textTransform: 'none' }), fontFamily: FONT.body }}>村历87年 · 第七示范村</div>
        <div style={{ height: 1, background: alpha(C.ink, 0.4), margin: '8px 0 10px' }} />
        <h1 style={{
          margin: 0, fontFamily: FONT.title, fontWeight: 900, color: C.ink,
          fontSize: 'min(17cqw, 64px)', letterSpacing: '0.14em', textIndent: '0.14em', lineHeight: 1.1,
          textShadow: `1px 1px 0 ${alpha(C.paperLight, 0.8)}`,
        }}>逃离地球村</h1>
        <div style={{ ...smallLabel(C.rustDark, { fontSize: 'clamp(8px, 4.3cqw, 13px)', letterSpacing: '0.12em', margin: '6px 0 12px' }) }}>Escape from the Global Village</div>
        <Station />
        <div style={{ display: 'flex', justifyContent: 'space-between', marginTop: 10, ...smallLabel(C.inkDim, { fontSize: 10 }) }}>
          <span>卷 一</span><span>行动证据册</span><span>GV-01</span>
        </div>
      </div>
    </div>
  );
}

// ── 菜单按钮 ─────────────────────────────────────────────────────────
function RoleButton({ title, sub, tag, dark, onClick }: { title: string; sub: string; tag: string; dark: boolean; onClick: () => void }) {
  return (
    <button type="button" className="eev-btn" onClick={onClick} style={{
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
        <span style={{ fontSize: 'clamp(16px, 2vw, 18px)', fontWeight: 800, letterSpacing: '0.06em' }}>{title}</span>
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
  return (
    <Overlay title={title} close={onClose}>
      <div className="eev-anim-slide eev-scroll"
        style={{ ...paperCard({ width: 'min(720px, 100%)', margin: 'auto 0', maxHeight: '100%', overflowY: 'auto' }), userSelect: 'text' }}>
        <div style={{ display: 'flex', alignItems: 'center', gap: 10, padding: '10px 14px', borderBottom: `2px solid ${C.ink}`, position: 'sticky', top: 0, background: C.paperLight, zIndex: 1 }}>
          <span style={smallLabel(C.rustDark)}>{code}</span>
          <h2 style={{ margin: 0, flex: 1, fontFamily: FONT.title, fontSize: 20, fontWeight: 900, letterSpacing: '0.18em' }}>{title}</h2>
          <button autoFocus type="button" className="eev-btn" onClick={onClose} style={{
            padding: '8px 14px', minHeight: 44, border: `1px solid ${C.ink}`, borderRadius: 3, fontSize: 14, background: alpha(C.paper, 0.6),
          }}>返回</button>
        </div>
        <div style={{ padding: '14px 16px 18px' }}>{children}</div>
      </div>
    </Overlay>
  );
}

const sectionTitle: CSSProperties = { margin: '14px 0 6px', fontSize: 13, fontWeight: 800, letterSpacing: '0.2em', color: C.rustDark, borderBottom: `1px solid ${alpha(C.ink, 0.3)}`, paddingBottom: 3 };

const CONTROLS: [string, string, string][] = [
  ['移动', 'W A S D / 方向键', '拖动左下方摇杆'],
  ['奔跑', '按住 Shift', '按住「奔跑」'],
  ['交互 · 出手', 'E 或 空格', '「交互」/「出手」'],
  ['投出响片', 'Q', '「投响片」'],
  ['靠墙翻越', 'V', '「翻越」'],
  ['派人救援 / 亲自救援 / 取消', 'R', '遇险时的救援按钮'],
  ['离场快进', 'F', '「快进至结算」'],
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
      <div style={{ display: 'grid', gridTemplateColumns: 'repeat(auto-fit, minmax(min(100%, 240px), 1fr))', gap: 10 }}>
        <div style={{ padding: 10, border: `1px solid ${alpha(C.ink, 0.4)}`, borderLeft: `4px solid ${C.olive}`, background: alpha(C.paperLight, 0.6) }}>
          <div style={{ fontWeight: 800, letterSpacing: '0.2em', marginBottom: 4 }}>平民</div>
          <div style={{ fontSize: 14, lineHeight: 1.7 }}>完成4处设施操作，开启出口。帮助被拘束的队友，尽可能多人撤离。</div>
        </div>
        <div style={{ padding: 10, border: `1px solid ${alpha(C.ink, 0.4)}`, borderLeft: `4px solid ${C.coal}`, background: alpha(C.paperLight, 0.6) }}>
          <div style={{ fontWeight: 800, letterSpacing: '0.2em', marginBottom: 4 }}>人类阵营 · 监护者</div>
          <div style={{ fontSize: 14, lineHeight: 1.7 }}>巡查任务设施，追踪并拘束未经许可进入的平民，阻止其撤离。</div>
        </div>
      </div>

      <h3 style={sectionTitle}>行动要点</h3>
      <ol style={{ margin: 0, paddingLeft: 22, fontSize: 14, lineHeight: 1.8 }}>
        <li>朝面向的空地投响片。校长若没有刚看到目标，会追查声音。靠近矮墙可消耗四分之一体力翻越，落地会发声。</li>
        <li>有人倒地或被拘束时可指派队友救援，再按一次改为自己前往。失去行动能力时可呼救。被目击入柜后立即离开可以骗校长搜空柜。</li>
        <li>场内有6处设施，任意完成4处后，两处出口通电。</li>
        <li>操作设施时会出现节奏校验，指针进入黄区时再按交互。失误会发出声响。</li>
        <li>在通电的出口拉闸约12秒，闸门开启后即可撤离。</li>
        <li>监护者靠近时，「静电」仪表指针上扬、格数增加，画面边缘出现预警。</li>
        <li>倒地的队友可以扶起。被拘束的队友须在倒计时结束前解救，否则将被转运。</li>
        <li>撤离3–4人，平民胜。撤离2人，平局。撤离0–1人，人类阵营胜。</li>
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

function Archive({ onClose }: { onClose: () => void }) {
  const [section, open] = useState(0);
  return (
    <Sheet title="档案馆" code="附 · 乙" onClose={onClose}>
      <nav aria-label="档案分类" style={{ display: 'flex', gap: 5, marginBottom: 16 }}>
        {['站区图','学会名册','设备记录'].map((label, i) =>
          <button key={label} className="eev-btn" onClick={() => open(i)} aria-pressed={section===i}
            style={{ flex: 1, border: `1px solid ${C.coal}`, padding: '0 3px', fontWeight: 700, fontSize: 14,
              color: section===i ? C.cream : C.coal, background: section===i ? C.coal : 'transparent' }}>
            {label}
          </button>)}
      </nav>
      {section === 0 && <StationPlan />}
      {section === 1 && <>
      <p style={{ margin: '0 0 10px', fontSize: 13, lineHeight: 1.7, color: C.inkSoft }}>
        第七示范村分会。地方读书学习小组，活动包括朗读、旧书整理、识字辅导与社区公益。成员之间早有职业或邻里联系。
      </p>
      <div style={{ display: 'grid', gridTemplateColumns: 'repeat(auto-fit, minmax(min(100%, 260px), 1fr))', gap: 10 }}>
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

      </>}
      {section === 2 && <>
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
      </>}
    </Sheet>
  );
}

// ── 主组件 ───────────────────────────────────────────────────────────
export function MainMenu(props: { onCase:(actor:Investigator)=>void; loading: boolean; onField: (line:0|1)=>void; onStart: (role: Role) => void; onSettings: () => void; onTrainingChange?: (active: boolean) => void }): JSX.Element {
  injectGlobalUIStyles();
  const { onStart, onSettings } = props;
  const { portrait: vertical, w, h, safe } = useOrientation();
  const portrait = vertical || w < 650;
  const shallow = !portrait && h < 500;
  const smallScreen = portrait && h < 735;
  const [tab, setTab] = useState<Tab>('main');
  const compact = portrait || w < 900;
  const back = () => {
    if (tab === 'practice') props.onTrainingChange?.(false);
    setTab('main');
  };

  const menu = (
    <nav aria-label="主菜单" className="eev-anim-slide" style={{ display: 'flex', flexDirection: 'column', gap: 10, width: portrait ? '100%' : w < 900 ? '44%' : 340, flex: 'none', animationDelay: '0.04s' }}>
      <div aria-live="polite" style={{ ...smallLabel(C.cream), marginBottom: 2, textShadow:'0 1px 4px #000', background:alpha(C.coalDark,.86), padding:'6px 9px', alignSelf:'start' }}>{props.loading ? '选择身份　/　正在载入站区…' : '选择身份　/　单人行动　4 对 1'}</div>
      <button className="eev-btn" onClick={()=>setTab('case')} style={enamelPlaque({display:'flex',alignItems:'center',gap:12,padding:'9px 14px',borderColor:C.warn})}>
        <span style={smallLabel(C.warn)}>卷 一</span><b style={{fontFamily:FONT.title,fontSize:20,letterSpacing:'.22em'}}>夜班车</b>
        <span style={{fontSize:13,marginLeft:'auto',color:C.warn}}>取证行动　→</span>
      </button>
      <RoleButton title="以平民身份行动" sub="潜入 · 操作设施 · 撤离" tag="平民" dark={false} onClick={() => onStart('civilian')} />
      <RoleButton title="以监护者身份巡查" sub="巡查 · 追踪 · 拘束" tag="人类" dark onClick={() => onStart('custodian')} />
      <button className="eev-btn" style={enamelPlaque({ display:'flex', gap:10, alignItems:'center', padding:'4px 12px',
          border:'1px solid '+C.warn, fontSize:15, letterSpacing:'.1em' })} onClick={()=>setTab('field')}>
        <svg aria-hidden="true" width="42" height="28" viewBox="0 0 42 28" fill="none" stroke="currentColor" strokeWidth="2">
          <path d="M2 6l12-4 14 4 12-4v20l-12 4-14-4-12 4zm12-4v20m14 4V6M5 19l6-7 13 4 11-8"/>
        </svg>
        <b>站区实习</b><span style={{...smallLabel(C.warn), marginLeft:'auto',fontSize:12}}>双线跑图　→</span>
      </button>
      <PracticeButton onClick={() => { props.onTrainingChange?.(true); setTab('practice'); }} />
      <div style={{ display: 'flex', gap: 8 }}>
        <SmallButton label="行动规则" onClick={() => setTab('rules')} />
        <SmallButton label="档案馆" onClick={() => setTab('archive')} />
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
      {props.loading && <div aria-hidden="true" style={{position:'absolute', inset:0, overflow:'hidden', zIndex:-1,
        background:'linear-gradient(168deg, #13232b, #27454a 54%, #0b1c22)'}}>
        <div style={{position:'absolute',bottom:'4%',left:portrait?'-70%':'-7%',width:portrait?'235%':'114%',opacity:.33}}>
          <Station />
        </div>
      </div>}
      <div style={{
        minHeight: '100%', display: 'flex', flexDirection: portrait ? 'column' : 'row',
        alignItems: portrait ? 'stretch' : 'center', justifyContent: portrait ? 'flex-start' : 'space-between',
        gap: smallScreen ? 2 : portrait ? 12 : w < 900 ? 16 : 32,
        padding: `${safe.top + (portrait ? 18 : shallow ? 8 : 22)}px ${safe.right + (portrait || w < 900 ? 16 : 40)}px ${safe.bottom + (smallScreen ? 12 : 34)}px ${safe.left + (portrait || w < 900 ? 16 : 40)}px`,
        maxWidth: portrait ? 520 : 1180, margin: '0 auto',
      }}>
        <div className="eev-anim-slide" style={{ display: 'flex', flexDirection: 'column', gap: 10, minWidth: 0, width: portrait ? '100%' : 'min(500px, 50vw)', maxWidth: smallScreen ? 'min(310px, 42vh)' : undefined, margin: smallScreen ? '0 auto' : undefined }}>
          <LedgerCover compact={compact || shallow} />
          {!shallow && !smallScreen && (!portrait||h>910) && <Telegram />}
        </div>
        {portrait && <div style={{ flex: 1, minHeight: 4 }} />}
        {menu}
      </div>

      {!smallScreen && <div style={{ position: 'absolute', right: safe.right + 14, bottom: safe.bottom + 10, ...smallLabel(alpha(C.cream, 0.55)), pointerEvents: 'none' }}>GV-01 · v2.4.0</div>}
      {!smallScreen && <div aria-hidden="true" style={{ position: 'absolute', left: safe.left + 14, bottom: safe.bottom + 10, ...stamp(alpha(C.cream, 0.4), -3, { fontSize: 10, padding: '1px 6px', borderWidth: 2, mixBlendMode: 'normal' }), pointerEvents: 'none' }}>
        示范村
      </div>}

      {tab==='case' && <InquiryDesk enter={props.onCase} close={back}/>}
      {tab === 'rules' && <RulesSheet onClose={back} />}
      {tab === 'archive' && <Archive onClose={back} />}
      {tab === 'field' && <FieldDesk onStart={props.onField} onClose={back} />}
      {tab === 'practice' && <Telegraph onClose={back} />}
    </div>
  );
}
