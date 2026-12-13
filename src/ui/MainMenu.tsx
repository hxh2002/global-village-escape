import { useState, type CSSProperties, type ReactNode } from 'react';
import type { Role } from '../core/GameLogic';
import { C, FONT, alpha, paperCard, ruledPaper, enamelPlaque, smallLabel } from './theme';
import { Overlay } from './Overlay';
import { PracticeButton, Telegraph } from './Telegraph';
import { Casebook } from './Chapter';
import { InquiryDesk } from './InquiryDesk';
import type { Investigator } from '../core/Inquiry';
import { canPlayInfinite, chapters, readJournal } from '../core/NightShift';
import { FieldDesk } from './FieldDesk';
import { StationPlan } from './StationPlan';
import { TrainArt } from './TrainArt';
import './night.css';

type Tab = 'case'|'main'|'rules'|'archive'|'practice'|'field'|'study'|'endless';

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
  ['操作、救助、校验', 'E 或空格', '「交互」'],
  ['投出响片', 'Q', '「投响片」'],
  ['靠墙翻越', 'V', '「翻越」'],
  ['派人救援 / 亲自救援 / 取消', 'R', '遇险时的救援按钮'],
  ['离场快进', 'F', '「快进至结算」'],
  ['职业能力', 'X', '所选角色技能'],
  ['召集、交接原件', 'G', '召集 / 交接'],
  ['发报', 'T', '发副本'],
  ['切换中继', 'B', '点任务名'],
  ['暂停', 'Esc', '左上角暂停按钮'],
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
            <td style={{ ...cell, fontWeight: 600, overflowWrap:'anywhere' }}>{a}</td>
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
      <div style={{fontSize:15,lineHeight:1.8}}>
        你是图书管理员林秋。跟随右上角罗盘去村委后院，停下操作登记处，再到仓库和电报所查证。按 X 校订可自动通过两次校验。<br/>
        <b>把临运单或电报副本送出去，就能查明去向。</b>持有人离站时带出原件。若同伴持有，先招呼他，靠近后再取回。电报机旁持原件发报需要保持不动。发报后即使原件丢失，副本仍保留。
      </div>
      <h3 style={sectionTitle}>行动要点</h3>
      <ol style={{ margin: 0, paddingLeft: 22, fontSize: 14, lineHeight: 1.8 }}>
        <li>朝面向的空地投响片。校长若没有刚看到目标，会追查声音。靠近矮墙可消耗四分之一体力翻越，落地会发声。</li>
        <li>有人倒地或被拘束时可指派队友救援，再按一次改为自己前往。失去行动能力时可呼救。被目击入柜后立即离开可以骗校长搜空柜。</li>
        <li>查完电报后任选一处中继。信号箱预开两闸，线路台暂时切断点名，广播塔会放铃。停电时可原地等候。</li>
        <li>操作设施时会出现节奏校验，指针进入黄区时再按交互。失误会发出声响。</li>
        <li>在通电的出口拉闸约12秒，闸门开启后即可撤离。</li>
        <li>校长靠近时，静电增强，画面边缘出现预警。</li>
        <li>倒地的队友可以扶起。被拘束的队友须在倒计时结束前解救，否则将被转运。</li>
        <li>同时保住原件、副本和至少三名同伴（含自己），可以看到最完整的结局。</li>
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
  { no: '01', name: '林秋', job: '图书管理员', reason: '一位读者失踪后，发现借阅册与注销申请的时间对不上。', garb: { body: '#ECE0C8', accent: '#AE422B', kind: 'scarf' } },
  { no: '02', name: '玛拉·戴维斯', job: '电报员', reason: '被要求撤销一份自己确认无误的到站回执。', garb: { body: '#77816B', accent: '#77816B', kind: 'plain' } },
  { no: '03', name: '陈守时', job: '修表匠', reason: '经手修好的一批计时器在转运途中被无故退回，邻居因此丢了工作。', garb: { body: '#6B6050', accent: '#A45D48', kind: 'apron' } },
  { no: '04', name: '伊莱亚斯·科斯塔', job: '医务员', reason: '收到一份与实际病情对不上的转诊通知。', garb: { body: '#ECE8DC', accent: '#78B8B5', kind: 'coat' } },
];

function Archive({ onClose }: { onClose: () => void }) {
  const [section, open] = useState(3);
  return (
    <Sheet title="学会档案" code="卷 01" onClose={onClose}>
      <nav aria-label="档案分类" style={{ display: 'flex', gap: 5, marginBottom: 16 }}>
        {['站区图','学会名册','设备记录','证据册'].map((label, i) =>
          <button key={label} className="eev-btn" onClick={() => open(i)} aria-pressed={section===i}
            style={{ flex: 1, border: `1px solid ${C.coal}`, padding: '0 3px', fontWeight: 700, fontSize: 14,
              color: section===i ? C.cream : C.coal, background: section===i ? C.coal : 'transparent' }}>
            {label}
          </button>)}
      </nav>
      {section === 3 && <Casebook/>}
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
            <span style={{ fontSize: 12, color: C.cyan, letterSpacing: '0.12em' }}>教育监护单元 · 站区巡查</span>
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


type Props={
  onCase:(actor:Investigator)=>void;
  onField:(line:0|1)=>void;
  onTrainingChange:(active:boolean)=>void;
  onStart:(role:Role)=>void;
  onSettings:()=>void;
};

export function MainMenu(props:Props) {
  const [tab,setTab]=useState<Tab>('main');
  const [book]=useState(readJournal);
  const unlocked=canPlayInfinite(book);
  const back=()=>{
    if(tab==='practice')props.onTrainingChange(false);
    setTab(tab==='practice'||tab==='field'||tab==='rules'?'study':'main');
  };
  return <main className="ns-home eev-scroll">
    <TrainArt/>
    <div className="ns-veil"/>
    <nav aria-label="主菜单" className="ns-front eev-anim-fade">
      <header className="ns-row">
        <span className="ns-code"><span className="ns-emblem">07</span> 第七示范村　·　村历 87 年</span>
        <button className="ns-text" onClick={props.onSettings}>
          <svg width="21" height="21" viewBox="0 0 24 24" aria-hidden fill="none" stroke="currentColor" strokeWidth="1.6">
            <path d="M2 7h6m5 0h9M2 17h11m5 0h4"/><circle cx="10" cy="7" r="2.5"/><circle cx="16" cy="17" r="2.5"/>
          </svg>设置
        </button>
      </header>
      <section className="ns-title">
        <div className="ns-en">ESCAPE FROM THE GLOBAL VILLAGE</div>
        <h1>逃离地球村</h1>
        <div className="ns-rule"><i/>卷 一　·　夜班车</div>
      </section>
      <section className="ns-start">
        <p>林秋　/　图书管理员</p>
        <button className="ns-primary" onClick={()=>props.onCase(0)}>
          {book.runs?'重返站台':'开始故事'} <span aria-hidden><svg width="36" height="18" viewBox="0 0 36 18" fill="none" stroke="currentColor" strokeWidth="1.6"><path d="M0 9H33L25 2M33 9L25 16"/></svg></span>
        </button>
        {book.runs>0&&<button className="ns-text" onClick={()=>setTab('case')}>其他平民视角　↗</button>}
      </section>
      <footer className="ns-row">
        <div className="ns-links">
          <button className="ns-text" onClick={()=>setTab('archive')}>
            <svg aria-hidden viewBox="0 0 20 20"><path d="M4 3h13v14H4zM7 3v14M2 6h3m-3 4h3m-3 4h3M10 7h4"/></svg>证据册</button>
          <button className="ns-text" onClick={()=>setTab('study')}>
            <svg aria-hidden viewBox="0 0 20 20"><circle cx="10" cy="10" r="8"/><path d="m14 5-2.4 6.5L6 15l2.5-6.4Z"/></svg>行动练习</button>
          <button className="ns-text" onClick={()=>setTab('endless')}>
            {!unlocked&&<svg width="15" height="18" viewBox="0 0 16 18" stroke="currentColor" strokeWidth="1.45" fill="none" aria-hidden><rect x="1" y="7" width="14" height="10" rx="1"/><path d="M4 7V5a4 4 0 0 1 8 0v2M8 11v3"/></svg>}
            无限模式
          </button>
        </div>
        <span className="ns-version">试玩版　/　2.7.0</span>
      </footer>
    </nav>
    {tab==='case'&&book.runs>0&&<InquiryDesk enter={props.onCase} close={back}/>}
    {tab==='rules'&&<RulesSheet onClose={back}/>}
    {tab==='archive'&&<Archive onClose={back}/>}
    {tab==='field'&&<FieldDesk onStart={props.onField} onClose={back}/>}
    {tab==='practice'&&<Telegraph onClose={back}/>}
    {tab==='study'&&<Sheet title="行动练习" code="学会" onClose={back}>
      <div className="ns-stack">
        <button className="eev-btn" style={enamelPlaque()} onClick={()=>setTab('rules')}>行动规则　/　操作与取证</button>
        <button className="eev-btn" style={enamelPlaque()} onClick={()=>setTab('field')}>站区实习　/　熟悉两条路线</button>
        <PracticeButton onClick={()=>{setTab('practice');props.onTrainingChange(true)}}/>
      </div>
    </Sheet>}
    {tab==='endless'&&<Sheet title="无限模式" code="番外" onClose={back}>
      {unlocked?<div className="ns-stack">
        <p>自由对抗　·　每局重新布置巡查路线，连玩会累计本轮胜场，返回菜单后重置。完成任意四处设施，三人以上撤离即为平民获胜。</p>
        <button className="eev-btn" style={enamelPlaque()} onClick={()=>props.onStart('civilian')}>平民　/　协力离站</button>
        <button className="eev-btn" style={enamelPlaque()} onClick={()=>props.onStart('custodian')}>监管者　/　夜间巡查</button>
      </div>:<>
        <h3 style={{fontFamily:FONT.title}}>通关第三章《旧站台》后解锁</h3>
        <p style={{lineHeight:1.8}}>解锁后可在自由对抗中扮演平民或监管者。当前试玩版收录第一章。</p>
        <div className="ns-route">{chapters.map((name,i)=><div key={name}><b>0{i+1}　{name}</b><br/>{book.cleared>i?'已结案':i?'待开放':'可调查'}</div>)}</div>
      </>}
    </Sheet>}
  </main>
}
