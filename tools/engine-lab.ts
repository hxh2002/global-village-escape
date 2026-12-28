// This scene imports only the public engine. No game level, avatar or sound bank.
import {Stack,ModelLibrary,Projection,Stage,FrameLoop,AudioDevice,SurfaceMap,clipReceiver,
  axesFor,project,glow,rect,oval,dice,tone,noise,detail,type Patch,type Picture} from '../src/engine'

const canvas=document.querySelector('canvas')!,c=canvas.getContext('2d')!
c.scale(detail,detail);c.imageSmoothingEnabled=false
const view=new Projection(),stage=new Stage(view),audio=new AudioDevice()
const navy=0x14213c,iron=0x324164,stone=0x6485a5,brass=0xb86346,trim=0xffbb6e
type Model='station'|'aerial'|'pier'|'float'
const library=new ModelLibrary((kind:Model,cool:number)=>{
  const s=new Stack(),lamp=glow|(cool?0x71ffe2:0xffc160)
  if(kind==='station'){
    for(let j=0;j<5;j++){
      const r=18-j
      s.box(-r,j*2,-r,2*r,2,2*r,j%2?iron:stone)
    }
    for(let y=10;y<43;y++){
      const r=13-Math.floor((y-10)/9)
      const col=y%9===0?iron:y>19&&y<26?brass:y%3===0?0xbcc3c5:0x94a7bd
      for(let x=-r;x<r;x++)for(let z=-r;z<r;z++)
        if(Math.abs(x+.5)+Math.abs(z+.5)<r*1.58)s.put(x,y,z,col)
    }
    for(const side of [-1,1]){
      const z=side>0?12:-14
      s.box(-4,10,z,8,13,2,navy).box(-2,12,z+side,4,9,2,brass)
      s.box(-3,18,z+side*2,6,2,2,lamp)
      s.box(-3,31,side*11,6,7,1,navy).box(-2,32,side*12,4,5,1,lamp)
      s.box(side*11,31,-3,1,7,6,navy).box(side*12,32,-2,1,5,4,lamp)
    }
    s.box(-14,42,-14,28,2,28,navy).box(-13,44,-13,26,1,26,trim)
    for(const x of [-12,12])for(const z of [-12,12])s.box(x,45,z,1,5,1,brass)
    s.box(-8,45,-8,16,2,16,iron).box(-7,47,-7,14,10,14,lamp)
    for(const x of [-8,0,7])for(const z of [-8,0,7])s.box(x,46,z,1,12,1,navy)
    s.box(-11,57,-11,22,2,22,brass)
    for(let j=0;j<5;j++)s.box(-10+j,59+j,-10+j,20-2*j,1,20-2*j,j%2?0x97495a:0xb2514a)
    s.box(-2,64,-2,4,6,4,navy)
  }else if(kind==='aerial'){
    s.box(-14,0,-1,28,2,2,brass).box(-1,-2,-1,2,8,2,stone)
    for(const x of [-14,13])s.box(x,-2,-2,2,6,4,navy).put(x,4,0,lamp)
    for(let i=-4;i<=4;i++)s.box(i*3,1,0,1,4,1,trim)
  }else if(kind==='pier'){
    for(let i=-4;i<=4;i++)s.box(i*4,1,-6,3,2,12,i%2?0x934e46:0xb17659)
    for(const x of [-16,16])for(const z of [-6,5])s.box(x,0,z,2,7,2,iron).box(x,7,z,2,1,2,trim)
  }else{
    s.box(-3,0,-3,6,3,6,iron).box(-2,3,-2,4,7,4,brass)
    s.box(-3,10,-3,6,1,6,navy).box(-2,11,-2,4,3,4,lamp).box(-3,14,-3,6,1,6,iron)
  }
  return s.finish()
})

const materials={
  water:{name:'海浪',color:'#123056',sound:[noise(450,.86,.29,.62,0,2100,.13),noise(2400,.45,.125,1,.17),tone(252,610,.19,.056,.15)]},
  wood:{name:'木板',color:'#48384c',sound:[tone(159,88,.23,.22),noise(640,.17,.18),tone(346,301,.17,.061,.034)]},
  stone:{name:'石板',color:'#293653',sound:[noise(1720,.13,.22),tone(236,86,.16,.18),noise(2740,.11,.1,1,.045)]}
} satisfies Record<string,{name:string;color:string;sound:Patch}>
type Material=keyof typeof materials
const regions=new SurfaceMap({x0:-30,x1:30,z0:-30,z1:30},'outer')
  .paint({x0:-3.5,x1:3.5,z0:-3.5,z1:3.5},'foundation')
const outside=regions.regions('outer')
const stamps=new Map<Model,Picture>()
let material:Material='water',cool=0,time=0,paused=matchMedia('(prefers-reduced-motion: reduce)').matches
function ground(){
  c.save();view.plane(c)
  rect(c,-480,-480,960,960,materials[material].color)
  const rand=dice(71)
  if(clipReceiver(c,outside,0,0,30)){
    if(material==='water'){
      for(let i=0;i<1510;i++){
        const x=rand(542)-271,z=rand(546)-273
        const wave=Math.sin(i+time*1.75)
        rect(c,x+wave*3,z,5+rand(26),1+rand(3),i%3?'#173962':'#10294b')
        if(wave>.12)rect(c,x,z,4+rand(13),1,wave>.92?'#50b6c4':'#246587')
      }
      for(let j=0;j<36;j++)rect(c,Math.sin(time*2.4+7*j)*12-10,56+j*3,5+rand(21),1,cool?'#65ffda':'#ef985c')
    }else{
      const wood=material==='wood',h=wood?8:19
      for(let i=-16;i<=16;i++)for(let j=-35;j<35;j++){
        const x=i*31+(j%2)*15,z=j*h
        rect(c,x,z,30,h-1,wood?(rand(2)?'#815360':'#89565f'):(rand(2)?'#425378':'#475b7c'))
        rect(c,x,z,29,1,wood?'#be8070':'#758a9e')
        rect(c,x+2,z+3,wood?18+rand(8):rand(6)+2,1,wood?'#57374d':'#536d92')
      }
    }
  }
  c.restore()
}
function draw(){
  const light=cool?0x51ffe3:0xff9a40
  c.save();c.translate(200,164);ground()
  c.save();view.plane(c)
  rect(c,-56,-56,112,112,'#111e37')
  for(let x=-54;x<54;x+=12)for(let z=-54;z<54;z+=12)
    rect(c,x,z,11,11,(x+z)%24?'#445779':'#516984')
  oval(c,5,5,49,42,'#172043ab')
  for(const side of [-1,1]){
    oval(c,side*96,3,44,17,'#090f2d8a')
    for(const z of [-48,48]){
      const x=side*78
      oval(c,x+3,z+3,13,8,'#071827ab')
      if(material==='water'){
        for(let i=0;i<5;i++){
          rect(c,x-10+Math.sin(i+time*3)*6,z+9+i*3,11+i,1,i%2?'#3286a3':cool?'#70e1cd':'#fc9957')
        }
      }
    }
  }
  c.restore()
  stage.begin(c,200,164)
  function place(kind:Model,x:number,z:number,h=0){
    let p=stamps.get(kind)
    if(!p||kind==='aerial'){
      p=project(library.get(kind,cool),axesFor(view,.146,kind==='aerial'?time:0),true)
      p.finish=kind==='pier'?'timber':'metal'
      stamps.set(kind,p)
    }
    stage.put(p,...view.point(x,z,h),view.depth(x,z,h))
  }
  place('station',0,0);place('aerial',0,0,10)
  for(const side of [-1,1]){
    place('pier',side*6,0)
    for(const z of [-3,3]){
      const x=side*4.9
      place('float',x,z)
      stage.glint(...view.point(x,z,1.82),view.depth(x,z,2),14,light)
    }
  }
  stage.glint(0,-90,108,29,light)
  stage.illuminate(0,-96,118,62,cool?0x219d91:0xb45121)
  stage.illuminate(-41,-26,19,93,0x12569c,'sky')
  stage.flush(c);c.restore()
}
const frames=new FrameLoop(now=>{
  time+=frames.clock.advance(now)
  draw()
  if(!paused&&!document.hidden)frames.request()
})
const listen=document.querySelector<HTMLButtonElement>('#listen')!
function sample(){
  audio.unlock()
  const mixer=audio.output
  if(!mixer)return
  mixer.reflections(material==='stone'?.73:.14)
  mixer.play(materials[material].sound,{gain:1.3})
}
listen.onclick=sample
const buttons=Array.from(document.querySelectorAll<HTMLButtonElement>('[data-m]'))
for(const btn of buttons)btn.onclick=()=>{
  material=btn.dataset.m as Material
  listen.textContent='试听'+materials[material].name
  for(const other of buttons)other.setAttribute('aria-pressed',String(other===btn))
  draw();sample()
}
const slider=document.querySelector('input')!
slider.oninput=()=>{
  document.querySelector('output')!.value=slider.value+'°'
  view.orient(Number(slider.value)*Math.PI/180);stamps.clear();draw()
}
document.querySelector<HTMLButtonElement>('#lamp')!.onclick=()=>{cool=1-cool;stamps.clear();draw()}
const pause=document.querySelector<HTMLButtonElement>('#pause')!
function sync(){
  pause.textContent=paused?'播放':'暂停'
  if(paused||document.hidden){frames.stop();audio.stop()}
  else frames.request()
}
pause.onclick=()=>{paused=!paused;sync()}
document.addEventListener('visibilitychange',sync)
draw();sync()
