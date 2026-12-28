import {NightSky} from './sky'
import {PlatformRain} from './weather'
import {ViaductWater} from './viaduct'
import {coach} from './railway'
import {steam} from './effects'
import {type Ctx,detail,viewport,ink,white,layer,rect,line} from './pixel'
import {Atmosphere,poly,pool,shaft} from './lighting'

import {dice} from '../../engine/random'

export function skyline(w:number,h:number,far:boolean){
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
  private skyLight:Ctx
  private rain:PlatformRain
  private far:HTMLCanvasElement
  private near:HTMLCanvasElement
  private train=[coach(),coach(true)]
  readonly atmosphere=new Atmosphere()
  constructor(private w:number,private h:number,private floor:number){
    this.water=new ViaductWater(w,h,floor)
    this.backdrop=layer(w*detail,(floor-10)*detail)
    this.backdrop.scale(detail,detail)
    this.sky=new NightSky(w,floor-10)
    this.skyLight=layer(w,floor-10)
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
    this.skyLight.clearRect(0,0,w,f-10)
    this.sky.draw(this.skyLight,this.atmosphere.reduced?0:t,scroll,true)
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
    // Only the glazed faces of the bricks receive the sky.
    c.save();c.beginPath()
    for(let x=-Math.round(scroll)%22-22-w*.12;x<w*1.12;x+=22){
      const u=Math.round(x)
      c.moveTo(perspective(u+1),f-9);c.lineTo(perspective(u+19),f-9)
      c.lineTo(u+19,f+3);c.lineTo(u+1,f+3);c.closePath()
    }
    c.clip();c.translate(0,f+8);c.scale(1,-1);c.globalAlpha=.36
    c.drawImage(this.skyLight.canvas,0,0,w,23);c.restore()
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
    return this.water.begin(this.backdrop.canvas,g=>this.rail(g,t,scroll,home,true),this.skyLight.canvas)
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
}
