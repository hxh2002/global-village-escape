/**
 * App.tsx — 总装
 *
 * 单一常驻 <canvas>：主菜单时背后实时运行一局 AI 对 AI 的演示（GameLogic autopilot），
 * 开始行动后切到本地操控。渲染（GameView）只读对局状态；React 只画 DOM 界面。
 *
 * 流程：菜单 → 简报 → 对局（可暂停）→ 结算 → 再来一局 / 菜单
 */
import { useCallback, useEffect, useRef, useState } from 'react';
import * as THREE from 'three';
import { GameLogic, type MatchState, type Role } from './core/GameLogic';
import { GameView } from './core/GameView';
import { consumeInput, attachKeyboard, input } from './core/InputState';
import { getSettings, subscribeSettings } from './core/Settings';
import { AudioEngine } from './audio/AudioEngine';
import { MainMenu } from './ui/MainMenu';
import { GameHUD } from './ui/GameHUD';
import { Briefing, PauseMenu, SettingsPanel, ResultScreen } from './ui/Screens';
import { PerfOverlay } from './ui/PerfOverlay';
import { injectGlobalUIStyles } from './ui/theme';

type Screen = 'menu' | 'briefing' | 'game' | 'result';

const NO_INPUT = { mx: 0, mz: 0, sprint: false, interact: false, skill1: false, skill2: false };

export default function App() {
  const canvasRef = useRef<HTMLCanvasElement>(null);
  const viewRef = useRef<GameView | null>(null);
  const logicRef = useRef<GameLogic | null>(null);
  const audioRef = useRef<AudioEngine | null>(null);
  const screenRef = useRef<Screen>('menu');
  const pausedRef = useRef(false);

  const [screen, setScreen] = useState<Screen>('menu');
  const [role, setRole] = useState<Role>('civilian');
  const [paused, setPaused] = useState(false);
  const [showSettings, setShowSettings] = useState(false);
  const [hud, setHud] = useState<MatchState | null>(null);
  const [error, setError] = useState<string | null>(null);
  const [glRenderer, setGlRenderer] = useState<THREE.WebGLRenderer | null>(null);

  injectGlobalUIStyles();
  screenRef.current = screen;
  pausedRef.current = paused || showSettings;

  // ── 初始化渲染器 + 主循环（只执行一次）──────────────────────────────
  useEffect(() => {
    const canvas = canvasRef.current!;
    let view: GameView;
    try { view = new GameView(canvas); }
    catch (e) { setError('当前浏览器无法启动 WebGL2 渲染。请更换浏览器或开启硬件加速。'); console.error(e); return; }
    viewRef.current = view;
    setGlRenderer(view.renderer);
    view.applySettings(getSettings());
    const unsubS = subscribeSettings(s => { view.applySettings(s); audioRef.current?.setMuted(s.muted); audioRef.current?.setVolume(s.volume); });

    // 菜单背景：AI 对 AI
    const attract = () => {
      const g = new GameLogic('civilian', Math.floor(Math.random() * 1e5), true);
      logicRef.current = g; view.setMode('attract'); view.newMatch(g.getState());
    };
    attract();

    const detachKb = attachKeyboard();
    const onResize = () => view.resize();
    window.addEventListener('resize', onResize);
    window.visualViewport?.addEventListener('resize', onResize);

    // 首次触摸 / 点击时解锁音频（iOS 要求）
    const unlock = () => {
      if (!audioRef.current) {
        const a = new AudioEngine(); audioRef.current = a; view.setAudio(a);
        const s = getSettings(); a.setMuted(s.muted); a.setVolume(s.volume);
      }
      audioRef.current.start();
    };
    window.addEventListener('pointerdown', unlock);
    window.addEventListener('keydown', unlock);

    let last = performance.now(), hudAcc = 0, raf = 0;
    const loop = (now: number) => {
      raf = requestAnimationFrame(loop);
      const dt = Math.max(0, Math.min(0.05, (now - last) / 1000)); last = now;
      const g = logicRef.current; if (!g) return;
      const sc = screenRef.current;

      if (input.pauseQueued) { input.pauseQueued = false; if (sc === 'game') setPaused(p => !p); }

      const playing = sc === 'game' && !pausedRef.current;
      if (sc === 'menu' || sc === 'briefing') {
        g.update(dt, NO_INPUT);
        if (g.getState().phase === 'ended') attract();
      } else if (playing) {
        const raw = consumeInput();
        const [wx, wz] = GameView.screenToWorld(raw.mx, raw.mz);
        g.update(dt, { ...raw, mx: wx, mz: wz });
      } else consumeInput();

      const st = g.getState();
      view.frame(playing || sc === 'menu' || sc === 'briefing' ? dt : 0, st, g.drainEvents());

      const a = audioRef.current;
      if (a) { a.setThreat(sc === 'game' ? st.threat : 0); a.setTension(sc === 'game' ? st.tasksDone / st.tasksNeeded : 0.15); }

      if (sc === 'game') {
        hudAcc += dt;
        if (hudAcc > 1 / 15 || st.skillCheck) { hudAcc = 0; setHud(st); }
        if (st.phase === 'ended') { setHud(st); a?.endSting(st.outcome === (st.units.find(u => u.isLocal)?.role === 'custodian' ? 'custodian_win' : 'civilian_win')); setScreen('result'); }
      }
    };
    raf = requestAnimationFrame(loop);

    return () => {
      cancelAnimationFrame(raf); detachKb(); unsubS();
      window.removeEventListener('resize', onResize); window.visualViewport?.removeEventListener('resize', onResize);
      window.removeEventListener('pointerdown', unlock); window.removeEventListener('keydown', unlock);
      view.dispose(); audioRef.current?.dispose(); audioRef.current = null; viewRef.current = null;
    };
  }, []);

  // ── 流程控制 ──────────────────────────────────────────────────────
  const startMatch = useCallback((r: Role, auto = false, seed?: number) => {
    const view = viewRef.current; if (!view) return;
    const g = new GameLogic(r, seed, auto);
    logicRef.current = g;
    view.setMode('play'); view.newMatch(g.getState()); view.resize();
    input.mx = 0; input.mz = 0; input.sprint = false; consumeInput();
    setHud(g.getState()); setPaused(false); setScreen('game');
  }, []);

  const toMenu = useCallback(() => {
    const view = viewRef.current; if (!view) return;
    const g = new GameLogic('civilian', Math.floor(Math.random() * 1e5), true);
    logicRef.current = g; view.setMode('attract'); view.newMatch(g.getState()); view.resize();
    setPaused(false); setScreen('menu');
  }, []);

  // 自动化测试：?autoplay=civilian|custodian 直接进入由 AI 代打的对局（用于截图验证）
  //   &seed=123 固定随机种子（两次运行可比）；&ff=秒 先把对局快进若干秒
  useEffect(() => {
    const qs = new URLSearchParams(location.search);
    const q = qs.get('autoplay');
    const ff = Number(qs.get('ff') ?? 0);
    const seed = qs.has('seed') ? Number(qs.get('seed')) : undefined;
    if (q === 'civilian' || q === 'custodian') {
      const t = window.setTimeout(() => {
        startMatch(q, true, seed);
        const g = logicRef.current;
        if (g && ff > 0) { for (let i = 0; i < ff * 30 && g.getState().phase === 'playing'; i++) g.update(1 / 30, NO_INPUT); g.drainEvents(); }
      }, 50);
      return () => window.clearTimeout(t);
    }
  }, [startMatch]);

  const click = () => audioRef.current?.uiClick();

  return (
    <div className="eev-root" style={{ position: 'fixed', inset: 0, background: '#0b1016', overflow: 'hidden', touchAction: 'none' }}>
      <canvas ref={canvasRef} style={{ position: 'absolute', inset: 0, width: '100%', height: '100%', display: 'block' }} />

      {error && <div style={{ position: 'absolute', inset: 0, display: 'grid', placeItems: 'center', color: '#E8DFC8', padding: 24, textAlign: 'center', fontSize: 15 }}>{error}</div>}

      {screen === 'menu' && <MainMenu onStart={r => { click(); setRole(r); setScreen('briefing'); }} onSettings={() => { click(); setShowSettings(true); }} />}
      {screen === 'briefing' && <Briefing role={role} onGo={() => { click(); startMatch(role); }} onBack={() => { click(); setScreen('menu'); }} />}
      {screen === 'game' && hud && <GameHUD state={hud} onPause={() => { click(); setPaused(true); }} />}
      {screen === 'game' && paused && !showSettings && <PauseMenu onResume={() => { click(); setPaused(false); }} onSettings={() => { click(); setShowSettings(true); }} onQuit={() => { click(); toMenu(); }} />}
      {screen === 'result' && hud && <ResultScreen state={hud} onRetry={() => { click(); startMatch(role); }} onMenu={() => { click(); toMenu(); }} />}
      {showSettings && <SettingsPanel onClose={() => { click(); setShowSettings(false); }} />}
      <PerfOverlay renderer={glRenderer} />
    </div>
  );
}
