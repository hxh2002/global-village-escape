import {advanceGait} from '../src/core/Gait'
// Standalone inspection of the actual renderer. Only the camera path
// and the single actor's locomotion are scripted. No SDK, AI or save data.
import {Station} from '../src/arcade/station'
import {materialAt} from '../src/arcade/surface'
import {AudioFX,stationEvent} from '../src/arcade/audio'
import {sx} from '../src/arcade/render'
import {FrameLoop} from '../src/engine'
import {CIV_SPEED,CIV_SPRINT,CUST_SPEED,type GameEvent} from '../src/core/GameLogic'
import {quickPace} from '../src/core/Quick'

const audio=new AudioFX()
const frames=new FrameLoop(frame)
const sound=document.querySelector<HTMLButtonElement>('#sound')!
audio.muted=true
function wake(){if(!document.hidden&&(!paused||turning>0))frames.request()}
sound.onclick=()=>{
  audio.muted=!audio.muted
  audio.unlock()
  sound.textContent=audio.muted?'开启声音':'关闭声音'
  sound.setAttribute('aria-pressed',String(!audio.muted))
  if(!audio.muted){audio.play('click');stop(false)}
}
document.addEventListener('visibilitychange',()=>{
  if(document.hidden){audio.stop();frames.stop()}else wake()
})

const routes:[number,number,number,number,string,number?][]=[
  [-5.6,28.42,6.6,28.42,'沿堤行走，观察栏杆下的人影、垂柳、船灯与浮标。暂停后也能转动视角。'],
  [-4,26,5,26,'在离岸稍远处观察船灯和水纹。岸墙会遮住低处的倒影。'],
  [-6,0,6,0,'穿过灯下，留意灯罩、屋顶和墙面的边界。转过街角后，走过的路会留在记忆里。'],
  [-4.5,-3,-4.5,-11.6,'进入乙仓，屋顶和外墙会一起变成网点。实心点挡住衣服，亮边标出被遮挡的轮廓。'],
  [-30,1,-30,15.7,'沿北井口下楼。拖动进度条并转镜，检查街面、踏步与地下管线的遮挡。'],
  [-10,-6.2,-10,-15.5,'装卸巷的碎石使用短笔触，跨过碎石时只扬起几粒砂砾。'],
  [9,0,30,0,'沿灯市主街穿过东塔和茶楼。拖动滑杆选位置，暂停后可转镜查看檐角、灯笼与砖面倒影。',1],
  [-5,27.7,30,27.7,'沿夜市河埠穿过柳树与坊屋。转向南岸，观察塔楼、船灯与月影。',1],
]
const canvas=document.querySelector('canvas')!,c=canvas.getContext('2d',{alpha:false})!
const bar=document.querySelector('input')!,pause=document.querySelector('#pause')!
const buttons=Array.from(document.querySelectorAll<HTMLButtonElement>('nav button'))
let s:Station,route=0,q=0,dir=1,paused=matchMedia('(prefers-reduced-motion: reduce)').matches
const choices=Array.from(document.querySelectorAll<HTMLButtonElement>('section button'))
let turning=0,mode=0,slow=false
const speeds=[CIV_SPEED*quickPace.civilian,CIV_SPRINT*quickPace.civilian,CUST_SPEED*quickPace.custodian]
function pose(dt:number){s.engine.inDistrict(()=>advance(dt))}
function advance(dt:number){
  const [x,z,u,v]=routes[route],len=Math.hypot(u-x,v-z)
  const m=s.me
  m.speedNow=speeds[mode];m.action=mode===1?'run':'walk'
  if(dt>0){
    q=Math.max(0,Math.min(1,q+dt*m.speedNow*dir/len))
    bar.value=String(Math.round(q*1000))
  }
  const from={x:m.x,z:m.z},last=m.gait
  m.x=x+(u-x)*q;m.z=z+(v-z)*q
  m.rot=Math.atan2(dir*(u-x),dir*(v-z))
  if(dt>0&&(q===1||q===0))dir*=-1
  s.state.time+=dt
  s.view.update(0)
  if(m.x!==from.x||m.z!==from.z)m.gait=dt?advanceGait(last,from,m,s.guard,mode===1,false,false):undefined
  if(m.gait&&Math.floor(m.gait.beat)>Math.floor(last?.beat??0)){
    const foot=m.gait.plant,mat=materialAt(foot.x,foot.z)
    const step:GameEvent={type:'step',id:m.id,x:foot.x,z:foot.z,surface:mat==='metal'||mat==='wood'?mat:'gravel',heavy:s.guard}
    s.view.event(step)
    stationEvent(s.state,step,audio.play,sx)
  }
}
function redraw(){
  c.imageSmoothingEnabled=false
  s.draw(c,0)
}
function paceLabel(){
  choices.forEach((b,i)=>b.setAttribute('aria-pressed',String(i===mode)))
  document.querySelector('#pace')!.textContent=speeds[mode].toFixed(2)+' 米/秒 · '+(slow?'慢放 0.3×':'原速 1×')
}
function select(index:number,keepPosition=false){
  audio.stop();route=index;turning=0
  if(!keepPosition){q=index===6?.46:index===7?.56:0;dir=1}
  paceLabel()
  bar.value=String(q*1000)
  buttons.forEach((b,i)=>b.setAttribute('aria-pressed',String(i===index)))
  document.querySelector('p')!.textContent=routes[index][4]
  s=new Station(mode===2?'custodian':'civilian',0,0,()=>{},routes[route][5])
  s.state.units.forEach(u=>{if(!u.isLocal)u.visible=false})
  s.state.trail=undefined
  pose(0);s.view.camera.update(s.state,2)
  resize()
}
function resize(){
  const scale=slow?Math.min(canvas.clientWidth/123,canvas.clientHeight/145):
    Math.min(canvas.clientWidth/320,canvas.clientHeight/(routes[route][5]?552:254))
  canvas.width=2*Math.round(canvas.clientWidth/scale)
  canvas.height=2*Math.round(canvas.clientHeight/scale)
  c.scale(2,2)
  if(s)redraw()
}
function stop(value:boolean){
  if(value){audio.stop();frames.stop()}
  paused=value;pause.textContent=paused?'播放':'暂停';wake()
}
bar.oninput=()=>{
  stop(true);q=Number(bar.value)/1000
  if(q===0||q===1)dir=q?-1:1
  pose(0);s.view.camera.update(s.state,2);redraw()
}
pause.addEventListener('click',()=>stop(!paused))
for(const k of [-1,1])document.querySelector(k<0?'#left':'#right')!.addEventListener('click',()=>{
  s.turn(k);turning=.62;wake()
})
buttons.forEach((b,i)=>b.onclick=()=>select(i))
choices.forEach((b,i)=>b.onclick=()=>{
  if(i===mode)return
  mode=i
  if(s.guard!==(mode===2))select(route,true)
  else paceLabel()
  stop(false)
})
const closeup=document.querySelector<HTMLButtonElement>('#slow')!
closeup.onclick=()=>{
  slow=!slow
  closeup.setAttribute('aria-pressed',String(slow))
  closeup.textContent=slow?'恢复原速':'慢镜近看'
  paceLabel();resize()
  if(slow)stop(false)
}
function frame(t:number){
  const dt=frames.clock.advance(t)
  if(!paused||turning>0){
    const elapsed=paused?0:dt*(slow?.3:1)
    if(!paused){pose(elapsed);audio.station(s.me,0,sx)}
    s.view.camera.update(s.state,dt)
    s.draw(c,elapsed)
    turning-=dt
  }
  wake()
}
window.addEventListener('resize',resize)
stop(paused);select(location.hash==='#market'||location.pathname.endsWith('/east-tower.html')?6:0);wake()
