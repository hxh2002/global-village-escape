import {breeze,nightInk,streak} from './climate'
import {plane} from './projection'
import {lamps} from '../models'
import {waterLevel,exposedAt,reflective,acceptsPatch,lampReaches} from '../surface'
import {dice} from '../../engine/random'
import {type Ctx,rect} from './pixel'
import {sx,sy} from './projection'

// Each drop owns a landing site. Project both ends of the fall and its
// impact from that site, so a camera turn never drags a splash off its tile.
function sites(){
  const rand=dice(2847),rows=[]
  for(let i=-44;i<44;i+=2.8)for(let j=-34;j<34;j+=2.8){
    const x=i+rand(280)*.01,z=j+rand(280)*.01
    const m=exposedAt(x,z)
    if(!m)continue
    const warm=lamps.some(l=>(x-l.x)**2+(z-l.z)**2<6&&lampReaches(l,x,z))
    const wet=reflective(m)&&acceptsPatch(m,x,z,.4)
    rows.push({x,z,y:m==='water'?waterLevel:0,wet,phase:rand(100)*.01,rate:1.13+rand(62)*.01,warm})
  }
  // Continue the rain beyond the walkable atlas without changing any
  // of the existing on-land sites or the random stream used by gameplay.
  for(let i=-54;i<54;i+=3.6)for(let j=34;j<62;j+=3.6){
    rows.push({x:i+rand(360)*.01,z:j+rand(360)*.01,y:waterLevel,wet:true,
      phase:rand(100)*.01,rate:.75+rand(46)*.01,warm:false})
  }
  return rows
}
let drops:ReturnType<typeof sites>|undefined
export function rain(c:Ctx,t:number,powered:boolean,water:boolean,visible:(x:number,y:number,r:number)=>boolean){
  if(!drops)drops=sites()
  const wind=breeze(t),drift=sx(1.51,-.44)*wind,fall=96-sy(1.51,-.44)*wind
  for(const d of drops){
    if((d.y===waterLevel)!==water)continue
    const x=sx(d.x,d.z),y=sy(d.x,d.z,d.y)
    if(!visible(x,y-42,60))continue
    const q=(t*d.rate+d.phase)%1
    if(q<.72){
      const a=1-q/.72,u=x+a*drift,v=y-a*fall
      const bright=d.warm&&a<.41
      const color=bright?powered?nightInk.live:nightInk.amber:d.phase<.37?nightInk.mist:nightInk.rain
      const len=d.phase<.37?4:d.phase<.84?6:9
      streak(c,u,v,drift/fall,len,color,bright||d.phase>.85)
    }else if(q<.96&&d.wet){
      const a=(q-.72)/.24,r=Math.round(a*4)
      const color=d.warm?powered?nightInk.live:nightInk.amber:nightInk.foam
      c.save();plane(c,x,y)
      if(water){
        // Two thinning arcs expand from the exact last position of the drop.
        c.globalAlpha=a<.29?.68:a<.65?.4:.19
        const radius=Math.round(1+a*7)
        for(const side of [-1,1]){
          rect(c,-radius*.56,side*radius,radius*1.18,1,color)
          rect(c,side*radius,-radius*.4,1,radius*.9,color)
          rect(c,side*radius*.75,-radius*.71,2,1,color)
          rect(c,side*radius*.75,radius*.71,2,1,color)
        }
      }else{
        rect(c,-r-1,0,2,1,color);rect(c,r,0,2,1,color)
      }
      c.restore()
      if(a<.5)rect(c,x,y-1-2*Math.sin(a*6),1,1,color)
    }
  }
}

// Side view uses the same wind and rain palette. The track is drawn
// before the cast, and water impacts only after the mirror is resolved.
export class PlatformRain{
  private drops:{x:number;phase:number;speed:number;near:boolean;floor:number}[]=[]
  private rings:{x:number;y:number;phase:number}[]=[]
  constructor(private width:number,h:number,private floor:number){
    const roll=dice(273)
    const lines=Math.min(210,Math.ceil(width*floor/720))
    for(let i=0;i<lines;i++){
      const near=i%4===0
      this.drops.push({x:roll(width+floor*.25+8),phase:roll(100)*.01,speed:(near?195:130)+roll(68),
        near,floor:floor+roll(12)-8})
    }
    const depth=h-floor-18
    for(let i=0;i<Math.min(72,width*depth/1150)&&depth>7;i++)
      this.rings.push({x:roll(width+24),y:floor+22+roll(depth-7),phase:roll(100)*.01})
  }
  track(c:Ctx,t:number,scroll:number){
    const w=this.width,wind=breeze(t)*.19,span=w+this.floor*.25+8
    for(const d of this.drops){
      const run=d.floor+36
      const y=(t*d.speed+d.phase*run)%run
      const offset=scroll*(d.near?.8:.32)
      const x=(d.x-offset%span+span)%span-this.floor*.25-4
      const u=x+(d.floor-y)*wind
      if(u< -4||u>w)continue
      const lit=y>this.floor-68&&Math.abs(Math.abs(u-w*.5)-w*.32)<17
      if(y<d.floor){
        streak(c,u,y,wind,d.near?8:5,lit?nightInk.amber:d.near?nightInk.rain:nightInk.mist,lit&&d.near)
      }else if(d.near&&y-d.floor<23){
        const r=(y-d.floor)*.16
        rect(c,x-r,d.floor-r*.45,1,1,nightInk.drop)
        rect(c,x+r,d.floor,2,1,nightInk.foam)
      }
    }
  }
  river(c:Ctx,t:number,scroll:number){
    const span=this.width+24
    for(const a of this.rings){
      const q=(t*.87+a.phase)%1
      if(q>.36)continue
      const r=Math.round(1+q*21),x=(a.x-scroll*.47%span+span)%span-12
      const y=a.y
      c.globalAlpha=q<.09?.9:q<.23?.51:.23
      for(const dir of [-1,1]){
        rect(c,x+dir*r,y,2,1,nightInk.foam)
        rect(c,x-r*.48,y+dir*r*.36,r,1,nightInk.foam)
      }
      if(q<.09)rect(c,x,y-2,1,2,nightInk.drop)
    }
    c.globalAlpha=1
  }
}
