import {avatar,puppet} from './puppets'
import {texture} from './stack'
import {oval} from './pixel'
import {pool} from './lighting'
import {perks,bosses,runners,Run,stops,canPlay} from './game'
import {talents,traits} from '../core/Quick'
import {type Station} from './station'

export type Mode='civilian'|'custodian'|'express'|'challenge'
export const $=(id:string)=>document.getElementById(id)!
export const ui=$('ui'),overlay=$('overlay')
const symbols:Record<string,string>={
  lock:'M4 6V3H5V1H11V3H12V6H14V15H2V6ZM6 6H10V3H6ZM7 9V12H9V9Z',
  turnLeft:'M1 6L7 1V4H10V6H7V11ZM10 4H13V6H15V12H13V14H6V12H12V10H13V7H12V6H10Z',
  turnRight:'M15 6L9 1V4H6V6H9V11ZM6 4H3V6H1V12H3V14H10V12H4V10H3V7H4V6H6Z',
  cup:'M3 1H13V3H16V8H14V10H11V11H9V13H12V15H4V13H7V11H5V10H2V8H0V3H3ZM2 5V7H3V8H4V5ZM12 5V8H13V7H14V5Z',
  audio:'M1 6H4V4H6V2H8V14H6V12H4V10H1ZM10 5H12V11H10ZM12 2H14V4H15V12H14V14H12V12H13V4H12Z',
  mute:'M1 6H4V4H6V2H8V14H6V12H4V10H1ZM10 5H12V7H14V5H16V7H14V9H16V11H14V9H12V11H10V9H12V7H10Z',
  help:'M3 3H5V1H12V3H14V8H12V9H9V11H6V8H8V7H11V4H6V6H3ZM6 13H9V16H6Z',
  play:'M2 1H5V2H7V3H9V4H11V5H13V6H15V10H13V11H11V12H9V13H7V14H5V15H2Z',
  pause:'M3 2H7V14H3ZM10 2H14V14H10Z',
  crew:'M4 1H10V2H11V8H10V9H4V8H3V2H4ZM1 11H3V10H11V11H13V15H1ZM12 3H14V4H15V8H12ZM13 10H15V11H16V14H14V11H13Z',
  mode:'M1 1H7V7H1ZM9 1H15V7H9ZM1 9H7V15H1ZM11 9H13V11H15V13H13V15H11V13H9V11H11Z',
  heart:'M1 4H3V2H7V4H9V2H13V4H15V10H13V12H11V14H9V15H7V14H5V12H3V10H1Z',
  bolt:'M7 1H13V3H11V5H9V7H14V9H12V11H10V13H8V15H5V12H6V10H2V8H4V6H5V4H7Z',
  star:'M7 1H9V3H10V6H15V8H13V10H11V12H13V15H10V13H6V15H3V12H5V10H3V8H1V6H6V3H7Z',
  boot:'M2 1H9V8H12V10H15V14H1V10H2ZM2 4V6H7V4Z',
  clock:'M4 1H12V3H14V5H16V11H14V13H12V15H4V13H2V11H0V5H2V3H4ZM4 4V12H12V4ZM7 5H9V8H11V10H7Z',
  shield:'M2 2H6V1H10V2H14V10H12V12H10V14H9V15H7V14H6V12H4V10H2ZM8 3V12H9V10H11V8H12V4Z',
  ticket:'M1 3H15V7H13V9H15V13H1V9H3V7H1ZM9 5V7H11V5ZM9 9V11H11V9Z',
  magnet:'M1 2H5V10H6V11H10V10H11V2H15V11H13V13H11V15H5V13H3V11H1Z',
  flame:'M6 1H9V3H11V5H12V9H14V5H15V12H13V14H11V15H4V13H2V7H4V9H5V5H7V3H6Z',
}
export const icon=(id:string)=>`<svg aria-hidden="true" viewBox="0 0 16 16"><path fill-rule="evenodd" d="${symbols[id]}"/></svg>`
export const btn=(id:string,title:string,style='',ico='')=>`<button id="${id}" class="btn ${style}">${ico?icon(ico):''}${title}</button>`
export const small=(id:string,label:string,ico:string)=>`<button id="${id}" class="btn small" aria-label="${label}">${icon(ico)}</button>`
export const on=(id:string,act:()=>void)=>$(id).addEventListener('click',act)
export const text=(id:string,str:string)=>{const el=$(id);if(el&&el.textContent!==str)el.textContent=str}
export const pad=(n:number,width=2)=>String(n).padStart(width,'0')
export const modes:Record<Mode,string>={civilian:'4V1 逃生者',custodian:'1V4 监护者',express:'无尽模式',challenge:'追击模式'}
export function soundButton(muted:boolean){return small('sound',muted?'开启音效':'关闭音效',muted?'mute':'audio')}
export const close=()=>{overlay.hidden=true;overlay.innerHTML='';ui.removeAttribute('aria-hidden')}
export function dialog(title:string,html:string,cancel?:()=>void){
  overlay.innerHTML=`<section class="panel" role="dialog" aria-modal="true" aria-label="${title}"><h2>${title}</h2>${cancel?'<button class="close" id="close" aria-label="关闭">×</button>':''}${html}</section>`
  overlay.hidden=false
  ui.setAttribute('aria-hidden','true')
  if(cancel)on('close',cancel)
  overlay.querySelector('button')?.focus()
}
export function powersText(items:number[]){
  return items.length?`<div class="powers">已累计 · ${items.map(i=>'<span>'+perks[i].name+'</span>').join(' / ')}</div>`:''
}
export function stopList(items:number[],pilot:number,progress:string,select:(i:number|null)=>void){
  const cleared=items.length
  const full=cleared===stops.length
  dialog('追击模式',`<p>${runners[pilot].name} · ${runners[pilot].skill}　${cleared} / 6</p>
    ${full?btn('endless','无尽模式','primary wide','flame'):''}
    <div class="stops">${stops.map(({pair,reward,lap,number},i)=>
      `${number===1?'<div class="lap">'+lap+' · '+(i?'强化首领':'两位首领一关')+'</div>':''}
      <button id="stop${i}" class="btn mode ${i===cleared?'current':''}" ${i>cleared?'disabled':''}>
      <span><b>${pad(number)} · ${pair.map(j=>bosses[j].name).join(' / ')}</b><small>${i<cleared?'已解锁':'可解锁'} ${reward}</small></span>
      ${i>cleared?icon('lock'):icon(i===cleared?'play':'star')}</button>`).join('')}</div>
    ${powersText(items)}
    <p id="progress">${progress}</p>`,close)
  if(full)on('endless',()=>select(null))
  stops.forEach(({pair},i)=>{
    const b=$('stop'+i)
    for(const j of [pair[1],pair[0]])b.insertBefore(avatar(j,true),b.firstChild)
    if(i<=cleared)on(b.id,()=>select(i))
  })
}
export function roster(mode:Mode,pilot:number,guard:number,cleared:number,save:(p:number,b:number,side:Mode)=>void,unlock:()=>void,enemy=mode==='custodian'){
  const who=enemy?guard:pilot
  const locked=!canPlay(cleared,who,enemy)
  const options=enemy?bosses:runners
  const requirement=stops[enemy?stops.length-1:Math.max(0,who-1)]
  const [skill,tip]=(enemy?traits:talents)[who]
  const caption=enemy?bosses[who].place:runners[who].role
  dialog('角色图鉴',`<div class="center">${btn('f1','逃生者',enemy?'':'active')}${btn('f2','监护者',enemy?'active':'')}</div>
    <div class="grid">${options.map((u,i)=>`<button class="choice ${canPlay(cleared,i,enemy)?'':'locked'} ${i===who?'selected':''}" id="pick${i}" aria-pressed="${i===who}">${canPlay(cleared,i,enemy)?'':icon('lock')}${u.name}</button>`).join('')}</div>
    <div class="center revolve">${small('prevAngle','向左旋转模型','turnLeft')}<canvas id="portrait" width="212" height="168" aria-label="拖动旋转角色"></canvas>${small('nextAngle','向右旋转模型','turnRight')}</div>
    <div class="summary">${caption} · <strong>${skill}</strong><small>${tip}</small>
      ${enemy?'':'<small>追击 · '+runners[who].skill+' · '+runners[who].tip+'</small>'}</div>
    ${locked?`<p>通过${requirement.lap}第 ${requirement.number} 关解锁${enemy?'监护者视角':options[who].name}</p>`:''}
    <div class="center">${enemy&&mode!=='custodian'?btn('rival','设为对手'):''}
    ${locked?btn('unlock','去闯关','primary','ticket'):btn('confirm',enemy?'监护者出战':'确定出战','primary')}</div>`,close)
  const show=(p:number,b:number,e:boolean)=>roster(mode,p,b,cleared,save,unlock,e)
  on('f1',()=>show(pilot,guard,false));on('f2',()=>show(pilot,guard,true))
  const preview=$('portrait') as HTMLCanvasElement,c=preview.getContext('2d')!
  c.imageSmoothingEnabled=false
  c.scale(2,2)
  let angle=.39,drag:number|undefined
  const rotate=(step:number)=>{
    angle+=step
    const p=puppet(who,enemy,angle,0,'idle',true)
    c.clearRect(0,0,106,84)
    pool(c,53,45,50,40,options[who].color+'42')
    oval(c,53,74,33,8,'#061534');oval(c,53,73,30,6,options[who].color)
    oval(c,53,72,29,5,'#21456c')
    c.drawImage(texture(p),53+p.left/2,72+p.top/2,p.w/2,p.h/2)
  }
  rotate(0)
  on('prevAngle',()=>rotate(-Math.PI/4));on('nextAngle',()=>rotate(Math.PI/4))
  preview.onpointerdown=e=>{drag=e.clientX;preview.setPointerCapture(e.pointerId)}
  preview.onpointermove=e=>{
    if(drag===undefined)return
    rotate((e.clientX-drag)*.046);drag=e.clientX
  }
  preview.onlostpointercapture=()=>{drag=undefined}
  options.forEach((_,i)=>{
    const b=$('pick'+i);b.insertBefore(avatar(i,enemy),b.firstChild)
    on('pick'+i,()=>show(enemy?pilot:i,enemy?i:guard,enemy))
  })
  const civilian=canPlay(cleared,pilot)?pilot:0
  if($('rival'))on('rival',()=>save(civilian,guard,mode))
  if(locked)on('unlock',unlock)
  else on('confirm',()=>save(civilian,guard,enemy?'custodian':'civilian'))
}

export function pickPerk(s:Run,choose:(i:number)=>void){
  dialog('选一项能力',`<p>已击退${s.info.name} · 下一位 ${bosses[s.sequence[(s.stage+1)%s.sequence.length]].name}</p>
    ${s.challenge?'<p>首次通关后，所选能力带入后续关卡</p>':''}${powersText(s.items)}`+
    s.choices.map(i=>`<button class="btn mode" id="perk${i}">${icon(perks[i].icon)}<span><b>${perks[i].name}</b><small>${perks[i].tip}</small></span></button>`).join(''))
  s.choices.forEach(i=>on('perk'+i,()=>choose(i)))
}
export function instructions(mode:Mode){
  const help={
    civilian:['四人修好任意四处电箱，拉闸后靠近出口。逃出三人即胜，两人平局。','左手拖动摇杆，或点带路跟随光点。到达后点维修，指针入黄区再点校验。','救援可派队友救人，走近也能亲自救。遇险可翻矮墙、藏柜子或投响片。','WASD 移动 · E 互动 · C 带路 · X 天赋 · Q 响片 · R 救援 · V 翻墙'],
    custodian:['阻止四人修电箱逃出车站。最多一人撤离即胜，两人平局。','拖摇杆追人，靠近后攻击两次。点带走，再送到红桩点拘束。','巡逻可沿红点寻路，点名预警后标记移动中的人。封锁会中断附近一台电箱的维修。','WASD 移动 · E 攻击或互动 · C 巡逻 · Q 点名 · R 封锁'],
    challenge:['每关连续击退两名监护者，中途选一项能力。自动奔跑和射击，点按跳跃，空中可连跳。','每周目三关，二周目首领强化。前五关各解锁一位逃生者，全部通关开放 1V4 和无尽模式。','空格 跳跃 · X 绝技'],
    express:['自动奔跑和射击。点屏幕跳过地面攻击，再点一次可在空中连跳。','卷宗和巡线机要贴地躲过。收集车票能加快技能冷却，放技能时短暂无敌。','无限轮战，每击退一位首领就能选一次补给。','空格 跳跃 · X 绝技'],
  }
  if(mode==='civilian'||mode==='custodian')help[mode].push('点右上角旋转箭头，或用 [ ] 键转动镜头。摇杆始终按屏幕方向移动。')
  return help[mode].map((p,i)=>`<p class="detail">${i===3?'<strong>'+p+'</strong>':p}</p>`).join('')
}
export function chaseView(s:Station){
  const group=btn('route',s.guard?'巡逻':'带路')+(s.guard?btn('one','点名')+btn('two','封锁'):btn('one','响片')+btn('two','救援'))
  ui.innerHTML=`<div class="hud"><div class="meters"><div id="stats">${icon('bolt')}<b id="boxes"></b><span id="timer"></span></div>
    <div id="team"></div></div><div class="row viewKeys">${small('turnLeft','向左转动镜头','turnLeft')}${small('turnRight','向右转动镜头','turnRight')}${small('pause','暂停','pause')}</div></div>
    <canvas width="160" height="116" id="radar" aria-label="车站雷达"></canvas>
    <div id="toast"><span id="message"></span></div>
    <div id="joystick" aria-hidden="true"><i id="knob"></i></div>
    <div class="actionPad"><div class="row">${group}</div>
    <div class="row">${s.guard?'':btn('talent',talents[s.pilot][0])}${btn('act',s.guard?'攻击':'互动','primary')}</div></div>`
  for(const u of s.state.units.slice(0,4)){
    const el=document.createElement('span')
    el.appendChild(avatar(u.isLocal?s.pilot:u.charIndex))
    const name=document.createElement('i');name.id=u.id;name.style.fontStyle='normal';el.appendChild(name)
    $('team').appendChild(el)
  }
}
const states={healthy:'正常',injured:'受伤',down:'倒地',restrained:'拘束',carried:'带走',escaped:'撤离',removed:'出局'}
function cool(id:string,name:string,cd:number){
  text(id,cd>0?name+' '+Math.ceil(cd):name)
  ;($(id) as HTMLButtonElement).disabled=cd>0
}
export function stationHud(s:Station){
  const m=s.me,v=s.state,time=Math.ceil(v.timeLeft)
  text('boxes',v.tasksDone+'/4');text('timer',pad(Math.floor(time/60))+':'+pad(time%60))
  for(const u of v.units.slice(0,4)){
    text(u.id,u.action==='work'?'维修':u.state==='healthy'&&u.isLocal?'我':states[u.state])
    $(u.id).style.color=u.state==='healthy'||u.state==='escaped'?'#73ffd9':'#ff8891'
  }
  text('message',s.message)
  const prompt=v.prompt
  const act=s.gone?'快进':v.skillCheck?'校验':prompt?
    prompt.startsWith('操作')?'维修':prompt.includes('封锁')?'封锁中':prompt.includes('柜')?m.hidden?'出来':s.guard?'搜柜':'躲藏':prompt.slice(0,2):
    s.guard?'攻击':v.canVault?'翻墙':m.action==='work'?'维修中':'互动'
  text('act',act)
  text('route',v.trail?.following?'停止':s.guard?(m.carrying?'送往':s.target?.verb==='追击'?'追击':'巡逻'):'带路')
  $('route').classList.toggle('active',!!v.trail?.following)
  if(s.guard){
    cool('one','点名',v.cd.scan);cool('two','封锁',v.cd.lock)
  }else{
    cool('talent',talents[s.pilot][0],s.engine.talentLeft);cool('one','响片',v.lureCd)
  }
  s.map(($('radar') as HTMLCanvasElement).getContext('2d')!)
}
export function runView(){
  ui.innerHTML=`<div class="hud"><div class="meters"><div id="hearts"></div><b id="points"></b></div>
    <div class="foe"><div id="foe"></div><div class="track"><div id="hp"></div></div></div>
    ${small('pause','暂停','pause')}</div><div id="hint"></div>
    <div id="jumpPad" class="row">${btn('jump','跳跃','primary','boot')}${btn('power','绝技')}</div>`
}
export function runHud(s:Run){
  const hearts=$('hearts')
  if(hearts.dataset.hp!==s.hp+'/'+s.hearts){
    hearts.dataset.hp=s.hp+'/'+s.hearts
    hearts.innerHTML=Array.from({length:s.hearts},(_,i)=>`<span class="${i<s.hp?'':'empty'}">${icon('heart')}</span>`).join('')
  }
  text('points',pad(s.score,6))
  text('foe',(s.elite?'强化 ':'')+s.info.name+' '+(s.stage+1)+(s.challenge?'/2':''))
  $('hp').style.width=s.bossHP/s.bossMax*100+'%'
  text('hint',s.challenge&&s.clock<4?s.info.tip:s.clock<3.2?(s.stage===0?'点按跳跃 · 空中再点一次连跳':s.info.tip):s.streak>=5?s.streak+' 连票！':'')
  cool('power',s.pilot.skill,s.cooldown)
}
