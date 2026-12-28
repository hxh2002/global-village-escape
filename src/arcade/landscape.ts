import {BLOCKS,LAMPS,LOCKERS} from '../world/MapData'
import {elevation,inside,rooms,stairs} from '../world/Levels'
import type {Point} from '../core/Pursuit'
import type {GameEvent,MatchState} from '../core/GameLogic'
import {type Ctx,viewport,white,gold,mint,rect,line,oval,star} from './pixel'
import {pool,shaft} from './lighting'
import {point,at,sx,sy,viewRay,basis} from './projection'
import {cordonRadius} from '../core/Quick'
import {obstructs} from '../world/Occlusion'
import {sheets,lights,lamps} from './atlas.json'
import {type Stack,Stage,project,texture,unfold,worldAxes,type Picture} from './stack'
import {outskirts} from './outskirts'
import {prop} from './fixtures'
import {prepareGround,terrain} from './terrain'
import {dice} from './city'

const warm='#ff9438',red='#ff4265'
const tiles=sheets.map(b=>{
  const wall=BLOCKS.find(o=>o.seed&&o.kind+'-'+o.seed===b.id)
  const front=wall?Math.min(b.z1,wall.z1+.1):b.z1
  return {b,volume:{...b,h:b.height,z1:front,canopy:b.roof},angle:NaN,
    stack:undefined as Stack|undefined,pic:undefined as Picture|undefined,
    windows:lights.filter(l=>!b.roof&&inside(b,l.x,l.z,.12))}
})
const plants:(Point&{tree:boolean;type:number})[]=[]
const random=dice(34221)
for(let i=0;i<280;i++){
  const x=(random(780)-390)/10,z=(random(495)-220)/10
  if(Math.abs(x)<3||Math.abs(z)<3||BLOCKS.some(b=>inside(b,x,z,.25))||
    rooms.some(b=>inside(b,x,z,.25))||stairs.some(b=>inside(b,x,z,.3)))continue
  if(!plants.some(p=>Math.abs(x-p.x)<1.5&&Math.abs(z-p.z)<1.4))plants.push({x,z,tree:false,type:random(3)})
}
// Tall canopies flank the streets. Their trunks are attached to existing
// obstacle footprints or stand behind the perimeter, outside the playfield.
for(const b of BLOCKS)if(b.kind==='house'&&b.seed&&b.seed%3!==1){
  plants.push({x:b.x0-.4,z:b.z1+.4,tree:true,type:b.seed%3})
}
for(let i=-39;i<40;i+=3)plants.push({x:i,z:-30-random(5),tree:true,type:random(3)})
for(let z=-25;z<=28;z+=4)for(const x of [-41,41])if(Math.abs(z)>3)plants.push({x,z,tree:true,type:random(3)})

// Spend at most one small batch per idle lobby frame. The synchronous
// path uses the same caches if the player starts before preheating ends.
export function* prepareStation(){
  prepareGround()
  yield
  for(const size of [.127,.17]){
    prop('skiff',0,0,size)
    yield
  }
  prop('pier',0,0,.14)
  yield
  for(let variant=6;variant<9;variant++){
    prop('tree',variant,0,.158)
    prop('bush',variant,0,.076)
    yield
  }
  for(const tile of tiles){
    const {b}=tile
    if(b.z1<1||b.x0>15||b.x1< -20||tile.stack)continue
    tile.stack=unfold(b)
    tile.pic=project(tile.stack,worldAxes(b.pitch))
    tile.angle=basis.angle
    yield
  }
}
type Mark=Point&{born:number;type:'step'|'burst'|'hit'|'clang';size:number}
type Frame={x:number;y:number;t:number;dt:number;dust:boolean;eye:Point;guard:boolean;rotating:boolean;boss:number}
const depth=(p:Point)=>sy(p.x,p.z)+elevation(p.x,p.z)*12

export class Landscape{
  readonly stage=new Stage()
  private fades=sheets.map(()=>({opacity:1,hold:0}))
  private marks:Mark[]=[]
  private doors=new Map<string,number>()
  private overhead:(()=>void)[]=[]
  private visible=(x:number,y:number,_r:number)=>Number.isFinite(x+y)
  private openedAt=-10
  private strikes=new Map<string,number>()
  sheltered=false
  event(e:GameEvent,s:MatchState){
    const seen=(id:string)=>s.units.some(u=>u.id===id&&(u.isLocal||u.visible))
    const add=(p:Point,type:Mark['type'],size=1)=>{
      if(this.marks.length===54)this.marks.shift()
      this.marks.push({x:p.x,z:p.z,type,size,born:s.time})
    }
    switch(e.type){
      case 'step':if(seen(e.id))add(e,'step',e.heavy?1.45:1);break
      case 'swing':if(seen(e.id))this.strikes.set(e.id,s.time);break
      case 'hit':if(seen(e.id))add(e,'hit');break
      case 'taskDone':add(e,'burst',1.6);break
      case 'taskTick':{
        const a=s.tasks.find(a=>a.id===e.id)
        if(a)add(a,'burst',.48)
        break
      }
      case 'clank':if(e.source==='decoy')add(e,'clang');break
      case 'hideIn':if(s.units.some(u=>u.isLocal&&u.id===e.id))this.doors.set(e.lockerId,s.time);break
      case 'lockerOpen':this.doors.set(e.lockerId,s.time);break
      case 'gateOpen':this.openedAt=s.time;break
    }
  }
  swing(id:string,t:number){return Math.max(0,1-(t-(this.strikes.get(id)??-1))/.35)}
  begin(c:Ctx,frame:Frame,s:MatchState,actors:Point[]){
    const {x:dx,y:dy,t,dt,eye,guard,dust,rotating}=frame
    const {width:w,height:h}=viewport(c)
    this.overhead.length=0
    this.visible=(x,y,r)=>x+dx>=-r&&x+dx<=w+r&&y+dy>=-r&&y+dy<=h+r
    const visible=this.visible
    terrain(c,dx,dy,t,rotating)
    const subjects=actors.map(p=>({x:p.x,z:p.z,y:elevation(p.x,p.z),height:2.38,radius:.21}))
    // During a sweep the intermediate views last a single frame. Leave a
    // full stamp of margin and cache a complete frame only after settling.
    const clip=rotating?{x0:-dx-15,y0:-dy-15,x1:w-dx+15,y1:h-dy+15}:undefined
    const torch=at(eye)
    this.stage.begin(c,dx,dy,torch.x,torch.y-12,depth(eye)+12,guard,actors.map(at))
    this.stage.illuminate(torch.x,torch.y-34,depth(eye)+24,42,guard?0x831035:0x72431c)
    outskirts(c,this.stage,t,visible,s.exits[0].powered,dust,this.overhead)
    this.sheltered=false
    for(let i=0;i<tiles.length;i++){
      const tile=tiles[i],{b,volume,windows}=tile,fade=this.fades[i]
      const [x,y]=point((b.x0+b.x1)/2,(b.z0+b.z1)/2,(b.height+b.bottom)/2)
      const radius=Math.hypot(b.x1-b.x0,b.z1-b.z0)*9+(b.height-b.bottom)*7+18
      if(!visible(x,y,radius))continue
      if(b.roof&&inside(b,eye.x,eye.z))this.sheltered=true
      const cut=subjects.some(p=>obstructs(volume,p,viewRay,fade.hold>t))
      if(cut)fade.hold=t+.18
      const opacity=cut||fade.hold>t?(b.roof?.21:.3):1
      fade.opacity=dt&&!rotating?fade.opacity+(opacity-fade.opacity)*(1-Math.exp(-dt*22)):opacity
      if(!tile.pic||basis.angle!==tile.angle){
        if(!tile.stack)tile.stack=unfold(b)
        tile.pic=project(tile.stack,worldAxes(b.pitch),false,clip)
        tile.angle=rotating?NaN:basis.angle
      }
      this.stage.put(tile.pic,0,0,0,fade.opacity)
      for(const l of windows){
        if(l.dx*viewRay.x+l.dz*viewRay.z<.08)continue
        const [u,v]=point(l.x,l.z,l.y),z=sy(l.x,l.z)+l.y*12
        if(!visible(u,v,24))continue
        if(fade.opacity>.8)this.stage.illuminate(u,v,z+3,35,0x823307)
        this.overhead.push(()=>{
          if(this.stage.covered(u,v,z+5))return
          c.globalAlpha=fade.opacity
          if(b.id.startsWith('house')){
            const a=l.dz?basis.xx*.31:basis.xz*.31,k=l.dz?basis.yx*.31:basis.yz*.31
            line(c,u,v-5,u,v+5,'#773b45')
            line(c,u-a,v-1-k,u+a,v-1+k,'#743a42')
          }
          pool(c,u,v,21+Math.sin(2.7*t+u)*2,17,'#ff812782')
          c.globalAlpha=1
        })
      }
    }
    for(let i=0;i<plants.length;i++){
      const p=plants[i],{x,y}=at(p)
      if(!visible(x,y,p.tree?62:19))continue
      const wind=dust?Math.sin(t*1.93+p.z*.27+p.x*.12)+.38*Math.sin(t*3.2+p.x*.73):0
      let lean=0
      let alpha=1
      for(const u of s.units){
        if(!(u.isLocal||u.visible)||u.hidden||u.state==='removed'||u.state==='escaped')continue
        const d=(u.x-p.x)**2+(u.z-p.z)**2
        if(d<1.55&&u.speedNow>.25)lean=(u.x>p.x?-1:1)*(1.55-d)*2.6
        if(p.tree&&d<9)alpha=.24
      }
      const pic=prop(p.tree?'tree':'bush',p.type+6,0,p.tree?.158:.076)
      oval(c,x+3,y+1,p.tree?18:7,p.tree?7:3,'#050d2a96')
      this.stage.put(pic,x,y,depth(p),alpha,wind*(p.tree?2.2:1)+lean)
      if(dust&&p.tree){
        const q=(t*.23+p.z*.71+p.x*.43+100)%1
        const a=x+Math.sin(9*q+p.x)*8+q*16,b=y-34+q*36
        rect(c,a,b,2+Math.cos(q*8),1,p.type===1?'#ffae82':'#8af9ce')
      }
    }
    for(let i=-40;i<40;i++){
      const [x,y]=point(i,29)
      if(!visible(x,y,72))continue
      const lit=i%10===0
      this.stage.put(prop(lit?'bollard':'barrier',0,0,.064),x,y,sy(i,29))
      if(!lit)continue
      this.overhead.push(()=>{
        pool(c,x,y-7,17,17,'#ff8c5282')
        const k=Math.sign(basis.yz)||1
        for(let n=0;n<12;n++){
          const a=n*3+i
          rect(c,x+Math.sin(a+t*2)*5,y+k*(24+2*n),2+n%6,1,'#ffb66987')
        }
      })
    }
    for(const b of sheets)if(b.roof&&b.z0< -19){
      for(const x of [b.x0+.24,b.x1-.24])for(const z of [b.z0+.25,b.z1-.25]){
        const [u,v]=point(x,z)
        if(visible(u,v,52))this.stage.put(prop('cover',0,0,.15),u,v,sy(x,z))
      }
    }
    lamps.forEach((p,i)=>{
      const [x,y]=point(p.x,p.z,p.y)
      if(!visible(x,y,85))return
      const pole=LAMPS[i],a=at(pole)
      const rot=Math.atan2(p.x-pole.x,p.z-pole.z)
      const obstructed=Math.abs(a.x-torch.x)<16&&a.y>torch.y-28&&a.y<torch.y+46
      this.stage.put(prop('pole',0,rot,.146),a.x,a.y,depth(pole),obstructed?.24:1)
      const hue=s.exits[0].powered?'#58fddc':warm
      this.stage.illuminate(x,y,sy(p.x,p.z)+p.y*12,74,s.exits[0].powered?0x208e85:0xa15d29)
      const streetY=y+p.y*12
      for(let n=0;n<15;n++){
        const wave=Math.sin(n*3.1+i+t*3)
        const len=3+n%7
        rect(c,x+wave*6-len/2,streetY+n*2-5,len,1,hue+(n<6?'72':'3c'))
      }
      pool(c,x,streetY+14,17,37,hue+'2f')
      this.overhead.push(()=>{
        if(obstructed||this.stage.covered(x,y,sy(p.x,p.z)+p.y*12+14))return
        shaft(c,x,y,0,46,24,hue)
        star(c,x,y,white,3)
        if(dust)for(let n=0;n<7;n++)rect(c,x+Math.sin(n*12+t)*10,y+39-(n*15+t*7)%35,1,1,'#ffdf8cc9')
      })
    })
    for(const p of LOCKERS){
      const {x,y}=at(p)
      if(!visible(x,y,35))continue
      const rot=p.rot??0,age=t-(this.doors.get(p.id)??-2)
      const open=age<.82?Math.round(Math.sin(age*Math.PI/.82)*15)*.104:0
      const u=p.x-.52*Math.cos(rot)+.66*Math.sin(rot),v=p.z+.52*Math.sin(rot)+.66*Math.cos(rot)
      this.stage.put(prop('locker',0,rot),x,y,depth(p))
      this.stage.put(prop('hatch',0,rot-open),sx(u,v),sy(u,v,elevation(p.x,p.z)),sy(u,v)+12*elevation(p.x,p.z))
      if(s.units.some(o=>o.isLocal&&o.hidden&&o.lockerId===p.id)){
        this.overhead.push(()=>{pool(c,x,y-13,16,19,'#42f7d680');star(c,x,y-17,mint,3)})
      }
    }
    for(const p of s.posts){
      const {x,y}=at(p)
      if(!visible(x,y,40))continue
      this.stage.put(prop('post',p.occupant?1:0),x,y,depth(p))
      this.beacon(c,x,y-24,depth(p)+24,red,p.occupant?26:15)
    }
    for(const a of s.tasks){
      const {x,y}=at(a),col=a.done?mint:a.lockedFor?red:gold
      const radius=a.lockedFor?cordonRadius(frame.boss):0
      if(!visible(x,y,50+radius*18))continue
      if(radius){
        const garden=frame.boss===4
        c.save();c.translate(x,y);c.transform(basis.xx/16,basis.yx/16,basis.xz/16,basis.yz/16,0,0)
        c.beginPath();c.arc(0,0,16*radius,0,2*Math.PI)
        c.fillStyle=garden?'#a3ff5d28':'#ffc23622';c.fill()
        c.strokeStyle=garden?'#acfa68':gold;c.lineWidth=2;c.setLineDash([7,4]);c.stroke();c.restore()
        for(let i=0;i<8;i++){
          const turn=i*Math.PI/4
          const edge={x:a.x+radius*Math.sin(turn),z:a.z+radius*Math.cos(turn)}
          const p=at(edge)
          this.stage.put(prop(garden?'barrier':'bollard',0,turn,.078),p.x,p.y,depth(edge))
        }
      }
      pool(c,x,y,32,21,col+'65')
      this.stage.put(prop('cabinet',a.done?1:a.lockedFor?2:0,a.rot),x,y,depth(a))
      this.stage.illuminate(x,y-13,depth(a)+18,a.workers?52:32,a.done?0x1fa69f:a.lockedFor?0xb32050:0x956820)
      this.beacon(c,x,y-16,depth(a)+16,col,a.workers?24:12)
      if(a.workers&&!a.done&&dust)this.overhead.push(()=>{
        for(let j=0;j<7;j++){
          const q=(t*2.4+j*.31)%1
          rect(c,x+Math.sin(11*j+t)*q*16,y-14-q*19+q*q*11,1+(j%2),2,j%2?white:gold)
        }
      })
    }
    for(const p of s.exits){
      const {x,y}=at(p),rot=p.id==='exit_a'?0:Math.PI/2
      if(!visible(x,y,76))continue
      this.stage.put(prop('gate',p.powered?1:0,rot),x,y,depth(p))
      const slide=p.open?1:p.progress*.86
      if(!p.open)this.stage.put(prop('bars',0,rot),x,y-28*slide,depth(p)+28*slide)
      if(p.powered){
        this.stage.illuminate(x,y-28,depth(p)+34,65,0x27bc90)
        pool(c,x,y,50,26,'#3efed584')
        this.beacon(c,x,y-31,depth(p)+31,mint,27)
        if(p.open)this.overhead.push(()=>shaft(c,x,y-29,0,32,22,mint))
      }
    }
    this.marks=this.marks.filter(m=>t-m.born<.74)
    for(const m of this.marks){
      const {x,y}=at(m),q=(t-m.born)/.74
      if(!visible(x,y,35))continue
      if(m.type==='step'){
        c.save();c.globalAlpha=(1-q)*.72
        c.beginPath();c.strokeStyle='#9fddff';c.lineWidth=1
        c.ellipse(x,y,2+q*10*m.size,1+q*5*m.size,0,0,Math.PI*2);c.stroke()
        if(dust)for(let i=-1;i<=1;i+=2)rect(c,x+i*q*12,y-41*q*(1-q),1,2,'#c7fbff')
        c.restore()
      }else this.overhead.push(()=>{
        const col=m.type==='hit'?red:m.type==='burst'?mint:gold
        c.globalAlpha=1-q
        for(let j=0;j<11;j++)star(c,x+Math.cos(j*5)*q*20*m.size,y-10+Math.sin(j*5)*q*20-25*q*(1-q),col,j%2+1)
        c.globalAlpha=1
      })
    }
  }
  private beacon(c:Ctx,x:number,y:number,z:number,color:string,r:number){
    this.overhead.push(()=>{if(!this.stage.covered(x,y,z))pool(c,x,y,r,r*.88,color+'88')})
  }
  finish(c:Ctx,t:number){
    this.stage.flush(c)
    for(const fx of this.overhead)fx()
    if(t-this.openedAt<.6){
      c.globalAlpha=.13*(1-(t-this.openedAt)/.6)
      rect(c,-2100,-2100,4200,4200,mint);c.globalAlpha=1
    }
  }
  reflect(c:Ctx,p:Picture,x:number,y:number,t:number){
    const img=texture(p)
    c.save();c.globalAlpha=.24
    c.translate(x,y);c.scale(.5,-.285)
    for(let j=(-p.top)%4;j<p.h;j+=4)c.drawImage(img,0,j,p.w,3,p.left+Math.sin((p.top+j)*.3+t*6)*2,p.top+j,p.w,3)
    c.restore()
  }
  key(p:Point){
    let d2=32,dx=0,dz=0
    for(const l of lamps){
      const x=p.x-l.x,z=p.z-l.z,d=x*x+z*z
      if(d<d2){dx=x;dz=z;d2=d}
    }
    const amber=1-d2/32
    return {amber,x:11*(1-amber)+sx(dx,dz)*.45*amber,y:5*(1-amber)+sy(dx,dz)*.42*amber}
  }
}
