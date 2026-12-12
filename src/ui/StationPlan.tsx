import { useState } from 'react';
import { BLOCKS, TASKS, EXITS, ROADS, RAIL_Z, WORLD } from '../world/MapData';
import { C, FONT, alpha, smallLabel } from './theme';

const sites = [...TASKS, ...EXITS];
const extent = WORLD.max - WORLD.min;
const serial = (i: number) => i < TASKS.length ? String(i + 1) : String.fromCharCode(65 + i - TASKS.length);

/** 站区平面图只标示公共设施与出口，不读取单局状态。 */
export function StationPlan() {
  const [selected, select] = useState(0);
  return (
    <div style={{ display: 'grid', gridTemplateColumns: 'repeat(auto-fit, minmax(min(100%, 260px), 1fr))', alignItems: 'center', gap: 16 }}>
      <div>
        <div style={{ ...smallLabel(C.inkSoft), display: 'flex', justifyContent: 'space-between', paddingBottom: 8 }}>
          <span>第七示范村 · 转运站</span><span>↑ 北</span>
        </div>
        <svg role="img" aria-label={`转运站平面图，已标出${sites[selected].label}`}
          viewBox={`${WORLD.min-3} ${WORLD.min-3} ${extent+6} ${extent+6}`}
          style={{ display: 'block', width: '100%', maxWidth: 360, margin: 'auto', border: `1px solid ${C.inkDim}`, background: C.paperLight }}>
          <rect x={WORLD.min} y={WORLD.min} width={extent} height={extent} fill={alpha(C.olive, 0.16)} stroke={C.inkDim} strokeWidth={0.22}/>
          {ROADS.map(({x0,z0,x1,z1}, i) => <rect key={i} x={x0} y={z0} width={x1-x0} height={z1-z0} fill={C.paperLight}/>)}
          <path d={`M-29 ${RAIL_Z}h58`} stroke={C.inkDim} strokeWidth={1.1} strokeDasharray="0.4 1"/>
          <path d={`M-29 ${RAIL_Z - 0.34}h58m-58 .68h58`} stroke={C.inkDim} strokeWidth={0.22}/>
          {BLOCKS.map(({x0,z0,x1,z1,blocksSight}, i) =>
            <rect key={i} x={x0} y={z0} width={x1-x0} height={z1-z0} fill={blocksSight ? '#667973' : C.paperDark} stroke={C.coal} strokeWidth={0.18}/>)}
          {sites.map(({x,z,id}, i) => <g key={id} transform={`translate(${x} ${z})`}>
            {selected === i && <circle r={3.6} fill="none" stroke={C.rustDark} strokeWidth={0.46}/>}
            <rect x={-2.45} y={-2.45} width={4.9} height={4.9} rx={i<TASKS.length ? 2.45 : 0.35}
              fill={selected === i ? C.rustDark : i<TASKS.length ? C.coalDark : C.oliveDark} stroke={C.cream} strokeWidth={0.25}/>
            <text x="0" y="1.1" fill={C.cream} fontFamily={FONT.mono} fontSize={3.6} fontWeight="bold" textAnchor="middle">{serial(i)}</text>
          </g>)}
        </svg>
      </div>
      <div>
        <div style={{ fontSize: 13, marginBottom: 6, color: C.inkSoft }}>选取下方地名，在图上查找位置。</div>
        {sites.map(({id,label}, i) =>
          <button key={id} className="eev-btn" aria-pressed={i===selected} onClick={() => select(i)}
            style={{ display: 'flex', alignItems: 'center', gap: 12, width: '100%', padding: '0 12px',
              background: i===selected ? C.rustDark : 'transparent', color: i===selected ? C.cream : C.ink,
              borderBottom: `1px dashed ${C.rule}`, fontSize: 14 }}>
            <b style={{ fontFamily: FONT.mono, fontSize: 16 }}>{serial(i)}</b>{label}
            <span style={{ marginLeft: 'auto', fontSize: 12 }}>{i<TASKS.length ? '设施' : '出口'}</span>
          </button>)}
      </div>
    </div>
  );
}
