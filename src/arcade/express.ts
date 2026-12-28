import {obstacle,token} from './railway'
import {type Run,type Attack,hit,travel} from './game'
import {type Ctx,white,mint,gold,rect,paint,line,star,halo,label} from './pixel'
import {cast} from './puppets'
import {City} from './city'
import {lit,pool,shade} from './lighting'

const red='#ff4265'
function attack(c:Ctx,x:number,y:number,kind:Attack,t:number,v:number){
  const [low,high,half]=hit[kind],r=half*v
  const a=y-high,b=y-low,m=(a+b)/2,h=(b-a)/2
  halo(c,x,m,h+13,'#ff42657e')
  obstacle(c,x,a,r,b-a,kind,t)
}
export function express(c:Ctx,city:City,s:Run,f:number){
  const {width:w,height:h}=c.canvas
  const x0=w*.18,x1=w*.82,span=x1-x0,t=s.elapsed
  const x=(p:number)=>x0+span*p
  const y=f-s.y,bossY=f-32
  const color=s.pilot.color
  c.save()
  if(s.shake)c.translate(Math.round(Math.sin(t*120)*2),Math.round(Math.sin(t*70)*2))
  city.draw(c,t,s.distance,false)
  rect(c,0,0,w,f,'#14174445')
  const player=cast(s.hero,false,s.y>0?.85:.62,Math.floor(t*14)%8,s.y>1?'vault':'run')
  shade(c,player,x0,f,34,11+s.y*.12,4)
  for(const h of s.hazards){
    const a=hit[h.kind],high=a[0]>25
    const pos=x(h.left/h.duration)
    if(h.left>0){
      const warn=high?'贴地':h.kind==='fence'?'连跳':'起跳'
      const ready=h.left<.52
      if(!high)rect(c,x0,f-3,Math.max(0,pos-x0),2,ready?red:gold)
      label(c,Math.max(x0+29,pos),f-a[1]-15,warn,ready?white:gold)
    }
    pool(c,pos,f,21,7,'#ff244790')
    attack(c,pos,f,h.kind,t,span/h.duration)
  }
  for(const ticket of s.loot){
    const u=x(ticket.left/travel),v=f-ticket.height
    token(c,u,v,t+ticket.height*.1)
  }
  if(s.bossHP>0){
    const k=1+s.bossFlash*.65
    const boss=cast(s.enemy,true,-.55+Math.sin(t*3)*.32,Math.floor(t*12)%8,s.hazards.some(a=>a.duration-a.left<.36)?'swing':'walk')
    shade(c,boss,x1,f,63,-20,6)
    pool(c,x1,f,38,10,s.info.color+'7a')
    halo(c,x1,bossY,49,s.info.color+'88')
    paint(c,lit(boss,.5,true),x1-33*k,f-64*k,k)
    if(s.speed===0)for(let i=0;i<3;i++)star(c,x1+21*Math.cos(t*7+i*2),bossY-28+i*2,gold,3)
  }
  for(const a of s.shots){
    const u=x(a.p),v=f-a.y+(bossY-f+a.y)*a.p
    pool(c,u,v,21,11,color+'85')
    line(c,u-12,v,u,v,color,3);star(c,u,v,white,3)
  }
  if(s.invincible>0||s.power>0){
    halo(c,x0,y-17,36,color+'c5')
    for(let i=0;i<6;i++)star(c,x0+23*Math.sin(t*7+i),y-18+21*Math.cos(t*7+i),color)
  }
  if(s.hero===5&&s.power>0)for(const i of [-1,1])paint(c,player,x0-15+i*23,y-43,.55)
  if(!s.invincible||s.power>0||Math.floor(t*16)%2)paint(c,lit(player,s.power?.9:.35),x0-17,y-34,.78)
  if(s.armor){c.beginPath();c.arc(x0,y-17,23,0,Math.PI*2);c.strokeStyle=mint;c.lineWidth=2;c.stroke()}
  for(const e of s.effects){
    const u=x(e.x),v=f-e.y,a=1-e.life/.55
    for(let i=0;i<7;i++)rect(c,u+Math.sin(i*4)*a*20,v+Math.cos(i*4)*a*20,2,2,e.color)
    if(e.label)label(c,u,Math.max(28,v-24-a*27),e.label,e.color)
  }
  if(s.phase==='break'){
    for(let i=0;i<21;i++)star(c,x1+Math.sin(i*5+t)*39,bossY+Math.cos(i)*37,i%2?gold:mint,i%4+1)
    label(c,w/2,f-103,'击退 '+s.info.name+' !',gold,18)
  }
  if(s.flash)rect(c,0,0,w,h,'#c7fff426')
  c.restore()
  city.atmosphere.finish(c,t)
}
