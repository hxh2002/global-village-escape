// Standalone inspection of the actual renderer. Only the camera path
// and the single actor's locomotion are scripted. No SDK, AI or save data.
import {Station} from '../src/arcade/station'
import {materialAt} from '../src/arcade/surface'
import {AudioFX,stationEvent} from '../src/arcade/audio'
import {sx} from '../src/arcade/render'
import {FrameLoop} from '../src/engine'
import type {GameEvent} from '../src/core/GameLogic'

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
let stride=0,turning=0
function pose(dt:number){s.engine.inDistrict(()=>advance(dt))}
function advance(dt:number){
  const [x,z,u,v]=routes[route],len=Math.hypot(u-x,v-z)
  const m=s.me
  m.x=x+(u-x)*q;m.z=z+(v-z)*q
  m.rot=Math.atan2(dir*(u-x),dir*(v-z))
  m.speedNow=2.4;m.action='walk'
  s.state.time+=dt
  s.view.update(0)
  if((stride+=dt*m.speedNow)>.7){
    const mat=materialAt(m.x,m.z)
    const step:GameEvent={type:'step',id:m.id,x:m.x,z:m.z,surface:mat==='metal'||mat==='wood'?mat:'gravel',heavy:false}
    s.view.event(step)
    stationEvent(s.state,step,audio.play,sx)
    stride=0
  }
  if(dt>0){
    q+=dt*m.speedNow*dir/len
    if(q>=1||q<=0){dir*=-1;q=Math.max(0,Math.min(1,q))}
    bar.value=String(Math.round(q*1000))
  }
}
function redraw(){
  c.imageSmoothingEnabled=false
  s.draw(c,0)
}
function select(index:number){
  audio.stop();route=index;q=index===6?.46:index===7?.56:0;stride=0;dir=1;turning=0
  bar.value=String(q*1000)
  buttons.forEach((b,i)=>b.setAttribute('aria-pressed',String(i===index)))
  document.querySelector('p')!.textContent=routes[index][4]
  s=new Station('civilian',0,0,()=>{},routes[route][5])
  s.state.units.forEach(u=>{if(!u.isLocal)u.visible=false})
  s.state.trail=undefined
  pose(0);s.view.camera.update(s.state,2)
  resize()
}
function resize(){
  const scale=Math.min(canvas.clientWidth/320,canvas.clientHeight/(routes[route][5]?552:254))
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
  pose(0);s.view.camera.update(s.state,2);redraw()
}
pause.addEventListener('click',()=>stop(!paused))
for(const k of [-1,1])document.querySelector(k<0?'#left':'#right')!.addEventListener('click',()=>{
  s.turn(k);turning=.62;wake()
})
buttons.forEach((b,i)=>b.onclick=()=>select(i))
function frame(t:number){
  const dt=frames.clock.advance(t)
  if(!paused||turning>0){
    if(!paused){pose(dt);audio.station(s.me,0,sx)}
    s.view.camera.update(s.state,dt)
    s.draw(c,paused?0:dt)
    turning-=dt
  }
  wake()
}
window.addEventListener('resize',resize)
stop(paused);select(location.hash==='#market'||location.pathname.endsWith('/east-tower.html')?6:0);wake()
