import { memo, type Ref } from 'react';
import { C, FONT, alpha } from './theme';

const G = { cx: 100, cy: 100, r: 72, a0: -125, a1: 125 };
const gAng = (t: number) => (G.a0 + (G.a1 - G.a0) * Math.max(0, Math.min(1, t))) * Math.PI / 180;
const gPt = (r: number, a: number): [number, number] => [G.cx + r * Math.sin(a), G.cy - r * Math.cos(a)];
function gArc(r: number, t0: number, t1: number): string {
  const a0 = gAng(t0), a1 = gAng(t1);
  const [x0, y0] = gPt(r, a0), [x1, y1] = gPt(r, a1);
  const large = (a1 - a0) > Math.PI ? 1 : 0;
  return `M${x0.toFixed(2)} ${y0.toFixed(2)} A${r} ${r} 0 ${large} 1 ${x1.toFixed(2)} ${y1.toFixed(2)}`;
}
const TICKS = Array.from({ length: 21 }, (_, i) => i / 20);

const GaugeFace = memo(function GaugeFace({ z0, z1 }: { z0: number; z1: number }) {
  return (
    <>
      <circle cx={G.cx} cy={G.cy} r={95} fill={C.coalDark} stroke={alpha(C.cream, 0.85)} strokeWidth={3} />
      <circle cx={G.cx} cy={G.cy} r={88} fill={C.paperLight} stroke={C.ink} strokeWidth={1} />
      <path d={gArc(G.r, 0, 1)} fill="none" stroke={alpha(C.ink, 0.25)} strokeWidth={10} />
      <path d={gArc(G.r,z0,z1)} fill="none" stroke="#75442a" strokeWidth={22}/>
      <path d={gArc(G.r,z0,z1)} fill="none" stroke="#ffbf37" strokeWidth={17}/>
      <path d={gArc(G.r,(z0+z1)/2-.014,(z0+z1)/2+.014)} fill="none" stroke="#fff6d8" strokeWidth={17}/>
      {[z0, z1].map((z, i) => {
        const a = gAng(z); const [x0, y0] = gPt(G.r - 12, a); const [x1, y1] = gPt(G.r + 12, a);
        return <line key={i} x1={x0} y1={y0} x2={x1} y2={y1} stroke={C.ink} strokeWidth={2.5} />;
      })}
      {TICKS.map(k => {
        const a = gAng(k), major = Math.round(k * 20) % 5 === 0;
        const [x0, y0] = gPt(major ? 50 : 55, a); const [x1, y1] = gPt(62, a);
        return <line key={k} x1={x0} y1={y0} x2={x1} y2={y1} stroke={C.ink} strokeWidth={major ? 2 : 1} />;
      })}
      <text x={G.cx} y={G.cy + 34} textAnchor="middle" fontSize="11" fill={C.inkDim} style={{ fontFamily: FONT.mono, letterSpacing: '0.2em' }}>GV · 07</text>
      <text x={G.cx} y={G.cy + 52} textAnchor="middle" fontSize="13" fill={C.ink} style={{ fontFamily: FONT.body, letterSpacing: '0.2em' }}>节奏校验</text>
    </>
  );
});

// 正式对局由快照驱动，练习台通过 needle 逐帧更新同一根指针。
export const needleRotation = (t: number) => `rotate(${G.a0 + t * (G.a1 - G.a0)} ${G.cx} ${G.cy})`;

export function SkillDial({ t, z0, z1, size, needle }: {
  t: number; z0: number; z1: number; size: number; needle?: Ref<SVGGElement>;
}) {
  return (
    <svg width={size} height={size} viewBox="0 0 200 200"
      style={{ display: 'block', filter: 'drop-shadow(0 4px 7px rgba(0,0,0,0.45))' }} aria-hidden="true">
      <GaugeFace z0={z0} z1={z1} />
      {!needle&&t>=z0&&t<=z1&&<circle cx="100" cy="100" r="96" fill="none" stroke="#ffdf7f" strokeWidth="7"/>}
      <g ref={needle} transform={needleRotation(t)}>
        <path d="M100 17 104 100V118H96V100Z" stroke="#fff3d6" strokeWidth="1.4" fill={C.rustDark} />
      </g>
      <circle cx="100" cy="100" r="8" fill={C.coal} stroke={C.cream} strokeWidth="1.5"/>
      <circle cx="100" cy="100" r="3" fill={C.paperDark}/>
    </svg>
  );
}
