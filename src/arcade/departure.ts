import {districts} from '../world/Districts'
import {BLOCKS,ROADS,EXITS} from '../world/MapData'
import {runners,bosses,canPlay,stops} from './game'
import {$,ui,icon,dialog,close,on,small,soundButton} from './interface'
import {avatar} from './render'

export function mapList(current:number,select:(index:number)=>void){
  dialog('选择地图',districts.map((d,i)=>`<button class="btn mode district ${i===current?'current':''}" id="area${i}" aria-pressed="${i===current}"><canvas width="160" height="116"></canvas><span><b>${d.name}</b><small>${d.route}</small></span>${icon(i===current?'check':'play')}</button>`).join('')+
    '<p>绿点为逃生者，红点为监护者，黄色为电箱。</p>',close)
  districts.forEach((d,i)=>{
    const c=$('area'+i).querySelector('canvas')!.getContext('2d')!
    c.translate(80,58);c.scale(2,2)
    for(const r of [...ROADS,...BLOCKS,...d.cover]){
      c.fillStyle=r.kind==='cobble'||r.kind==='gravel'?'#38547d':'model' in r?d.ink:'#704860'
      c.fillRect(r.x0,r.z0,r.x1-r.x0,r.z1-r.z0)
    }
    for(const p of [...d.sites,...EXITS]){
      c.fillStyle=p.id.startsWith('task')?'#ffdb48':'white'
      c.fillRect(p.x-1.4,p.z-1.4,2.8,2.8)
    }
    for(const p of [...d.crew,d.hunter]){
      c.fillStyle=p===d.hunter?'#ff5764':'#7affc9'
      c.beginPath();c.arc(p[0],p[1],p===d.hunter?2.7:1.6,0,Math.PI*2);c.fill()
    }
    on('area'+i,()=>select(i))
  })
}
const switcher=(id:string,kind:string,caption:string,name:string,locked=false)=>
  `<div class="switcher">
    <button id="${id}Prev" aria-label="上一个${kind}"><i></i></button>
    <button id="${id}" aria-label="选择${kind}，当前${name}"><span><small>${caption}</small><b>${name}${locked?icon('lock'):''}</b></span></button>
    <button id="${id}Next" aria-label="下一个${kind}"><i></i></button>
  </div>`

export function departure(hunter:boolean,pilot:number,guard:number,area:number,cleared:number,muted:boolean){
  const unlocked=canPlay(cleared,0,true),locked=!canPlay(cleared,hunter?guard:pilot,hunter)
  const name=hunter?bosses[guard].name:runners[pilot].name
  function play(bad:boolean){
    const active=bad===hunter,blocked=bad?!unlocked:!canPlay(cleared,pilot)
    const note=blocked?(bad?'二周目通关解锁':'追击通关解锁'):active?'点击开始':'切换视角'
    return `<button id="${active?'start':bad?'custodian':'civilian'}" class="routeSide ${bad?'warden':'runner'} ${blocked?'blocked':''}" aria-pressed="${active}">
      <strong>${icon(blocked?'lock':active?'play':bad?'shield':'dash')}作为${bad?'监护者':'逃生者'}</strong>
      <small>${bad?'1V4':'4V1'}　${note}</small></button>`
  }
  ui.innerHTML=`<div class="head">
    <div class="record">${icon('cup')}<div><span id="status"></span><b id="best"></b></div></div>
    <div class="row">
      ${import.meta.env.MODE==='minitool'?'':'<a class="btn story-link" href="../" aria-label="返回剧情版">剧情版</a>'}
      ${soundButton(muted)}${small('help','玩法说明','help')}
    </div></div>
    <div class="film" id="frame" aria-label="${districts[area].name}，${bosses[guard].name}追赶${runners[pilot].name}"></div>
    <div class="dock ${hunter?'red':''}">
      <div class="selectors">
        ${switcher('crew','角色',hunter?'监护者':'逃生者',name,locked)}
        ${switcher('area','地图','地图 · 0'+(area+1),districts[area].name)}
      </div>
      <div class="sides">${play(false)}${play(true)}</div>
      <button id="challenge" class="quest">${icon('ticket')}<b>追击模式</b><small>${unlocked?'无尽模式已开放':'可解锁 '+stops[cleared].reward}</small><i></i></button>
    </div>`
  $('crew').insertBefore(avatar(hunter?guard:pilot,hunter),$('crew').firstChild)
}
