import { memo } from 'react';
import painting from '../art/plates/last-train.webp';

// 雨、炉火和落叶单独绘制。插画保持静止，让雨线和火星跨过不同景深。
export const TrainArt = memo(function TrainArt() {
  return <div className="ns-art ns-platform" aria-hidden>
    <img alt="" src={painting} draggable={false}/>
    <svg width="100%" height="100%" className="ns-showers">
      <defs>
        <pattern id="shower" width="191" height="190" patternUnits="userSpaceOnUse">
          <path stroke="#b8edff" strokeWidth="1" d="M8 4l-5 19M29 104l-5 20M93 16l-3 13M111 67l-7 28M45 169l-5 19M182 129l-9 34"/>
          <path stroke="#a3dbee" opacity=".55" d="M54 14l-3 13M132 114l-3 12M80 110l-7 28M18 50l-4 19M152 35l-5 20M96 165l-3 13"/>
        </pattern>
      </defs>
      <rect className="ns-rain" width="120%" height="160%" x="0" y="-210" fill="url(#shower)"/>
    </svg>
    {Array.from({length:24},(_,i)=><i key={i} className="ns-ember" style={{
      left: 25+(i*37%69)+'%', top:45+i*13%52+'%', animationDuration:6+i%6+'s', animationDelay:-i*2.31+'s'
    }}/>)}
    {[12,35,46,63,74,92].map((x,i)=><i key={x} className="ns-maple" style={{
      left:x+'%', animationDuration:10+i*1.6+'s', animationDelay:-i*4.7+'s'
    }}/>)}
  </div>;
});
