import { useState, type CSSProperties, type ReactNode } from 'react';
import type { Role } from '../core/GameLogic';
import { C, FONT, alpha, ruledPaper, enamelPlaque, smallLabel, useSettings } from './theme';
import { Overlay } from './Overlay';
import { PracticeButton, Telegraph } from './Telegraph';
import { Casebook } from './Chapter';
import { InquiryDesk } from './InquiryDesk';
import type { Investigator } from '../core/Inquiry';
import { canPlayInfinite, chapters, readJournal } from '../core/NightShift';
import { FieldDesk } from './FieldDesk';
import { StationPlan } from './StationPlan';
import { Wardrobe } from './Wardrobe';
import { TrainArt } from './TrainArt';
import { Mark, Crest, Portrait } from './Marks';
import { updateSettings } from '../core/Settings';
import './night.css';
import './station-ui.css';
import './departure.css';
import masthead from '../art/plates/masthead.webp';

type Tab = 'wardrobe'|'case'|'main'|'rules'|'archive'|'practice'|'field'|'study'|'endless';

// ── 浮层：规则 / 名册 ─────────────────────────────────────────────────
function Sheet({ title, code, onClose, children }: { title: string; code: string; onClose: () => void; children: ReactNode }) {
  return (
    <Overlay title={title} close={onClose}>
      <section className="ns-sheet eev-anim-slide">
        <header><small>{code}</small><h2>{title}</h2>
          <button data-initial-focus type="button" className="eev-btn" onClick={onClose}>返回<Mark name="close" size={15}/></button>
        </header>
        <div className="ns-paper eev-scroll">{children}</div>
      </section>
    </Overlay>
  );
}

const sectionTitle: CSSProperties = { margin: '14px 0 6px', fontSize: 13, fontWeight: 800, letterSpacing: '0.2em', color: C.rustDark, borderBottom: `1px solid ${alpha(C.ink, 0.3)}`, paddingBottom: 3 };

const CONTROLS: [string, string, string][] = [
  ['移动', 'W A S D / 方向键', '拖动左下方摇杆'],
  ['沿路线行走 / 停步', 'C', '点罗盘，手动移动可中断'],
  ['查看新线索','N','点右上角的记录'],
  ['奔跑', '按住 Shift', '按住「奔跑」'],
  ['操作、救助、校验', 'E 或空格', '「交互」'],
  ['捡起或扔出石子', 'Q', '「捡石子」「扔石子」'],
  ['靠墙翻越', 'V', '「翻越」'],
  ['派人救援 / 亲自救援 / 取消', 'R', '遇险时的救援按钮'],
  ['离场快进', 'F', '「快进至结算」'],
  ['职业能力', 'X', '所选角色技能'],
  ['召集、交接原件', 'G', '召集 / 交接'],
  ['发副本或请持有人发报', 'T', '发报按钮'],
  ['切换目标', 'B', '点任务名'],
  ['寻人手记','J','点手记，看经过、人物和拾记'],
  ['地图与分工','M','点地图'],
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
        刘师傅去车站修电机，一夜没回家。你有八分钟查清他的去向。上东楼二层看名单，进乙仓找交接单。两份齐了，去电报所查签收。队友会分头调查、接电、救人。点地图可选自己要做的事。<br/>
        <b>把交接单带回学校，或把核对过的地址发给刘老师。</b>持有人离站时会带出原件。同伴拿着原件时，按 T 请他去发报，或按 G 召集，再靠近交接。持原件站在电报机旁可以抄发，移动会中断。学校收到副本后，原件即使被扣也还留有记录。
      </div>
      <h3 style={sectionTitle}>行动要点</h3>
      <ol style={{ margin: 0, paddingLeft: 22, fontSize: 14, lineHeight: 1.8 }}>
        <li>靠近草地上的石子按一次捡起，再按一次朝行进方向扔出，最远九米。石子撞墙会反弹，落回草地后可再捡。校长若没有刚看到目标，会追查声音。靠近矮墙可消耗四分之一体力翻越，落地会发声。</li>
        <li>有人倒地或被拘束时可指派队友救援，再按一次改为自己前往。失去行动能力时可呼救。被目击入柜后立即离开可以骗校长搜空柜。</li>
        <li>三处电源任选一处，开局就能接。信号箱预开两闸，西泵房地下室暂时切断点名，广播塔会放铃。停电时可原地等候。</li>
        <li>操作设施时会出现节奏校验，指针进入黄区时再按交互。失误会发出声响。</li>
        <li>在通电的出口拉闸约12秒，闸门开启后即可撤离。</li>
        <li>校长靠近时静电增强。听到点名后，在倒计时结束前停步或躲进柜子，可以避开扫描。</li>
        <li>倒地的队友可以扶起。被拘束的队友须在倒计时结束前解救，否则将被转运。</li>
        <li>把原件和副本都送到学校，刘老师既能提前打电话，也有盖章的凭据。谁能回来，也会改变清晨的对话。</li>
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
      <nav className="ns-file-tabs" aria-label="档案分类">
        {['站区图','学会名册','设备记录','证据册'].map((label,i)=>
          <button key={label} className="eev-btn" onClick={e=>{open(i);e.currentTarget.closest('.ns-paper')?.scrollTo(0,0)}} aria-pressed={section===i}>{label}</button>)}
      </nav>
      {section === 3 && <Casebook/>}
      {section === 0 && <StationPlan />}
      {section === 1 && <>
      <p style={{ margin: '0 0 10px', fontSize: 13, lineHeight: 1.7, color: C.inkSoft }}>
        第七示范村分会。地方读书学习小组，活动包括朗读、旧书整理、识字辅导与社区公益。成员之间早有职业或邻里联系。
      </p>
      <div style={{ display: 'grid', gridTemplateColumns: 'repeat(auto-fit, minmax(min(100%, 260px), 1fr))', gap: 10 }}>
        {MEMBERS.map((m,i) => (
          <div key={m.no} style={{ ...ruledPaper(22, 0), display: 'flex', gap: 10, padding: 10, border: `1px solid ${alpha(C.ink, 0.45)}`, position: 'relative' }}>
            <Portrait index={i}/>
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
  onSouth:()=>void;
  onPlatform:()=>void;
  onCase:(actor:Investigator)=>void;
  onField:(line:0|1)=>void;
  onTrainingChange:(active:boolean)=>void;
  onStart:(role:Role)=>void;
  onSettings:()=>void;
};

export function ArcadeLink(){
  return <a className="term-arcade" href="./arcade/">
    <span aria-hidden="true">
      <svg viewBox="0 0 20 18" width="32" height="29" shapeRendering="crispEdges" fill="currentColor">
        <path d="M5 1h10v1h2v2h1v9h-2v2H4v-2H2V4h1V2h2z"/>
        <path fill="#0b2535" d="M4 5h5v4H4zm7 0h5v4h-5zM4 13h12v1H4z"/>
        <path fill="#ffcf68" d="M8 2h4v2H8zM4 10h3v2H4zm9 0h3v2h-3z"/>
        <path d="M5 15h3v1H6v1H3v-1h2zm7 0h3v1h2v1h-3v-1h-2z"/>
      </svg>
    </span>
    <b>像素夜班车</b><small>4V1 即玩</small><Mark name="arrow" size={19}/>
  </a>
}

export function MainMenu(props:Props) {
  const [tab,setTab]=useState<Tab>('main');
  const [book]=useState(readJournal);
  const unlocked=canPlayInfinite(book);
  const south=book.cleared>=1;
  const third=book.cleared>=2;
  const journey=third?(book.board?'继续旧站台':unlocked?'重访旧站台':'前往旧站台'):
    south?(book.south?'继续南岸':'前往南岸'):book.runs?'重返站台':'开始故事';
  const prefs=useSettings();
  const back=()=>{
    if(tab==='practice')props.onTrainingChange(false);
    setTab(tab==='practice'||tab==='field'||tab==='rules'?'study':'main');
  };
  return <main className="ns-home eev-scroll">
    <TrainArt/>
    <div className="ns-veil"/>
    <nav aria-label="主菜单" className="ns-front eev-anim-fade">
      <header className="term-top">
        <span className="terminus"><Crest/>第七示范村</span>
        <div className="head-tools">
          <button className="eev-btn" aria-label="衣装" onClick={()=>setTab('wardrobe')} title="衣装"><Mark name="coat"/><span>衣装</span></button>
          <button className="eev-btn" aria-label={prefs.muted?'打开声音':'静音'} title={prefs.muted?'打开声音':'静音'}
            onClick={()=>updateSettings({muted:!prefs.muted})}><Mark name={prefs.muted?'mute':'sound'}/></button>
          <button className="eev-btn" onClick={props.onSettings} aria-label="设置" title="设置"><Mark name="settings"/></button>
        </div>
      </header>
      <div className="term-body">
        <section className="train-title">
          <h1><img src={masthead} alt="逃离地球村" draggable={false}/></h1>
          <span lang="en">Escape from the Global Village</span>
        </section>
        <section className="ticket-desk" aria-label="选择旅程">
          <button className="boarding-pass eev-btn" onClick={third?props.onPlatform:south?props.onSouth:()=>props.onCase(0)} aria-label={journey}>
            <span className="pass-no" aria-hidden><span>第</span>{third?'三':south?'二':'一'}<span>章</span></span>
            <span className="pass-body"><small>{third?'泵房的回音':south?'沿河路七号':'夜班车'}</small><b>{journey}</b></span>
            <span className="pass-go"><Mark name="play" size={23}/></span>
          </button>
          {third?<div className="term-cast term-return">
            <button className="eev-btn" onClick={()=>setTab('case')}>一　重返站台</button>
            <button className="eev-btn" onClick={props.onSouth}>二　{book.south?'继续南岸':'重访南岸'}</button>
          </div>:book.runs>0&&<button className="term-cast eev-btn" onClick={()=>setTab('case')}><Mark name="group"/>{south?'第一章　重返站台':'换一位同行者'}<Mark name="arrow" size={17}/></button>}
          <div className="term-links">
            <button className="eev-btn" onClick={()=>setTab('archive')}><Mark name="ledger" size={19}/>证据册</button>
            <button className="eev-btn" onClick={()=>setTab('study')}><Mark name="compass" size={19}/>行动练习</button>
            <button className="eev-btn" onClick={()=>setTab('endless')}><Mark name={unlocked?'infinity':'lock'} size={18}/>无限模式</button>
          </div>
        </section>
      </div>
      <footer className="term-bottom">
        <span className="term-date">村历 87 年　十月二十日<span aria-hidden>✧</span> 21:52</span>
        <ArcadeLink/>
      </footer>
    </nav>
    {tab==='wardrobe'&&<Wardrobe close={back}/>}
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
        <p style={{lineHeight:1.8}}>解锁后可在自由对抗中扮演平民或监管者。第一章带回交接单或发出电报，即可前往南岸。</p>
        <div className="ns-route">{chapters.map((name,i)=><div key={name}><b>0{i+1}　{name}</b><br/>{book.cleared>i?'已结案':book.cleared===i?'可调查':'待解锁'}</div>)}</div>
      </>}
    </Sheet>}
  </main>
}
