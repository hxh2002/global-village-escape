import {elevation,inside} from '../world/Levels'
import {sheets,lamps} from './atlas.json'
import {plane,materialAt,reflective} from './surface'
import {dice} from './city'
import {type Ctx,rect} from './pixel'
import {sx,sy} from './projection'

// Each drop owns a landing site. Project both ends of the fall and its
// impact from that site, so a camera turn never drags a splash off its tile.
function sites(){
  const rand=dice(2847),rows=[]
  for(let i=-44;i<44;i+=2.8)for(let j=-34;j<34;j+=2.8){
    const x=i+rand(280)*.01,z=j+rand(280)*.01
    if(sheets.some(b=>inside(b,x,z)))continue
    const warm=lamps.some(l=>(x-l.x)**2+(z-l.z)**2<8)
    const m=materialAt(x,z)
    rows.push({x,z,y:m==='water'?-1.4:elevation(x,z),wet:reflective(m),phase:rand(100)*.01,rate:1.13+rand(62)*.01,warm})
  }
  return rows
}
let drops:ReturnType<typeof sites>|undefined
export function rain(c:Ctx,t:number,visible:(x:number,y:number,r:number)=>boolean){
  if(!drops)drops=sites()
  const drift=sx(1.32,-.4),fall=96-sy(1.32,-.4)
  for(const d of drops){
    const x=sx(d.x,d.z),y=sy(d.x,d.z,d.y)
    if(!visible(x,y-42,60))continue
    const q=(t*d.rate+d.phase)%1
    if(q<.72){
      const a=1-q/.72,u=x+a*drift,v=y-a*fall
      const color=d.warm?'#ffd58e9c':'#a3e4ff58'
      const h=Math.min(6,Math.ceil(.72*fall-q*fall))
      rect(c,u,v,1,Math.min(h,3),color)
      if(h>3)rect(c,u-drift*.032,v+3,1,h-3,color)
    }else if(q<.96&&d.wet){
      const a=(q-.72)/.24,r=Math.round(a*4)
      const color=d.warm?'#ffd490ad':'#a0eaff8c'
      c.save();plane(c,x,y)
      rect(c,-r-1,0,2,1,color);rect(c,r,0,2,1,color)
      c.restore()
      if(a<.5)rect(c,x,y-1-2*Math.sin(a*6),1,1,color)
    }
  }
}
