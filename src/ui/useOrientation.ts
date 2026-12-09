/**
 * useOrientation.ts — 视口尺寸、横竖屏与安全区
 * 尺寸优先读取 visualViewport（移动端地址栏/键盘伸缩时更准确）；
 * 安全区通过一个隐藏探针元素读取 CSS env(safe-area-inset-*)。
 */
import { useEffect, useState } from 'react';

export interface SafeInsets { top: number; bottom: number; left: number; right: number }
export interface OrientationInfo { portrait: boolean; w: number; h: number; safe: SafeInsets }

let probe: HTMLDivElement | null = null;

function readSafe(): SafeInsets {
  if (typeof document === 'undefined') return { top: 0, bottom: 0, left: 0, right: 0 };
  if (!probe || !probe.isConnected) {
    probe = document.createElement('div');
    probe.setAttribute('aria-hidden', 'true');
    probe.style.cssText =
      'position:fixed;left:0;top:0;width:0;height:0;visibility:hidden;pointer-events:none;' +
      'padding-top:env(safe-area-inset-top,0px);padding-bottom:env(safe-area-inset-bottom,0px);' +
      'padding-left:env(safe-area-inset-left,0px);padding-right:env(safe-area-inset-right,0px);';
    document.body.appendChild(probe);
  }
  const cs = getComputedStyle(probe);
  return {
    top: parseFloat(cs.paddingTop) || 0,
    bottom: parseFloat(cs.paddingBottom) || 0,
    left: parseFloat(cs.paddingLeft) || 0,
    right: parseFloat(cs.paddingRight) || 0,
  };
}

function measure(): OrientationInfo {
  if (typeof window === 'undefined') return { portrait: false, w: 1280, h: 720, safe: { top: 0, bottom: 0, left: 0, right: 0 } };
  const vv = window.visualViewport;
  const w = Math.round(vv ? vv.width : window.innerWidth);
  const h = Math.round(vv ? vv.height : window.innerHeight);
  return { portrait: h > w, w, h, safe: readSafe() };
}

function same(a: OrientationInfo, b: OrientationInfo): boolean {
  return a.w === b.w && a.h === b.h && a.portrait === b.portrait &&
    a.safe.top === b.safe.top && a.safe.bottom === b.safe.bottom &&
    a.safe.left === b.safe.left && a.safe.right === b.safe.right;
}

export function useOrientation(): OrientationInfo {
  const [info, setInfo] = useState<OrientationInfo>(measure);
  useEffect(() => {
    let raf = 0;
    const update = () => {
      cancelAnimationFrame(raf);
      raf = requestAnimationFrame(() => setInfo(prev => { const n = measure(); return same(prev, n) ? prev : n; }));
    };
    update();
    const vv = window.visualViewport;
    window.addEventListener('resize', update);
    window.addEventListener('orientationchange', update);
    vv?.addEventListener('resize', update);
    return () => {
      cancelAnimationFrame(raf);
      window.removeEventListener('resize', update);
      window.removeEventListener('orientationchange', update);
      vv?.removeEventListener('resize', update);
    };
  }, []);
  return info;
}
