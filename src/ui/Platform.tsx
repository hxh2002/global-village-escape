import { memo, useId } from 'react';
import { useOrientation } from './useOrientation';

// 站台分景。标题、出发和天亮使用同一地点，不同光照、列车位置和人物状态。
export const Platform=memo(function Platform({depart=false,dawn=false,empty=false}:{depart?:boolean;dawn?:boolean;empty?:boolean}){
  const key=useId().replace(/:/g,'');
  const id=(s:string)=>key+s;
  const paint=(s:string)=>'url(#'+id(s)+')';
  const {portrait,w,h}=useOrientation();
  const narrow=portrait||w/h<1.12;
  return <svg className="ns-art" viewBox={narrow?'710 0 820 900':'0 0 1600 900'} aria-hidden preserveAspectRatio={narrow?'xMidYMid slice':'xMaxYMid slice'}>
    <defs>
      <linearGradient id={id('sky')} x2="0" y2="1">
        <stop stopColor={dawn?'#445363':'#0a1924'}/><stop offset=".32" stopColor={dawn?'#cb896e':'#28505d'}/>
        <stop offset=".56" stopColor={dawn?'#ffd798':'#82a3a1'}/><stop offset=".75" stopColor="#314e54"/>
      </linearGradient>
      <linearGradient id={id('coat')} x2=".93" y2=".38">
        <stop stopColor="#ffc17d"/><stop offset=".09" stopColor="#bb7548"/><stop offset=".38" stopColor="#79523f"/>
        <stop offset=".75" stopColor="#43373a"/><stop offset="1" stopColor="#212731"/>
      </linearGradient>
      <linearGradient id={id('road')} x2=".06" y2="1">
        <stop stopColor="#376069"/><stop offset=".37" stopColor="#122f3a"/><stop offset="1" stopColor="#061520"/>
      </linearGradient>
      <radialGradient id={id('haze')}><stop stopColor="#ffd996" stopOpacity=".97"/><stop offset=".28" stopColor="#f9a855" stopOpacity=".45"/><stop offset="1" stopColor="#faa15f" stopOpacity="0"/></radialGradient>
      <radialGradient id={id('moon')}><stop stopColor="#faf1c2"/><stop offset=".33" stopColor="#feefd2" stopOpacity=".43"/><stop offset="1" stopColor="#8dd9df" stopOpacity="0"/></radialGradient>
      <pattern id={id('rain')} width="191" height="190" patternUnits="userSpaceOnUse">
        <path d="M10 0L1 34M111 67l-6 25m59 33-9 39M82 103l-5 19M38 162l-5 20M140 12l-4 19M59 31l-8 36" stroke="#b3d5d4" strokeWidth="1.35" opacity=".32"/>
      </pattern>
      <pattern id={id('grit')} width="140" height="100" patternUnits="userSpaceOnUse">
        <filter id={id('grain')}><feTurbulence baseFrequency=".65" numOctaves="3" stitchTiles="stitch"/></filter>
        <rect width="140" height="100" opacity=".15" filter={paint('grain')}/>
      </pattern>
      <g id={id('car')}>
        <path fill="#0c242d" d="M0 31Q0 8 30 7H364Q390 9 390 30V181H0Z"/>
        <path fill="#34525a" d="M4 27Q6 12 34 11H370L384 26Z"/>
        <path fill="#8b4a37" d="M0 111H390V130H0z"/>
        <path stroke="#dab581" d="M0 109H390M0 133H390"/>
        {Array.from({length:7},(_,i)=><g key={i} transform={'translate('+(22+i*51)+',45)'}>
          <rect x="-4" y="-3" width="46" height="53" rx="4" fill="#030f18"/>
          <rect width="37" height="47" rx="2" fill={i===1||i===5?'#92664c':'#e9ab65'}/>
          <rect width="37" height="15" fill="#ffdb94" opacity=".7"/>
          <path d="M0 16H37M26 0V48" stroke="#423a31" strokeWidth="2"/>
          {(i===4||i===2)&&<path d="M4 47L9 40Q23 36 14 31Q9 20 19 21Q28 23 24 32L20 36 35 47Z" fill="#42332c"/>}
        </g>)}
        <path fill="#081822" d="M0 150H399V174H0ZM34 171h82v26H34zm248 0h76v26h-76z"/>
      </g>
    </defs>
    <rect width="1600" height="900" fill={paint('sky')}/>
    <circle cx="978" cy="256" r="233" fill={paint('moon')}/>
    <circle cx="978" cy="256" r="69" fill="#fff0ca" opacity=".92"/>
    <g fill="#446574" opacity=".46">
      <path d="M0 266L266 211 392 235 501 201 668 217 736 250 828 247 988 273 720 271 450 292 0 300ZM875 298L973 281 1067 288 1202 244 1349 264 1600 175V298Z"/>
      <path d="M1010 218l159-25 32 7 92-21 190 9-40 25-160-4z"/>
    </g>
    <path d="M0 389L240 327 378 372 479 348 521 388 679 357 750 384 843 364 941 415 1064 372 1203 409 1432 318 1526 370 1600 355V590H0Z" fill="#304d5a"/>
    <path d="M0 466L236 386 397 427 625 393 850 446 1000 415 1101 439 1220 396 1370 425 1600 392V560H0Z" fill="#193843"/>
    <g fill="#17323d" stroke="#1a3540" strokeWidth="5">
      <path d="M380 480V398H575V412H670V492M711 467V245H729V453M813 464V388H943V474"/>
      <path d="M620 487L659 156 700 487M637 294h43M645 241h28M636 331h47m-44-13 40-44h-38l47 91h-60l63 60M659 168V101" fill="none"/>
      <path stroke="#f79666" d="M659 100v10"/>
    </g>
    <path d="M0 530H1600V900H0Z" fill={paint('road')}/>
    <g transform="translate(0 340)">
      <g className={depart?'ns-depart':'ns-train'}>
        {[0,1,2,3,4,5].map(i=><use key={i} href={'#'+id('car')} x={-211+i*395}/>)}
      </g>
    </g>
    <path d="M0 535H1600V553H0ZM0 575H1600V592H0z" fill="#061824"/>
    <path d="M0 534H1600M0 575H1600M0 598H1600" stroke="#88aaa9" strokeWidth="3"/>
    <g fill="#93b2aa" opacity=".32">{Array.from({length:78},(_,i)=><rect key={i} x={(i*373)%1600} y={621+(i*83)%252} width={8+i%11*7} height={i%3+1}/>)}</g>
    <path d="M0 638H1600M0 646H1600" stroke="#d3ac70" strokeWidth="2" opacity=".72"/>
    <path d="M-400 888L835 604M143 915L934 602M712 928L1022 606M1349 945L1171 605M1825 932L1268 606M0 728H1600M0 852H1600" fill="none" stroke="#06141d" strokeWidth="4"/>
    <g fill="none" stroke="#071e2b">
      <path d="M-20 134Q440 321 817 126Q1234 285 1690 32M-20 144Q440 343 817 140Q1100 285 1690 71M814 130Q1004 173 1502 70" strokeWidth="4"/>
      <path d="M816 95L838 626M768 125L876 125M780 146H864" strokeWidth="11"/>
      <path d="M777 109V126M790 109V126M848 109V126M863 109V126" strokeWidth="6"/>
      <path d="M828 340Q825 271 896 328" strokeWidth="9"/>
    </g>
    <path d="M878 333L889 318H909L923 333Z" fill="#0b1b23"/>
    <ellipse cx="900" cy="339" rx="133" ry="136" fill={paint('haze')}/>
    <path fill="#ffdfa3" d="M882 333H920L911 343H892Z"/>
    <path d="M889 343H912L1056 619H720Z" opacity=".13" fill="#f7bc76"/>
    <ellipse cx="887" cy="638" rx="206" ry="68" opacity=".56" fill={paint('haze')}/>
    <g fill="#ffb96e" opacity=".55"><path d="M806 621l128 1-105 3zm83 18h78l-30 3H816zm-65 29h126l-65 4H767zm-48 30h79l27 2-74 3zM702 780h81l-29 3h-66z"/></g>
    <path d="M1590 0H1098L1600 212V0M1464 163H1600V838L1472 799Z" fill="#081720"/>
    <path d="M1099 0H1580V143L1447 132Z" fill="#172630"/>
    <path d="M1143 0L1600 183M1510 119L1320 341M1483 112V790" stroke="#0a1820" strokeWidth="16"/>
    <g transform="translate(1265 130) rotate(5)">
      <path d="M22 -75V0M121 -40V0" stroke="#0a1721" strokeWidth="5"/>
      <rect width="147" height="85" fill="#112730" stroke="#09171f" strokeWidth="6"/>
      <rect x="6" y="6" width="135" height="73" fill="none" stroke="#b9b99d" strokeWidth="2"/>
      <text x="71" y="65" fontSize="62" textAnchor="middle" fill="#d4c9a2" fontWeight="bold" fontFamily="serif">07</text>
    </g>
    {!empty&&<g transform="translate(1150 280)">
      <g className="ns-breathe">
        <path fill="#0d1a25" d="M-81 296L92 275Q88 430 138 592L140 644H-143Z"/>
        <path fill="#1c2630" d="M-71 351L-29 398L-98 625H-142ZM12 405L58 592H2Z"/>
        <path d="M-32 117L-31 75 25 69 42 135Z" fill="#aa6740"/>
        <path fill="#f2b877" d="M-54 31L-59 65L-68 82L-58 85L-54 94L-50 107Q-42 116 -19 102L4 78L3 30Z"/>
        <path d="M-57 67L-50 69L-42 65M-60 92H-54" stroke="#532f2a" strokeWidth="2" fill="none"/>
        <path fill="#101c25" d="M-65 58Q-68 14 -39 3Q-3 -17 36 5Q75 25 55 80Q39 96 29 117L4 114Q-25 98 -33 58Q-36 81 -26 96Q-48 80 -41 46L-62 60Z"/>
        <path fill="#111b23" d="M41 29Q75 4 86 34Q98 55 78 71L46 65Z"/>
        <path fill="#2c3036" d="M-60 43Q-26 -29 38 13Q-8 2 -60 43M-24 28Q3 6 52 41L3 24L48 59Q8 33 -24 28"/>
        <path stroke="#df9053" strokeWidth="3" fill="none" d="M-66 55Q-70 -2 -6 -4M-49 17Q-83 31 -76 68M46 22Q62 29 61 59"/>
        <path fill={paint('coat')} d="M-49 128L-112 169L-123 225L-104 304Q-98 360 -152 511L-121 534Q-10 574 146 533L122 395L95 280L125 190L109 155L55 126Z"/>
        <path fill="#302830" opacity=".78" d="M86 180L27 323L92 246L55 410L126 516L140 479L92 305L121 207ZM-57 211L-17 341L-69 309L-76 411L-84 216Z"/>
        <path d="M0 185L-26 317L-7 375L-45 494M72 172L16 259M-28 512L-10 451" fill="none" stroke="#be8450" opacity=".53" strokeWidth="3"/>
        <path d="M-92 166L-30 188L19 194L85 169L73 137L-44 132Z" fill="#a66c48"/>
        <path fill="#302631" d="M-103 169L-82 153L134 422L109 444Z"/>
        <path d="M-98 166L111 428M-80 176L119 425" stroke="#c28451" strokeWidth="2"/>
        <path d="M-78 198L-65 187L-41 216L-56 229Z" stroke="#d99449" strokeWidth="4" fill="none"/>
        <path fill={paint('coat')} d="M-97 166Q-119 165 -131 219L-155 310L-141 422L-98 421L-95 321L-73 222Z"/>
        <path d="M-98 166Q-121 163 -131 219L-155 310L-141 422M-128 222L-119 305L-151 324" stroke="#f6b66f" strokeWidth="3" fill="none"/>
        <path fill="#37282a" d="M-144 410L-97 403L-98 432L-142 440Z"/>
        <path fill="#21252e" d="M98 169L126 171L166 336L155 427L119 427L113 329L79 224Z"/>
        <g transform="translate(46 383) rotate(-9)">
          <path d="M0 0H132V158H0Z" fill="#231e24" stroke="#100f18" strokeWidth="5"/>
          <path d="M0 0L104 5L120 54L13 87Z" fill="#593629"/>
          <path d="M5 5L16 80L111 52M45 50L49 118" stroke="#b57944" fill="none" strokeWidth="3"/>
          <path d="M42 78H58V93H42Z" fill="none" stroke="#e5a85b" strokeWidth="4"/>
        </g>
        <g className="ns-scarf">
          <path d="M27 122Q112 119 159 163T279 188L265 207L283 222Q196 230 140 189T27 148Z" fill="#a53529"/>
          <path d="M42 133Q100 115 159 162T279 188Q208 218 149 174T42 133" fill="#e05b35"/>
        </g>
        <path d="M-55 107L46 99Q75 101 72 124L54 162L-58 141Z" fill="#953324"/>
        <path d="M-55 107L53 99L-23 118L53 138L-50 130Z" fill="#e65d32"/>
        <path d="M-58 111L-43 104L5 104L-46 111L-51 133" fill="#ffc26c"/>
      </g>
    </g>}
    {!dawn&&<rect className="ns-rain" x="-200" y="-300" width="2000" height="1500" fill={paint('rain')}/>}
    <rect width="1600" height="900" fill={paint('grit')} style={{mixBlendMode:'soft-light'}}/>
  </svg>;
});
