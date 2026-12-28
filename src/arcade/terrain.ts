import {PLATFORM,RAIL_Z,ROADS,hasLineOfSight} from '../world/MapData'
import {elevation,inside,rooms,stairs,type Rect} from '../world/Levels'
import {projectionLength} from '../world/WindowLight'
import {basement} from './stairwell'
import {texture,type Stage} from './stack'
import {moonlight} from './moonlight'
import {plane,materialAt,reflective,sheltered} from './surface'
import {type Ctx,viewport,ink,gold,layer,rect,line,oval,paint} from './pixel'
import {poly,pool,type XY} from './lighting'
import {beyond} from './outskirts'
import {basis,point} from './projection'
import {dice} from './city'
import {sheets,lights,lamps} from './atlas.json'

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
  // Cool shadow masses and leaf strokes in the verge. Bake once before
  // paving so the paths stay legible, even at the lowest effects setting.
  const brush=dice(178)
  const grass=['#163d56','#124a5e','#1a5960','#206868','#308782','#61b493']
  for(let i=0;i<530;i++){
    const cx=brush(1240)-620,cy=brush(840)-400
    const hue=brush(3),span=14+brush(29)
    for(let n=0;n<32;n++){
      const dx=brush(span*2)-span,dy=brush(18)-9
      const x=cx+dx-dy,y=cy+dy+Math.round(dx*.17)
      const streak=3+brush(11),tier=n<15?0:n<25?1:2
      rect(c,x,y,streak,4-tier,grass[hue+tier])
      if(n>25){
        rect(c,x+1,y-1,streak*.4,1,grass[hue+tier+1])
        if(i%7===0)rect(c,x+3,y-3,2,2,n%2?'#ec8b79':'#ffce85')
      }
    }
  }
  for(const b of ROADS){
    const x=b.x0*16,y=b.z0*16,w=(b.x1-b.x0)*16,h=(b.z1-b.z0)*16
    rect(c,x-4,y-4,w+8,h+8,'#112341')
    rect(c,x,y,w,h,b.kind==='gravel'?'#38394f':'#293b64')
    if(b.kind==='gravel'){
      for(let j=0;j<w*h/11;j++){
        const u=x+brush(w-4),v=y+brush(h-2)
        rect(c,u,v,1+brush(4),1+brush(2),['#676074','#534f63','#2c3148','#746571'][brush(4)])
      }
    }else for(let j=0;j<h-5;j+=7)for(let i=0;i<w-9;i+=13)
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
    if(b.kind==='cobble')for(let a=0;a<w*h/380;a++){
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
    // Same footprint as the 3D windows, baked once in the street texture.
    // Clip the far panes at the stair lip without stretching the crossbar.
    const x=l.x+l.dx*.05,z=l.z+l.dz*.05,width=1.12,reach=Math.min(3.4,Math.max(1,l.y*1.15))
    const limit=projectionLength(x,z,l.dx,l.dz,width,reach)/reach
    if(!limit)continue
    const pane=(t:number,side:number)=>{
      const across=width*(.5+.55*t)*side
      return point(x+l.dx*reach*t+l.dz*across,z+l.dz*reach*t-l.dx*across)
    }
    for(const sign of [-1,1])for(const start of [0,.52]){
      const end=Math.min(limit,start===0?.44:1)
      if(end<=start)continue
      poly(c,start===0?'#ffb24e72':'#ffaf5352',pane(start,sign*.08),pane(start,sign),
        pane(end,sign),pane(end,sign*.08))
    }
    pool(c,...point(x,z),17,16,'#ff7a2b4d')
  }
  for(const p of lamps){
    const [x,y]=point(p.x,p.z)
    // Ground colour comes from the receiving material. Clip the painted
    // bounce against walls as well as the cone used for voxel receivers.
    for(let j=-36;j<=36;j+=3)for(let k=-36;k<=36;k+=3){
      const d=k*k+j*j
      if(d>36*36)continue
      const px=p.x+k/16,pz=p.z+j/16
      if(!hasLineOfSight(p.x,p.z,px,pz)||elevation(px,pz)!==0||sheltered({x:px,z:pz}))continue
      const stone=reflective(materialAt(px,pz))
      rect(c,x+k,y+j,3,3,stone?d<390?'#ffa55259':'#fa7e422c':d<390?'#e5913934':'#c5772f1e')
      if(stone&&brush(13)===0)rect(c,x+k,y+j,3,1,'#ffd0797d')
    }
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
  slab(c,b,y,y>0?0:y-.2,'#3e4765','#292c56','#1b2443')
  for(let x=b.x0;x<b.x1;x++)for(let z=b.z0;z<b.z1;z++)
    poly(c,(x+z)%2?'#516183':'#4b567c',point(x,z,y),point(x+.93,z,y),point(x+.93,z+.92,y),point(x,z+.92,y))
  pool(c,...point((b.x0+b.x1)/2,(b.z0+b.z1)/2,y),70,47,'#ffad5464')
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
let pavement:HTMLCanvasElement,river:CanvasPattern
const storeys=rooms.map(room=>({room,angle:Infinity,ctx:undefined as Ctx|undefined}))
export function prepareGround(){
  if(!pavement){pavement=ground();river=pavement.getContext('2d')!.createPattern(canal(),'repeat')!}
}
export function terrain(c:Ctx,stage:Stage,dx:number,dy:number,t:number,rotating:boolean,underground:boolean,
  visible:(x:number,y:number,r:number)=>boolean,dust:boolean){
  prepareGround()
  const {width:w,height:h}=viewport(c)
  c.translate(dx,dy)
  c.save();plane(c,0,1.4*12)
  c.fillStyle=river;c.fillRect(-2200,-2200,4400,4400)
  for(let j=0;j<112;j++){
    const x=(j*137)%1850-920,y=470+(j*79)%510
    c.globalAlpha=.33+.32*Math.sin(j+t*2)
    rect(c,x+Math.sin(t+j)*3,y,4,1,'#72dff6')
  }
  c.restore()
  beyond(c)
  const coast={x0:-40,x1:40,z0:-29,z1:29}
  slab(c,coast,0,-1.45,'#15394e','#183256','#132645')
  c.save()
  plane(c)
  paint(c,pavement,-640,-464);c.restore()
  moonlight(c,stage,t,visible,dust)
  for(const s of storeys){
    const b=s.room,[u,v]=point((b.x0+b.x1)/2,(b.z0+b.z1)/2,b.level/2)
    const x=Math.round(u),y=Math.round(v)
    if(x+dx< -215||x+dx>w+215||y+dy< -174||y+dy>h+174)continue
    if(b.level<0){
      const {pic,front}=basement(underground)
      paint(c,texture(pic),pic.left,pic.top)
      stage.ground(pic,front)
      continue
    }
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
