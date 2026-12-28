import {PLATFORM,RAIL_Z,ROADS} from '../world/MapData'
import {elevation,inside,rooms,stairs,type Rect} from '../world/Levels'
import {type Ctx,ink,gold,layer,rect,line,oval,paint} from './pixel'
import {poly,pool,type XY} from './lighting'
import {basis,sx,sy} from './projection'
import {dice} from './city'
import {sheets,lights,lamps} from './atlas.json'

export const point=(x:number,z:number,y=0):XY=>[sx(x,z),sy(x,z,y)]
const water='#0e2447'
function slab(c:Ctx,b:Rect,y:number,base:number,top:string,front:string,side:string){
  const {x0,x1,z0,z1}=b
  const z=basis.yz>0?z1:z0,x=basis.yx>0?x1:x0
  poly(c,side,point(x,z0,y),point(x,z1,y),point(x,z1,base),point(x,z0,base))
  poly(c,front,point(x0,z,y),point(x1,z,y),point(x1,z,base),point(x0,z,base))
  poly(c,top,point(x0,z0,y),point(x1,z0,y),point(x1,z1,y),point(x0,z1,y))
  line(c,...point(x0,z,y),...point(x1,z,y),'#aac7f17c')
}

function ground(){
  const c=layer(1280,928),rand=dice(91)
  c.translate(640,464)
  const point=(x:number,z:number,_h=0):XY=>[16*x,16*z]
  rect(c,-640,-464,1280,928,'#15394e')
  for(let i=0;i<2900;i++){
    const x=rand(1250)-625,y=rand(910)-455
    rect(c,x,y,rand(23)+2,rand(13)+2,i%2?'#23495c':'#19445a')
    rect(c,x+4,y+4,rand(8)+1,2,'#0e3449')
  }
  for(const b of ROADS){
    const x=b.x0*16,y=b.z0*16,w=(b.x1-b.x0)*16,h=(b.z1-b.z0)*16
    rect(c,x-4,y-4,w+8,h+8,'#112341')
    rect(c,x,y,w,h,'#293b64')
    for(let j=0;j<h-5;j+=7)for(let i=0;i<w-9;i+=13)
      rect(c,x+i+(j%2?4:0),y+j,12,6,['#31456d','#394a73','#34466d'][rand(3)])
    for(let a=0;a<Math.max(h,w)-4;a+=11){
      const vertical=w<h
      for(const m of [0,1]){
        const u=x+(vertical?m*w-2:a),v=y+(vertical?a:m*h-2)
        rect(c,u,v,vertical?4:10,vertical?10:4,'#68729b')
        rect(c,u,v,vertical?1:10,vertical?10:1,'#9facc9')
      }
      if(a%2&&b.kind==='cobble')rect(c,x+(vertical?w/2:a),y+(vertical?a:h/2),vertical?2:10,vertical?10:2,'#dfb178')
    }
    for(let a=0;a<w*h/380;a++){
      const u=x+rand(w-12),v=y+rand(h-3)
      rect(c,u,v,10,2,'#6697b84c');rect(c,u+1,v-1,6,1,'#a4dfff45')
    }
  }
  for(let i=-2;i<=2;i++){
    rect(c,i*13-3,51,7,13,'#9aaec7')
    rect(c,-62,i*13-3,13,7,'#9aaec7')
  }
  rect(c,-640,RAIL_Z*16-21,1280,42,'#1a2640')
  for(let x=-640;x<640;x+=10){
    rect(c,x,RAIL_Z*16-18,5,36,'#754759')
    for(const i of [-1,1]){
      rect(c,x,RAIL_Z*16+12*i,10,4,ink)
      rect(c,x,RAIL_Z*16+12*i,10,2,'#92a5cd')
    }
    for(const i of [-1,1]){
      rect(c,x,459*i,10,5,'#111532')
      rect(c,x,459*i,6,3,'#fbb551')
    }
  }
  for(let i=0;i<1700;i++){
    const x=rand(784)*.1-39,z=rand(514)*.1-23
    if(ROADS.some(b=>inside(b,x,z,.2)))continue
    const [u,v]=point(x,z)
    const bush=i%11===0
    if(bush)oval(c,u,v,8,3,'#0a293f')
    for(let j=0;j<(bush?8:2);j++){
      const a=u+rand(bush?15:6)-4,b=v-rand(bush?5:2)
      rect(c,a,b-3,2,4,'#1c6570')
      rect(c,a,b-4,2,2,bush&&j%3===0?i%2?'#e47e85':'#ffd481':j%2?'#36928d':'#2a7885')
    }
  }

  // Wet paving, tram drains and small oil-slick reflections.
  for(let i=0;i<70;i++){
    const horizontal=i%2
    const x=horizontal?rand(1250)-625:rand(62)-31,y=horizontal?rand(64)-32:rand(710)-258
    const w=horizontal?rand(14)+8:rand(7)+4,h=horizontal?rand(5)+3:rand(11)+6
    oval(c,x,y,w,h,'#142b4b96')
    rect(c,x-w*.65,y-h+1,w*1.3,1,'#71b9d18e')
    rect(c,x-w*.4,y-h+3,w*.6,1,'#a1efff70')
    rect(c,x+1,y+1,w*.9,1,'#688db369')
  }
  for(let x=-580;x<608;x+=109){
    rect(c,x,30,15,8,'#14203b')
    for(let j=0;j<5;j++)rect(c,x+j*3,31,1,7,'#587198')
  }
  for(const b of sheets){
    const {x0,x1,z0,z1}=b
    if(b.roof||b.id==='interior')continue
    const d=Math.max(.3,b.height*.37)
    poly(c,'#060e2c92',point(x0,z0),point(x1,z0),point(x1+d,z0+.78*d),point(x1+d,z1+.78*d),
      point(x0+d,z1+.78*d),point(x0,z1))
    poly(c,'#08132998',point(x0-.2,z0),point(x1+.2,z0),point(x1+.2,z1+.24),point(x0-.2,z1+.24))
  }
  rect(c,PLATFORM.x0*16,PLATFORM.z0*16,(PLATFORM.x1-PLATFORM.x0)*16,(PLATFORM.z1-PLATFORM.z0)*16,'#495478')
  for(let x=PLATFORM.x0;x<PLATFORM.x1;x++)for(let j=0;j<3;j++){
    const z=PLATFORM.z0+j*1.15
    poly(c,(j+x)%2?'#384265':'#3c4a6a',point(x,z,.22),point(x+.95,z,.22),
      point(x+.95,z+1.1,.22),point(x,z+1.1,.22))
  }
  for(let x=PLATFORM.x0;x<PLATFORM.x1;x+=.5)
    line(c,...point(x,-22.7,.24),...point(x+.32,-22.7,.24),gold,2)
  for(let x=PLATFORM.x0;x<PLATFORM.x1;x+=.5)
    line(c,...point(x,-19.8,.24),...point(x+.39,-19.8,.24),'#8acee1',2)
  for(let x=-13;x<9;x+=7.33)pool(c,...point(x,-21),66,28,'#52eaff45')
  for(const l of lights){
    const a=point(l.x,l.z),b=point(l.x+l.dx*2.6,l.z+l.dz*2.6)
    const g=c.createLinearGradient(...a,...b)
    g.addColorStop(0,'#ff963b92');g.addColorStop(1,'#ffb35b00')
    const uv=(q:XY,w:number):XY=>[q[0]+w*l.dz*9,q[1]+w*l.dx*9]
    for(const s of [-1,1])poly(c,g,uv(a,s*.1),uv(a,s),uv(b,s*1.7),uv(b,s*.15))
    pool(c,...a,40,29,'#ff7a2b5e')
  }
  for(const p of lamps){
    const [x,y]=point(p.x,p.z)
    pool(c,x,y,78,52,'#ff943d73')
    for(let i=0;i<22;i++)rect(c,x+rand(29)-15,y+rand(32)-11,2+rand(8),1,'#ffcb8145')
  }
  return c.canvas
}

function canal(){
  const c=layer(252,197),rand=dice(134)
  rect(c,0,0,252,197,water)
  for(let j=0;j<190;j++){
    const u=rand(252),v=rand(197)
    rect(c,u,v,4+rand(23),1+rand(3),j%2?'#143457':'#0d2142')
    rect(c,u+3,v,1+rand(10),1,j%5?'#1d4563':'#3380a3')
  }
  return c.canvas
}


function floor(c:Ctx,b:typeof rooms[number]){
    const y=b.level
    if(y<0){
      poly(c,'#0c1d35',point(b.x0,b.z0),point(b.x1,b.z0),point(b.x1,b.z1),point(b.x0,b.z1))
      poly(c,'#17274b',point(b.x1,b.z0),point(b.x1,b.z1),point(b.x1,b.z1,y),point(b.x1,b.z0,y))
    }
    slab(c,b,y,y>0?0:y-.2,'#3e4765','#292c56','#1b2443')
    for(let x=b.x0;x<b.x1;x++)for(let z=b.z0;z<b.z1;z++)
      poly(c,(x+z)%2?'#516183':'#4b567c',point(x,z,y),point(x+.93,z,y),point(x+.93,z+.92,y),point(x,z+.92,y))
    pool(c,...point((b.x0+b.x1)/2,(b.z0+b.z1)/2,y),70,47,y<0?'#3fdfeb52':'#ffad5464')
  for(const a of stairs)if(a.room===b){
    for(let j=0;j<12;j++){
      const z=a.z0+(basis.yz>0?j:11-j)*.5,y=elevation(a.x0+1,z+.25)
      slab(c,{...a,z0:z,z1:z+.5},y,y-.26,j%2?'#75769a':'#6c7091','#353155','#282342')
      for(const x0 of [a.x0,a.x1-.5]){
        slab(c,{x0,x1:x0+.5,z0:z,z1:z+.5},y+.63,y-.23,'#ca845c','#824762','#473755')
        if(j%3===0)pool(c,...point(x0+.25,z,y+.66),8,7,'#ffbc4eab')
      }
    }
  }
}
let pavement:HTMLCanvasElement,river:HTMLCanvasElement
const storeys=rooms.map(room=>({room,angle:Infinity,ctx:undefined as Ctx|undefined}))
export function prepareGround(){
  if(!pavement){pavement=ground();river=canal()}
}
export function terrain(c:Ctx,dx:number,dy:number,t:number,rotating:boolean){
  prepareGround()
  const {width:w,height:h}=c.canvas
  for(let x=dx%river.width-river.width;x<w;x+=river.width)
    for(let y=dy%river.height-river.height;y<h;y+=river.height)paint(c,river,x,y)
  c.translate(dx,dy)
  for(let j=0;j<72;j++){
    const x=(j*137)%1650-800,y=(j*79)%1010-500
    if(Math.sin(j+t*2)>.75)rect(c,x,y,4,1,'#72dff6')
  }
  // The north and side embankments continue beyond the playable boundary.
  // Keep the southern edge open to the water.
  poly(c,'#10273b',point(-46,-39),point(46,-39),point(46,29),point(-46,29))
  for(const x of [-42,42])for(let z=-32;z<28;z+=4){
    const [u,v]=point(x,z)
    if(u+dx>=-33&&u+dx<=w+33&&v+dy>=-18&&v+dy<=h+18)oval(c,u,v,32,18,'#123446')
  }
  const coast={x0:-40,x1:40,z0:-29,z1:29}
  slab(c,coast,0,-1.45,'#15394e','#183256','#132645')
  c.save()
  c.transform(basis.xx/16,basis.yx/16,basis.xz/16,basis.yz/16,0,0)
  paint(c,pavement,-640,-464);c.restore()
  for(const s of storeys){
    const b=s.room,[u,v]=point((b.x0+b.x1)/2,(b.z0+b.z1)/2,b.level/2)
    const x=Math.round(u),y=Math.round(v)
    if(x+dx< -215||x+dx>w+215||y+dy< -174||y+dy>h+174)continue
    if(rotating){floor(c,b);continue}
    if(s.angle!==basis.angle||!s.ctx){
      const l=s.ctx??layer(430,348)
      l.clearRect(0,0,430,348)
      l.save();l.translate(215-x,174-y);floor(l,b);l.restore()
      s.ctx=l;s.angle=basis.angle
    }
    paint(c,s.ctx.canvas,x-215,y-174)
  }
}
