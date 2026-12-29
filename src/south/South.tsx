import {useLayoutEffect,useRef,useState,type MutableRefObject} from 'react'
import type {WebGLRenderer} from 'three'
import type {AudioEngine} from '../audio/AudioEngine'
import {crossing,readJournal,saveSouth} from '../core/NightShift'
import {Mark} from '../ui/Marks'
import {CrossingRun,stops,type Cue} from './Crossing'
import {choices,record,reject,type Page} from './Records'
import {quay} from './Quay'
import './south.css'

type Props={
  onward:()=>void
  renderer:WebGLRenderer;audio:AudioEngine|null;quit:()=>void
  frame:MutableRefObject<((now:number)=>void)|undefined>
}
const actions=['gate','motor','shift','dial'] as const
function play(a:AudioEngine|null,cue:Cue){
  if(!a)return
  if(cue==='wood'||cue==='metal')a.footstep(cue,false,.76)
  else if(cue==='jump')a.footstep('wood',false,.36)
  else if(cue==='land')a.footstep('wood',false,1)
  else if(cue==='splash')a.quay('splash')
  else if(cue==='warning')a.zap(.49)
  else if(cue==='alarm')a.chapter('lock')
  else a.chapter('bell')
}

export default function South({renderer,audio,quit,frame,onward}:Props){
  const [journal]=useState(readJournal)
  const [run]=useState(()=>new CrossingRun(crossing(journal),journal.south,cue=>play(audio,cue)))
  const [page,setPage]=useState<Page|null>('intro')
  const [choice,select]=useState(0),[hint,setHint]=useState('')
  const [saved,setSaved]=useState(true)
  const [,redraw]=useState(0)
  const keys=useRef(new Set<string>())
  const jump=useRef(false),modal=useRef<Page|null>('intro')
  const controls=useRef<HTMLDivElement>(null)
  const reset=()=>{keys.current.clear();jump.current=false}
  const turn=(p:Page|null)=>{
    reset();modal.current=p;setPage(p);select(0);setHint('')
    audio?.setThreat(0)
    if(p)audio?.chapter('paper')
  }
  const options=page==='motor'||page==='shift'||page==='call'||page==='dial'?choices[page]:null
  const [reply,setReply]=useState<0|1>(0)
  const act=(pick=choice)=>{
    if(!page){
      if(run.near)turn(actions[run.stage])
      return
    }
    if(page==='end'){quit();return}
    if(page==='reset'){saveSouth(0);quit();return}
    const wrong=reject(page,pick)
    if(wrong){audio?.chapter('knock');setHint(wrong);return}
    if(page==='dial'){turn('call');audio?.quay('dial');return}
    if(page==='call'){
      const answer=pick===1?1:0
      setReply(answer)
      setSaved(saveSouth(run.stage,answer))
      turn('end');audio?.chapter('radio')
      return
    }
    if(page==='motor'||page==='shift'||page==='gate'){
      if(!run.confirm())return
      setSaved(saveSouth(run.stage))
    }
    turn(null)
  }
  useLayoutEffect(()=>{
    const scene=quay(renderer,()=>{if(frame.current)paint(0)})
    const still=matchMedia('(prefers-reduced-motion: reduce)').matches
    let last=0,acc=0,dirty=true,previous:Page|null=null,pose=0
    function paint(dt:number){scene.render(run,dt,modal.current)}
    frame.current=now=>{
      const dt=last?Math.min(.1,(now-last)/1000):0
      last=now
      if(document.hidden)return
      if(previous!==modal.current){
        previous=modal.current;dirty=true
        pose=previous&&['intro','gate','call','end'].includes(previous)?1.05:0
      }
      if(modal.current){
        if(pose>0){
          if(still){paint(.38);pose=0}
          else{paint(dt);pose-=dt}
        }else if(dirty)paint(0)
        dirty=false
        return
      }
      dirty=true
      const held=keys.current
      const dir=Number(held.has('KeyD')||held.has('ArrowRight')||held.has('right'))-
        Number(held.has('KeyA')||held.has('ArrowLeft')||held.has('left'))
      run.advance(dt,dir,jump.current);jump.current=false
      audio?.setThreat(Math.min(1,run.exposure+.18*Number(run.lit)))
      paint(dt)
      acc+=dt
      if(acc>=.05){redraw(n=>n+1);acc=0}
    }
    const resize=()=>{dirty=true}
    const blur=()=>{
      last=0;reset()
      if(!modal.current)turn('pause')
    }
    const hide=()=>{if(document.hidden)blur();else resize()}
    window.addEventListener('resize',resize)
    window.visualViewport?.addEventListener('resize',resize)
    window.addEventListener('blur',blur)
    document.addEventListener('visibilitychange',hide)
    audio?.setRoom('platform')
    return ()=>{
      frame.current=undefined
      window.removeEventListener('resize',resize)
      window.visualViewport?.removeEventListener('resize',resize)
      window.removeEventListener('blur',blur)
      document.removeEventListener('visibilitychange',hide)
      scene.dispose()
      audio?.setThreat(0);audio?.setRoom('street')
    }
  },[renderer,frame,run,audio])
  useLayoutEffect(()=>{
    if(modal.current)controls.current?.querySelector<HTMLButtonElement>('[data-selected=true]')?.focus({preventScroll:true})
  },[page,choice])
  useLayoutEffect(()=>{
    const key=(e:KeyboardEvent)=>{
      if(e.ctrlKey||e.altKey||e.metaKey)return
      const k=e.code
      if(!['KeyA','KeyD','KeyW','ArrowLeft','ArrowRight','ArrowUp','Space','KeyE','KeyJ','Escape','KeyP'].includes(k))return
      e.preventDefault();e.stopImmediatePropagation()
      if(e.type==='keyup'){keys.current.delete(k);return}
      if(e.repeat)return
      if(k==='Escape'||k==='KeyP'){
        if(!page)turn('pause')
        else if(page==='pause'||page==='log'||page==='intro')turn(null)
        else if(page==='end')quit()
        else turn(null)
      }else if(k==='KeyJ'&&(!page||page==='log'))turn(page?null:'log')
      else if(k==='KeyE'||(page&&k==='Space')){
        if(page&&e.target instanceof HTMLButtonElement&&controls.current?.contains(e.target))e.target.click()
        else act()
      }else if(page&&options){
        const step=k==='ArrowRight'||k==='KeyD'?1:-1
        select((choice+step+options.length)%options.length)
      }else if(!page){
        if(k==='Space'||k==='KeyW'||k==='ArrowUp')jump.current=true
        else keys.current.add(k)
      }
    }
    window.addEventListener('keydown',key,true)
    window.addEventListener('keyup',key,true)
    return ()=>{
      window.removeEventListener('keydown',key,true)
      window.removeEventListener('keyup',key,true)
    }
  },[page,choice,quit,run,audio])
  const entry=page?record(page,run.proof,run.stage,reply):null
  const button=page==='intro'?run.stage?'继续调查':'登上栈桥':page==='end'?'返回站台':page==='gate'?'收好底联':page==='reset'?'重新出发':'继续'
  return <section className="south" aria-label="第二章 · 南岸">
    {!page&&<>
      <header>
        <button aria-label="暂停" onClick={()=>turn('pause')}><Mark name="pause"/></button>
        <div className="shore-route"><small>南 岸　／　0{run.stage+1}　{run.target.name}</small>
          <b>{run.target.task}　{Math.ceil(Math.max(0,run.target.x-run.x))} m</b>
          <div><i style={{width:100*run.x/stops[3].x+'%'}}/>{stops.map(s=>
            <em key={s.name} style={{left:100*s.x/stops[3].x+'%'}}/>)}</div>
        </div>
        <button aria-label="随身记录" onClick={()=>turn('log')}><Mark name="ledger"/></button>
      </header>
      {run.hint&&<aside aria-live="polite" data-risk={run.lit||!!run.after}>{run.hint}
        {run.lit&&<i style={{width:run.exposure*100+'%'}}/>}</aside>}
      <div className="shore-pad">
        {(['left','right'] as const).map(dir=>
          <button key={dir} aria-label={dir==='left'?'向左':'向右'}
            onPointerDown={e=>{e.currentTarget.setPointerCapture(e.pointerId);keys.current.add(dir)}}
            onLostPointerCapture={()=>keys.current.delete(dir)}
            onPointerUp={()=>keys.current.delete(dir)} onPointerCancel={()=>keys.current.delete(dir)}>
            <Mark name={dir==='left'?'back':'arrow'} size={26}/>
          </button>)}
        {run.near&&<button className="shore-act" onClick={()=>act()}>{run.target.action}<small>E</small></button>}
        <button aria-label="跳跃" className="shore-jump" onPointerDown={()=>jump.current=true}
          onClick={e=>{if(!e.detail)jump.current=true}}><Mark name="V" size={25}/><small>跳跃</small></button>
      </div>
    </>}
    {page&&entry&&<div className="shore-dialog" data-scene={['intro','gate','call','end'].includes(page)} role="dialog" aria-label={entry.title} ref={controls}>
      <article key={page} data-page={page} className="eev-anim-slide eev-scroll">
        <small>{entry.tag}</small>
        <h1>{entry.title}</h1>
        <p>{entry.body}</p>
        {page==='shift'&&<small>先签收，后撤单　·　周五夜班</small>}
        {page==='motor'&&<svg className="shore-wires" role="img" aria-label="从左到右，绞盘线向右移一格，报房线向右移一格，仓门线向左移两格。" viewBox="0 0 300 90">
          {['绞盘','报房','仓门'].map((label,i)=><text key={i} x={50+100*i} y="16">{label}</text>)}
          <path d="M50 24V42L103 62M116 66L150 79V87M150 24V42L176 52M189 56L250 79V87"/>
          <path d="M250 24V45L50 72V87"/>
          {[50,150,250].map(x=><circle key={x} cx={x} cy="85" r="3"/>)}
        </svg>}
        {hint&&<p role="status">{hint}</p>}
        {!saved&&<p role="status">浏览器未能写入，本次记录只保留到关闭页面。</p>}
        <footer>
          {(page==='pause'||page==='intro')&&<button onClick={quit}>返回菜单</button>}
          {page==='end'&&<button onClick={onward}>去旧站台</button>}
          {page==='pause'&&<button onClick={()=>turn('reset')}>重置本章进度</button>}
          {page==='reset'&&<button onClick={()=>turn('pause')}>取消</button>}
          {options?options.map((opt,i)=><button key={opt} data-selected={choice===i}
            onFocus={()=>select(i)} onClick={()=>act(i)}>{opt}</button>):
            <button data-selected="true" onClick={()=>act()}>{button}<Mark name="arrow" size={17}/></button>}
        </footer>
      </article>
    </div>}
  </section>
}
