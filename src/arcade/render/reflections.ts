import {footprint} from './receivers'
import {type Ctx,rect} from './pixel'
import {exposedAt,surfaces} from '../surface'

// Work in the receiving surface's frame. The canal carries long ripples,
// while highlights on paving stop at the next mortar joint.
export function reflection(c:Ctx,x:number,z:number,t:number,hue:string,seed:number,width:number){
  const m=exposedAt(x,z)
  if(!m||!surfaces[m].glint)return
  c.save()
  if(!footprint(c,x,z,36,m)){c.restore();return}
  c.globalAlpha=surfaces[m].glint
  for(let n=0;n<18;n++){
    const a=n*2.13+seed,b=Math.sin(a+t*2.6)
    const u=Math.cos(a)*width*.62+width*.21*b,v=n*1.56+Math.sin(a*5+t)
    const len=m==='water'?width*(1+.6*b):m==='metal'?9:2+width*(.33+.19*Math.sin(a*3))
    rect(c,u-len*.5,v,len,1,hue+(n<8?'92':n<14?'61':'3c'))
    if(b>.65)rect(c,u,v,2+n%4,1,'#fffbd69b')
  }
  c.restore()
}
