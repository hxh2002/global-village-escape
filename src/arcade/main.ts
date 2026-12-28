import {FrameLoop} from '../engine/runtime'
import {detail,City,prepareStation,express,sx} from './render'
import {Run,runners,bosses,stops,perks,award,canPlay} from './game'
import {Host} from './host'
import {AudioFX} from './audio'
import {Station,neutral} from './station'
import {$,ui,on,btn,small,icon,soundButton,modes,overlay,close,dialog,roster,stopList,runHud,runView,
  text,stationHud,chaseView,instructions,pad,pickPerk,powersText,type Mode} from './interface'

const canvas=$('scene') as HTMLCanvasElement
const ctx=canvas.getContext('2d',{alpha:false})!
const audio=new AudioFX()
let mode:Mode='civilian',pilot=0,guard=0,displayed=0
let stop:number|null=0
let chase:Station|undefined,run:Run|undefined
let city:City|undefined,top=0,floor=0,time=0
const frames=new FrameLoop(loop)
let hudTime=0
const preload=prepareStation()
let warm=false
let screen:'home'|'play'|'paused'|'choice'|'result'='home'
let dashPointer:number|undefined
let stick:number|undefined,originX=0,originY=0,mx=0,mz=0
const keys=new Set<string>()
const sprintHeld=()=>dashPointer!==undefined||keys.has('ShiftLeft')||keys.has('ShiftRight')
let input=neutral()
const host=new Host(()=>{
  if(screen==='home'&&displayed!==host.cleared){
    if($('stop0'))levels()
    else if($('portrait'))chooseRole()
    else if(overlay.hidden){home();return}
  }
  resize();record()
})
function record(){
  text('best',pad(host.best,6))
  text('status',host.status)
  text('progress',host.progress)
  text('saved',host.status+'  '+pad(host.best,6))
}
function resize(){
  const box=ui.getBoundingClientRect()
  if(!box.width||!box.height||!innerHeight||!innerWidth)return
  const k=chase?Math.min(box.width/263,box.height/280):run?Math.min(box.width/262,box.height/308):Math.min(box.width/240,box.height/306)
  const scale=Math.max(.75,k,innerHeight/840,innerWidth/1080)
  const w=Math.round(innerWidth/scale)*detail,h=Math.round(innerHeight/scale)*detail
  // Leave a strip of open water above the menu on tall phones.
  const waterSpace=Math.min(.116,Math.max(0,(box.height/box.width-1.36)*.16))
  const track=Math.floor((box.top+box.height*(run ? .77 : .67-waterSpace))/scale)
  ui.classList.toggle('short',box.height<600)
  ui.classList.toggle('low',box.height<276&&box.width>=460)
  top=Math.round((box.top+Math.max(44+box.height*.046,box.height*.12))/scale)
  if(canvas.width!==w||canvas.height!==h||floor!==track||!city||!chase&&!city.fits(w/detail,h/detail,track)){
    if(canvas.width!==w)canvas.width=w
    if(canvas.height!==h)canvas.height=h
    ctx.setTransform(detail,0,0,detail,0,0)
    ctx.imageSmoothingEnabled=false
    floor=track
    if(!chase)city=new City(w/detail,h/detail,floor)
  }
  draw()
}
function draw(dt=0){
  if(!city)return
  if(!chase)city.atmosphere.sample(dt)
  if(chase)chase.draw(ctx,dt)
  else if(run)express(ctx,city,run,floor)
  else{
    const end=city.lobby(ctx,time,pilot,guard,top,mode==='custodian')
    const tag=$('tag')
    if(tag)tag.style.top=Math.round(end*innerHeight-ui.getBoundingClientRect().top+3)+'px'
  }
}
function reset(){
  stick=dashPointer=undefined;mx=mz=0;keys.clear();input=neutral()
  $('sprint')?.setAttribute('aria-pressed','false')
  chase?.release()
  if($('knob'))$('knob').style.transform=''
  frames.clock.reset();hudTime=0
}
function sound(){
  on('sound',()=>{
    audio.muted=!audio.muted
    audio.unlock();audio.play('click')
    $('sound').innerHTML=icon(audio.muted?'mute':'audio')
    $('sound').setAttribute('aria-label',audio.muted?'开启音效':'关闭音效')
  })
}
function levels(){
  stopList(host.powers,pilot,host.progress,i=>{mode=i===null?'express':'challenge';stop=i;start()})
}
function chooseRole(){
  roster(mode,pilot,guard,host.cleared,(p,b,side)=>{pilot=p;guard=b;mode=side;home()},levels)
}
function home(){
  displayed=host.cleared
  if(mode==='challenge'||mode==='express')mode='civilian'
  const hunter=mode==='custodian',unlocked=canPlay(displayed,0,true)
  const name=hunter?bosses[guard].name:runners[pilot].name
  const alternate=hunter?'civilian':'custodian'
  reset();close();chase=undefined;run=undefined;screen='home'
  ui.innerHTML=`<div class="edge top"></div><div class="edge bottom"></div>
  <div class="head">
    <div class="record">${icon('cup')}<div><span id="status"></span><b id="best"></b></div></div>
    <div class="row">
      ${import.meta.env.MODE==='minitool'?'':'<a class="btn story-link" href="../" aria-label="返回剧情版">剧情版</a>'}
      ${soundButton(audio.muted)}${small('help','玩法说明','help')}
    </div>
  </div>
  <div class="tag" id="tag"><i></i>${hunter?'1V4 夜班车封锁':'4V1 夜班车大逃亡'}<i></i></div>
  <div class="actions"><div class="controls">
    <div class="launch">
      ${btn('start',modes[mode],'primary','play')}
      ${btn('crew',name,'side','crew')}
    </div>
    <div class="departures ${unlocked?'complete':''}">
      <button id="challenge" class="btn quest">${icon('ticket')}<span>追击模式<small>${unlocked?'无尽模式已开放':'可解锁 '+stops[displayed].reward}</small></span></button>
      ${unlocked?btn(alternate,modes[alternate],'','shield'):''}
    </div>
    <div class="info"><strong>${name}出战</strong> · 追击进度 ${displayed} / ${stops.length}</div>
  </div></div>`
  record();sound()
  $('crew').setAttribute('aria-label','选角色，当前'+name)
  on('crew',chooseRole)
  on('help',()=>{
    dialog('玩法说明',instructions(mode)+btn('go','开始游戏','primary wide'),close);on('go',start)
  })
  on('challenge',levels)
  if(unlocked)on(alternate,()=>{mode=alternate;start()})
  on('start',start)
  resize();wake()
}
function act(){
  if(chase?.gone)input.skip=true
  else if(chase?.state.canVault&&!chase.state.prompt)input.vault=true
  else input.interact=true
}
function start(){
  if(!canPlay(host.cleared,pilot,mode==='custodian'||mode==='express')||
    mode==='challenge'&&(stop===null||stop>host.cleared||stop>=stops.length)){levels();return}
  audio.stop();close();reset()
  chase=undefined;run=undefined;screen='play'
  if(mode==='express'||mode==='challenge'){
    run=new Run(pilot,stop,audio.runEvent,Math.random,host.powers)
    runView();runHud(run)
    on('power',()=>run?.special());on('jump',()=>run?.jump())
  }else{
    chase=new Station(mode,pilot,guard,audio.play)
    chaseView(chase);stationHud(chase)
    on('turnLeft',()=>chase?.turn(-1))
    on('turnRight',()=>chase?.turn(1))
    on('one',()=>input.skill1=true)
    on('two',()=>input.skill2=true)
    on('act',act)
    on('route',()=>input.follow=true)
    if(!chase.guard){
      on('talent',()=>input.ability=true)
    }
  }
  on('pause',pause)
  resize();wake()
}
function resume(){
  close();reset();screen='play';wake()
}
function pause(){
  if(screen!=='play')return
  audio.stop()
  reset();screen='paused';sleep()
  dialog('已暂停',instructions(mode)+(run?powersText(run.items):'')+`<div class="center">${btn('exit','回首页')}${soundButton(audio.muted)}${btn('resume','继续','primary')}</div>`,resume)
  on('exit',home);on('resume',resume);sound()
}
function result(){
  if(chase)audio.stop()
  else audio.output?.stopBeds()
  screen='result';reset()
  let title='',score=0,summary='',won=false
  if(chase){
    const s=chase.state
    won=s.outcome===mode+'_win'
    title=s.outcome==='draw'?'势均力敌':won?chase.guard?'封站成功':'逃离成功':chase.guard?'防线失守':'错过末班车'
    summary=`逃出 ${s.stats.escaped} 人 · 出局 ${s.stats.removed} 人<br>维修 ${s.tasksDone} 处 · 救援 ${s.stats.rescues} 次 · 击中 ${s.stats.hits} 次`
    score=chase.points
    audio.play(won?'clear':'over')
  }else if(run){
    won=run.phase==='won'
    title=won?'顺利到站':'末班车开走了'
    score=run.score
    if(run.stop!==null){
      const gained=award(host.powers,run)
      const first=gained.length>host.cleared
      if(won)host.unlock(gained)
      const stage=stops[run.stop]
      title=won?first?'解锁成功':'追击成功':'追击失败'
      summary=`${stage.lap} · 第 ${stage.number} 关 · 击退 ${run.cleared}/2<br>${won?(first?'新解锁 ':'已解锁 ')+stage.reward:run.info.tip}
        ${won&&run.stop===stops.length-1?'<br>无尽模式已开放':''}
        ${first?'<small>能力保留 · '+perks[gained[gained.length-1]].name+'</small>':''}
        <small id="progress">${host.progress}</small>`
    }else summary=`无尽模式 · 击退 ${run.cleared} 位首领 · ${run.tickets} 张车票<br>${run.info.name} · ${run.info.tip}`
  }
  const next=stop===stops.length-1?'进入 1V4':stop===2?'进入二周目':'挑战下一关'
  host.record(score)
  dialog(title,`<div class="score">${pad(score,6)}</div><p id="saved"></p><div class="summary">${summary}</div>
    <div class="center">${btn('exit','回首页')}${btn('retry','再来一局','primary')}</div>${run&&won?btn('next',next,'wide'):''}`)
  on('exit',home);on('retry',start);record()
  if(run&&won)on('next',()=>{
    if(stop===null)return
    if(stop===stops.length-1)mode='custodian'
    else stop++
    start()
  })
}
function tick(dt:number){
  if(run){
    audio.express()
    run.step(dt)
    if(run.phase==='pick'){
      audio.stop();screen='choice'
      reset()
      pickPerk(run,i=>{run?.choose(i);resume()})
    }else if(run.phase==='lost'||run.phase==='won')result()
  }else if(chase){
    input.mx=mx+Number(keys.has('KeyD')||keys.has('ArrowRight'))-Number(keys.has('KeyA')||keys.has('ArrowLeft'))
    input.mz=mz+Number(keys.has('KeyS')||keys.has('ArrowDown'))-Number(keys.has('KeyW')||keys.has('ArrowUp'))
    input.sprint=sprintHeld()
    chase.step(dt,input)
    audio.station(chase.listener,chase.guard||chase.gone?0:chase.state.threat,sx)
    input=neutral()
    if(chase.state.phase==='ended')result()
  }
}
function sleep(){frames.stop()}
function wake(){
  if(!document.hidden&&(screen==='play'||screen==='home'&&overlay.hidden))frames.request()
}
function simulate(dt:number){tick(dt);return screen==='play'}
function loop(now:number){
  if(document.hidden)return
  const dt=frames.clock.advance(now,screen==='play'?simulate:undefined)
  time+=dt
  if(screen==='play'){
    hudTime-=dt
    if(hudTime<=0){
      hudTime=.05
      if(chase){
        stationHud(chase,sprintHeld())
        if($('sprint')?.hidden)dashPointer=undefined
      }
      if(run)runHud(run)
    }
  }
  draw(dt)
  if(!warm&&screen==='home'&&time>.12&&performance.now()-now<10){
    warm=!!preload.next().done
  }
  wake()
}
function keyDown(e:KeyboardEvent){
  if(e.repeat)return
  audio.unlock()
  if(!overlay.hidden){
    if(e.key==='Escape')$('close')?.click()
    if(e.key==='Tab'){
      const buttons=overlay.querySelectorAll('button')
      const first=buttons[0],last=buttons[buttons.length-1]
      if(e.shiftKey&&document.activeElement===first){e.preventDefault();last.focus()}
      if(!e.shiftKey&&document.activeElement===last){e.preventDefault();first.focus()}
    }
    return
  }
  if(e.key==='Enter'&&screen==='home'&&!document.activeElement?.matches('button,a')){start();return}
  if(screen!=='play')return
  if(e.key==='Escape'||e.code==='KeyP'){pause();return}
  keys.add(e.code)
  if(e.code==='BracketLeft')chase?.turn(-1)
  if(e.code==='BracketRight')chase?.turn(1)
  if(e.code==='Space'||e.code==='KeyE'){
    e.preventDefault()
    if(run)run.jump();else act()
  }
  if(e.code==='KeyC')input.follow=true
  if(e.code==='KeyV')input.vault=true
  if(e.code==='KeyX'){input.ability=true;run?.special()}
  if(e.code==='KeyQ')input.skill1=true
  if(e.code==='KeyR')input.skill2=true
}
function steer(id:number,x:number,y:number){
  if(stick!==id||!chase)return
  const dx=x-originX,dy=y-originY
  const r=$('joystick').offsetWidth*.34
  const d=Math.max(r,Math.hypot(dx,dy))
  mx=dx/d;mz=dy/d
  $('knob').style.transform='translate('+mx*r+'px,'+mz*r+'px)'
}
function press(id:number,x:number,y:number,target:EventTarget|null){
  if(screen!=='play')return
  const button=(target as Element).closest('button')
  if(button){
    if(button.id==='sprint'&&!button.disabled&&dashPointer===undefined)dashPointer=id
    return
  }
  if(run){run.jump();return}
  if(!chase||stick!==undefined)return
  const box=$('joystick').getBoundingClientRect()
  const cx=box.left+box.width/2,cy=box.top+box.width/2
  const near=Math.hypot(cx-x,cy-y)<box.width*.7
  originX=near?cx:x;originY=near?cy:y
  stick=id;steer(id,x,y)
}
function release(id:number){
  if(dashPointer===id)dashPointer=undefined
  if(stick===id){
    mx=mz=0;stick=undefined
    if($('knob'))$('knob').style.transform=''
  }
}
function init(){
  if(!ctx)throw Error('Canvas unavailable')
  document.addEventListener('keydown',keyDown)
  document.addEventListener('keyup',e=>keys.delete(e.code))
  document.addEventListener('click',e=>{
    if((e.target as Element).closest('button')){
      audio.unlock()
      if(screen!=='play')audio.play('click')
    }
    if(screen==='home'&&overlay.hidden&&displayed!==host.cleared)home()
    wake()
  })
  if(window.PointerEvent){
    ui.addEventListener('pointerdown',e=>{
      audio.unlock();press(e.pointerId,e.clientX,e.clientY,e.target)
      if(dashPointer===e.pointerId&&e.isTrusted&&typeof ui.setPointerCapture==='function')
        ui.setPointerCapture(e.pointerId)
    })
    ui.addEventListener('lostpointercapture',e=>{if(e.target===ui)release(e.pointerId)})
    window.addEventListener('pointermove',e=>steer(e.pointerId,e.clientX,e.clientY))
    window.addEventListener('pointerup',e=>release(e.pointerId))
    window.addEventListener('pointercancel',e=>release(e.pointerId))
  }else{
    const changes=(e:TouchEvent,op:(id:number,x:number,y:number,t:EventTarget)=>void)=>{
      for(let i=0;i<e.changedTouches.length;i++){
        const t=e.changedTouches[i];op(t.identifier,t.clientX,t.clientY,t.target)
      }
    }
    ui.addEventListener('touchstart',e=>{audio.unlock();changes(e,press)})
    ui.addEventListener('touchmove',e=>changes(e,steer))
    ui.addEventListener('touchend',e=>changes(e,release))
    ui.addEventListener('touchcancel',e=>changes(e,release))
  }
  window.addEventListener('resize',()=>{if(stick!==undefined)release(stick);dashPointer=undefined;resize();void host.measure()})
  window.addEventListener('blur',()=>{reset();pause()})
  window.addEventListener('pagehide',()=>{pause();audio.stop();sleep()})
  window.addEventListener('pageshow',wake)
  document.addEventListener('visibilitychange',()=>{
    if(document.hidden){pause();audio.stop();sleep()}else{frames.clock.reset();wake();void host.measure()}
  })
  home();void host.connect()
}
try{init()}catch{
  ui.innerHTML='<div class="boot">车站加载失败，请重试<br><a href="./index.html">重新载入</a></div>'
}
