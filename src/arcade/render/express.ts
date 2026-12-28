import {obstacle,token} from './railway'
import {type Run,type Hazard,type Attack,hit,travel} from '../game'
import {type Ctx,viewport,white,mint,gold,rect,drawCast,line,star,halo,label} from './pixel'
import {cast} from './puppets'
import {City} from './city'
import {sparks} from './effects'
import {lit,pool,shade} from './lighting'

const red='#ff4265'
function attack(c:Ctx,x:number,y:number,kind:Attack,t:number,v:number,below=false,scout?:Hazard['scout']){
  const [low,high,half]=hit[kind],r=half*v
  const a=y-high,b=y-low,m=(a+b)/2,h=(b-a)/2
  halo(c,x,m,h+13,'#ff42657e')
  obstacle(c,x,a,r,b-a,kind,t,below,scout)
}
export function express(c:Ctx,city:City,s:Run,f:number){
  const {width:w,height:h}=viewport(c)
  const x0=w*.18,x1=w*.82,span=x1-x0,t=s.elapsed
  const x=(p:number)=>x0+span*p
  const y=f-s.y,bossY=f-32
  const color=s.pilot.color
  c.save()
  const shakeX=s.shake?Math.round(Math.sin(t*120)*2):0,shakeY=s.shake?Math.round(Math.sin(t*70)*2):0
  if(s.shake){
    rect(c,0,0,w,h,'#0e1c40')
    c.translate(shakeX,shakeY)
  }
  const reflection=city.draw(c,t,s.distance,false)
  rect(c,0,0,w,f,s.elite?'#4e134564':'#14174445')
  rect(reflection,0,0,w,f,s.elite?'#4e134564':'#14174445')
  if(s.elite&&city.atmosphere.particles){
    for(let i=0;i<36;i++){
      const u=w-(s.distance*.69+i*71)%w,v=f-(t*(13+i%7)+i*33)%(f*.71)
      c.globalAlpha=.45+.4*Math.sin(i+t*4)
      rect(c,u,v,1+i%3,1,i%2?'#ff5b8d':gold)
    }
    c.globalAlpha=1
  }
  const runner=(below=false)=>cast(s.hero,false,s.y>0?.85:.62,
    s.y>1?Math.max(0,Math.min(3,1.5-s.vy/150)):t*14%8,s.y>1?'vault':'run',below)
  const player=runner()
  shade(c,player,x0,f,34,11+s.y*.12,4)
  for(const h of s.hazards){
    const a=hit[h.kind],high=a[0]>25
    const pos=x(h.left/h.duration)
    if(h.left>0){
      const ready=h.left<.52
      if(!high)rect(c,x0,f-3,Math.max(0,pos-x0),2,ready?red:gold)
    }
    pool(c,pos,f,21,7,'#ff244790')
    attack(c,pos,f,h.kind,t,span/h.duration,false,h.scout)
    attack(reflection,pos,f,h.kind,t,span/h.duration,true,h.scout)
  }
  for(const ticket of s.loot){
    const u=x(ticket.left/travel),v=f-ticket.height
    token(c,u,v,t+ticket.height*.1)
    token(reflection,u,v,t+ticket.height*.1,true)
  }
  if(s.bossHP>0){
    const k=1+s.bossFlash*.43
    if(s.elite){
      pool(c,x1,bossY,60,49,'#ff255755')
      for(const dir of [-1,1])for(let j=0;j<3;j++){
        const a=24+j*4,u=x1+dir*a,v=bossY-6+Math.cos(t*4+j*.55)*3
        line(c,u,v+11,u+dir*4,v-12,red,2)
        line(c,u,v+6,u+dir*4,v-12,'#ffdfad')
      }
    }
    const throwAge=s.hazards.reduce((a,h)=>Math.min(a,h.duration-h.left),1)
    const enemy=(below=false)=>cast(s.enemy,true,-.55+Math.sin(t*3)*.32,
      throwAge<.36?throwAge*8.33:t*12%8,throwAge<.36?'swing':'walk',below)
    const boss=enemy()
    shade(c,boss,x1,f,63,-20,6)
    pool(c,x1,f,38,10,s.info.color+'7a')
    halo(c,x1,bossY,49,s.info.color+'88')
    drawCast(c,lit(boss,.5,true),x1,f-2*k,k)
    drawCast(reflection,lit(enemy(true),.5,true),x1,f-2*k,k)
    if(s.speed===0)for(let i=0;i<3;i++)star(c,x1+21*Math.cos(t*7+i*2),bossY-28+i*2,gold,3)
  }
  for(const a of s.shots){
    const u=x(a.p),v=f-a.y+(bossY-f+a.y)*a.p
    pool(c,u,v,21,11,color+'85')
    line(c,u-12,v,u,v,color,3);star(c,u,v,white,3)
    line(reflection,u-12,v,u,v,color,3);star(reflection,u,v,white,3)
  }
  if(s.invincible>0||s.power>0){
    halo(c,x0,y-17,36,color+'c5')
    for(let i=0;i<6;i++)star(c,x0+23*Math.sin(t*7+i),y-18+21*Math.cos(t*7+i),color)
  }
  if(city.atmosphere.particles&&(s.power>0||s.vy>25)){
    c.save();c.globalCompositeOperation='lighter'
    for(let j=1;j<=3;j++){
      c.globalAlpha=(4-j)*.07
      drawCast(c,player,x0-5*j,y+s.vy*.014*j,.78)
    }
    c.restore()
  }
  const underside=runner(true)
  if(s.hero===5&&s.power>0)for(const i of [-1,1]){
    drawCast(c,player,x0-3+i*23,y-19,.55)
    drawCast(reflection,underside,x0-3+i*23,y-19,.55)
  }
  // Keep the runner visible during hit protection. The existing shield
  // particles and a pulsing pool signal the remaining protection time.
  if(s.invincible>0&&!s.power)halo(c,x0,y-17,29+5*Math.sin(s.invincible*14),'#fff2bca6')
  drawCast(c,lit(player,s.power?.9:.35),x0,y,.78)
  drawCast(reflection,lit(underside,s.power?.9:.35),x0,y,.78)
  if(s.armor){c.beginPath();c.arc(x0,y-17,23,0,Math.PI*2);c.strokeStyle=mint;c.lineWidth=2;c.stroke()}
  city.finish(c,t,s.distance)
  for(const h of s.hazards)if(h.left>0){
    const a=hit[h.kind],warn=h.scout==='clerk'?'踩击':h.scout==='kite'?'贴地':a[0]>25?'贴地':h.kind==='fence'?'连跳':'起跳'
    label(c,Math.max(x0+29,x(h.left/h.duration)),f-a[1]-15,warn,h.left<.52?white:gold)
  }
  for(const e of s.effects){
    const u=x(e.x),v=f-e.y,a=1-e.life/.55
    if(city.atmosphere.particles){
      if(e.y===0){
        for(const dir of [-1,1])for(let i=0;i<4;i++){
          const q=a*(1+i*.32)
          if(q<1)rect(c,u+dir*q*(21-i*2)-18*a,f-2-(22+5*i)*q*(1-q),4-i,1,e.color)
        }
      }else{
        const impact=e.x===1
        const cy=impact?bossY:v
        if(impact&&a<.21){
          pool(c,u,cy,19,15,e.color+'98')
          line(c,u-8,cy+8,u+7,cy-7,white,2)
        }
        sparks(c,u,cy,a*.55,e.color,impact?1.3:.86,t-a*.55)
      }
    }
    if(e.label)label(c,u,Math.max(28,v-24-a*27),e.label,e.color)
  }
  if(s.phase==='break'){
    if(city.atmosphere.particles)for(let i=0;i<21;i++)star(c,x1+Math.sin(i*5+t)*39,bossY+Math.cos(i)*37,i%2?gold:mint,i%4+1)
    label(c,w/2,f-103,'击退 '+s.info.name+' !',gold,18)
  }
  if(s.flash)rect(c,0,0,w,h,'#c7fff426')
  c.restore()
}
