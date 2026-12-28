import {stonePosition} from '../../core/Stones'
import type {MatchState} from '../../core/GameLogic'
import {elevation} from '../../world/Levels'
import type {Stage} from '../../engine/render'
import {type Ctx,rect,oval} from './pixel'
import {prop} from './fixtures'
import {basis,point,plane} from './projection'

// Markers sit on the ground, before the depth pass. A wall still hides
// the stone. The flight uses the same world positions as the noise event.
export function drawStones(c:Ctx,stage:Stage,s:MatchState,visible:(x:number,y:number,r:number)=>boolean){
  const {ground,flight,nearby,aim,preview}=s.stones
  const me=s.units.find(u=>u.isLocal)!
  if(me.role!=='civilian')return
  const pic=prop('pebble')
  function mark(x:number,y:number,r:number,hue:string){
    c.save();plane(c,x,y)
    for(const d of [-1,1]){
      rect(c,d*r,-2,1,5,hue)
      rect(c,-2,d*r,5,1,hue)
    }
    c.restore()
  }
  for(const p of ground){
    const h=elevation(p.x,p.z),[x,y]=point(p.x,p.z,h)
    if(!visible(x,y,10))continue
    const near=p===nearby
    oval(c,x,y,5,2,'#070c23a0')
    if(near)mark(x,y,7,'#71ffdb')
    stage.put(near?pic:prop('pebble',1),x,y,basis.depth(p.x,p.z,h)+1)
  }
  if(aim&&preview){
    const [x,y]=point(aim.x,aim.z,elevation(aim.x,aim.z))
    mark(x,y,6,'#ffcf62')
    for(const k of preview.path)if(k.hit==='wall'||k.hit==='bounce'){
      mark(...point(k.x,k.z,elevation(k.x,k.z)),4,k.hit==='wall'?'#ffa383':'#ffc04f')
    }
    for(let i=.1;i<preview.duration;i+=.068){
      const p=stonePosition(preview,i)
      const [u,v]=point(p.x,p.z,p.y)
      rect(c,u-1,v-1,3,3,'#12183c9b')
      rect(c,u,v,2,1,'#ffe791')
    }
  }
  if(flight){
    const p=stonePosition(flight,s.time)
    const [x,y]=point(p.x,p.z,p.y)
    const [u,v]=point(p.x,p.z,elevation(p.x,p.z))
    oval(c,u,v,4,2,'#06092492')
    for(let j=1;j<=3;j++){
      const a=stonePosition(flight,s.time-.025*j)
      rect(c,...point(a.x,a.z,a.y),4-j,2,j===1?'#ffe6a1':'#ffd1809b')
    }
    stage.put(pic,x,y,basis.depth(p.x,p.z,p.y)+1)
  }
}
