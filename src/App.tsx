/**
 * App.tsx — 重构主应用
 * 整合 GameRenderer、HUD、MainMenu、TouchControls
 * 单一 canvas 挂载，React 层仅负责 UI overlay
 */
import { useEffect, useRef, useState, useCallback } from 'react';
import { GameRenderer } from './core/GameRenderer';
import { HUD, HUDState, injectHUDStyles } from './ui/HUD';
import { MainMenu } from './ui/MainMenu';
import { TouchControls } from './components/TouchControls';

type Screen = 'menu' | 'game';

const LOCAL_ID = 'player_local';

export default function App() {
  const canvasRef   = useRef<HTMLCanvasElement>(null);
  const rendererRef = useRef<GameRenderer | null>(null);
  const moveRef     = useRef({ x: 0, y: 0 });
  const posRef      = useRef({ x: 0, z: 0, rot: 0 });

  const [screen, setScreen]   = useState<Screen>('menu');
  const [role,   setRole]     = useState<'civilian' | 'custodian'>('civilian');

  const [hudState, setHudState] = useState<HUDState>({
    role: 'civilian',
    tasksTotal: 6, tasksDone: 0,
    exitA: false, exitB: false,
    captured: 0, rescued: 0,
    timeLeft: 480,
    staticWarning: 0,
    teammates: [
      { name: '林秋',         state: 'ok' },
      { name: '玛拉',         state: 'ok' },
      { name: '陈守时',       state: 'ok' },
      { name: '伊莱亚斯',     state: 'ok' },
    ],
  });

  injectHUDStyles();

  // ── 启动游戏 ───────────────────────────────────────────────
  const startGame = useCallback((selectedRole: 'civilian' | 'custodian') => {
    setRole(selectedRole);
    setScreen('game');
  }, []);

  // ── 挂载渲染器 ─────────────────────────────────────────────
  useEffect(() => {
    if (screen !== 'game' || !canvasRef.current) return;

    const renderer = new GameRenderer(canvasRef.current);
    rendererRef.current = renderer;

    // 生成本地玩家
    renderer.spawnPlayer({
      id: LOCAL_ID, x: 0, z: 0, rot: 0,
      role, name: role === 'custodian' ? '校长' : '林秋', state: 'ok',
    });
    renderer.followPlayer(LOCAL_ID);

    // 静电预警回调
    renderer.onStaticWarning = (strength) => {
      setHudState(h => ({ ...h, staticWarning: strength }));
    };

    renderer.start();

    return () => {
      renderer.dispose();
      rendererRef.current = null;
    };
  }, [screen, role]);

  // ── 移动更新 ───────────────────────────────────────────────
  useEffect(() => {
    if (screen !== 'game') return;
    const SPEED = 0.08;

    const tick = () => {
      const { x, y } = moveRef.current;
      if (Math.abs(x) < 0.01 && Math.abs(y) < 0.01) return;

      posRef.current.x += x * SPEED;
      posRef.current.z += y * SPEED;

      // 朝向
      if (Math.abs(x) > 0.05 || Math.abs(y) > 0.05) {
        posRef.current.rot = Math.atan2(x, y);
      }

      const r = rendererRef.current;
      if (r) {
        r.updatePlayer({
          id: LOCAL_ID,
          x: posRef.current.x, z: posRef.current.z,
          rot: posRef.current.rot,
          role, name: '林秋', state: 'ok',
        });
        r.followPlayer(LOCAL_ID);
      }
    };

    const id = setInterval(tick, 16);
    return () => clearInterval(id);
  }, [screen, role]);

  // ── 倒计时 ─────────────────────────────────────────────────
  useEffect(() => {
    if (screen !== 'game') return;
    const id = setInterval(() => {
      setHudState(h => ({ ...h, timeLeft: Math.max(0, h.timeLeft - 1) }));
    }, 1000);
    return () => clearInterval(id);
  }, [screen]);

  // ── 键盘支持（PC）─────────────────────────────────────────
  useEffect(() => {
    if (screen !== 'game') return;
    const keys = new Set<string>();

    const down = (e: KeyboardEvent) => {
      keys.add(e.code);
      update();
    };
    const up = (e: KeyboardEvent) => {
      keys.delete(e.code);
      update();
    };
    const update = () => {
      let x = 0, y = 0;
      if (keys.has('KeyW') || keys.has('ArrowUp'))    y -= 1;
      if (keys.has('KeyS') || keys.has('ArrowDown'))  y += 1;
      if (keys.has('KeyA') || keys.has('ArrowLeft'))  x -= 1;
      if (keys.has('KeyD') || keys.has('ArrowRight')) x += 1;
      // 归一化斜向
      const len = Math.hypot(x, y);
      moveRef.current = len > 0 ? { x: x / len, y: y / len } : { x: 0, y: 0 };
    };

    window.addEventListener('keydown', down);
    window.addEventListener('keyup',   up);
    return () => {
      window.removeEventListener('keydown', down);
      window.removeEventListener('keyup',   up);
    };
  }, [screen]);

  // ── 渲染 ───────────────────────────────────────────────────
  if (screen === 'menu') {
    return <MainMenu onStart={startGame} onHowTo={() => {}} />;
  }

  return (
    <div style={{ width: '100vw', height: '100vh', overflow: 'hidden', background: '#0C1018' }}>
      {/* Three.js canvas */}
      <canvas
        ref={canvasRef}
        style={{ position: 'absolute', inset: 0, width: '100%', height: '100%', display: 'block' }}
      />

      {/* HUD overlay */}
      <HUD state={{ ...hudState, role }} />

      {/* 移动端摇杆 */}
      <TouchControls
        onMove={(x, y) => { moveRef.current = { x, y }; }}
        onRotate={() => {}}
      />

      {/* 返回菜单 */}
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
    </div>
  );
}
