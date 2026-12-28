import {type Ctx,layer,rect,oval,star,line,paint} from './pixel'
import {dice} from '../../engine/random'
import {drift,nightInk} from './climate'

// A cloud is a stack of overlapping shelves. A shared height profile
// leaves the light on the outside edge, never between adjacent lobes.
function cloud(width:number,height:number,seed:number,palette:string[]){
  const g=layer(width,height+7),rand=dice(seed)
  const ridge=new Uint8Array(width)
  for(let j=0;j<9;j++){
    const x=rand(width*.78)+width*.11,r=(14+rand(16))*width*.01
    const h=height*(.35+rand(65)*.01)*Math.sin(Math.PI*x/width)
    for(let i=0;i<width;i+=2){
      const d=(i-x)/r
      if(Math.abs(d)>=1)continue
      const n=Math.round(h*Math.sqrt(1-d*d))
      if(n>ridge[i])ridge[i]=n
    }
  }
  for(let i=2;i<width-1;i+=2){
    const h=ridge[i]
    if(!h)continue
    const top=height-h
    rect(g,i,top,2,h,palette[0])
    if(h>3)rect(g,i,top+1,2,Math.floor(h*.36),palette[1])
    if(h>1&&ridge[i-2]<=h+1)rect(g,i,top,2,1,palette[2])
  }
  for(let j=0;j<width/20;j++){
    const x=rand(width-12)&~1,h=ridge[x]
    if(h>3)rect(g,x,height-rand(h-2)-1,6+rand(14),1,palette[1])
  }
  rect(g,5,height-1,width*.74,1,palette[1])
  rect(g,8,height,width*.34,1,palette[2])
  return g.canvas
}

function lunarDisk(r:number){
  const g=layer(6*r,6*r),o=3*r,rand=dice(7642)
  // Broad pools, a brass rim and a few flat lunar seas. No blur filter.
  oval(g,o,o,r*2,Math.round(r*1.75),'#ffb19314')
  oval(g,o,o,Math.round(r*1.38),Math.round(r*1.38),'#ffcda428')
  oval(g,o,o,r+1,r+1,nightInk.rim)
  oval(g,o,o,r,r,'#ffdc98')
  oval(g,o-1,o-1,r-1,r-1,nightInk.moon)
  for(const [u,v,k] of [[-.45,-.17,.29],[-.28,.07,.16],[-.14,.49,.1],[.27,-.56,.14],[.38,.34,.24]]){
    const x=o+u*r,y=o+v*r
    for(let j=0;j<8;j++){
      const a=j*2.4,b=rand(10)*k*r/10
      const radius=Math.max(1,Math.round(r*k*(.21+rand(38)*.01)))
      oval(g,x+b*Math.cos(a),y+b*Math.sin(a),radius,Math.ceil(radius*.65),j%4?'#ffecb6':'#ffe1a7')
    }
  }
  for(let i=0;i<9;i++){
    const x=o-r*2+rand(r),y=o-r+rand(r*2)
    rect(g,x,y,rand(r)+3,1,'#ffdeaa40')
    rect(g,o*2-x,y+3,rand(r)+2,1,'#ffbdac52')
  }
  return g.canvas
}

function zenith(w:number,h:number){
  const c=layer(w,h),rand=dice(9047)
  rect(c,0,0,w,h,'#0c193e')
  for(const [level,base,edge] of [[.23,'#142962','#243973'],[.41,'#283d80','#445498'],
    [.54,'#574d97','#7964ac'],[.66,'#9561a1','#c084af'],[.74,'#d47696','#ffaea0'],
    [.82,'#ffac82','#ffda91']] as const){
    for(let i=0;i<w;i+=3){
      const y=Math.round(level*h+5*Math.sin(i*.041+level*8)+3*Math.cos(i*.077)+2*Math.sin(i*.13+level))
      rect(c,i,y,3,h,base)
      if(rand(5)===0)rect(c,i-7,y-2,8+rand(19),1,edge)
    }
  }
  for(let i=0;i<w*h/460;i++)rect(c,rand(w),rand(h*.68),1,1,['#5075b7','#7599d2','#b5dcf5'][rand(3)])
  return c.canvas
}

type Bank={img:HTMLCanvasElement;x:number;y:number;rate:number}
export class NightSky{
  private base:HTMLCanvasElement
  private disk:HTMLCanvasElement
  private far:Bank[]=[]
  private near:Bank[]=[]
  private ridge:HTMLCanvasElement
  private hills?:HTMLCanvasElement
  constructor(private w:number,private h:number){
    this.base=zenith(w,h)
    const r=Math.max(6,Math.round(Math.min(h*.152,w*.092)))
    this.disk=lunarDisk(r)
    const rand=dice(333)
    const band=(list:Bank[],y:number,size:number,rate:number,col:string[])=>{
      const count=Math.max(2,Math.ceil((w+288)/246))
      for(let j=0;j<count;j++){
        const width=174+rand(106),height=Math.max(8,Math.round((.75+rand(36)*.01)*size))
        list.push({img:cloud(width,height,rand(100000),col),x:(w+288)*j/count-144+rand(64),
          y:Math.round(y*h-height+rand(size*.32)),rate:rate+rand(9)*.1})
      }
    }
    band(this.far,.37,30,1.25,['#1d316d','#263f81','#354e92'])
    band(this.far,.59,46,1.8,['#434683','#58529a','#8b77b3'])
    band(this.far,.78,42,2.6,['#a95d8f','#bd709f','#ffa39b'])
    band(this.near,.754,16,3.4,['#965b91','#b86a92','#ffb19b'])
    const ridge=layer(w,h)
    if(w<h){
      for(let j=0;j<2;j++)for(let i=0;i<w;i++){
        const y=h*(.815+.056*j)+Math.round(7*Math.sin(.05*i)+3*Math.sin(i*.19+j*5)+2*Math.cos(.3*i))
        rect(ridge,i,y,1,h,j?'#574378':'#955a88')
      }
      const hills=layer(w,h)
      paint(hills,ridge.canvas,0,0)
      this.hills=hills.canvas
      const x=Math.round(w*.18),y=Math.round(h*.68)
      for(const d of [-1,1]){
        line(ridge,x,y,x+11*d,h-32,'#463566',2)
        for(let i=0;i<5;i++)line(ridge,x+i*d*2,y+9+13*i,x-(i+1)*d*2,y+22+13*i,'#4f3f74')
      }
      rect(ridge,x-4,y+10,10,3,'#2f2a59')
    }
    this.ridge=ridge.canvas
  }
  draw(c:Ctx,t:number,scroll:number,reflection=false,moonX?:number,market=false){
    const {w,h}=this,travel=drift(t)
    if(!reflection){
      paint(c,this.base,0,0)
      for(let i=1;i<=14;i++){
        const x=(131*i)%w,y=(i*37)%(h*.54)
        const pulse=Math.sin(i*21+t*(1.1+i%3*.38))
        c.globalAlpha=pulse>.87?.92:pulse>.25?.56:.26
        star(c,x,y,i%3?'#9ecdf3':'#ffda92',pulse>.96?2:1)
      }
      c.globalAlpha=1
      const age=(t+2)%17
      if(age<1.75){
        const x=w*.88-age*68,y=h*.08+age*26
        c.globalAlpha=Math.min(1,age*3,(1.75-age)*3)
        line(c,x,y,x+18,y-7,'#7dcaf980')
        line(c,x,y,x+5,y-2,'#acffff')
        c.globalAlpha=1
      }
    }
    const drawBanks=(list:Bank[])=>{
      for(const b of list){
        const offset=travel*b.rate+scroll*b.rate*.004,period=w+288
        const x=(b.x+288-offset%period+period)%period-288
        if(x+b.img.width<0)continue
        c.drawImage(b.img,Math.round(x*2)*.5,b.y)
      }
    }
    c.globalAlpha=reflection?.84:.68
    drawBanks(this.far)
    c.globalAlpha=1
    const compact=w>1.45*h
    const x=(moonX??w*(compact?.81:.665))+Math.cos(t*.022)*4
    const y=h*(compact?.58:.671)-Math.sin(t*.036)*Math.min(h*.036,9)
    const radius=this.disk.width*.5
    c.drawImage(this.disk,Math.round((x-radius)*2)*.5,Math.round((y-radius)*2)*.5)
    c.globalAlpha=.18
    drawBanks(this.near)
    c.globalAlpha=1
    if(reflection)return
    paint(c,market&&this.hills?this.hills:this.ridge,0,0)
    if(!market&&w<h){
      c.globalAlpha=t%2.8<.42?1:.45
      star(c,w*.18,h*.68,'#ff524f',1)
      c.globalAlpha=1
    }
  }
}
