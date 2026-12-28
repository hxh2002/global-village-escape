import {type Ctx,rect} from './pixel'

// Metres per second are deliberately avoided here. The caller supplies
// projection and scale. All scenes sample the same simulation-time gust.
export const breeze=(t:number)=>.88+.19*Math.sin(t*.82)+.11*Math.sin(t*1.76+2)
export const drift=(t:number)=>.88*t-.19/.82*Math.cos(t*.82)-.11/1.76*Math.cos(t*1.76+2)
export const nightInk={
  rain:'#8dc1eb62',mist:'#a1c7fc36',drop:'#cff4ffab',foam:'#a0eaff8c',
  amber:'#ffda99ab',live:'#8dffe2aa',moon:'#fff7cd',rim:'#ffbd87',
}

// Tail behind the tip, always on the same trajectory. The last visible
// pixel lands exactly on the receiver, even on an oblique shot.
export function streak(c:Ctx,x:number,y:number,slope:number,len:number,hue:string,bright:boolean){
  const h=Math.ceil(len*.5)
  rect(c,x+slope*(h+len)*.5,y-len,1,len-h,nightInk.mist)
  rect(c,x+slope*h*.5,y-h,1,h,hue)
  if(bright)rect(c,x,y-1,1,1,nightInk.drop)
}
