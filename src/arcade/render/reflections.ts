import {footprint} from './receivers'
import {type Ctx,rect,halo} from './pixel'
import {basis} from './projection'
import {exposedAt,surfaces} from '../surface'

// Return to upright screen pixels without changing the receiver clip.
// A streetlamp stays over its reflection as the mortar lines turn below.
export function upright(c:Ctx){
  const {xx,xz,yx,yz}=basis
  c.transform(yz*.08,-yx*.08,-xz*.08,xx*.08,0,0)
}
export function reflection(c:Ctx,x:number,z:number,t:number,hue:string,seed:number,width:number){
  const m=exposedAt(x,z)
  if(!m||m==='water'||!surfaces[m].glint)return
  c.save()
  if(!footprint(c,x,z,54,m)){c.restore();return}
  c.globalAlpha=surfaces[m].glint
  for(let n=0;n<13;n++){
    const a=n*2.13+seed,b=Math.sin(a+t*2.6)
    const u=Math.cos(a)*width*.62+width*.21*b,v=n*1.56+Math.sin(a*5+t)
    const len=m==='metal'?9:2+width*(.33+.19*Math.sin(a*3))
    rect(c,u-len*.5,v,len,1,hue+(n<8?'92':'61'))
  }
  upright(c)
  const length=width*3.2
  halo(c,0,length*.55,width*1.35,hue+'53',length*.67)
  for(let j=0;j<length;j++){
    const k=j/length,wave=Math.sin(j*3.67+seed+t*2.4)+.62*Math.cos(j*.92-t)
    if(wave<-.66)continue
    const r=Math.max(1,Math.round(width*(.22+k*.42+wave*.16)))
    const mid=Math.round(wave*k*width*.32)
    c.globalAlpha=surfaces[m].glint*(.34+.17*wave)*(1-.58*k)
    rect(c,mid-r,j,2*r,1,hue)
    if(wave>.14)rect(c,mid-r*.5,j,r,1,'#fff5bd')
  }
  c.restore()
}
