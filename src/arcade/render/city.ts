import {ViaductWater} from './water'
import {coach} from './railway'
import {steam} from './effects'
import {type Ctx,viewport,drawCast,ink,white,mint,gold,layer,rect,oval,paint,line,halo,star,wordmark} from './pixel'
import {cast,phasesFor} from './puppets'
import {Atmosphere,lit,poly,pool,shade,shaft} from './lighting'

import {dice} from '../../engine/random'

function skyline(w:number,h:number,far:boolean){
  const c=layer(w,h)
  const rand=dice(far?719:721)
  for(let x=-3;x<w;){
    const width=10+rand(25),y=h-12-rand(far?58:38)
    const col=far?['#534588','#564894','#655096'][rand(3)]:['#222656','#2c2b61','#2c2a5a'][rand(3)]
    rect(c,x+3,y-4,width-7,12,col)
    rect(c,x,y,width,h,col);rect(c,x,y,width,1,far?'#ed91b3':'#bb6c9e')
    rect(c,x+3,y-4,width-7,1,far?'#f5a5be':'#994f92')
    const corner=x+width-4
    poly(c,'#0d19576e',[corner,y],[corner+5,y-3],[corner+5,h],[corner,h])
    for(let j=0;j<4;j++){
      rect(c,corner+j,y-j,1,1,far?'#f5b6af':'#b374b7')
      rect(c,corner+j,y-j+1,1,3,'#251a5240')
    }
    if(rand(3)===1){
      const length=rand(21)+7
      rect(c,x+5,y-length,1,length,col);rect(c,x+5,y-length,1,1,'#ff7187')
    }
    const lights=far?['#ffab96','#fc8ca8','#ffddad']:['#ed865d','#ffc389','#6099da','#5ac7dc']
    for(let j=3;j<width-4;j+=4)for(let i=y+3;i<h;i+=5)if(rand(10)>4){
      const tone=lights[rand(lights.length)]
      rect(c,x+j,i,rand(2)+1,2,tone)
      if((i+j)%7===0)pool(c,x+j,i,6,7,tone+'55')
    }
    x+=width+rand(4)
  }
  return c.canvas
}
function night(w:number,h:number){
  const c=layer(w,h)
  // Interlocking silhouettes of cloud banks with long, stepped edges.
  rect(c,0,0,w,h,'#101d4a')
  const clouds=dice(773)
  for(const [level,base,edge] of [[.31,'#253d80','#4156a4'],[.56,'#6454a3','#9771c0'],
    [.72,'#bd6896','#ffad94'],[.85,'#ffac82','#ffdf92']] as const){
    let y=Math.round(level*h),start=0
    while(start<w){
      const n=12+clouds(30)
      y=Math.round(y*.74+level*h*.26)+2*(clouds(7)-3)
      rect(c,start,y,n,h-y,base)
      if(clouds(3)===0)rect(c,start+3,y-3,n-7,1,edge)
      start+=n
    }
  }
  const rand=dice(351)
  for(let i=0;i<w*h/360;i++)rect(c,rand(w),rand(h*.82),1,1,['#455197','#7999e4','#a8e6fa'][rand(3)])
  const x=w*(w<h?.70:.79),y=h*(w<h?.695:.54),s=Math.round(Math.min(h*.16,w*.088))
  // Distinct bands keep the moon luminous without blurring the clouds.
  for(let i=6;i>=1;i--)oval(c,x,y,Math.round(s*(1+i*.37)),Math.round(s*(1+i*.31)),'#ff97b015')
  halo(c,x,y,s*2.7,'#ffacc577');oval(c,x,y,s+1,s+1,'#ffc599')
  oval(c,x,y,s,s,'#ffebb8');oval(c,x-1,y-2,s-2,s-2,'#ffface')
  for(let i=0;i<14;i++){
    const a=rand(6.28),d=rand(s*.76)
    oval(c,x+d*Math.cos(a),y+d*Math.sin(a),2+rand(3),1+rand(2),'#ffebbb')
  }
  // Long, stair-stepped summer clouds.
  for(let i=0;i<w/17;i++){
    const u=rand(w),v=h*(.49+rand(39)/100)
    if(u>x-2*s&&u<x+s&&v<y+s*.56)continue
    const base=v>h*.68?'#ac5f9c':'#57529d',edge=v>h*.68?'#ffb193':'#ba79bf'
    for(let j=0;j<5;j++){
      const m=u+j*8-12,n=rand(7)+2
      rect(c,m,v-n,14,n,base);rect(c,m+1,v-n,11,1,edge)
    }
    rect(c,u-27,v,rand(62)+34,2,base);rect(c,u-7,v+4,21,1,edge)
  }
  if(w<h){
    const tx=Math.round(w*.18),ty=Math.round(h*.68)
    for(let j=0;j<2;j++){
      for(let i=0;i<w;i++){
        const a=h*(.81+.056*j)+Math.round(7*Math.sin(.05*i)+3*Math.sin(i*.19+j*5)+2*Math.cos(.3*i))
        rect(c,i,a,1,h-a,j?'#614683':'#a7618b')
      }
    }
    for(const d of [-1,1]){
      line(c,tx,ty,tx+11*d,h-32,'#463566',2)
      for(let i=0;i<5;i++)line(c,tx+i*d*2,ty+9+13*i,tx-(i+1)*d*2,ty+22+13*i,'#4f3f74')
    }
    rect(c,tx-4,ty+10,10,3,'#2f2a59')
    halo(c,tx,ty,7,'#ff8384cc');star(c,tx,ty,'#ff524f')
  }
  return c.canvas
}
function pole(c:Ctx,x:number,y:number,h:number,reverse:boolean){
  c.save();c.translate(x,y);if(reverse)c.scale(-1,1)
  rect(c,0,0,4,h,ink);rect(c,3,0,1,h,'#613f76')
  for(const j of [6,13]){
    rect(c,-8,j,20,2,ink)
    for(const i of [-6,-3,6,9])rect(c,i,j-3,2,3,ink)
  }
  rect(c,-3,23,6,9,ink);rect(c,-2,25,3,1,'#4e4778')
  line(c,1,32,13,23,ink,2);rect(c,13,23,10,3,ink)
  rect(c,14,26,8,2,white)
  c.restore()
}
function repeat(c:Ctx,img:HTMLCanvasElement,offset:number,y:number){
  for(let x=-offset%img.width;x<viewport(c).width;x+=img.width)c.drawImage(img,Math.round(x*2)/2,y)
}
export class City{
  readonly water:ViaductWater
  private sky:HTMLCanvasElement
  private far:HTMLCanvasElement
  private near:HTMLCanvasElement
  private train=coach()
  private title=wordmark()
  readonly atmosphere=new Atmosphere()
  constructor(private w:number,private h:number,private floor:number){
    this.water=new ViaductWater(w,h,floor)
    this.sky=night(w,floor-10)
    this.far=skyline(w,86,true)
    this.near=skyline(w,68,false)
  }
  fits(w:number,h:number,f:number){return this.w===w&&this.h===h&&this.floor===f}
  draw(c:Ctx,t:number,scroll:number,home:boolean){
    const {w,h,floor:f}=this
    paint(c,this.sky,0,0)
    for(let i=1;i<16;i++){
      const x=(131*i)%w,y=(i*37)%(f*.52)
      c.globalAlpha=.5+.49*Math.sin(i*21+t*2)
      star(c,x,y,i%2?mint:gold,i%3===1?2:1)
      c.globalAlpha=1
    }
    for(let i=0;i<3;i++){
      const x=w-((t*37+w*.37*i)%(w+120)),y=12+(w-x)*.33
      line(c,x,y,x+16,y-5,'#7dcaf990')
      line(c,x,y,x+5,y-2,'#acffff');star(c,x,y,white,1)
    }
    repeat(c,this.far,scroll*.056,f-105)
    // Dusk haze separates the three depths of the skyline.
    for(let j=0;j<5;j++)rect(c,0,f-88+8*j,w,8,'#ff958a'+['0a','11','18','24','37'][j])
    repeat(c,this.near,scroll*.17,f-85)
    const px=Math.round(w*.09)
    for(let i=0;i<3;i++){
      const start=f-(home?Math.round(f*.5):103)+i*5
      for(let x=0;x<w;x++){
        const a=(x-px)/(w-2*px)
        const dy=a*(1-a)*(40+i*26)+a*17
        rect(c,x,start+dy,1,1,'#181938')
      }
    }
    const roof=f-(home?Math.round(f*.5):103)
    for(const x of [px,w-px])pole(c,x,roof+(x===px?-5:12),f,x!==px)
    repeat(c,this.train,home?t*15:scroll*.62,f-49)
    rect(c,0,f-50,w,50,'#1c1b5344')
    for(let x=-(home?t*15:scroll*.62)%151;x<w;x+=151){
      for(let j=0;j<7;j++){
        const u=x+21+j*19
        pool(c,u,f-32,13,12,'#ff983650')
        rect(c,u-5,f-31,9,1,'#ffdb9b70')
      }
    }
    if(this.atmosphere.particles){
      for(let x=-(home?t*15:scroll*.62)%151;x<w+30;x+=151)steam(c,x+6,f-19,t)
    }
    for(let i=-Math.round(scroll)%11;i<w;i+=11)rect(c,i,f-21,2,21,'#181633')
    rect(c,0,f-21,w,2,ink);rect(c,0,f-17,w,1,ink)
    // The vanishing point stays fixed as the platform passes underfoot.
    rect(c,0,f-10,w,15,'#302a56')
    const perspective=(x:number)=>w*.5+(x-w*.5)*.84
    for(let x=-Math.round(scroll)%22-22-w*.12;x<w*1.12;x+=22){
      const u=Math.round(x),r=perspective(u)
      poly(c,'#645585',[r,f-10],[perspective(u+20),f-10],[u+20,f+4],[u,f+4])
      line(c,r,f-10,u,f+4,'#9886b2')
      rect(c,r,f-10,16,1,'#ffb372')
      rect(c,u,f+3,21,2,'#9690c0')
    }
    rect(c,0,f-6,w,1,'#e8b6a799')
    for(let x=-Math.round(home?t*15:scroll*.62)%151;x<w;x+=151){
      for(let j=0;j<7;j++){
        const a=x+17+j*19
        rect(c,a,f-9,10,3,'#ffc86a74');rect(c,a-1,f-5,6,2,'#ffbc755c')
      }
    }
    rect(c,0,f+5,w,h-f,'#101c43')
    rect(c,0,f+5,w,13,'#283872')
    rect(c,0,f+17,w,2,ink)
    rect(c,0,f+5,w,6,ink);rect(c,0,f+5,w,3,'#a34845')
    for(let x=-Math.round(scroll)%10;x<w;x+=10)line(c,x,f+5,x-2,f+7,'#ffda62',2)
    rect(c,0,f+10,w,2,'#596099')
    for(let i=-Math.round(scroll)%50;i<w;i+=50){
      rect(c,i,f+12,2,6,'#1a234f');rect(c,i+2,f+12,47,1,'#393e79')
      rect(c,i+5,f+14,2,2,'#1b2455');rect(c,i+9,f+14,24,1,'#364475')
      rect(c,i+37,f+12,9,5,ink);rect(c,i+38,f+13,7,2,'#89e8ff')
      rect(c,i+36,f+16,11,1,'#459ad2')
    }
    for(const l of [-1,1]){
      const x=l<0?px+18:w-px-18,y=roof+(l<0?23:40)
      shaft(c,x,y,-l*11,f-y,35,'#ffab51')
      rect(c,x-10,y,20,1,'#ffdd898c')
      if(this.atmosphere.particles)for(let j=0;j<10;j++){
        const a=(j*.13+t*.21)%1
        rect(c,x-l*11*a+Math.sin(j*7+t)*a*27,y+(f-y)*a,1,1,'#ffeacaad')
      }
    }
  }
  lobby(c:Ctx,t:number,pilot:number,guard:number,top:number,hunter:boolean){
    const {w,h,floor:f}=this
    this.draw(c,t,0,true)
    const reflection=this.water.begin(c)
    const k=Math.min(w/241,h/288,1.35)
    if(hunter)pilot=0
    const walk=[0,1,2,3].filter(i=>i!==pilot%4)
    const team=[walk[0],walk[1],pilot,walk[2]]
    const steps=phasesFor('run')
    for(const [i,id] of team.entries()){
      const x=w/2+(i-1.5)*k*39+19*k
      const y=f-1-(i%2===0?0:3)
      const scale=i===2?k*1.12:k
      // Sample the turn at the same instant as the stride. Stagger the
      // runners' updates to avoid rebuilding all four on the same tick.
      const step=Math.round(t*13*steps+i/team.length)
      const time=(step-i/team.length)/(13*steps)
      const yaw=.43+Math.sin(time*1.8+i)*.32
      const img=cast(id,false,yaw,step/steps+i,'run')
      const side=x>w*.5
      shade(c,img,x,y,44*scale,side?-14:14,6)
      drawCast(c,lit(img,i===2?.16:.8,side),x,y,scale)
      const below=cast(id,false,yaw,step/steps+i,'run',true)
      drawCast(reflection,lit(below,i===2?.16:.8,side),x,2*f-y,scale)
      for(let p=0;p<3;p++)rect(c,x-(15+((t*30+i*7+p*6)%12))*k,y-p*2,4-p,1,'#fee4c7')
    }
    const bx=w/2-89*k
    halo(c,bx,f-44*k,42*k,'#fe426c66')
    const idle=phasesFor('idle'),beat=Math.round(t*3*idle)/idle
    const yaw=.27+Math.sin(beat/3*1.6)*.36
    const boss=cast(guard,true,yaw,beat)
    shade(c,boss,bx,f-1,68*k,18,7)
    const by=f-6*k+Math.sin(t*4)*3
    drawCast(c,lit(boss,.52),bx,by,k*1.08)
    drawCast(reflection,lit(cast(guard,true,yaw,beat,'idle',true),.52),bx,by,k*1.08)
    this.water.draw(c,t,0,this.atmosphere.particles)
    const markerX=hunter?bx:w/2+19*k
    const markerY=f-(hunter?78:57.12)*k+Math.sin(t*(hunter?4:5))*(hunter?3:2)-1
    for(let j=0;j<=4;j++)rect(c,markerX-4+j,markerY+j,9-2*j,1,gold)
    const size=Math.min((w-14)/126,(f-top)/75,3)
    const y=top+Math.round((f-top-75*k-27*size-14)*(w<h?.27:.42))
    const left=(w-126*size)/2
    paint(c,this.title,left,y,size)
    star(c,left+4,y+3,white,3);star(c,w-left-2,y+size*22,gold,3)
    star(c,w-left-10,y-2,mint,2)
    for(let i=0;i<16;i++){
      const x=(23+i*131+t*9)%w,y1=f-(t*18+i*53)%(f*.43)
      rect(c,x,y1,1+i%2,1+i%2,i%3?gold:mint)
    }
    return (y+27*size)/h
  }
}
