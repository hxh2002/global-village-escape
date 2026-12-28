import {Market} from './market'
import {districts} from '../../world/Districts'
import {SkyMirror} from './skyMirror'
import {clearGarden} from '../../world/Ground'
import {stoneSites} from '../../core/Stones'
import {breeze} from './climate'
import {drawStones} from './stones'
import {Canal,bankLimit} from './water'
import {footprint} from './receivers'
import {worldAxes} from './projection'
import {BLOCKS,LAMPS,LOCKERS,gateFrame,hasLineOfSight} from '../../world/MapData'
import {elevation,inside,rooms,stairs,substation} from '../../world/Levels'
import type {Point} from '../../core/Pursuit'
import type {GameEvent,MatchState} from '../../core/GameLogic'
import {type Ctx,viewport,white,gold,mint,rect,line,oval,star} from './pixel'
import {pool} from './lighting'
import {point,at,sx,sy,viewRay,basis} from './projection'
import {cordonRadius} from '../../core/Quick'
import {building,Cutaway,cutOpacity} from './cutaway'
import {sheets,lights,lamps,mount,rgb,fixture,fixtures,siteVariant} from '../models'
import {type Stack,unfold} from '../models'
import {Stage} from '../../engine/render'
import {project,type Picture} from '../../engine/render'
import {outskirts,wakes,prepareShore} from './outskirts'
import {prop} from './fixtures'
import {prepareGround,terrain} from './terrain'
import {wells,wellWall,pitch} from '../models'
import {dice} from '../../engine/random'
import {rain} from './weather'
import {waterLevel,marketRoof,sheltered,exposedAt,reflective,lampReaches,acceptsPatch} from '../surface'
import {sparks} from './effects'
import {Fog} from './fog'
import {reflection,wetFixture} from './reflections'
import {grove,prepareTrees} from './grove'

const warm='#ff9438',red='#ff4265'
// Test the last metres in world space, independent of whether a roof
// was stippled for readability. Leave the first facing wall illuminated.
const lampFilters=lamps.map(p=>(x:number,z:number,h:number)=>{
  if(h<-.1||sheltered({x,z})!==sheltered(p))return false
  return hasLineOfSight(p.x,p.z,x,z)
})
type Footprint=Omit<typeof sheets[number],'origin'|'palette'|'rows'>
const structures=new Map<object,number>()
function tileFor(b:Footprint,build:()=>Stack,key=building(b)){
  if(!structures.has(key))structures.set(key,structures.size)
  const wall=BLOCKS.find(o=>o.seed&&o.kind+'-'+o.seed===b.id)
  const front=wall?Math.min(b.z1,wall.z1+.1):b.z1
  const roofAt=b.roof?-Infinity:wall&&wall.kind!=='crates'?24*(wall.h-.16):Infinity
  return {b,volume:{...b,h:b.height,z1:front,canopy:b.roof},angle:NaN,build,roofAt,group:structures.get(key)!,
    stack:undefined as Stack|undefined,pic:undefined as Picture|undefined,
    windows:lights.filter(l=>!b.roof&&inside(b,l.x,l.z,.12))}
}
const tiles=sheets.map(b=>tileFor(b,()=>unfold(b)))
for(const a of wells)for(const side of [-1,1]){
  const x0=side<0?a.x0:a.x1-.5
  tiles.push(tileFor({id:'well',x0,x1:x0+.5,z0:a.z0,z1:a.z1,bottom:a.room.level,height:1,
    pitch,roof:false},()=>wellWall(a,side),a))
}
const buildings=Array.from(structures.values(),id=>tiles.filter(p=>p.group===id).map(p=>p.volume))
const plants:(Point&{type:number})[]=[]
const random=dice(34221)
for(let i=0;i<280;i++){
  const x=(random(780)-390)/10,z=(random(495)-220)/10
  if(!clearGarden(x,z,1.52)||!acceptsPatch('grass',x,z,.6)||BLOCKS.some(b=>inside(b,x,z,.25))||
    rooms.some(b=>inside(b,x,z,.25))||stairs.some(b=>inside(b,x,z,.3)))continue
  if(stoneSites.some(p=>(p.x-x)**2+(p.z-z)**2<1))continue
  if(!plants.some(p=>Math.abs(x-p.x)<1.5&&Math.abs(z-p.z)<1.4))plants.push({x,z,type:siteVariant(x,z,'bush')})
}

// Spend at most one small batch per idle lobby frame. The synchronous
// path uses the same caches if the player starts before preheating ends.
export function* prepareStation(){
  prepareGround()
  yield
  yield* prepareShore()
  yield* prepareTrees()
  for(const p of plants)if(Math.abs(p.x)<12&&p.z>15){
    prop('bush',p.type)
    yield
  }
  for(const tile of tiles){
    const {b}=tile
    if(b.z1<1||b.x0>15||b.x1< -20||tile.stack)continue
    tile.stack=tile.build()
    tile.pic=project(tile.stack,worldAxes(b.pitch))
    tile.angle=basis.angle
    yield
  }
}
type Mark=Point&{height?:number;born:number;type:'stone'|'step'|'burst'|'hit'|'clang'|'gate';size:number}
type Frame={x:number;y:number;t:number;dt:number;waterTime:number;dust:boolean;eye:Point;guard:boolean;rotating:boolean;boss:number;district:number}
const depth=(p:Point)=>sy(p.x,p.z)+elevation(p.x,p.z)*12

export class Landscape{
  readonly stage=new Stage(basis)
  readonly fog=new Fog()
  readonly canal=new Canal()
  private sky=new SkyMirror()
  private market=new Market()
  private wall!:Uint32Array
  private waterTime=0
  private dust=false
  private fades=buildings.map(parts=>new Cutaway(parts))
  private marks:Mark[]=[]
  private doors=new Map<string,number>()
  private overhead:(()=>void)[]=[]
  private visible=(x:number,y:number,_r:number)=>Number.isFinite(x+y)
  private powered=false
  private strikes=new Map<string,number>()
  event(e:GameEvent,s:MatchState){
    const seen=(id:string)=>s.units.some(u=>u.id===id&&!u.hidden&&(u.isLocal||u.visible))
    const add=(p:Point,type:Mark['type'],size=1)=>{
      if(this.marks.length===54)this.marks.shift()
      this.marks.push({x:p.x,z:p.z,type,size,born:s.time,height:e.type==='clank'?e.height:undefined})
    }
    switch(e.type){
      case 'step':if(seen(e.id))add(e,'step',e.heavy?1.45:1);break
      case 'swing':if(seen(e.id))this.strikes.set(e.id,s.time);break
      case 'hit':if(seen(e.id))add(e,'hit');break
      case 'taskDone':add(e,'burst',1.6);break
      case 'taskTick':{
        const a=s.tasks.find(a=>a.id===e.id)
        if(a)add(a,'clang',.52)
        break
      }
      case 'clank':if(e.source!=='locker')add(e,e.source==='stone'?'stone':'clang');break
      case 'hideIn':if(s.units.some(u=>u.isLocal&&u.id===e.id))this.doors.set(e.lockerId,s.time);break
      case 'lockerOpen':this.doors.set(e.lockerId,s.time);break
      case 'gateOpen':{
        const gate=s.exits.find(p=>p.id===e.exitId)
        if(gate)add(gate,'gate',1.75)
        break
      }
    }
  }
  swing(id:string,t:number){return Math.max(0,1-(t-(this.strikes.get(id)??-1))/.35)}
  begin(c:Ctx,frame:Frame,s:MatchState,actors:Point[]){
    const {x:dx,y:dy,t,dt,eye,guard,dust,rotating}=frame
    const {width:w,height:h}=viewport(c)
    this.overhead.length=0
    this.visible=(x,y,r)=>x+dx>=-r&&x+dx<=w+r&&y+dy>=-r&&y+dy<=h+r
    const visible=this.visible
    const subjects=actors.map(p=>({x:p.x,z:p.z,y:elevation(p.x,p.z),height:2.38,radius:.21}))
    // During a sweep the intermediate views last a single frame. Leave a
    // full stamp of margin and cache a complete frame only after settling.
    const clip=rotating?{x0:-dx,y0:-dy,x1:w-dx,y1:h-dy}:undefined
    this.powered=s.exits[0].powered
    const torch=at(eye)
    this.stage.begin(c,dx,dy)
    this.dust=dust
    this.waterTime=frame.waterTime
    this.canal.begin(w,h,dx,dy,this.waterTime)
    this.sky.update(eye,this.waterTime)
    const market=frame.district===1
    this.wall=terrain(c,this.stage,dx,dy,rotating,elevation(eye.x,eye.z)<0,this.powered,visible,market)
    this.sky.bricks(c)
    if(elevation(eye.x,eye.z)<0)this.pump(c,t,dust)
    if(dust)rain(c,t,this.powered,false,visible)
    this.stage.illuminate(torch.x,torch.y-34,depth(eye)+24,58,guard?0x9d153a:0x905427)
    outskirts(c,this.stage,this.canal,this.waterTime,visible,s.exits[0].powered,dust,market)
    for(const fade of this.fades)fade.update(subjects,t,rotating?0:dt)
    for(let i=0;i<tiles.length;i++){
      const tile=tiles[i],{b,windows}=tile,fade=this.fades[tile.group]
      if(market&&!b.roof&&!['interior','lowWall-0','shedWall-0','well'].includes(b.id))continue
      const [x,y]=point((b.x0+b.x1)/2,(b.z0+b.z1)/2,(b.height+b.bottom)/2)
      const radius=Math.hypot(b.x1-b.x0,b.z1-b.z0)*9+(b.height-b.bottom)*7+18
      if(!visible(x,y,radius))continue
      if(market&&b.roof){
        if(marketRoof(b))this.market.canopy(this.stage,b,fade.opacity)
        continue
      }
      if(!tile.pic||basis.angle!==tile.angle){
        if(!tile.stack)tile.stack=tile.build()
        tile.pic=project(tile.stack,worldAxes(b.pitch),false,clip)
        tile.angle=rotating?NaN:basis.angle
      }
      this.stage.put(tile.pic,0,0,0,fade.opacity,0,tile.roofAt)
      if(b.id==='well'){
        const x=(b.x0+b.x1)/2,z=(b.z0+b.z1)/2
        this.stage.illuminate(...point(x,z,-.8),sy(x,z)-9,26,0x096a78)
      }
      if(market)continue
      for(const l of windows){
        if(fade.opacity<.5)continue
        if(l.dx*viewRay.x+l.dz*viewRay.z<.08)continue
        const [u,v]=point(l.x,l.z,l.y),z=sy(l.x,l.z)+l.y*12
        if(!visible(u,v,24))continue
        if(fade.opacity>.8)this.stage.illuminate(u,v,z+3,35,0x823307)
        if(fade.opacity>.9&&l.y<2.4&&l.dx*viewRay.x+l.dz*viewRay.z>.54){
          const px=l.x+l.dx*.8,pz=l.z+l.dz*.8
          reflection(c,px,pz,l.y,dust?t:0,'#ffaf5f',l.x+l.z,5)
        }
        if(fade.opacity>.89)this.stage.glint(u,v,z+5,12+Math.sin(2.7*t+u),0xff892f)
        this.overhead.push(()=>{
          if(this.stage.covered(u,v,z+5))return
          c.globalAlpha=fade.opacity
          if(b.id.startsWith('house')){
            const a=l.dz?basis.xx*.31:basis.xz*.31,k=l.dz?basis.yx*.31:basis.yz*.31
            line(c,u,v-5,u,v+5,'#773b45')
            line(c,u-a,v-1-k,u+a,v-1+k,'#743a42')
          }
          c.globalAlpha=1
        })
      }
    }
    const district=districts[frame.district]??districts[0]
    if(market)this.market.draw(c,this.stage,this.canal,subjects,t,rotating?0:dt,visible)
    grove(c,this.stage,this.canal,actors,t,dust,visible)
    const gust=breeze(t)
    for(let i=0;i<plants.length;i++){
      const p=plants[i],{x,y}=at(p)
      if(!visible(x,y,19)||district.cover.some(b=>inside(b,p.x,p.z,.54)))continue
      const wind=dust?gust*(Math.sin(t*1.93+p.z*.27+p.x*.12)+.38*Math.sin(t*3.2+p.x*.73)):0
      let lean=0
      for(const u of s.units){
        if(!(u.isLocal||u.visible)||u.hidden||u.state==='removed'||u.state==='escaped')continue
        const d=(u.x-p.x)**2+(u.z-p.z)**2
        if(d<1.55&&u.speedNow>.25)lean=(u.x>p.x?-1:1)*(1.55-d)*2.6
      }
      const pic=prop('bush',p.type)
      oval(c,x+3,y+1,7,3,'#050d2a96')
      this.stage.put(pic,x,y,depth(p),1,wind+lean)
    }
    for(let i=-40;i<40;i++){
      const [x,y]=point(i,29)
      if(!visible(x,y,72))continue
      const lit=i%10===0
      const kind=lit?'bollard':'barrier'
      this.stage.put(prop(kind),x,y,sy(i,29))
      if(basis.xx>0)this.canal.stamp(fixture(kind),i,29,fixtures[kind][0],0,0)
      if(!lit)continue
      this.stage.glint(x,y-7,sy(i,29)+9,9,0xff9955)
    }
    if(!market)for(const {b,group} of tiles)if(b.roof&&b.z0< -19){
      for(const x of [b.x0+.24,b.x1-.24])for(const z of [b.z0+.25,b.z1-.25]){
        const [u,v]=point(x,z)
        if(visible(u,v,52))this.stage.put(prop('cover',0,0,.15),u,v,sy(x,z),this.fades[group].opacity)
      }
    }
    lamps.forEach((p,i)=>{
      // The baked emitter is inside the housing. Move the optical origin
      // to the bottom of the glass on the actual 24-cell pole.
      const height=mount('pole')*12,streetY=sy(p.x,p.z)
      const x=sx(p.x,p.z),y=streetY-height,z=streetY+height
      if(!visible(x,y,85))return
      const pole=LAMPS[i],a=at(pole)
      const rot=Math.atan2(p.x-pole.x,p.z-pole.z)
      const obstructed=Math.abs(a.x-torch.x)<16&&a.y>torch.y-28&&a.y<torch.y+46
      const powered=s.exits[0].powered,hue=powered?'#58fddc':frame.district?district.ink:warm
      if(!market)wetFixture(c,pole,'pole',+powered,rot)
      this.stage.put(market?this.market.post(powered,rot):prop('pole',+powered,rot),a.x,a.y,depth(pole),obstructed?cutOpacity:1)
      if(p.z>22&&basis.xx>0){
        this.canal.stamp(market?this.market.postShape(powered):fixture('pole',+powered),pole.x,pole.z,fixtures.pole[0],rot,0)
      }
      this.stage.illuminate(x,y,z,74,powered?0x208e85:market?0xba4b14:0xa15d29,'lamp',lampFilters[i])
      if(!sheltered(p))reflection(c,p.x,p.z,height/12,dust?t:0,hue,i,10)
      if(obstructed)return
      this.stage.glint(x,y,z+5,18,powered?0x65efdb:market?0xff8534:0xffb15e)
      this.stage.shaft(x,y,z,height,powered?0x58fddc:market?0xff883b:0xff9e42)
      if(dust)for(let n=0;n<7;n++){
        const drop=height-3-(n*15+t*7)%35
        rect(c,x+Math.sin(n*12+t)*drop*.4,y+drop,1,1,powered?'#87ffebcb':'#ffdf8cc9')
      }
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
        this.stage.glint(x,y-13,depth(p)+19,13,0x42f7d6)
        this.overhead.push(()=>star(c,x,y-17,mint,3))
      }
    }
    for(const p of s.posts){
      const {x,y}=at(p)
      if(!visible(x,y,40))continue
      wetFixture(c,p,'post',p.occupant?1:0)
      this.stage.put(prop('post',p.occupant?1:0),x,y,depth(p))
      this.beacon(x,y-24,depth(p)+24,red,p.occupant?26:15)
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
      if(!this.stage.covered(x,y,depth(a)+2))pool(c,x,y,32,21,col+'65')
      wetFixture(c,a,'cabinet',a.done?1:a.lockedFor?2:0,a.rot)
      this.stage.put(prop('cabinet',a.done?1:a.lockedFor?2:0,a.rot),x,y,depth(a))
      this.stage.illuminate(x,y-13,depth(a)+18,a.workers?52:32,a.done?0x1fa69f:a.lockedFor?0xb32050:0x956820)
      this.beacon(x,y-16,depth(a)+16,col,a.workers?24:12)
    }
    for(const p of s.exits){
      const frame=gateFrame(p.id),{turn:rot}=frame,{x,y}=at(frame)
      if(!visible(x,y,76))continue
      this.stage.put(market?this.market.gate(rot):prop('gate',p.powered?1:0,rot),x,y,depth(frame))
      const lever=at(p)
      this.stage.put(prop('switchbox',p.open?2:p.powered?1:0,rot),lever.x,lever.y,depth(p))
      const slide=p.open?1:p.progress*.86
      if(!p.open)this.stage.put(prop('bars',0,rot),x,y-28*slide,depth(frame)+28*slide)
      if(p.powered){
        this.stage.illuminate(x,y-28,depth(frame)+34,65,0x27bc90)
        pool(c,x,y,50,26,'#3efed584')
        this.beacon(x,y-31,depth(frame)+31,mint,27)
        if(p.open)this.stage.shaft(x,y-29,depth(frame)+29,29,rgb(mint))
      }
    }
    this.marks=this.marks.filter(m=>t-m.born<.74)
    drawStones(c,this.stage,s,visible)
    if(!dust)return
    for(const m of this.marks){
      const {x,y}=at(m),age=t-m.born
      if(!visible(x,y,35))continue
      if(m.type==='stone'){
        const q=Math.min(1,age/.51)
        if(q>=1)continue
        c.save();basis.plane(c,x,m.height===undefined?y:sy(m.x,m.z,m.height))
        c.globalAlpha=1-q
        for(let i=0;i<16;i++){
          const a=i*Math.PI/8
          rect(c,Math.sin(a)*q*19,Math.cos(a)*q*19,2,1,'#ffde93')
        }
        c.restore()
        continue
      }
      if(m.type==='step'){
        const material=exposedAt(m.x,m.z)
        if(!material)continue
        const q=age/.74,r=2+q*10*m.size
        c.save()
        if(!footprint(c,m.x,m.z,22,material)){c.restore();continue}
        if(!reflective(material)){
          if(material!=='wood'&&q<.5)for(const i of [-1,1])rect(c,i*r,-r*.5,2,1,material==='grass'?'#78bd83':'#b6a089')
          c.restore()
          continue
        }
        const col=q<.35?'#b6edffc0':q<.7?'#92d8ff70':'#92d8ff38'
        for(const i of [-1,1]){
          rect(c,-r*.53,i*r*.62,r,1,col)
          rect(c,i*r,-1,1,2,col)
        }
        c.restore()
        if(q<.5&&acceptsPatch(material,m.x,m.z,.6))for(const i of [-1,1])rect(c,x+i*q*basis.xx,y+i*q*basis.yx-81*m.size*q*(.5-q),1,2,'#c7fbff')
        continue
      }
      const gate=m.type==='gate',hit=m.type==='hit',electric=gate||m.type==='burst'
      const col=hit?red:electric?mint:gold
      const h=gate?28:hit?12:16,z=depth(m)+h+9
      if(this.stage.covered(x,y-h,z))continue
      if(age<.12){
        this.stage.illuminate(x,y-h,z,26*m.size,hit?0xc21839:electric?0x42c49d:0xa26b25)
        pool(c,x,y,13*m.size,6*m.size,col+'7b')
      }
      this.overhead.push(()=>{
        sparks(c,x,y-h,age,col,m.size,m.born*31)
        if(!electric)return
        for(let i=0;i<(gate?3:1);i++){
          const q=(age-.12*i)/.16
          if(q<0||q>1)continue
          const flip=i%2?-1:1,r=m.size*(7-q*2)
          let u=x-r,v=y-h
          for(let j=1;j<=5;j++){
            const a=x-r+r*.4*j,b=y-h+(j===5?0:flip*Math.sin(j*8+i)*4)
            line(c,u,v,a,b,q<.5?white:mint);u=a;v=b
          }
        }
      })
    }
  }
  private pump(c:Ctx,t:number,dust:boolean){
    const {x0,x1,z0,z1,level}=substation
    for(const side of [-1,1]){
      const x=(x0+x1)/2+side*2.55,z=(z0+z1)/2
      const [u,v]=point(x,z,level),d=sy(x,z)+12*level
      const warm=side<0
      this.stage.illuminate(u,v-14,d+14,48,warm?0xb35718:0x0e947b)
      pool(c,u,v,27,16,warm?'#ff973975':'#48ffde95')
      if(!dust)continue
      // Two steam vents at the same pipe joints as the original pump.
      for(let j=0;j<5;j++){
        const q=(t*.58+j*.2+side*.23+1)%1
        const a=u+Math.sin(j*7+t)*q*7,b=v-q*23
        if(this.stage.covered(a,b,d+23*q))continue
        const r=1+Math.floor(4*q)
        rect(c,a-r,b,2*r,2,q<.6?'#84dae68a':'#75bad746')
        rect(c,a-r*.5,b-2,r,1,warm?'#ffda9d9a':'#b4ffe39a')
      }
    }
  }
  private beacon(x:number,y:number,z:number,color:string,r:number){
    this.stage.glint(x,y,z+3,r*.68,rgb(color))
  }
  finish(c:Ctx,dx:number,dy:number){
    if(this.canal.active){
      this.canal.draw(c,this.wall,this.sky)
      if(this.dust){
        // In reverse views, the upper lip hides part of the lower
        // water plane. Keep impacts and wake fragments off the pavement.
        c.save()
        const bank=bankLimit()
        c.beginPath()
        c.moveTo(...point(-100,bank,waterLevel))
        c.lineTo(...point(100,bank,waterLevel))
        c.lineTo(...point(100,120,waterLevel))
        c.lineTo(...point(-100,120,waterLevel))
        c.closePath();c.clip()
        wakes(c,this.waterTime,this.visible)
        rain(c,this.waterTime,this.powered,true,this.visible)
        c.restore()
      }
    }
    const depth=this.stage.flush(c)
    for(const fx of this.overhead)fx()
    this.fog.draw(c,depth,dx,dy)
    this.stage.drawFigures(c)
  }
  key(p:Point){
    let d2=9,dx=0,dz=0
    for(const l of lamps){
      const x=p.x-l.x,z=p.z-l.z,d=x*x+z*z
      if(d<d2&&lampReaches(l,p.x,p.z)){dx=x;dz=z;d2=d}
    }
    const strength=1-d2/9
    const ambient=sheltered(p)?.26:1
    return {strength,color:this.powered?0x1c5246:0x5b310f,
      x:sx(.72,.58)*ambient*(1-strength)+sx(dx,dz)*.67*strength,
      y:sy(.72,.58)*ambient*(1-strength)+sy(dx,dz)*.67*strength}
  }
}
