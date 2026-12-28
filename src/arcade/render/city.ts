import {NightSky} from './sky'
import {PlatformRain} from './weather'
import {ViaductWater} from './viaduct'
import {coach} from './railway'
import {steam} from './effects'
import {type Ctx,detail,viewport,drawCast,ink,white,mint,gold,layer,rect,paint,line,halo,star,wordmark} from './pixel'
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
  private water:ViaductWater
  private backdrop:Ctx
  private sky:NightSky
  private rain:PlatformRain
  private far:HTMLCanvasElement
  private near:HTMLCanvasElement
  private train=[coach(),coach(true)]
  private title=wordmark()
  readonly atmosphere=new Atmosphere()
  constructor(private w:number,private h:number,private floor:number){
    this.water=new ViaductWater(w,h,floor)
    this.backdrop=layer(w*detail,(floor-10)*detail)
    this.backdrop.scale(detail,detail)
    this.sky=new NightSky(w,floor-10)
    this.rain=new PlatformRain(w,h,floor)
    this.far=skyline(w,86,true)
    this.near=skyline(w,68,false)
  }
  fits(w:number,h:number,f:number){return this.w===w&&this.h===h&&this.floor===f}
  private horizon(c:Ctx,t:number,scroll:number,home:boolean){
    const {w,floor:f}=this
    this.sky.draw(c,this.atmosphere.reduced?0:t,scroll)
    repeat(c,this.far,scroll*.056,f-105)
    // Dusk haze separates the three depths of the skyline.
    for(let j=0;j<5;j++)rect(c,0,f-88+8*j,w,8,'#ff958a'+['0a','11','18','24','37'][j])
    repeat(c,this.near,scroll*.17,f-85)
    const px=Math.round(w*.09)
    for(let i=0;i<3;i++){
      const start=f-(home?Math.round(f*.56):103)+i*5
      for(let x=0;x<w;x++){
        const a=(x-px)/(w-2*px)
        const dy=a*(1-a)*(28+i*19)+a*17
        rect(c,x,start+dy,1,1,'#181938')
      }
    }
    const roof=f-(home?Math.round(f*.56):103)
    for(const x of [px,w-px])pole(c,x,roof+(x===px?-5:12),f,x!==px)
  }
  private rail(c:Ctx,t:number,scroll:number,home:boolean,below:boolean){
    const {w,floor:f}=this
    repeat(c,this.train[+below],home?t*15:scroll*.62,f-49)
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
  }
  draw(c:Ctx,t:number,scroll:number,home:boolean){
    const {w,floor:f}=this,px=Math.round(w*.09),roof=f-(home?Math.round(f*.56):103)
    this.horizon(this.backdrop,t,scroll,home)
    c.drawImage(this.backdrop.canvas,0,0,w,f-10)
    this.rail(c,t,scroll,home,false)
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
    for(const l of [-1,1]){
      const x=l<0?px+18:w-px-18,y=roof+(l<0?23:40)
      shaft(c,x,y,-l*11,f-y,35,'#ffab51')
      rect(c,x-10,y,20,1,'#ffdd898c')
      if(this.atmosphere.particles)for(let j=0;j<10;j++){
        const a=(j*.13+t*.21)%1
        rect(c,x-l*11*a+Math.sin(j*7+t)*a*27,y+(f-y)*a,1,1,'#ffeacaad')
      }
    }
    if(this.atmosphere.particles)this.rain.track(c,t,scroll)
    return this.water.begin(this.backdrop.canvas,g=>this.rail(g,t,scroll,home,true))
  }
  private wall(c:Ctx,scroll:number){
    const {w,floor:f}=this
    rect(c,0,f+5,w,13,'#283872')
    rect(c,0,f+17,w,1,ink)
    rect(c,0,f+5,w,6,ink);rect(c,0,f+5,w,3,'#a34845')
    for(let x=-Math.round(scroll)%10;x<w;x+=10)line(c,x,f+5,x-2,f+7,'#ffda62',2)
    rect(c,0,f+10,w,2,'#596099')
    for(let i=-Math.round(scroll)%50;i<w;i+=50){
      rect(c,i,f+12,2,6,'#1a234f');rect(c,i+2,f+12,47,1,'#393e79')
      rect(c,i+5,f+14,2,2,'#1b2455');rect(c,i+9,f+14,24,1,'#364475')
      rect(c,i+37,f+12,9,5,ink);rect(c,i+38,f+13,7,2,'#89e8ff')
      rect(c,i+36,f+16,11,1,'#459ad2')
    }
  }
  finish(c:Ctx,t:number,scroll:number){
    this.water.draw(c,t,scroll,this.atmosphere.particles,g=>this.wall(g,scroll))
    if(this.atmosphere.particles)this.rain.river(c,t,scroll)
  }
  lobby(c:Ctx,t:number,pilot:number,guard:number,top:number,hunter:boolean){
    const {w,h,floor:f}=this
    const reflection=this.draw(c,t,0,true)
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
    this.finish(c,t,0)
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
