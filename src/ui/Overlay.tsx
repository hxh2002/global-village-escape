import { useEffect, useRef, type ReactNode } from 'react';
import { backdrop } from './theme';

/** 原生模态层让菜单/HUD 在对话框打开时退出键盘焦点与触摸顺序。 */
export function Overlay({ title, children, close, pause = false, action }: {
  title: string; children: ReactNode; close?: () => void; pause?: boolean; action?: () => void;
}) {
  const ref = useRef<HTMLDialogElement>(null);
  useEffect(() => {
    const dialog = ref.current!;
    dialog.showModal();
    dialog.querySelector<HTMLElement>('[data-initial-focus]')?.focus({ preventScroll: true });
    return () => dialog.close();
  }, []);
  useEffect(() => {
    // 在全局键位映射前处理，避免 Escape 关闭浮层后又触发一次暂停。
    const onKey = (event: KeyboardEvent) => {
      if (event.code === 'Escape' || (pause && event.code === 'KeyP')) {
        event.preventDefault();
        event.stopImmediatePropagation();
        if (!event.repeat) close?.();
      } else if (action && (event.code === 'KeyE' || event.code === 'Space')) {
        event.preventDefault();
        event.stopImmediatePropagation();
        if (!event.repeat) action();
      } else if (event.code === 'Space' && event.target instanceof HTMLButtonElement) {
        event.stopImmediatePropagation();
      }
    };
    window.addEventListener('keydown', onKey, true);
    return () => window.removeEventListener('keydown', onKey, true);
  }, [close, pause, action]);
  return (
    <dialog ref={ref} aria-label={title} className="eev-anim-fade eev-scroll"
      style={backdrop({ margin: 0, width: '100%', height: '100%', maxWidth: 'none', maxHeight: 'none', border: 0 })}
      onCancel={e => { e.preventDefault(); close?.(); }} onClick={e => { if (e.target === ref.current) close?.(); }}>
      {children}
    </dialog>
  );
}
