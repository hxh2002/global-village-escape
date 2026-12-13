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
import { prepareTextures } from './art/Textures';
import { GameView } from './core/GameView';
import { consumeInput, attachKeyboard, input } from './core/InputState';
import { getSettings, subscribeSettings } from './core/Settings';
import { AudioEngine } from './audio/AudioEngine';
import { MainMenu } from './ui/MainMenu';
import type { Investigator } from './core/Inquiry';
import { FieldRun } from './core/FieldRun';
import { FieldReceipt } from './ui/FieldDesk';
import { GameHUD } from './ui/GameHUD';
import { LoadingScreen, Briefing, PauseMenu, SettingsPanel, ResultScreen } from './ui/Screens';
import { PerfOverlay } from './ui/PerfOverlay';
import { injectGlobalUIStyles } from './ui/theme';

type Screen = 'menu' | 'briefing' | 'game' | 'result';

const NO_INPUT = { mx: 0, mz: 0, sprint: false, interact: false, skill1: false, skill2: false };

export default function App() {
  const canvasRef = useRef<HTMLCanvasElement>(null);
  const viewRef = useRef<GameView | null>(null);
  const logicRef = useRef<GameLogic | FieldRun | null>(null);
  const audioRef = useRef<AudioEngine | null>(null);
  const training = useRef(false);
  const compiled = useRef(false);
  const queued = useRef<(() => void) | null>(null);
  const [waiting, setWaiting] = useState(() => {
    const role = new URLSearchParams(location.search).get('autoplay');
    return role === 'civilian' || role === 'custodian';
  });
  const screenRef = useRef<Screen>('menu');
  const pausedRef = useRef(false);

  const [run, setRun] = useState<FieldRun | null>(null);
  const [ready, setReady] = useState(false);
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
    let cancelled = false;
    let close: (() => void) | undefined;
    // A first gesture can happen in the archive while the village is loading.
    const unlock = () => {
      if (!audioRef.current) {
        const a = new AudioEngine();
        audioRef.current = a;
        viewRef.current?.setAudio(a);
        const settings = getSettings();
        a.setMuted(settings.muted);
        a.setVolume(settings.volume);
      }
      audioRef.current.start();
    };
    window.addEventListener('pointerdown', unlock);
    window.addEventListener('keydown', unlock);
    const unsubscribe = subscribeSettings(s => {
      viewRef.current?.applySettings(s);
      audioRef.current?.setMuted(s.muted);
      audioRef.current?.setVolume(s.volume);
    });
    // Let the opening motion finish on the compositor before constructing
    // thousands of scene objects. A role selection unmounts the nav and
    // cancels its animation, so an early start does not wait for a timer.
    const nav = canvasRef.current?.parentElement?.querySelector('nav');
    const entrance = nav ? new Promise<void>(resolve => {
      requestAnimationFrame(() => {
        const animations = nav.getAnimations?.() ?? [];
        Promise.allSettled(animations.map(a => a.finished)).then(() => {
          requestAnimationFrame(() => resolve());
        });
      });
    }) : Promise.resolve();
    Promise.all([prepareTextures(), entrance]).then(() => {
      if (!cancelled) close = mount();
    }).catch(err => { if (!cancelled) { console.error(err); setError('站区加载失败，请刷新重试。'); } });
    return () => {
      cancelled = true;
      close?.();
      unsubscribe();
      window.removeEventListener('pointerdown', unlock);
      window.removeEventListener('keydown', unlock);
      audioRef.current?.dispose();
      audioRef.current = null;
    };

    function mount() {
      const canvas = canvasRef.current!;
      let view: GameView;
      try { view = new GameView(canvas); }
      catch (e) { setError('当前浏览器无法启动 WebGL2 渲染。请更换浏览器或开启硬件加速。'); console.error(e); return; }
      viewRef.current = view;
      setGlRenderer(view.renderer);
      view.applySettings(getSettings());

      // 菜单背景：AI 对 AI
      const attract = () => {
        const g = new GameLogic('civilian', Math.floor(Math.random() * 1e5), true);
        logicRef.current = g; view.setMode('attract'); view.newMatch(g.getState());
      };
      const qs = new URLSearchParams(location.search);
      const q = qs.get('autoplay');
      if (q === 'civilian' || q === 'custodian') {
        startMatch(q, true, qs.has('seed') ? Number(qs.get('seed')) : undefined, Number(qs.get('ff')));
      } else attract();

      const detachKb = attachKeyboard();
      const onResize = () => view.resize();
      window.addEventListener('resize', onResize);
      window.visualViewport?.addEventListener('resize', onResize);

      view.setAudio(audioRef.current);
      let last = performance.now(), hudAcc = 0, raf = 0;
      const loop = (now: number) => {
        raf = requestAnimationFrame(loop);
        const elapsed = now - last;
        const dt = Math.max(0, Math.min(0.05, elapsed / 1000)); last = now;
        const g = logicRef.current; if (!g) return;
        if (training.current) { consumeInput(); return; }
        const sc = screenRef.current;

        if (input.pauseQueued) { input.pauseQueued = false; if (sc === 'game') setPaused(p => !p); }

        const playing = sc === 'game' && !pausedRef.current;
        if (sc === 'menu' || sc === 'briefing') {
          g.update(dt, NO_INPUT);
          if (g.getState().phase === 'ended') attract();
        } else if (playing) {
          const raw = consumeInput();
          GameView.orientInput(raw);
          g.update(dt, raw);
        } else consumeInput();

        const st = g.getState();
        view.frame(playing || sc === 'menu' || sc === 'briefing' ? dt : 0, st, g.drainEvents(), elapsed);

        if (g instanceof FieldRun) g.events.length=0;
        const a = audioRef.current;
        let danger=st.threat;
        if (a && playing && st.units.find(u=>u.isLocal)?.role==='custodian') {
          const guard=st.units.find(u=>u.isLocal)!;
          for(const u of st.units) if(u.visible && !u.hidden && (u.state==='healthy'||u.state==='injured') && u.role==='civilian')
            danger=Math.max(danger,1-Math.hypot(u.x-guard.x,u.z-guard.z)/10);
        }
        if (a) { a.setThreat(playing ? danger : 0); a.setTension(sc === 'game' ? st.tasksDone / st.tasksNeeded : 0.15); }

        if (sc === 'game') {
          hudAcc += dt;
          if (hudAcc > 1 / 15 || st.skillCheck) { hudAcc = 0; setHud(g instanceof FieldRun ? {...st} : st); }
          if (st.phase === 'ended') { setHud(st); a?.endSting(g instanceof FieldRun || st.outcome === (st.units.find(u => u.isLocal)?.role === 'custodian' ? 'custodian_win' : 'civilian_win')); setScreen('result'); }
        }
      };
      view.precompile(logicRef.current!.getState()).catch(console.warn).then(() => {
        if (cancelled) return;
        compiled.current = true;
        const enter = queued.current;
        queued.current = null;
        enter?.();
        last = performance.now();
        loop(last);
        setReady(true);
        performance.mark('village-ready');
      });

      return () => {
        cancelAnimationFrame(raf); detachKb();
        window.removeEventListener('resize', onResize); window.visualViewport?.removeEventListener('resize', onResize);
        view.dispose(); viewRef.current = null;
      };
    }
  }, []);

  // ── 流程控制 ──────────────────────────────────────────────────────
  const startField = useCallback((line:0 | 1) => {
    const view=viewRef.current;
    if(!view)return;
    const session = new FieldRun(line);
    logicRef.current=session;
    view.setMode('play'); view.newMatch(session.state); view.resize();
    input.mx=input.mz=0; input.sprint=false; consumeInput();
    setRun(session); setHud(session.state); setPaused(false); setScreen('game');
    screenRef.current='game';
  }, []);

  const startMatch = useCallback((r: Role, auto = false, seed?: number, ff = 0, actor?:Investigator) => {
    const view = viewRef.current; if (!view) return;
    setRun(null);
    setRole(r);
    const g = new GameLogic(r, seed, auto,actor);
    for (let i = 0; i < Math.min(600, ff) * 30; i++) {
      g.update(1 / 30, NO_INPUT);
      if (i % 30 === 0 && g.getState().phase === 'ended') break;
    }
    if (ff > 0) g.drainEvents();
    logicRef.current = g;
    view.setMode('play'); view.newMatch(g.getState()); view.resize();
    input.mx = 0; input.mz = 0; input.sprint = false; consumeInput();
    setHud(g.getState()); setPaused(false); setScreen('game');
    screenRef.current = 'game';
  }, []);

  const toMenu = useCallback(() => {
    const view = viewRef.current; if (!view) return;
    const g = new GameLogic('civilian', Math.floor(Math.random() * 1e5), true);
    logicRef.current = g; view.setMode('attract'); view.newMatch(g.getState()); view.resize();
    setRun(null); setPaused(false); setScreen('menu');
  }, []);

  // Opening the ledger, practice and briefings does not require a WebGL frame.
  // Only entries into 3D wait. Consume the selection once, after precompilation.
  const enterWorld = (enter: () => void) => {
    if (compiled.current) { enter(); return; }
    queued.current = enter;
    setWaiting(true);
  };
  const click = () => audioRef.current?.uiClick();

  return (
    <div className="eev-root" style={{ position: 'fixed', inset: 0, background: '#0b1016', overflow: 'hidden', touchAction: 'none' }}>
      <canvas ref={canvasRef} style={{ position: 'absolute', inset: 0, width: '100%', height: '100%', display: 'block' }} />

      {error && <div style={{ position: 'absolute', inset: 0, display: 'grid', placeItems: 'center', color: '#E8DFC8', padding: 24, textAlign: 'center', fontSize: 15 }}>{error}</div>}

      {!error && !ready && waiting && <LoadingScreen />}
      {!error && (ready || !waiting) && <>
      {screen === 'menu' && <MainMenu onCase={actor=>{click();enterWorld(()=>startMatch('civilian',false,undefined,0,actor))}} loading={!ready} onField={line => enterWorld(() => startField(line))} onTrainingChange={active => { training.current = active; }} onStart={r => { click(); setRole(r); setScreen('briefing'); }} onSettings={() => { click(); setShowSettings(true); }} />}
      {screen === 'briefing' && <Briefing role={role} onGo={() => { click(); enterWorld(() => startMatch(role)); }} onBack={() => { click(); setScreen('menu'); }} />}
      {screen === 'game' && hud && <GameHUD run={run} state={hud} onPause={() => { click(); setPaused(true); }} />}
      {screen === 'game' && paused && !showSettings && <PauseMenu onResume={() => { click(); setPaused(false); }} onSettings={() => { click(); setShowSettings(true); }} onQuit={() => { click(); toMenu(); }} />}
      {screen === 'result' && run && <FieldReceipt run={run} onStart={startField} onClose={toMenu} />}
      {screen === 'result' && hud && !run && <ResultScreen state={hud} onRetry={() => { click(); startMatch(role,false,undefined,0,hud.inquiry?.actor); }} onMenu={() => { click(); toMenu(); }} />}
      {showSettings && <SettingsPanel onClose={() => { click(); setShowSettings(false); }} />}
      </>}
      <PerfOverlay renderer={glRenderer} />
    </div>
  );
}
