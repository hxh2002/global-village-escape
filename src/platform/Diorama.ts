import * as T from 'three'
import {box,canvas,cyl,flat,glow,group,hoop,orb,plane,stroke} from '../cinema/Workshop'
const brass=0xb37639,slate=0x142235,scarlet=0xb73620
type Animate=(time:number,level:number,finish:number)=>void
function plate(p:T.Group,x:number,y:number,w:number,h:number){
  const frame=group(p,x,y,.385)
  box(frame,brass,w,h,.135)
  box(frame,slate,w-.064,h-.064,.15)
  for(const s of [-1,1])for(const t of [-1,1]){
    orb(frame,brass,.027,.027,.019,s*(w*.5-.078),t*(h*.5-.078),.084)
  }
  return frame
}
function tank(p:T.Group):Animate{
  const g=plate(p,0,-5/3,4.73,1.27)
  for(let i=0;i<9;i++){
    box(g,0x896249,.34,.115,.093,-.9+i*.32,.48-i*.112,.145)
  }
  const float=group(g)
  box(float,flat(0x6aebe4),3.33,.034,.033,.41,0,.29)
  for(let i=0;i<13;i++){
    box(g,0xcce3c8,i%3?.09:.18,.012,.031,1.94,i*.073-.43,.342)
  }
  box(g,flat(0xf15035),3.35,.026,.028,.41,.311,.325)
  const water=box(g,flat(0x19667a),3.32,1,.061,.41,0,.222)
  const pump=group(g,-1.74,.014,.234)
  hoop(pump,brass,.37,.046,0,0,0)
  for(let j=0;j<4;j++)box(pump,scarlet,.65,.07,.04,0,0,0,0,0,j*Math.PI/4)
  cyl(pump,brass,.118,.083,0,0,0).rotation.x=Math.PI/2
  return (t,l,done)=>{
    const h=.98-l*.24-done*.54+Math.sin(t*3.15)*.014
    water.scale.y=h;water.position.y=-.536+h*.5
    float.position.y=h-.536
    pump.rotation.z=-t*.62
  }
}
function trolley(p:T.Group):Animate{
  const g=plate(p,.625,-1.875,3.57,.97)
  box(g,brass,3.27,.024,.03,0,-.31,.165)
  for(let i=-9;i<=9;i++)box(g,0x8d5035,.106,.037,.052,i*.16,-.338,.164)
  const train=group(g,-1,0,.213)
  box(train,scarlet,1.048,.37,.115,0,.029,0)
  box(train,brass,1.101,.051,.132,0,.233,.008)
  box(train,brass,1.076,.033,.162,0,-.089,.017)
  const lit=flat(0xffe2a0)
  for(let i=-2;i<=2;i++)box(train,lit,.146,.152,.027,i*.19,.077,.079)
  const wheels=[-.331,.331].map(x=>{
    const w=group(train,x,-.184,.059)
    hoop(w,brass,.098,.019,0,0,0)
    for(let j=0;j<3;j++)box(w,0xd6914d,.018,.197,.024,0,0,0,0,0,j*Math.PI/3)
    return w
  })
  const signal=group(g,1.413,.006,.222)
  box(signal,brass,.048,.553,.053,0,-.033,0)
  const bulb=flat(0xe14732)
  orb(signal,bulb,.106,.106,.053,0,.165,.055)
  const halo=glow(signal,0,.16,.09,.55,0xff7448,.67)
  return (t,l,done)=>{
    const x=-1.1+l*.6+done*1.136
    train.position.set(x,.008*Math.cos(t*6),.213)
    for(const wheel of wheels)wheel.rotation.z=-x/.098
    bulb.color.set(done>.1?0x73ffbb:0xe14732);halo.material.color.copy(bulb.color)
  }
}
function ticker(p:T.Group):Animate{
  const g=plate(p,-1.5,1.5,1.77,1.77)
  const roll=group(g)
  const ticket=canvas(376,244,c=>{
    c.fillStyle='#ffebc6';c.fillRect(0,0,376,244)
    c.fillStyle='#8d3221';c.textAlign='center';c.font='bold 85px Georgia';c.fillText('0719',188,101)
    c.fillRect(18,124,340,7)
    c.font='bold 65px serif';c.fillText('刘 建 平',188,209)
  })
  plane(roll,new T.MeshBasicMaterial({map:ticket}),1.045,.688,0,0,.192).rotation.x=0
  box(g,slate,1.27,.623,.047,0,-.442,.221)
  const spindle=cyl(g,brass,.086,1.48,0,-.136,.301)
  spindle.rotation.z=Math.PI*.5
  for(let i=-2;i<=2;i++)box(g,brass,.119,.122,.053,i*.209,-.456,.274)
  stroke(g,brass,.022,[[-.607,-.017,.218],[-.607,.661,.218],[.607,.661,.218],[.607,-.017,.218]])
  return (_,l,done)=>{roll.position.y=-.457+.231*l+done*.479}
}
export function diorama(p:T.Group,step:number){
  const move=[tank,trolley,ticker][step](p)
  let progress=0,finish=0,previous=0
  return (t:number,l:number,on:boolean,reduced:boolean)=>{
    const k=reduced?1:1-Math.exp(-3.65*(t-previous))
    progress+=(l-progress)*k
    finish+=(Number(on)-finish)*k
    previous=t
    // Ease the last portion of water, carriage travel and paper feed.
    move(t,progress,finish)
  }
}
