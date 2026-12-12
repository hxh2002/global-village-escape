import { useId } from 'react';
import { C, FONT } from './theme';

/** 原创木刻式扉页。夜车仅在入场简报里离开站台，路线图与人物卡另用公开设定。 */
export function Station({ depart = false }: { depart?: boolean }) {
  const id = useId();
  const sky = id + '-sky';
  const lamp = id + '-lamp';
  return (
    <svg viewBox="0 0 480 144" aria-hidden="true" width="100%" style={{ display: 'block', background: C.coalDark }}>
      <defs>
        <linearGradient id={sky} x1="0%" x2="25%" y1="30%" y2="100%">
          <stop stopColor="#3D666C"/><stop offset=".58" stopColor="#7D9F94"/><stop offset="1" stopColor="#D2C5A1"/>
        </linearGradient>
        <linearGradient id={lamp} x2="0" y2="1">
          <stop stopColor="#F3C570"/><stop offset="1" stopColor="#ED9655"/>
        </linearGradient>
      </defs>
      <path fill={`url(#${sky})`} d="M0 0H480V144H0Z"/>
      <circle cx="111" cy="52" r="32" fill="#EEE2BC"/>
      <path fill="#91ABA2" d="M5 34l73-3 10 3 41 1-34 2H56zM104 47l56-5 58 1-30 4zM198 28l55-4 38 4zm79 25 75-5 20 3z"/>
      <path fill="#557C79" d="M0 66L30 57 74 65 115 60 172 74 213 63 283 69 330 60 410 78 460 60 480 62V123H0Z"/>
      <path fill="#335458" d="M0 72l39-6 44 12 38-6 42 21 32-15h29l21 7 23-11 62 13 44-7 35 4 21-12 50-7v60H0Z"/>
      {/* 装卸仓库与广播塔 */}
      <g stroke="#21393E" strokeWidth="1.5" fill="none">
        <path d="M187 87l9-53 10 53M196 22v13m-5 8h10m-11 9h12m-13 10h15M194 43l7 9-10 10 12 11h-14l12-11-9-10 7-9"/>
      </g>
      <path fill="#20343A" d="M0 70h45l22 12 24-11h37v-9h6v11l15 10 19-8h30l25 12 36-9v52H0Z"/>
      <path fill="#10252D" d="M0 82h28l18-10 26 13h86v6L0 94Z"/>
      {[12, 23, 91, 102, 113, 165, 176, 198, 209].map(x => <rect key={x} x={x} y="83" width="7" height="4" fill="#DDA260"/>)}
      {/* 站房钟楼、瓦面与檐下窗框 */}
      <path fill="#11232C" d="M208 79l31-27h177l34 27h-6v33H213V79Z"/>
      <path fill="#305055" d="M218 70l21-18h167l-20 18z"/>
      {[60,64,68].map(y => <path key={y} d={`M${305-y} ${y}h162`} stroke="#45625D"/>)}
      <path fill="#243A3C" d="M317 40h35v54h-35z"/>
      <path fill="#10232A" d="M311 42l23-22 24 22v3h-47zM333 12h2v13h-2z"/>
      <circle cx="334" cy="58" r="11" fill="#E9CE90"/>
      <path d="M334 49v9l-6 3" stroke="#1C3438" strokeWidth="2" fill="none"/>
      <rect x="218" y="80" width="218" height="25" fill={`url(#${lamp})`}/>
      {[226,245,264,283,302,321,340,359,378,397,416].map(x => <rect key={x} x={x} y="80" width="5" height="28" fill="#243338"/>)}
      <path d="M211 96h227M212 86h230" stroke="#1B2F34" strokeWidth="2"/>
      <path d="M191 74H464l-8 7H199Z" fill="#0D2229"/>
      {[206,257,308,359,410,447].map(x => <path key={x} d={`M${x} 79v30m-8-29 8 8 8-8`} stroke="#13242B" strokeWidth="4" fill="none"/>)}
      {/* 站台、轨面及雨水反光 */}
      <path fill="#0E2029" d="M0 102h480v42H0z"/>
      <path fill="#375256" d="M0 112h480v2H0zm0 8h480v1H0zM28 128h192l-98 3zm113 10h141l-92 2zm139-12 185 2-101 3z"/>
      <path d="M151 109h253m-147 13h50m42 0h76m-193 6h30m48 5h54m-73 5h32" stroke="#BE8E55" strokeWidth="1.6"/>
      {/* 电线、街灯及前景站牌 */}
      <g stroke="#0C2028" fill="none">
        <path d="M-8 6Q26 25 61 18Q192 74 294 22Q379 55 482 13M-8 18Q38 35 61 25Q164 83 294 24Q384 64 486 20"/>
        <path d="M61 9v105M45 18h32M46 25h30M294 14v88m-12-79h25" strokeWidth="4"/>
        <path d="M53 12v12m15-12v12m218-6v8m15-8v8" strokeWidth="2"/>
      </g>
      <path fill="#0B1A21" d="M17 40h6v78h-6zM6 37h28l-6-7H12zM440 16h7v117h-7z"/>
      <path fill="#EDB767" d="M12 37h16l-4 4h-8z"/>
      <rect x="414" y="29" width="58" height="36" rx="2" fill="#162F36" stroke="#D7CBAB" strokeWidth="2"/>
      <text x="443" y="54" textAnchor="middle" fontFamily={FONT.mono} fontSize="23" letterSpacing="3" fontWeight="bold" fill="#EDDEBB">07</text>
      {depart && <g className="eev-train">
        {[0,180,360].map(x => <g key={x} transform={`translate(${x},0)`}>
          <rect x="-6" y="66" width="175" height="53" rx="6" fill="#162E33"/>
          <rect x="-6" y="101" width="175" height="5" fill="#AF6448"/>
          {Array.from({length: 7}, (_, i) => <rect key={i} x={5+i*23} y="76" width="17" height="17" fill="#E4B46F"/>)}
        </g>)}
      </g>}
    </svg>
  );
}
