/**
 * Screens.tsx — 行动简报 / 暂停 / 设置 / 结算
 * 文案取自设定集 附录A（公开内容），不出现第五至七章的内部设定。
 */
import { useEffect, useState, type CSSProperties, type ReactNode } from 'react';
import type { MatchState, Role } from '../core/GameLogic';
import { updateSettings, type Quality } from '../core/Settings';
import { C, FONT, alpha, paperCard, ruledPaper, stamp, backdrop, smallLabel, fmtClock, injectGlobalUIStyles, useSettings } from './theme';

function Btn({ label, sub, onClick, primary, color, autoFocus }: { label: string; sub?: string; onClick: () => void; primary?: boolean; color?: string; autoFocus?: boolean }) {
  const c = color ?? C.ink;
  return (
    <button className="eev-btn" autoFocus={autoFocus} onClick={onClick} style={{
      display: 'flex', justifyContent: 'space-between', alignItems: 'baseline', gap: 12, width: '100%',
      padding: primary ? '14px 18px' : '10px 16px', border: `2px solid ${c}`, borderRadius: 2,
      background: primary ? c : 'transparent', color: primary ? C.cream : c,
      fontFamily: FONT.title, fontWeight: 900, fontSize: primary ? 18 : 15, letterSpacing: '0.22em',
      boxShadow: primary ? `inset 0 0 0 2px ${alpha(C.cream, 0.25)}` : 'none',
    }}>
      <span>{label}</span>
      {sub && <span style={{ fontFamily: FONT.body, fontWeight: 400, fontSize: 11, letterSpacing: '0.08em', opacity: 0.75 }}>{sub}</span>}
    </button>
  );
}

function Sheet({ children, width = 420, style }: { children: ReactNode; width?: number; style?: CSSProperties }) {
  return <div className="eev-anim-slide" onClick={e => e.stopPropagation()} style={{ ...paperCard({ width: `min(${width}px, 100%)`, padding: 0, overflow: 'hidden' }), ...style }}>{children}</div>;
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
    <div style={{ display: 'flex', gap: 10, padding: '7px 0', borderBottom: `1px dashed ${alpha(C.ink, 0.3)}`, fontSize: 14, lineHeight: 1.6 }}>
      <div style={{ width: 52, flexShrink: 0, fontFamily: FONT.title, fontWeight: 900, letterSpacing: '0.2em', color: C.rustDark }}>{k}</div>
      <div style={{ flex: 1 }}>{v}</div>
    </div>
  );
}

// ── 行动简报 ────────────────────────────────────────────────────────
export function Briefing({ role, onGo, onBack }: { role: Role; onGo: () => void; onBack: () => void }) {
  injectGlobalUIStyles();
  const civ = role === 'civilian';
  useEffect(() => {
    const k = (e: KeyboardEvent) => { if (e.code === 'Enter' || e.code === 'Space') { e.preventDefault(); onGo(); } if (e.code === 'Escape') onBack(); };
    window.addEventListener('keydown', k); return () => window.removeEventListener('keydown', k);
  }, [onGo, onBack]);
  return (
    <div className="eev-root eev-anim-fade" style={backdrop()}>
      <Sheet width={460}>
        <Header tag={civ ? '简报' : '巡查令'} title={civ ? '第一场行动' : '夜间巡查任务'} right={civ ? 'No.0087-A' : 'EDU-07'} />
        <div style={{ ...ruledPaper(30, 30), padding: '12px 18px 16px 40px', position: 'relative' }}>
          {civ ? <>
            <Field k="地点" v="第七示范村转运站。" />
            <Field k="目标" v="取得调度与去向记录，开启撤离路线。" />
            <Field k="注意" v="站内仍有监护人员活动。不要与其他成员失去联系。" />
            <Field k="要领" v="六处设施中完成任意四处，两处出口通电；到闸箱拉闸后即可撤离。倒地的队友可以扶起，被拘束的队友可以解救。" />
          </> : <>
            <Field k="地点" v="第七示范村转运站及邻接街区。" />
            <Field k="任务" v="巡查任务设施，追踪并拘束未经许可进入的平民，阻止其撤离。" />
            <Field k="权限" v="「点名」：对周围区域发出检查指令，标出正在走动的人员。「封锁」：暂时关闭附近一处设施。" />
            <Field k="程序" v="出手两次可使人员失能；带往临时登记桩办理拘束。" />
          </>}
          <div aria-hidden="true" className="eev-anim-stamp" style={{ position: 'absolute', right: 18, top: 14, ['--eev-rot' as string]: '-12deg', ...stamp(civ ? C.rust : C.coal, -12, { fontSize: 20 }) } as CSSProperties}>{civ ? '机密' : '核准'}</div>
        </div>
        <div style={{ padding: 14, display: 'grid', gap: 10, borderTop: `1px solid ${alpha(C.ink, 0.4)}` }}>
          <Btn primary autoFocus label="开始行动" sub="Enter" onClick={onGo} color={civ ? C.ink : C.coal} />
          <Btn label="返回" onClick={onBack} />
        </div>
      </Sheet>
    </div>
  );
}

// ── 暂停 ────────────────────────────────────────────────────────────
export function PauseMenu({ onResume, onSettings, onQuit }: { onResume: () => void; onSettings: () => void; onQuit: () => void }) {
  injectGlobalUIStyles();
  useEffect(() => {
    const k = (e: KeyboardEvent) => { if (e.code === 'Escape' || e.code === 'KeyP') { e.preventDefault(); onResume(); } };
    window.addEventListener('keydown', k); return () => window.removeEventListener('keydown', k);
  }, [onResume]);
  return (
    <div className="eev-root eev-anim-fade" style={backdrop({ zIndex: 50 })} onClick={onResume}>
      <Sheet width={340}>
        <Header tag="暂停" title="行动中止" />
        <div style={{ padding: 16, display: 'grid', gap: 10 }}>
          <Btn primary autoFocus label="继续" sub="Esc" onClick={onResume} />
          <Btn label="设置" onClick={onSettings} />
          <Btn label="退出行动" sub="返回主菜单" onClick={onQuit} color={C.rustDark} />
        </div>
      </Sheet>
    </div>
  );
}

// ── 设置 ────────────────────────────────────────────────────────────
function Toggle({ label, note, value, onChange }: { label: string; note?: string; value: boolean; onChange: (v: boolean) => void }) {
  return (
    <button className="eev-btn" role="switch" aria-checked={value} onClick={() => onChange(!value)} style={{ display: 'flex', alignItems: 'center', gap: 12, width: '100%', padding: '9px 0', borderBottom: `1px dashed ${alpha(C.ink, 0.3)}`, textAlign: 'left' }}>
      <div style={{ flex: 1 }}>
        <div style={{ fontSize: 14, fontWeight: 700 }}>{label}</div>
        {note && <div style={{ fontSize: 11, color: C.inkDim, marginTop: 2 }}>{note}</div>}
      </div>
      <div style={{ width: 46, height: 24, borderRadius: 12, border: `2px solid ${C.ink}`, background: value ? C.olive : C.paperDark, position: 'relative', flexShrink: 0 }}>
        <div style={{ position: 'absolute', top: 2, left: value ? 24 : 2, width: 16, height: 16, borderRadius: 8, background: value ? C.cream : C.inkDim, transition: 'left .15s' }} />
      </div>
    </button>
  );
}

export function SettingsPanel({ onClose }: { onClose: () => void }) {
  injectGlobalUIStyles();
  const s = useSettings();
  useEffect(() => {
    const k = (e: KeyboardEvent) => { if (e.code === 'Escape') { e.preventDefault(); e.stopPropagation(); onClose(); } };
    window.addEventListener('keydown', k, true); return () => window.removeEventListener('keydown', k, true);
  }, [onClose]);
  const q: { k: Quality; l: string; n: string }[] = [{ k: 'low', l: '流畅', n: '低分辨率 · 无阴影' }, { k: 'medium', l: '均衡', n: '中端手机' }, { k: 'high', l: '精细', n: '桌面' }];
  return (
    <div className="eev-root eev-anim-fade" style={backdrop({ zIndex: 60 })} onClick={onClose}>
      <Sheet width={440} style={{ maxHeight: '100%', display: 'flex', flexDirection: 'column' }}>
        <Header tag="设置" title="画面 · 声音 · 无障碍" />
        <div className="eev-scroll" style={{ padding: '6px 18px 14px', overflowY: 'auto' }}>
          <div style={{ ...smallLabel(C.inkDim), marginTop: 10 }}>画质</div>
          <div role="radiogroup" style={{ display: 'grid', gridTemplateColumns: 'repeat(3,1fr)', gap: 6, margin: '6px 0 4px' }}>
            {q.map(o => (
              <button key={o.k} className="eev-btn" role="radio" aria-checked={s.quality === o.k} onClick={() => updateSettings({ quality: o.k })} style={{
                padding: '8px 4px', border: `2px solid ${C.ink}`, background: s.quality === o.k ? C.ink : 'transparent', color: s.quality === o.k ? C.cream : C.ink, borderRadius: 2,
              }}>
                <div style={{ fontFamily: FONT.title, fontWeight: 900, fontSize: 15, letterSpacing: '0.2em' }}>{o.l}</div>
                <div style={{ fontSize: 10, opacity: 0.75, marginTop: 2 }}>{o.n}</div>
              </button>
            ))}
          </div>
          <div style={{ ...smallLabel(C.inkDim), marginTop: 12 }}>视野</div>
          <Toggle label="有限视野" note="只看得到视线内的范围；走过的区域留有记忆，墙后与远处压暗" value={s.vision} onChange={v => updateSettings({ vision: v })} />
          <div style={{ ...smallLabel(C.inkDim), marginTop: 12 }}>光影</div>
          <Toggle label="动态光影" note="云影游走、窗光洒在地面、手提灯；关闭后只剩静态月光与路灯" value={s.lights} onChange={v => updateSettings({ lights: v })} />
          <div style={{ ...smallLabel(C.inkDim), marginTop: 12 }}>像素风格</div>
          <Toggle label="像素栅格" note="低分辨率栅格；高画质档保持 1:1，不影响清晰度" value={s.pixel} onChange={v => updateSettings({ pixel: v })} />
          <Toggle label="深度描边" note="沿物体轮廓勾一圈深色线" value={s.outline} onChange={v => updateSettings({ outline: v })} />
          <Toggle label="调色板量化" note="把画面吸附到设定集的 45 色板（深青绿 + 琥珀 + 冷青科技）" value={s.palette} onChange={v => updateSettings({ palette: v })} />
          <Toggle label="有序抖动" note="90 年代预渲染的点阵颗粒与色阶" value={s.dither} onChange={v => updateSettings({ dither: v })} />
          <Toggle label="显像管效果" note="扫描线与轻微桶形畸变" value={s.crt} onChange={v => updateSettings({ crt: v })} />
          <Toggle label="胶片颗粒" value={s.grain} onChange={v => updateSettings({ grain: v })} />
          <Toggle label="闪烁与画面抖动" note="关闭后保留边框与图标形式的预警提示" value={s.flashes} onChange={v => updateSettings({ flashes: v })} />
          <Toggle label="镜头震动" value={s.shake} onChange={v => updateSettings({ shake: v })} />
          <Toggle label="交互提示" note="靠近设施时显示操作说明" value={s.showHints} onChange={v => updateSettings({ showHints: v })} />
          <div style={{ ...smallLabel(C.inkDim), marginTop: 14 }}>音量 · {Math.round(s.volume * 100)}</div>
          <input className="eev-range" type="range" min={0} max={1} step={0.05} value={s.volume} aria-label="音量" onChange={e => updateSettings({ volume: Number(e.target.value) })} />
          <Toggle label="静音" value={s.muted} onChange={v => updateSettings({ muted: v })} />
        </div>
        <div style={{ padding: 14, borderTop: `1px solid ${alpha(C.ink, 0.4)}` }}><Btn primary autoFocus label="完成" onClick={onClose} /></div>
      </Sheet>
    </div>
  );
}

// ── 结算 ────────────────────────────────────────────────────────────
export function ResultScreen({ state, onMenu, onRetry }: { state: MatchState; onMenu: () => void; onRetry: () => void }) {
  injectGlobalUIStyles();
  const me = state.units.find(u => u.isLocal);
  const civ = me?.role !== 'custodian';
  const o = state.outcome ?? 'draw';
  const [show, setShow] = useState(false);
  useEffect(() => { const t = window.setTimeout(() => setShow(true), 900); return () => window.clearTimeout(t); }, []);
  useEffect(() => {
    const k = (e: KeyboardEvent) => { if (e.code === 'Enter') onRetry(); if (e.code === 'Escape') onMenu(); };
    window.addEventListener('keydown', k); return () => window.removeEventListener('keydown', k);
  }, [onRetry, onMenu]);
  const label = civ
    ? { civilian_win: '行动成功', draw: '部分撤离', custodian_win: '行动失败' }[o]
    : { civilian_win: '巡查失败', draw: '部分拦截', custodian_win: '巡查完成' }[o];
  const good = civ ? o === 'civilian_win' : o === 'custodian_win';
  const stampColor = o === 'draw' ? C.olive : good ? C.rust : C.coal;
  const civs = state.units.filter(u => u.role === 'civilian');
  if (!show) return null;
  return (
    <div className="eev-root eev-anim-fade" style={backdrop({ zIndex: 50 })}>
      <Sheet width={460}>
        <Header tag={civ ? '学会记录' : '巡查报告'} title={`村历87年 · 转运站`} right={fmtClock(state.time)} />
        <div style={{ ...ruledPaper(30, 30), padding: '14px 18px 12px 40px', position: 'relative' }}>
          <div style={{ fontFamily: FONT.title, fontWeight: 900, fontSize: 30, letterSpacing: '0.3em', margin: '4px 0 10px' }}>{label}</div>
          {civs.map(u => (
            <div key={u.id} style={{ display: 'flex', alignItems: 'baseline', gap: 10, padding: '5px 0', borderBottom: `1px dashed ${alpha(C.ink, 0.3)}`, fontSize: 14 }}>
              <span style={{ width: 70, fontWeight: 700 }}>{u.name}{u.isLocal ? ' ·你' : ''}</span>
              <span style={{ flex: 1, color: C.inkDim, fontSize: 12 }}>{['图书管理员', '电报员', '修表匠', '医务员'][u.charIndex] ?? ''}</span>
              <span style={{ fontFamily: FONT.title, fontWeight: 900, letterSpacing: '0.15em', color: u.state === 'escaped' ? C.oliveDark : C.rustDark }}>{u.state === 'escaped' ? '已撤离' : '已转运'}</span>
            </div>
          ))}
          <div style={{ display: 'grid', gridTemplateColumns: 'repeat(4,1fr)', gap: 6, marginTop: 12, textAlign: 'center' }}>
            {[['设施', `${state.tasksDone}/6`], ['撤离', String(state.stats.escaped)], ['救援', String(state.stats.rescues)], ['受击', String(state.stats.hits)]].map(([k, v]) => (
              <div key={k} style={{ border: `1px solid ${alpha(C.ink, 0.4)}`, padding: '6px 0', background: alpha(C.paperLight, 0.6) }}>
                <div style={{ fontFamily: FONT.mono, fontSize: 20, fontWeight: 700 }}>{v}</div>
                <div style={{ fontSize: 11, color: C.inkDim, letterSpacing: '0.2em' }}>{k}</div>
              </div>
            ))}
          </div>
          <div aria-hidden="true" className="eev-anim-stamp" style={{ position: 'absolute', right: 16, top: 16, ['--eev-rot' as string]: '-14deg', ...stamp(stampColor, -14, { fontSize: 18 }) } as CSSProperties}>{good ? '存档' : o === 'draw' ? '待查' : '注销'}</div>
        </div>
        <div style={{ padding: 14, display: 'grid', gridTemplateColumns: '1fr 1fr', gap: 10, borderTop: `1px solid ${alpha(C.ink, 0.4)}` }}>
          <Btn primary autoFocus label="再来一局" onClick={onRetry} />
          <Btn label="返回菜单" onClick={onMenu} />
        </div>
      </Sheet>
    </div>
  );
}
