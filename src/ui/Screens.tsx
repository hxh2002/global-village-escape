/**
 * Screens.tsx — 行动简报 / 暂停 / 设置 / 结算
 * 文案取自设定集 附录A（公开内容），不出现第五至七章的内部设定。
 */
import type { AudioEngine } from '../audio/AudioEngine';
import { Mark } from './Marks';
import { review } from '../core/Playtest';
import { useEffect, useRef, useState, type CSSProperties, type ReactNode } from 'react';
import type { MatchState, Role } from '../core/GameLogic';
import { updateSettings, type Quality } from '../core/Settings';
import { Overlay } from './Overlay';
import { ControlsTable } from './MainMenu';
import { Casebook } from './Chapter';
import { progressTitle, crew } from '../core/Inquiry';
import { InquiryReport } from './InquiryDesk';
import { Station } from './Station';
import { useOrientation } from './useOrientation';
import { C, FONT, alpha, paperCard, ruledPaper, stamp, smallLabel, fmtClock, injectGlobalUIStyles, useSettings } from './theme';

function Btn({ label, sub, onClick, primary, color, autoFocus }: { label: string; sub?: string; onClick: () => void; primary?: boolean; color?: string; autoFocus?: boolean }) {
  const c = color ?? C.ink;
  return (
    <button className="eev-btn" autoFocus={autoFocus} onClick={onClick} style={{
      display: 'flex', justifyContent: sub ? 'space-between' : 'center', alignItems: 'center', gap: 12, width: '100%',
      padding: primary ? '12px 14px' : '10px 14px', border: `2px solid ${c}`, borderRadius: 2,
      background: primary ? c : 'transparent', color: primary ? C.cream : c,
      fontFamily: FONT.title, fontWeight: 900, fontSize: primary ? 17 : 15, letterSpacing: '0.1em',
      boxShadow: primary ? `inset 0 0 0 2px ${alpha(C.cream, 0.25)}` : 'none',
    }}>
      <span>{label}</span>
      {sub && <span style={{ fontFamily: FONT.body, fontWeight: 400, fontSize: 11, letterSpacing: '0.08em', opacity: 0.75 }}>{sub}</span>}
    </button>
  );
}

function Sheet({ children, width = 420, style }: { children: ReactNode; width?: number; style?: CSSProperties }) {
  return <div className="eev-anim-slide eev-scroll" onClick={e => e.stopPropagation()} style={{ ...paperCard({ width: `min(${width}px, 100%)`, padding: 0, maxHeight: '100%', overflowY: 'auto' }), ...style }}>{children}</div>;
}

function Header({ tag, title, right }: { tag: string; title: string; right?: string }) {
  return (
    <div style={{ display: 'flex', alignItems: 'stretch', borderBottom: `2px solid ${C.ink}` }}>
      <div style={{ padding: '8px 12px', background: C.ink, color: C.cream, fontFamily: FONT.title, fontWeight: 900, letterSpacing: '0.3em', fontSize: 13 }}>{tag}</div>
      <div style={{ padding: '8px 12px', flex: 1, fontFamily: FONT.title, fontWeight: 900, fontSize: 17, letterSpacing: '0.2em' }}>{title}</div>
      {right && <div style={{ padding: '8px 12px', ...smallLabel(C.inkDim), display: 'flex', alignItems: 'center', borderLeft: `1px solid ${alpha(C.ink, 0.35)}` }}>{right}</div>}
    </div>
  );
}

function Field({ k, v }: { k: string; v: ReactNode }) {
  return (
    <div style={{ display: 'flex', gap: 7, padding: '7px 0', borderBottom: `1px dashed ${alpha(C.ink, 0.3)}`, fontSize: 14, lineHeight: 1.6 }}>
      <div style={{ width: 42, flexShrink: 0, fontFamily: FONT.title, fontWeight: 900, letterSpacing: '0.2em', color: C.rustDark }}>{k}</div>
      <div style={{ flex: 1 }}>{v}</div>
    </div>
  );
}

export function LoadingScreen() {
  return (
    <div role="status" aria-live="polite" style={{ position: 'fixed', inset: 0, zIndex: 70, background: C.coalDark,
      color: C.cream, display: 'grid', placeItems: 'center', fontFamily: FONT.body }}>
      <div style={{ width: 'min(460px, 86vw, 155vh)' }}>
        <div style={{ ...smallLabel(C.cyan), marginBottom: 12 }}>GV-01　/　第七示范村 · 转运站</div>
        <Station />
        <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center', marginTop: 14 }}>
          <b style={{ fontFamily: FONT.title, fontSize: 20, letterSpacing: '0.16em' }}>逃离地球村</b>
          <span style={{ fontSize: 13 }}>正在载入站区…</span>
        </div>
      </div>
    </div>
  );
}

export function Briefing({ role, onGo, onBack }: { role: Role; onGo: () => void; onBack: () => void }) {
  const civ = role === 'civilian';
  const { h, w } = useOrientation();
  const touch = 'ontouchstart' in window || navigator.maxTouchPoints > 0 || w < 760;
  const wide = h < 460 && w >= 620;
  const move = touch ? '拖动左侧摇杆' : '用 WASD 或方向键';
  const interact = touch ? '点「交互」' : '按 E';
  const strike = touch ? '点「出手」' : '按 E';
  return (
    <Overlay title="行动简报" close={onBack}>
      <Sheet width={wide ? 810 : 480} style={{ display: 'flex', flexDirection: 'column' }}>
        <Header tag={civ ? '简报' : '巡查令'} title={civ ? '无限模式 · 平民' : '无限模式 · 监管者'} right={civ ? 'No.0087-A' : 'EDU-07'} />
        <div className="eev-scroll" style={{ overflowY: 'auto', display: 'grid', gridTemplateColumns: wide ? '2fr 3fr' : '1fr' }}>
          <div style={{ background: C.coal, color: C.cream, alignContent: 'center' }}>
            <Station depart />
            <div style={{ padding: '10px 20px', fontSize: 14, letterSpacing: '0.04em' }}>
              {civ ? '自由对抗。任选四处设施，和队友一起离站。' : '「今晚没有开往南岸的客车。」'}
            </div>
          </div>
          <div style={{ padding: wide ? '6px 12px' : '8px 20px 14px' }}>
            {civ ? <>
              <Field k="接近" v={`${move}移动。按 C 或点罗盘带路，靠近后${interact}，移动会中断操作。`} />
              <Field k="校验" v={`指针进入黄区时再${interact}。失误会发出声响。静电增强时，留意周围的监护者。`} />
              <Field k="脱身" v={touch?'在草地捡石子，再朝前扔出，靠矮墙翻越。有人倒地或被拘束时可派人救援。':'在草地按 Q 捡石子，再按 Q 扔出，V 越矮墙。R 派人救援，再按亲自去救。离场后 F 快进。'} />
              <Field k="离站" v="六处设施中完成四处，再到出口拉闸 12 秒。解救受困的队友，至少三人撤离才能取胜。" />
            </> : <>
              <Field k="巡查" v={`${move}靠近设施。${touch ? '点「点名」' : '按 Q 点名'}，可短暂标记附近走动的平民。`} />
              <Field k="封锁" v={`${touch ? '点「封锁」' : '按 R 封锁'}最近一处未完成的设施，使其停用 15 秒。`} />
              <Field k="拘束" v={`靠近目标${strike}。两次命中后再${strike}带走，送到登记桩按提示拘束。最多允许一人离站。`} />
            </>}
          </div>
        </div>
        <div style={{ padding: 14, display: 'grid', gridTemplateColumns: '2fr 1fr', gap: 10, borderTop: `1px solid ${alpha(C.ink, 0.4)}` }}>
          <Btn primary autoFocus label="开始行动" sub={touch ? undefined : 'Enter'} onClick={onGo} color={civ ? C.ink : C.coal} />
          <Btn label="返回" onClick={onBack} />
        </div>
      </Sheet>
    </Overlay>
  );
}

// ── 暂停 ────────────────────────────────────────────────────────────
export function PauseMenu({ state, saved, onResume, onSettings, onQuit }: { state:MatchState|null; saved:boolean; onResume: () => void; onSettings: () => void; onQuit: () => void }) {
  injectGlobalUIStyles();
  const [open,show]=useState(false);
  const [help,setHelp]=useState(false);
  const [quit,confirm]=useState(false);
  const chapter=state?.inquiry;
  if(help)return <Overlay title="操作说明" close={()=>setHelp(false)} pause>
    <Sheet width={620} style={{padding:18}}>
      <Btn label="返回暂停菜单" onClick={()=>setHelp(false)}/>
      <p>按一下开始操作，松手后会继续。移动会中断。点名倒计时结束前停步，就能避开扫描。</p>
      <ControlsTable compact/>
    </Sheet>
  </Overlay>;
  if(quit)return <Overlay title="退出本次行动" close={()=>confirm(false)}>
    <Sheet width={410} style={{padding:22}}>
      <b>要离开车站吗？</b>
      <p>已归档的线索会保留。本次行动无法续玩。</p>
      <Btn label="继续行动" primary onClick={onResume}/>
      <Btn label="确认退出" onClick={onQuit}/>
    </Sheet>
  </Overlay>;
  if(open)return <Overlay title="证据册" close={()=>show(false)} pause>
    <Sheet width={490} style={{padding:18}}>
      <Btn label="返回暂停菜单" onClick={()=>show(false)}/>
      {!saved&&<p>浏览器无法保存，本页仅在当前会话保留。</p>}
      <div style={{marginTop:12}}><Casebook/></div>
    </Sheet>
  </Overlay>
  return (
    <Overlay title="暂停" close={onResume} pause>
      <article className="ns-pause eev-anim-slide eev-scroll">
        <section className="ns-pause-scene">
          <small>{chapter?'第一章　/　夜班车':'第七示范村　/　转运站'}</small>
          <h2>行动暂停</h2>
          {state&&<div className="ns-stop-time"><Mark name="pause"/>{fmtClock(chapter?state.timeLeft:state.time)}</div>}
          {chapter&&<>
            <h3>{progressTitle(state.tasks,chapter)}</h3>
            <p>{crew[chapter.actor].name}　·　{crew[chapter.actor].skill}<br/>{crew[chapter.actor].detail}</p>
          </>}
        </section>
        <section className="ns-pause-options">
          <button className="eev-btn" data-initial-focus onClick={onResume}><Mark name="play"/>继续</button>
          {chapter&&<button className="eev-btn" onClick={()=>setHelp(true)}><Mark name="compass"/>操作说明</button>}
          {chapter&&<button className="eev-btn" onClick={()=>show(true)}><Mark name="ledger"/>证据册</button>}
          <button className="eev-btn" onClick={onSettings}><Mark name="settings"/>设置</button>
          {review&&chapter&&<button className="eev-btn" onClick={()=>review?.download()}>导出试玩记录　·　{review.report().actionSeconds} 秒</button>}
          <button className="eev-btn" onClick={()=>chapter?confirm(true):onQuit()}><Mark name="close"/>退出行动</button>
          {chapter&&<p>离开会保留已归档的证据。当前行动无法续玩。</p>}
        </section>
      </article>
    </Overlay>
  );
}

// ── 设置 ────────────────────────────────────────────────────────────
function Toggle({ label, note, value, onChange }: { label: string; note?: string; value: boolean; onChange: (v: boolean) => void }) {
  return (
    <button className="eev-btn ns-toggle" role="switch" aria-checked={value} onClick={()=>onChange(!value)}>
      <span><b>{label}</b>{note&&<small>{note}</small>}</span><i aria-hidden/>
    </button>
  );
}

const groups=['常用','声音','光影','风格'] as const;
export function SettingsPanel({ audio,onClose }: { audio:AudioEngine|null;onClose: () => void }) {
  const s=useSettings();
  const [tab,change]=useState<typeof groups[number]>('常用');
  const clip=useRef<ReturnType<AudioEngine['speak']>>();
  const [playing,setPlaying]=useState(false),[failed,setFailed]=useState(false);
  const volume=s.muted||!s.narration||!s.volume||tab!=='声音'?0:s.speechVolume;
  const stop=()=>{
    clip.current?.dispose();clip.current=undefined;
    setPlaying(false);
  };
  useEffect(()=>{
    const hide=()=>{if(document.hidden)stop()};
    document.addEventListener('visibilitychange',hide);
    return ()=>{document.removeEventListener('visibilitychange',hide);clip.current?.dispose()};
  },[]);
  useEffect(()=>{
    if(!volume)stop();
    else clip.current?.setVolume(volume);
  },[volume]);
  const sample=()=>{
    if(clip.current){stop();return}
    clip.current=audio?.speak('proof',volume,error=>{stop();setFailed(error)});
    setFailed(!clip.current);setPlaying(!!clip.current);
  };
  const q: { k: Quality; l: string; n: string }[] = [{ k: 'low', l: '流畅', n: '降低负载' }, { k: 'medium', l: '均衡', n: '中端手机' }, { k: 'high', l: '精细', n: '桌面' }];
  return <Overlay title="设置" close={onClose}>
    <section className="ns-preferences eev-anim-slide">
      <header><h2>设置</h2><button className="eev-btn" onClick={onClose} data-initial-focus>完成<Mark name="arrow" size={17}/></button></header>
      <nav aria-label="设置分类">{groups.map(g=>
        <button className="eev-btn" key={g} aria-pressed={tab===g} onClick={()=>change(g)}>{g}</button>)}</nav>
      <section key={tab} className="eev-scroll eev-anim-fade">
        {tab==='常用'&&<>
          <h3>画质</h3>
          <div role="radiogroup" aria-label="画质" className="ns-quality">
            {q.map(o=><button key={o.k} className="eev-btn" role="radio" aria-checked={s.quality===o.k} onClick={()=>updateSettings({quality:o.k})}>
              {o.l}<small>{o.n}</small>
            </button>)}
          </div>
          <h3>辅助功能</h3>
          <Toggle label="闪烁与闪光" note="关闭后保留静电表、边框预警与状态图标" value={s.flashes} onChange={v=>updateSettings({flashes:v})}/>
          <Toggle label="镜头震动" value={s.shake} onChange={v=>updateSettings({shake:v})}/>
          <Toggle label="新手引导与交互提示" note="显示路线、罗盘带路和操作提示" value={s.showHints} onChange={v=>updateSettings({showHints:v})}/>
        </>}
        {tab==='声音'&&<>
          <h3>总音量　{Math.round(s.volume*100)}%</h3>
          <input className="eev-range" type="range" min={0} max={1} step={0.05} value={s.volume} aria-label="音量" onChange={e=>updateSettings({volume:Number(e.target.value)})}/>
          <Toggle label="静音" value={s.muted} onChange={v=>updateSettings({muted:v})}/>
          <Toggle label="普通话对白" note="关闭后仍显示全部字幕" value={s.narration} onChange={v=>updateSettings({narration:v})}/>
          <h3>对白音量　{Math.round(s.speechVolume*100)}%</h3>
          <input className="eev-range" type="range" min={0} max={1} step={0.05} value={s.speechVolume} aria-label="对白音量"
            disabled={!s.narration} onChange={e=>updateSettings({speechVolume:Number(e.target.value)})}/>
          <button className="eev-btn ns-listen" onClick={sample} disabled={!s.narration||!s.speechVolume||s.muted||!s.volume}>
            <Mark name={playing?'pause':'sound'}/>{playing?'停止试听':'试听林秋的声音'}
          </button>
          {failed&&<p role="status">试听加载失败，请检查网络后重试。</p>}
        </>}
        {tab==='光影'&&<>
          <h3>视野与照明</h3>
          <Toggle label="有限视野" note="压暗墙后与远处的场景，保留探索记忆" value={s.vision} onChange={v=>updateSettings({vision:v})}/>
          <Toggle label="动态光影" note="控制环境光照、窗灯与反射" value={s.lights} onChange={v=>updateSettings({lights:v})}/>
          <Toggle label="自动曝光" value={s.autoExposure} onChange={v=>updateSettings({autoExposure:v})}/>
          <Toggle label="粒子特效" value={s.particles} onChange={v=>updateSettings({particles:v})}/>
          <h3>均衡与精细画质</h3>
          <Toggle label="双重 Kawase 泛光" value={s.kawaseBloom} onChange={v=>updateSettings({kawaseBloom:v})}/>
          <Toggle label="SMAA 抗锯齿" value={s.smaa} onChange={v=>updateSettings({smaa:v})}/>
        </>}
        {tab==='风格'&&<>
          <h3>绘画与胶片</h3>
          <Toggle label="雨夜油彩" note="世界笔触、靛蓝阴影与琥珀灯光" value={s.palette} onChange={v=>updateSettings({palette:v})}/>
          <Toggle label="深度描边" note="沿物体轮廓勾一圈深色线" value={s.outline} onChange={v=>updateSettings({outline:v})}/>
          <Toggle label="像素栅格" note="保留低分辨率的像素边缘" value={s.pixel} onChange={v=>updateSettings({pixel:v})}/>
          <Toggle label="去色带" value={s.dither} onChange={v=>updateSettings({dither:v})}/>
          <Toggle label="显像管效果" note="扫描线与轻微桶形畸变" value={s.crt} onChange={v=>updateSettings({crt:v})}/>
          <Toggle label="胶片颗粒" value={s.grain} onChange={v=>updateSettings({grain:v})}/>
        </>}
      </section>
    </section>
  </Overlay>;
}

// ── 结算 ────────────────────────────────────────────────────────────
export function ResultScreen({ state, series, saved, onMenu, onRetry, onSouth }: { series:{rounds:number;wins:number}; saved:boolean; state: MatchState; onMenu: () => void; onRetry: () => void; onSouth:()=>void }) {
  injectGlobalUIStyles();
  const me = state.units.find(u => u.isLocal);
  const civ = me?.role !== 'custodian';
  const o = state.outcome ?? 'draw';
  const [show, setShow] = useState(false);
  useEffect(() => {
    if(state.inquiry)return;
    const t=window.setTimeout(()=>setShow(true),900);
    return ()=>window.clearTimeout(t);
  }, [state.inquiry]);
  const label = civ
    ? { civilian_win: '行动成功', draw: '部分撤离', custodian_win: '行动失败' }[o]
    : { civilian_win: '巡查失败', draw: '部分拦截', custodian_win: '巡查完成' }[o];
  const good = civ ? o === 'civilian_win' : o === 'custodian_win';
  const stampColor = o === 'draw' ? C.olive : good ? C.rust : C.coal;
  const civs = state.units.filter(u => u.role === 'civilian');
  if(state.inquiry)return <InquiryReport state={state} saved={saved} onMenu={onMenu} onRetry={onRetry} onSouth={onSouth}/>;
  if (!show) return null;
  return (
    <Overlay title="结算" close={onMenu}>
      <Sheet width={460}>
        <Header tag={civ ? '学会记录' : '巡查报告'} title={`无限模式 · 第 ${series.rounds} 局`} right={fmtClock(state.time)} />
        <div style={{ ...ruledPaper(30, 30), padding: '14px 18px 12px 40px', position: 'relative' }}>
          <div style={{ fontFamily: FONT.title, fontWeight: 900, fontSize: 'clamp(23px, 7vw, 30px)', letterSpacing: '0.23em', margin: '4px 0 10px' }}>{label}</div>
          {civs.map(u => (
            <div key={u.id} style={{ display: 'flex', alignItems: 'baseline', gap: 10, padding: '5px 0', borderBottom: `1px dashed ${alpha(C.ink, 0.3)}`, fontSize: 14 }}>
              <span style={{ width: 70, fontWeight: 700 }}>{u.name}{u.isLocal ? ' ·你' : ''}</span>
              <span style={{ flex: 1, color: C.inkDim, fontSize: 12 }}>{['图书管理员', '电报员', '修表匠', '医务员'][u.charIndex] ?? ''}</span>
              <span style={{ fontFamily: FONT.title, fontWeight: 900, letterSpacing: '0.15em', color: u.state === 'escaped' ? C.oliveDark : C.rustDark }}>{u.state === 'escaped' ? '已撤离' : '已转运'}</span>
            </div>
          ))}
          <div style={{ display: 'grid', gridTemplateColumns: 'repeat(4,1fr)', gap: 6, marginTop: 12, textAlign: 'center' }}>
            {[['设施', `${state.tasksDone}/${state.tasksNeeded}`], ['撤离', String(state.stats.escaped)], ['救援', String(state.stats.rescues)], ['受击', String(state.stats.hits)]].map(([k, v]) => (
              <div key={k} style={{ border: `1px solid ${alpha(C.ink, 0.4)}`, padding: '6px 0', background: alpha(C.paperLight, 0.6) }}>
                <div style={{ fontFamily: FONT.mono, fontSize: 20, fontWeight: 700 }}>{v}</div>
                <div style={{ fontSize: 11, color: C.inkDim, letterSpacing: '0.2em' }}>{k}</div>
              </div>
            ))}
          </div>
          <div aria-hidden="true" className="eev-anim-stamp" style={{ position: 'absolute', right: 16, top: 16, ['--eev-rot' as string]: '-14deg', ...stamp(stampColor, -14, { fontSize: 18 }) } as CSSProperties}>{good ? '存档' : o === 'draw' ? '待查' : '注销'}</div>
        </div>
        <div style={{ padding: 14, display: 'grid', gridTemplateColumns: '1fr 1fr', gap: 10, borderTop: `1px solid ${alpha(C.ink, 0.4)}` }}>
          <Btn primary autoFocus label="下一局" sub={series.wins+' 胜 / '+series.rounds+' 局'} onClick={onRetry} />
          <Btn label="返回菜单" onClick={onMenu} />
        </div>
      </Sheet>
    </Overlay>
  );
}
