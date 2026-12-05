/**
 * App.tsx — 主应用（整合GameLogic对局循环）
 */
import { useEffect, useRef, useState, useCallback } from 'react';
import { GameRenderer } from './core/GameRenderer';
import { GameLogic, MatchState, MatchPhase } from './core/GameLogic';
import { HUD, HUDState, injectHUDStyles } from './ui/HUD';
import { MainMenu } from './ui/MainMenu';
import { TouchControls } from './components/TouchControls';
import { HEX } from './style/palette';

type Screen = 'menu' | 'game';
const LOCAL_ID = 'player_local';

export default function App() {
  const canvasRef    = useRef<HTMLCanvasElement>(null);
  const rendererRef  = useRef<GameRenderer | null>(null);
  const logicRef     = useRef<GameLogic | null>(null);
  const moveRef      = useRef({ x: 0, y: 0 });
  const interactRef  = useRef(false);
  const prevTaskDone = useRef(new Set<string>());
  const prevPhase    = useRef<MatchPhase>('playing');

  const [screen, setScreen]   = useState<Screen>('menu');
  const [role,   setRole]     = useState<'civilian' | 'custodian'>('civilian');
  const [endPhase, setEndPhase] = useState<MatchPhase | null>(null);

  const [hudState, setHudState] = useState<HUDState>({
    role: 'civilian',
    tasksTotal: 6, tasksDone: 0,
    exitA: false, exitB: false,
    captured: 0, rescued: 0,
    timeLeft: 480,
    staticWarning: 0,
    teammates: [
      { name: '林秋',     state: 'ok' },
      { name: '玛拉',     state: 'ok' },
      { name: '陈守时',   state: 'ok' },
      { name: '伊莱亚斯', state: 'ok' },
    ],
  });

  injectHUDStyles();

  const startGame = useCallback((selectedRole: 'civilian' | 'custodian') => {
    setRole(selectedRole);
    setEndPhase(null);
    prevPhase.current = 'playing';
    prevTaskDone.current = new Set();
    setScreen('game');
  }, []);

  // ── mount renderer + logic ───────────────────────────────────
  useEffect(() => {
    if (screen !== 'game' || !canvasRef.current) return;

    const renderer = new GameRenderer(canvasRef.current);
    rendererRef.current = renderer;

    const logic = new GameLogic(LOCAL_ID, role);
    logicRef.current = logic;

    // Spawn all initial units into renderer
    const initialState = logic.getState();
    for (const unit of initialState.units) {
      renderer.spawnPlayer({
        id: unit.id, x: unit.x, z: unit.z, rot: unit.rot,
        role: unit.role, name: unit.id, state: unit.state,
      });
    }
    renderer.followPlayer(LOCAL_ID);
    renderer.start();

    return () => {
      renderer.dispose();
      rendererRef.current = null;
      logicRef.current = null;
    };
  }, [screen, role]);

  // ── game loop ────────────────────────────────────────────────
  useEffect(() => {
    if (screen !== 'game') return;

    const id = setInterval(() => {
      const logic    = logicRef.current;
      const renderer = rendererRef.current;
      if (!logic || !renderer) return;

      logic.update(0.016, {
        x:       moveRef.current.x,
        z:       moveRef.current.y,
        sprint:  false,
        interact: interactRef.current,
      });
      interactRef.current = false;

      const ms: MatchState = logic.getState();

      // notify completed tasks
      for (const task of ms.tasks) {
        if (task.done && !prevTaskDone.current.has(task.id)) {
          prevTaskDone.current.add(task.id);
          renderer.taskCompleted(task.id);
        }
      }

      // update all units
      for (const unit of ms.units) {
        renderer.updatePlayer({
          id: unit.id, x: unit.x, z: unit.z, rot: unit.rot,
          role: unit.role, name: unit.id, state: unit.state,
        });
      }
      renderer.followPlayer(LOCAL_ID);
      renderer.setStaticWarning(ms.staticWarning);

      // phase change → show end overlay
      if (ms.phase !== 'playing' && prevPhase.current === 'playing') {
        prevPhase.current = ms.phase;
        setEndPhase(ms.phase);
      }

      // HUD update
      const civNames = ['林秋', '玛拉', '陈守时', '伊莱亚斯'];
      const civUnits = ms.units.filter(u => u.role === 'civilian');
      setHudState({
        role,
        tasksTotal:   ms.tasksTotal,
        tasksDone:    ms.tasksDone,
        exitA:        ms.exits.find(e => e.id === 'exit_a')?.active ?? false,
        exitB:        ms.exits.find(e => e.id === 'exit_b')?.active ?? false,
        captured:     civUnits.filter(u => u.state === 'captured').length,
        rescued:      civUnits.filter(u => u.state === 'escaped').length,
        timeLeft:     ms.timeLeft,
        staticWarning: ms.staticWarning,
        teammates: civUnits.map((u, i) => ({
          name:  civNames[i] ?? u.id,
          state: u.state === 'ok' ? 'ok' : u.state === 'down' ? 'down' : 'captured',
        })),
      });
    }, 16);

    return () => clearInterval(id);
  }, [screen, role]);

  // ── keyboard ─────────────────────────────────────────────────
  useEffect(() => {
    if (screen !== 'game') return;
    const keys = new Set<string>();
    const sync = () => {
      let x = 0, y = 0;
      if (keys.has('KeyW') || keys.has('ArrowUp'))    y -= 1;
      if (keys.has('KeyS') || keys.has('ArrowDown'))  y += 1;
      if (keys.has('KeyA') || keys.has('ArrowLeft'))  x -= 1;
      if (keys.has('KeyD') || keys.has('ArrowRight')) x += 1;
      const len = Math.hypot(x, y);
      moveRef.current = len > 0 ? { x: x / len, y: y / len } : { x: 0, y: 0 };
    };
    const kd = (e: KeyboardEvent) => {
      keys.add(e.code);
      if (e.code === 'KeyE' || e.code === 'Space') interactRef.current = true;
      sync();
    };
    const ku = (e: KeyboardEvent) => { keys.delete(e.code); sync(); };
    window.addEventListener('keydown', kd);
    window.addEventListener('keyup',   ku);
    return () => { window.removeEventListener('keydown', kd); window.removeEventListener('keyup', ku); };
  }, [screen]);

  // ── end overlay labels ───────────────────────────────────────
  const endLabel: Record<string, string> = {
    civilian_win:  '平民胜利',
    custodian_win: '监护者胜利',
    draw:          '平局',
  };

  if (screen === 'menu') {
    return <MainMenu onStart={startGame} onHowTo={() => {}} />;
  }

  return (
    <div style={{ width: '100vw', height: '100vh', overflow: 'hidden', background: '#0C1018' }}>
      <canvas
        ref={canvasRef}
        style={{ position: 'absolute', inset: 0, width: '100%', height: '100%', display: 'block' }}
      />

      <HUD state={{ ...hudState, role }} />

      <TouchControls
        onMove={(x, y) => { moveRef.current = { x, y }; }}
        onRotate={() => {}}
      />

      {/* Mobile interact button */}
      <button
        onPointerDown={() => { interactRef.current = true; }}
        style={{
          position: 'fixed', bottom: 160, right: 10,
          width: 64, height: 64,
          background: `linear-gradient(180deg, ${HEX.uiPaper}F2, ${HEX.uiPaper}D9)`,
          border: `2px solid ${HEX.uiBorder}`, borderRadius: 4,
          color: HEX.uiInk, fontFamily: '"Noto Sans SC", sans-serif',
          fontSize: 12, fontWeight: 700, cursor: 'pointer', zIndex: 110,
          boxShadow: '0 2px 6px rgba(0,0,0,0.4)',
        }}
      >
        交互<br/><span style={{ fontSize: 8 }}>E / SPACE</span>
      </button>

      {/* Return to menu */}
      <button
        onClick={() => setScreen('menu')}
        style={{
          position: 'fixed', top: 8, right: 8,
          background: 'rgba(0,0,0,0.5)', border: '1px solid #666',
          color: '#ccc', fontSize: 11, padding: '4px 10px',
          borderRadius: 3, cursor: 'pointer', zIndex: 200,
          fontFamily: 'monospace', letterSpacing: 1,
        }}
      >
        MENU
      </button>

      {/* End overlay */}
      {endPhase && endPhase !== 'playing' && (
        <div style={{
          position: 'fixed', inset: 0, zIndex: 300,
          background: 'rgba(10,14,20,0.82)',
          display: 'flex', flexDirection: 'column',
          alignItems: 'center', justifyContent: 'center', gap: 24,
        }}>
          <div style={{
            background: `linear-gradient(180deg, ${HEX.uiPaper}F5, ${HEX.uiPaper}E0)`,
            border: `3px solid ${HEX.uiBorder}`, borderRadius: 6,
            padding: '36px 48px', textAlign: 'center',
            fontFamily: '"Noto Sans SC", sans-serif', color: HEX.uiInk,
            boxShadow: '0 8px 32px rgba(0,0,0,0.6)',
          }}>
            <div style={{ fontSize: 12, letterSpacing: 4, color: HEX.uiDim, marginBottom: 12 }}>
              行动结束
            </div>
            <div style={{ fontSize: 36, fontWeight: 900, letterSpacing: 6 }}>
              {endLabel[endPhase] ?? endPhase}
            </div>
            <button
              onClick={() => setScreen('menu')}
              style={{
                marginTop: 28, padding: '12px 32px',
                background: 'transparent',
                border: `2px solid ${HEX.uiInk}`,
                borderRadius: 4, color: HEX.uiInk,
                fontFamily: 'inherit', fontSize: 14,
                fontWeight: 700, letterSpacing: 4, cursor: 'pointer',
              }}
            >
              返回菜单
            </button>
          </div>
        </div>
      )}
    </div>
  );
}
