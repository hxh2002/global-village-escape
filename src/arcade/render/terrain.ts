import {clipReceiver,tint,texture,type Stage} from '../../engine/render'
import {porch} from '../../world/Ground'
import {PLATFORM,RAIL_Z,ROADS,gateFrame} from '../../world/MapData'
import {elevation,rooms,stairs,type Rect} from '../../world/Levels'
import {projectionLength} from '../../world/WindowLight'
import {basement} from './stairwell'
import {pavers,waterLevel,workshop,receivers,acceptsPatch,exposedAt,reflective,lampReaches} from '../surface'
import {type Ctx,viewport,ink,gold,layer,rect,line,oval,paint} from './pixel'
import {poly,pool,type XY} from './lighting'
import {beyond} from './outskirts'
import {basis,point,plane} from './projection'
import {dice} from '../../engine/random'
import {sheets,lights,lamps} from '../models'

function slab(c:Ctx,b:Rect,y:number,base:number,top:string,front:string,side:string){
  const {x0,x1,z0,z1}=b
  const z=basis.yz>0?z1:z0,x=basis.yx>0?x1:x0
  poly(c,side,point(x,z0,y),point(x,z1,y),point(x,z1,base),point(x,z0,base))
  poly(c,front,point(x0,z,y),point(x1,z,y),point(x1,z,base),point(x0,z,base))
  poly(c,top,point(x0,z0,y),point(x1,z0,y),point(x1,z1,y),point(x0,z1,y))
  line(c,...point(x0,z,y),...point(x1,z,y),'#aac7f17c')
}

function planks(c:Ctx,b:Rect,y:number,baked=false){
  c.save()
  if(!baked)plane(c,...point(0,0,y))
  const x=b.x0*16,z=b.z0*16,w=(b.x1-b.x0)*16,h=(b.z1-b.z0)*16
  c.beginPath();c.rect(x,z,w,h);c.clip()
  rect(c,x,z,w,h,'#252942')
  const rand=dice(820)
  for(let j=0;j<h;j+=6)for(let i=-(j%12?18:0);i<w;i+=38){
    const u=x+i,v=z+j
    rect(c,u,v,37,5,['#55455d','#664f60','#534159','#5c4a63'][rand(4)])
    rect(c,u,v,37,1,'#956d70')
    rect(c,u+rand(10),v+3,8+rand(15),1,'#453552')
    for(const d of [2,35])rect(c,u+d,v+2,1,1,'#262640')
  }
  c.restore()
}

// Cache both switch states. Sample each texel, including occluders on the
// outer edge of the cone. The switch does not re-bake the street.
function lampMask(p:{x:number;z:number},powered:boolean){
  const c=layer(75,75),rand=dice(997)
  const mask=c.createImageData(75,75),pixels=new Uint32Array(mask.data.buffer)
  const base=powered?tint(56,234,193):tint(255,149,71)
  const glint=powered?tint(146,255,231):tint(255,221,144)
  const glossy=[99,64,31],matte=[55,37,18]
  for(let j=-36;j<=36;j++)for(let k=-36;k<=36;k++){
    const d=k*k+j*j
    if(d>1296)continue
    const x=p.x+k/16,z=p.z+j/16,m=exposedAt(x,z)
    if(!m||!lampReaches(p,x,z))continue
    const wet=reflective(m),tier=d<210?0:d<690?1:2
    const alpha=(wet?glossy:matte)[tier]
    const sparkle=wet&&j%7===0&&rand(6)<2
    pixels[k+37+(j+37)*75]=((sparkle?glint:base)&0xffffff)|((sparkle?151:alpha)<<24)
  }
  c.putImageData(mask,0,0)
  return c.canvas
}
const masks=new Map<object,HTMLCanvasElement[]>()
function ground(market=false){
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
  // Draw the edging beneath every surface. Keep junctions open where
  // a footpath meets a street, including partial-width T junctions.
  for(const b of ROADS)rect(c,b.x0*16-4,b.z0*16-4,(b.x1-b.x0)*16+8,(b.z1-b.z0)*16+8,'#112341')
  for(const b of ROADS){
    const x=b.x0*16,y=b.z0*16,w=(b.x1-b.x0)*16,h=(b.z1-b.z0)*16
    rect(c,x,y,w,h,b.kind==='gravel'?'#38394f':'#293b64')
    if(b.kind==='gravel'){
      for(let j=0;j<w*h/11;j++){
        const u=x+brush(w-4),v=y+brush(h-2)
        rect(c,u,v,1+brush(4),1+brush(2),['#676074','#534f63','#2c3148','#746571'][brush(4)])
      }
    }else pavers(b,(u,v)=>rect(c,u,v,12,6,['#31456d','#394a73','#34466d'][rand(3)]))
    for(let a=0;a<Math.max(h,w)-4;a+=11){
      const vertical=w<h
      for(const m of [0,1]){
        const u=x+(vertical?m*w-2:a),v=y+(vertical?a:m*h-2)
        const px=(u+(vertical?2:5))/16,pz=(v+(vertical?5:2))/16
        if(ROADS.some(r=>r!==b&&px>=r.x0-.09&&px<=r.x1+.09&&pz>=r.z0-.09&&pz<=r.z1+.09))continue
        rect(c,u,v,vertical?4:10,vertical?10:4,'#68729b')
        rect(c,u,v,vertical?1:10,vertical?10:1,'#9facc9')
      }
      if(!market&&a%2&&b.kind==='cobble')rect(c,x+(vertical?w/2:a),y+(vertical?a:h/2),vertical?2:10,vertical?10:2,'#dfb178')
    }
    if(b.kind==='cobble')for(let a=0;a<w*h/380;a++){
      const u=x+rand(w-12),v=y+rand(h-3)
      rect(c,u,v,10,2,'#6697b84c');rect(c,u+1,v-1,6,1,'#a4dfff45')
    }
  }
  if(!market)for(let i=-2;i<=2;i++){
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
  if(market){
    rect(c,-640,RAIL_Z*16-21,1280,42,'#192039')
    for(let i=0;i<5;i++)for(let x=-640;x<640;x+=16)
      rect(c,x+(i%2)*8,RAIL_Z*16-20+i*8,15,7,i%2?'#43445b':'#454960')
  }
  // A plank crossing connects the freight lane to the perimeter gate.
  const gate=gateFrame('exit_a')
  for(let i=-3;i<=3;i++){
    const x=gate.x*16+i*6-3
    for(const off of [-19,-6,9]){
      rect(c,x,RAIL_Z*16+off,5,10,i%2?'#7c5963':'#685366')
      rect(c,x+1,RAIL_Z*16+off,1,1,'#ffc678')
    }
  }
  for(let x=porch.x0*16;x<porch.x1*16;x+=12)for(let z=porch.z0*16;z<porch.z1*16;z+=8)
    rect(c,x,z,Math.min(11,porch.x1*16-x),Math.min(7,porch.z1*16-z),'#393751')
  for(let i=0;i<1700;i++){
    const x=rand(784)*.1-39,z=rand(514)*.1-23
    if(!acceptsPatch('grass',x,z,.74))continue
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
  c.save()
  clipReceiver(c,receivers('cobble'),0,0,60)
  for(let i=0;i<70;i++){
    const horizontal=i%2
    const x=horizontal?rand(1250)-625:rand(62)-31,y=horizontal?rand(64)-32:rand(710)-258
    const w=horizontal?rand(14)+8:rand(7)+4,h=horizontal?rand(5)+3:rand(11)+6
    oval(c,x,y,w,h,'#142b4b96')
    rect(c,x-w*.65,y-h+1,w*1.3,1,'#71b9d18e')
    rect(c,x-w*.4,y-h+3,w*.6,1,'#a1efff70')
    rect(c,x+1,y+1,w*.9,1,'#688db369')
  }
  // Low, irregular patches of reflected sky in the wheel ruts. Vary
  // the ends independently and leave unbroken paving between showers.
  for(let i=0;i<115;i++){
    const horizontal=i%2===0
    const x=horizontal?brush(1260)-630:brush(55)-28,y=horizontal?brush(54)-27:brush(815)-374
    const width=6+brush(18),rows=3+brush(5)
    for(let j=0;j<rows;j++){
      const len=width-Math.abs(j-rows*.5)*2+brush(4)
      if(len<=1)continue
      const left=x-len*.5+brush(5)
      rect(c,left,y+j,len,1,j===0?'#a2d4f485':j===1?'#5581aeaa':'#172c4e86')
      if(brush(3)===0)rect(c,left+2,y+j,len*.47,1,'#91bfee70')
    }
  }
  for(let x=-580;x<608;x+=109){
    rect(c,x,30,15,8,'#14203b')
    for(let j=0;j<5;j++)rect(c,x+j*3,31,1,7,'#587198')
  }
  c.restore()
  // Dry expansion seams, tool marks and painted bay lines in the workshop.
  for(let x=workshop.x0*16;x<workshop.x1*16;x+=16)for(let z=58;z<176;z+=16){
    const h=Math.min(16,176-z)
    rect(c,x,z,16,h,'#29334d')
    rect(c,x,z,15,h-1,brush(2)?'#414964':'#454e68')
    rect(c,x+2,z+3,brush(6)+2,1,'#75839e52')
    if(x===-304||x===-208)rect(c,x,z,2,h-2,'#bc905a')
  }
  for(const b of sheets){
    const {x0,x1,z0,z1}=b
    if(b.roof||b.id==='interior')continue
    const d=Math.max(.3,b.height*.37)
    poly(c,'#060e2c92',point(x0,z0),point(x1,z0),point(x1+d,z0+.78*d),point(x1+d,z1+.78*d),
      point(x0+d,z1+.78*d),point(x0,z1))
    poly(c,'#08132998',point(x0-.2,z0),point(x1+.2,z0),point(x1+.2,z1+.24),point(x0-.2,z1+.24))
  }
  planks(c,PLATFORM,0,true)
  for(let x=PLATFORM.x0;x<PLATFORM.x1;x+=.5)
    line(c,...point(x,-22.7,.24),...point(x+.32,-22.7,.24),gold,2)
  for(let x=PLATFORM.x0;x<PLATFORM.x1;x+=.5)
    line(c,...point(x,-19.8,.24),...point(x+.39,-19.8,.24),'#8acee1',2)
  for(let x=-13;x<9;x+=7.33)pool(c,...point(x,-21),66,28,'#52eaff45')
  c.save()
  c.beginPath()
  for(const m of ['cobble','grass','gravel','concrete'] as const)
    for(const r of receivers(m))c.rect(r.x0*16,r.z0*16,(r.x1-r.x0)*16,(r.z1-r.z0)*16)
  c.clip()
  if(!market)for(const l of lights){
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
  c.restore()
  return c.canvas
}

// Cold mortar, wet brick faces and weep holes below the safety rail.
function quay(){
  const c=layer(1280,17),random=dice(119)
  rect(c,0,0,1280,17,'#0d1936')
  for(let row=0;row<3;row++){
    const y=1+row*5
    for(let x=row%2?-8:0;x<1280;x+=16){
      const shade=random(3)
      rect(c,x,y,15,4,['#213959','#284165','#26385a'][shade])
      rect(c,x+1,y,random(11)+3,1,'#436183')
      rect(c,x+random(7),y+3,random(7)+2,1,'#162945')
      if(!random(4))rect(c,x+2,y+1,2,5,'#101e3b88')
    }
  }
  for(let x=0;x<1280;x+=80){
    rect(c,x-3,0,7,16,'#101e39')
    rect(c,x-2,1,4,13,'#273b56')
    rect(c,x-1,2,2,2,'#7487a1')
    if(x%160===0)pool(c,x,0,24,18,'#ff914066')
    else rect(c,x-2,7,5,4,'#081732')
  }
  rect(c,0,12,1280,5,'#06102c80')
  // Read back just this static 1280 x 17 tile once. The water samples
  // the very same bricks and drains, including the light at each post.
  const pixels=new Uint32Array(c.getImageData(0,0,1280,17).data.buffer)
  return {canvas:c.canvas,pixels}
}

function floor(c:Ctx,b:typeof rooms[number]){
  const y=b.level
  slab(c,b,y,y>0?0:y-.2,'#3e4765','#292c56','#1b2443')
  planks(c,b,y)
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
let pavement:HTMLCanvasElement,marketStone:HTMLCanvasElement,wall:ReturnType<typeof quay>
const storeys=rooms.map(room=>({room,angle:Infinity,ctx:undefined as Ctx|undefined}))
export function prepareGround(market=false){
  if(!wall)wall=quay()
  if(market){
    if(!marketStone)marketStone=ground(true)
  }else if(!pavement)pavement=ground()
}
export function terrain(c:Ctx,stage:Stage,dx:number,dy:number,rotating:boolean,underground:boolean,powered:boolean,
  visible:(x:number,y:number,r:number)=>boolean,market=false){
  prepareGround(market)
  const {width:w,height:h}=viewport(c)
  c.translate(dx,dy)
  rect(c,-dx,-dy,w,h,'#10283e')
  beyond(c,market)
  const coast={x0:-40,x1:40,z0:-29,z1:29}
  slab(c,coast,0,-1.45,'#15394e','#183256','#132645')
  if(basis.xx>0){
    c.save()
    c.transform(basis.xx/16,basis.yx/16,0,-waterLevel*12/17,...point(-40,29))
    paint(c,wall.canvas,0,0)
    c.restore()
  }
  c.save()
  plane(c)
  paint(c,market?marketStone:pavement,-640,-464)
  for(const p of lamps){
    if(!visible(...point(p.x,p.z),55))continue
    let pair=masks.get(p)
    if(!pair)masks.set(p,pair=[])
    const index=Number(market)*2+Number(powered)
    const image=pair[index]??(pair[index]=lampMask(p,powered))
    paint(c,image,p.x*16-37,p.z*16-37)
  }
  c.restore()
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
  return wall.pixels
}
