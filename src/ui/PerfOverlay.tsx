import type React from 'react';
import { useEffect, useState } from 'react';
import type * as THREE from 'three';
import { meters } from '../core/FrameMeter';

const active = typeof location !== 'undefined' && new URLSearchParams(location.search).get('perf') === '1';

function usePerfStats(renderer: THREE.WebGLRenderer | null) {
  const [stats, setStats] = useState({ fps: 0, drawCalls: 0, triangles: 0, textureMB: 0, gpuMs: -1 });
  useEffect(() => {
    if (!active || !renderer) return;
    const meter = meters.get(renderer);
    if (!meter) return;
    const timer = window.setInterval(() => setStats({ ...meter.stats }), 450);
    return () => clearInterval(timer);
  }, [renderer]);
  return stats;
}

const PANEL: React.CSSProperties = {
  position: 'fixed', top: '35%', left: 8, zIndex: 9999,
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
  const stats = usePerfStats(renderer);
  if (!active) return null;

  return (
    <div style={PANEL}>
      <Row label="FPS"    value={`${stats.fps}`}                                warn={stats.fps < 25} />
      <Row label="draw"   value={`${stats.drawCalls}`}                          warn={stats.drawCalls > 150} />
      <Row label="tris"   value={`${(stats.triangles / 1000).toFixed(0)}k`}    warn={stats.triangles > 300000} />
      <Row label="tex"    value={`${stats.textureMB} MiB ~`}                       warn={stats.textureMB > 50} />
      <Row label="gpu"    value={stats.gpuMs < 0 ? 'N/A' : `${stats.gpuMs} ms`} warn={stats.gpuMs > 20} />
      <Row label="target" value="dc≤150 / tri≤300k / 纹理估算" />
    </div>
  );
}
