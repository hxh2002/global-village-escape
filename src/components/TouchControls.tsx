/**
 * TouchControls.tsx - 移动端触摸控制
 * 左侧虚拟摇杆 + 右侧视角滑动
 */
import { useEffect, useRef, useState } from 'react';

interface TouchControlsProps {
  onMove: (x: number, y: number) => void; // -1到1的归一化输入
  onRotate: (angle: number) => void; // 旋转角度变化
}

export function TouchControls({ onMove, onRotate }: TouchControlsProps) {
  const joystickRef = useRef<HTMLDivElement>(null);
  const [joystickActive, setJoystickActive] = useState(false);
  const [joystickPosition, setJoystickPosition] = useState({ x: 0, y: 0 });

  const joystickOrigin = useRef({ x: 0, y: 0 });
  const activeTouchId = useRef<number | null>(null);

  useEffect(() => {
    const handleTouchStart = (e: TouchEvent) => {
      for (let i = 0; i < e.changedTouches.length; i++) {
        const touch = e.changedTouches[i];
        const x = touch.clientX;
        const y = touch.clientY;

        // 左半屏：虚拟摇杆
        if (x < window.innerWidth / 2 && activeTouchId.current === null) {
          e.preventDefault();
          activeTouchId.current = touch.identifier;
          joystickOrigin.current = { x, y };
          setJoystickActive(true);
          setJoystickPosition({ x: 0, y: 0 });
        }
      }
    };

    const handleTouchMove = (e: TouchEvent) => {
      for (let i = 0; i < e.changedTouches.length; i++) {
        const touch = e.changedTouches[i];

        if (touch.identifier === activeTouchId.current) {
          e.preventDefault();
          const dx = touch.clientX - joystickOrigin.current.x;
          const dy = touch.clientY - joystickOrigin.current.y;

          const distance = Math.sqrt(dx * dx + dy * dy);
          const maxDistance = 60; // 摇杆最大偏移

          if (distance > maxDistance) {
            const angle = Math.atan2(dy, dx);
            setJoystickPosition({
              x: Math.cos(angle) * maxDistance,
              y: Math.sin(angle) * maxDistance
            });
            onMove(Math.cos(angle), Math.sin(angle));
          } else {
            setJoystickPosition({ x: dx, y: dy });
            onMove(dx / maxDistance, dy / maxDistance);
          }
        }
      }
    };

    const handleTouchEnd = (e: TouchEvent) => {
      for (let i = 0; i < e.changedTouches.length; i++) {
        const touch = e.changedTouches[i];

        if (touch.identifier === activeTouchId.current) {
          activeTouchId.current = null;
          setJoystickActive(false);
          setJoystickPosition({ x: 0, y: 0 });
          onMove(0, 0);
        }
      }
    };

    document.addEventListener('touchstart', handleTouchStart, { passive: false });
    document.addEventListener('touchmove', handleTouchMove, { passive: false });
    document.addEventListener('touchend', handleTouchEnd);
    document.addEventListener('touchcancel', handleTouchEnd);

    return () => {
      document.removeEventListener('touchstart', handleTouchStart);
      document.removeEventListener('touchmove', handleTouchMove);
      document.removeEventListener('touchend', handleTouchEnd);
      document.removeEventListener('touchcancel', handleTouchEnd);
    };
  }, [onMove, onRotate]);

  return (
    <>
      {/* 虚拟摇杆 */}
      <div
        ref={joystickRef}
        style={{
          position: 'fixed',
          left: '80px',
          bottom: '100px',
          width: '120px',
          height: '120px',
          borderRadius: '50%',
          background: 'rgba(255, 255, 255, 0.1)',
          border: '3px solid rgba(255, 255, 255, 0.3)',
          display: 'flex',
          alignItems: 'center',
          justifyContent: 'center',
          pointerEvents: 'none',
          zIndex: 100,
          opacity: joystickActive ? 1 : 0.5,
          transition: 'opacity 0.2s'
        }}
      >
        <div
          style={{
            width: '50px',
            height: '50px',
            borderRadius: '50%',
            background: 'rgba(255, 255, 255, 0.5)',
            transform: `translate(${joystickPosition.x}px, ${joystickPosition.y}px)`,
            transition: joystickActive ? 'none' : 'transform 0.2s'
          }}
        />
      </div>

      {/* 操作提示 */}
      <div
        style={{
          position: 'fixed',
          right: '20px',
          bottom: '100px',
          color: 'white',
          fontSize: '14px',
          textShadow: '0 2px 4px rgba(0,0,0,0.8)',
          pointerEvents: 'none',
          zIndex: 100,
          textAlign: 'right'
        }}
      >
        左侧：移动<br />
        右侧：视角（开发中）
      </div>
    </>
  );
}
