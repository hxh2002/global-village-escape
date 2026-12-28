import {marketSkyline} from './marketSkyline'
import {NightSky} from './sky'
import {skyline} from './city'
import {coach} from './railway'
import {cast} from './puppets'
import {lit,shade,pool,poly,Atmosphere} from './lighting'
import {type Ctx,rect,drawCast,layer,wordmark,paint,ink,white,gold,mint,line,star,oval} from './pixel'
import {districts} from '../../world/Districts'
import {streak} from './climate'

// Anchors are the tops and bottoms of the actual safe areas, in scene pixels.
// Both lenses stage the same pursuit with a different foreground subject.
export type Framing={w:number;h:number;top:number;bottom:number;center:number;span:number}
const blend=(a:number,b:number,v:number)=>a+(b-a)*v
const dusk='#151638'
function tower(){
  const g=layer(120,100)
  rect(g,40,28,35,72,dusk)
  for(let i=0;i<21;i++)rect(g,57-i,10+i,i*2+1,1,dusk)
  rect(g,57,4,1,18,dusk);rect(g,58,3,8,4,'#d54a60')
  oval(g,57,44,12,12,'#593958');oval(g,57,44,10,10,'#ffbe75');oval(g,57,44,8,8,'#ffe3a2')
  line(g,57,44,53,39,dusk,2);line(g,57,44,63,41,dusk,2)
  for(const d of [-1,1]){
    const x=39+d*36
    rect(g,x,63,37,37,dusk)
    rect(g,x,63,37,2,'#e08676')
    for(let i=0;i<5;i++)rect(g,x+i*7,69,4,10,i%3?'#f09e68':'#63375d')
  }
  for(let i=0;i<3;i++)rect(g,46+10*i,62,4,18,'#feaf71')
  return g.canvas
}
function reflector(c:Ctx,sky:HTMLCanvasElement,w:number,ground:number,depth:number,pan:number,t:number,focus:number){
  // Reflect the exact sky frame down from the horizon. The channel is
  // open on the outside of the kerb. Pavement rows converge on the lens.
  rect(c,0,ground,w,depth,'#112344')
  c.save()
  c.translate(0,ground);c.scale(1,-1)
  c.globalAlpha=.58
  c.drawImage(sky,0,-depth,w,depth)
  c.restore()
  const vanishing=w*focus
  for(let row=-1;row<14;row++){
    const a=Math.max(0,(row+pan%1)/12),b=Math.max(0,(row+pan%1+1)/12)
    const y=ground+depth*a*a,v=ground+depth*b*b
    if(v-y<.5)continue
    for(let j=-6;j<=6;j++){
      const q=j+((row+Math.floor(pan))&1)*.5
      const x=vanishing+q*w*(a+.16)*.28
      const u=vanishing+q*w*(b+.16)*.28
      const dx=w*.28*(a+.16),du=w*.28*(b+.16)
      if(Math.max(x+dx,u+du)<0||Math.min(x,u)>w)continue
      poly(c,((row-Math.floor(pan)+j*3)&3)?'#1927459c':'#3444799f',
        [x,y],[x+dx,y],[u+du,v],[u,v])
      line(c,x,y,u,v,'#0a132eb5')
    }
    line(c,0,v,w,v,'#0a1536ae')
  }
  // Pools of water along the kerb sample shorter, irregular ripples.
  for(let j=1;j<depth;j+=2){
    const q=j/depth
    const l=Math.round(w*(.24-.46*q)),r=Math.round(w*(.69+.65*q))
    if(l<1&&r>w)break
    const d=Math.round(1.4*Math.sin(t*1.81+j*.42)),y=Math.max(0,ground*(1-q)-1)
    c.globalAlpha=.58
    if(l>0)c.drawImage(sky,0,y,l,1,d,ground+j,l,2)
    if(r<w)c.drawImage(sky,r,y,w-r,1,r+d,ground+j,w-r,2)
    c.globalAlpha=1
  }
  for(const [x,u] of [[w*.24,-w*.22],[w*.69,w*1.34]]){
    line(c,x,ground,u,ground+depth,ink,3);line(c,x,ground,u,ground+depth,'#c7a0b4')
  }
}
export class ChaseShot{
  private sky:NightSky
  private plate:Ctx
  private title=wordmark()
  private city:HTMLCanvasElement
  private train=coach()
  private landmark=tower()
  private lens=0
  private staged=false
  private ground:number
  private env=new Atmosphere()
  constructor(readonly frame:Framing){
    const {w,top,bottom}=frame
    this.ground=Math.round(top+(bottom-top)*.58)
    this.sky=new NightSky(w,this.ground)
    this.plate=layer(w,this.ground)
    this.city=skyline(w+70,86,true)
  }
  draw(c:Ctx,now:number,pilot:number,guard:number,area:number,hunter:boolean,dt:number){
    const {w,h,top,bottom,center,span}=this.frame
    this.env.sample(dt)
    const t=this.env.reduced?0:now
    if(!this.staged||this.env.reduced)this.lens=+hunter
    this.staged=true
    this.lens+= (+hunter-this.lens)*(1-Math.exp(-dt*8))
    const lens=this.lens,tilt=Math.sin(lens*Math.PI)
    const ground=this.ground,space=bottom-top
    const k=Math.max(.1,Math.min(span/235,space/210,2.35))
    const plate=this.plate,accent=districts[area].ink
    const wide=w>1.2*span
    const sun=wide?w*.734:center+span*blend(.04,-.106,lens)
    this.sky.draw(plate,t,t*22+lens*480,false,sun,area===1)
    const vx=center+span*blend(-.25,.245,lens)
    if(area===1){
      rect(plate,0,0,w,ground,'#8b26352c')
      marketSkyline(plate,w,ground,Math.max(.1,Math.min(k,space*(space>245?.398:.35)/116)),vx,t,lens)
    }
    paint(c,plate.canvas,0,0)
    const depth=Math.max(30,Math.round((bottom-ground)*1.64))
    rect(c,0,ground,w,h-ground,'#071531')
    reflector(c,plate.canvas,w,ground,depth,t*1.68,t,.37+.28*lens)
    if(area===0){
      const y=ground-Math.floor(40*k)
      c.globalAlpha=.82
      c.drawImage(this.city,Math.round(-25-lens*28-Math.sin(t*.24)*7),y,w+70,40*k)
      c.globalAlpha=1
      const size=Math.round(91*k)
      c.drawImage(this.landmark,Math.round(vx-size*.6),ground-size,size*1.2,size)
      pool(c,vx,ground-27*k,66*k,36*k,accent+'32')
      const step=130*k
      for(let x=-((t*47+lens*42)%step);x<w;x+=step)
        c.drawImage(this.train,Math.round(x),ground-35*k,Math.ceil(step+1),37*k)
    }
    rect(c,0,ground-16,w,16,'#0a132959')
    rect(c,0,ground-6,w,5,ink)
    rect(c,0,ground-6,w,1,accent)
    for(let x=-Math.round(t*49+lens*60)%15;x<w;x+=15)rect(c,x,ground-13,2,14,ink)
    rect(c,0,ground-13,w,2,ink)
    if(area===0)for(const d of [-1,1]){
      const x=Math.round(center+d*span*.47-lens*9),u=x-d*21*k
      const v=Math.round(ground-k*(d<0?92:81))
      line(c,x,v-11,x,ground,ink,4)
      line(c,x+2,v,u,v,ink,3);line(c,x,v+12,u,v,ink,2)
      rect(c,u-6,v-2,13,4,ink);rect(c,u-5,v+2,11,2,white)
      poly(c,'#ffb05c21',[u-5,v+4],[u+5,v+4],[u+28*k,ground+9],[u-30*k,ground+9])
      pool(c,u,v+4,23,17,'#ffb868ad')
      pool(c,u,ground+10,48*k,12,'#ff994666')
      for(let j=0;j<3;j++)rect(c,x-1,v+23+5*j,5,2,d<0?'#ff7466':accent)
    }
    // A shared ground pivot holds the shadow, shoes and inverted pose together.
    const figure=(bad:boolean)=>{
      const close=bad?lens:1-lens
      const x=Math.round(center+span*(bad?blend(-.28,-.15,lens):blend(.14,.29,lens))+k*Math.sin(t*2+Number(bad))*2)
      const y=Math.round(ground+space*blend(.065,.243,close))
      const scale=k*(bad?blend(1.02,1.84,close):blend(1.13,2.46,close))*(1-.18*tilt)
      const turn=Math.round(lens*12)/12
      const yaw=bad?blend(.41,.91,turn):blend(.53,2.16,turn)
      const id=bad?guard:pilot
      const pose=bad?'walk':'run',phase=t*(bad?10:14)
      const image=cast(id,bad,yaw,phase,pose)
      const light=bad?'#ff524c':mint
      pool(c,x,y-31*scale,49*scale,53*scale,light+(bad?'6b':'39'))
      shade(c,image,x,y,(bad?64:43)*scale,-32*k,8*k)
      c.save();c.translate(x,y);c.scale(1,-.62)
      c.globalAlpha=.36
      drawCast(c,cast(id,bad,yaw,phase,pose,true),0,0,scale)
      c.restore()
      drawCast(c,lit(image,.62,bad),x,y,scale)
      for(let j=0;j<8;j++){
        const a=(t*3.5+j*.125)%1
        const q=x-(a*21+6)*scale,v=y-a*(1-a)*scale*(j%3*8+6)
        rect(c,q,v,1+Math.round(scale*a*2),1,j%3?'#afe4f5c5':light)
      }
    }
    figure(lens<.5);figure(lens>=.5)
    // Fast, close glints move against the distant train. Keep faces clear.
    if(this.env.particles)for(let i=0;i<11;i++){
      const q=(i*.423+t*(.7+i*.014))%1
      const x=center+(.56-q*1.2)*span,v=ground+(i%3*6+15)*k
      if(x>center-span*.36&&x<center+span*.34)continue
      line(c,x,v,x+span*.072,v-2,i%3?'#9cdcff6b':'#ffcd8288')
    }
    if(this.env.particles){
      for(let j=0;j<Math.min(w*h/1360,174);j++){
        const x=(j*71+w-((t*28+j*3)%w))%w,y=(j*113+t*(70+j%6*22))%h
        if(area===1&&j%4===1)rect(c,x,y,2,2,gold)
        else streak(c,x,y,.35,j%4?4:10,j%4?'#86acda47':'#b0deff61',false)
      }
      for(let j=0;j<34;j++){
        const a=(t*.21+j*.27)%1
        rect(c,w*(1-(j*17/w+a)%1),ground+(j%7*11-30-a*78)*k,1+j%3,1,j%2?accent:gold)
      }
    }
    if(tilt>.2)rect(c,0,0,w,h,tilt>.8?'#ffd99e30':'#aceeff12')
    const s=Math.min(span*.79/126,space*.18/27,3.7)
    const left=center-s*63,ty=top+space*.03
    paint(c,this.title,left,ty,s)
    star(c,left+3,ty+6,white,3)
    star(c,left+s*126-5,ty+s*21,gold,3)
    star(c,left+s*121,ty-1,mint,2)
  }
}
