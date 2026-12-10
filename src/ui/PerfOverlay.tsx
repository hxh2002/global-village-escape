/**
 * PerfOverlay.tsx — ?perf=1 性能信息面板
 *
 * 显示 FPS、draw call 数、三角面数、纹理内存、GPU 帧时间（通过 EXT_disjoint_timer_query_webgl2）。
 * 仅在 URL 含 ?perf=1 时挂载，零运行时开销时不引入任何对象。
 */
import React from 'react';
import { useEffect, useRef, useState } from 'react';
import * as THREE from 'three';

// EXT_disjoint_timer_query_webgl2 不在标准 lib 类型里，手动声明
interface TimerExt {
  TIME_ELAPSED_EXT: number;
  GPU_DISJOINT_EXT: number;
}

export interface PerfStats {
  fps: number;
  drawCalls: number;
  triangles: number;
  textureMB: number;
  gpuMs: number;    // -1 = 不支持
}

function usePerfStats(renderer: THREE.WebGLRenderer | null, active: boolean): PerfStats {
  const gpuRef = useRef<{ ext: TimerExt | null; query: WebGLQuery | null; pending: boolean }>({
    ext: null, query: null, pending: false,
  });
  const gpuMsRef = useRef(-1);
  const [stats, setStats] = useState<PerfStats>({ fps: 0, drawCalls: 0, triangles: 0, textureMB: 0, gpuMs: -1 });

  useEffect(() => {
    if (!active || !renderer) return;
    // Three.js requires WebGL2; cast is safe here
    const gl = renderer.getContext() as WebGL2RenderingContext;
    const ext = gl.getExtension('EXT_disjoint_timer_query_webgl2') as (TimerExt | null);
    gpuRef.current.ext = ext;

    let last = performance.now(), frameCount = 0, rafId = 0;

    const tick = (now: number) => {
      rafId = requestAnimationFrame(tick);
      frameCount++;
      const elapsed = now - last;
      if (elapsed < 500) return;
      last = now;

      const fps = Math.round((frameCount / elapsed) * 1000);
      frameCount = 0;

      const info = renderer.info;
      const drawCalls = info.render.calls;
      const triangles = info.render.triangles;
      const textureMB = parseFloat(
        ((info.memory.textures * 0.25) + (info.memory.geometries * 0.1)).toFixed(1)
      );

      let gpuMs = gpuMsRef.current;
      if (ext) {
        const { query, pending } = gpuRef.current;
        if (pending && query) {
          const available = gl.getQueryParameter(query, gl.QUERY_RESULT_AVAILABLE) as boolean;
          const disjoint = gl.getParameter(ext.GPU_DISJOINT_EXT) as boolean;
          if (available && !disjoint) {
            const ns = gl.getQueryParameter(query, gl.QUERY_RESULT) as number;
            gpuMs = parseFloat((ns / 1e6).toFixed(2));
            gpuMsRef.current = gpuMs;
          }
          if (available || disjoint) {
            gl.deleteQuery(query);
            gpuRef.current.query = null;
            gpuRef.current.pending = false;
          }
        }
        if (!gpuRef.current.pending) {
          const q = gl.createQuery();
          if (q) {
            gpuRef.current.query = q;
            gpuRef.current.pending = true;
            gl.beginQuery(ext.TIME_ELAPSED_EXT, q);
            Promise.resolve().then(() => {
              try { gl.endQuery(ext.TIME_ELAPSED_EXT); } catch { /* noop */ }
            });
          }
        }
      }

      setStats({ fps, drawCalls, triangles, textureMB, gpuMs });
    };
    rafId = requestAnimationFrame(tick);
    return () => {
      cancelAnimationFrame(rafId);
      if (gpuRef.current.query) {
        try {
          const gl2 = renderer.getContext() as WebGL2RenderingContext;
          gl2.deleteQuery(gpuRef.current.query);
        } catch { /* noop */ }
        gpuRef.current.query = null;
        gpuRef.current.pending = false;
      }
    };
  }, [active, renderer]);

  return stats;
}

const PANEL: React.CSSProperties = {
  position: 'fixed', top: 8, left: 8, zIndex: 9999,
  background: 'rgba(10, 14, 19, 0.88)', border: '1px solid #303b44',
  borderRadius: 4, padding: '6px 10px', fontFamily: 'monospace', fontSize: 12,
  color: '#a6b3b8', lineHeight: 1.7, pointerEvents: 'none',
};
const LABEL: React.CSSProperties = { color: '#64757f', marginRight: 6 };

function Row({ label, value, warn }: { label: string; value: string; warn?: boolean }) {
  return (
    <div>
      <span style={LABEL}>{label}</span>
      <span style={warn ? { color: '#c04535' } : undefined}>{value}</span>
    </div>
  );
}

interface Props { renderer: THREE.WebGLRenderer | null }

export function PerfOverlay({ renderer }: Props) {
  const active = typeof location !== 'undefined' && new URLSearchParams(location.search).has('perf');
  const stats = usePerfStats(renderer, active);
  if (!active) return null;

  return (
    <div style={PANEL}>
      <Row label="FPS"    value={`${stats.fps}`}                                warn={stats.fps < 25} />
      <Row label="draw"   value={`${stats.drawCalls}`}                          warn={stats.drawCalls > 150} />
      <Row label="tris"   value={`${(stats.triangles / 1000).toFixed(0)}k`}    warn={stats.triangles > 300000} />
      <Row label="tex"    value={`${stats.textureMB} MB`}                       warn={stats.textureMB > 50} />
      <Row label="gpu"    value={stats.gpuMs < 0 ? 'N/A' : `${stats.gpuMs} ms`} warn={stats.gpuMs > 20} />
      <Row label="target" value="dc≤150 / tri≤300k / tex≤50MB" />
    </div>
  );
}
