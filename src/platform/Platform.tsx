import {useLayoutEffect,useRef,useState,type MutableRefObject} from 'react'
import type {WebGLRenderer} from 'three'
import type {AudioEngine} from '../audio/AudioEngine'
import {playBoard,readJournal,startBoard} from '../core/NightShift'
import {assist,inspect,plans,ports} from './Switchboard'
import {arrivals,circuits,evidenceOptions,returns} from './Letters'
import {engineRoom} from './Brass'
import photo from '../art/plates/liu-family.webp'
import './platform.css'

type Props={renderer:WebGLRenderer; audio:AudioEngine|null; quit:()=>void
  frame:MutableRefObject<((now:number)=>void)|undefined>}
type Page='work'|'manifest'|'decision'|'home'
export default function Platform({renderer,audio,quit,frame}:Props){
  const [book]=useState(readJournal)
  const [b,setBoard]=useState(()=>startBoard(book))
  const [intro,show]=useState(!book.board)
  const [tip,setTip]=useState('')
  const [page,turn]=useState<Page>('work')
  const [saved,save]=useState(true),[answer,reply]=useState(0)
  const [highlight,point]=useState(-1)
  const plan=plans[b.step],entry=circuits[b.step],n=plan.n
  const flow=inspect(plan,b.tiles)
  const board=useRef<HTMLDivElement>(null)
  const root=useRef<HTMLElement>(null)
  const current=useRef(b)
  useLayoutEffect(()=>{
    const room=engineRoom(renderer,board.current!)
    audio?.setRoom('platform')
    let last=0
    frame.current=now=>{
      if(document.hidden||now-last<1000/36)return
      room.frame(current.current,Math.min(.1,(now-last)*.001))
      last=now
    }
    return ()=>{frame.current=undefined;room.dispose();audio?.setRoom('street')}
  },[renderer,audio,frame])
  useLayoutEffect(()=>{
    const dismiss=(e:KeyboardEvent)=>{
      if(e.code==='Escape'){
        e.preventDefault();e.stopImmediatePropagation()
        if(intro)show(false)
        else if(page==='manifest'||page==='decision'){turn('work');setTip('')}
        else quit()
      }
    }
    window.addEventListener('keydown',dismiss,true)
    return ()=>window.removeEventListener('keydown',dismiss,true)
  },[page,intro,quit])
  useLayoutEffect(()=>{
    root.current?.querySelector<HTMLElement>('[data-initial]')?.focus({preventScroll:true})
  },[page,intro,b.step,flow.done])
  function act(action:Parameters<typeof playBoard>[0],i=0){
    save(playBoard(action,i))
    setTip('');point(-1)
    if(action==='finish'){
      reply(i);turn('home');audio?.chapter('school')
      return
    }
    const next=startBoard(readJournal())
    current.current=next;setBoard(next)
    if(inspect(plans[next.step],next.tiles).done){
      if(!next.step)audio?.quay('splash')
      audio?.chapter(next.step===1?'steam':next.step===2?'radio':'bell')
    }
    else if(action==='turn')audio?.uiClick()
    else audio?.chapter('paper')
  }
  function hint(){
    const move=assist(plan,b.tiles)
    if(!move)return
    const {i,steps}=move
    setTip('第 '+(Math.floor(i/n)+1)+' 行，第 '+(i%n+1)+' 列。顺时针转 '+steps+' 次。')
    point(i)
    audio?.chapter('knock')
  }
  function choose(i:number){
    const why=evidenceOptions[i].why
    if(why){setTip('建平　“'+why+'”');audio?.chapter('knock');return}
    turn('decision');setTip('');audio?.chapter('paper')
  }
  const play=page==='work'&&!intro
  const heading=intro?'有人在下面敲管子':page==='manifest'?'哪一行该由我签？':page==='decision'?'回执请你收好':
    page==='home'?returns[answer].title:flow.done?['水退了','有人来换班了','回执一式两份'][b.step]:entry.title
  return <section className="pumphouse" data-home={page==='home'} aria-label="第三章 · 旧站台" ref={root}>
    <header><b>旧站台　／　{entry.place}</b><button onClick={quit}>{page==='home'?'返回菜单':'保存并返回'}</button></header>
    <div className="brass-desk">
      {page==='home'&&<figure><img src={photo} alt="刘老师和弟弟在学校门前的合照"/>
        <figcaption>七小　／　刘老师与刘建平　·　十月</figcaption></figure>}
      <div className="machine" ref={board} aria-label="站台控制盘" style={{gridTemplateColumns:'repeat('+n+',1fr)'}}>
        {b.tiles.map((m,i)=>m?<button className="rotor" key={i} data-lit={flow.connected.has(i)}
          aria-label={'第'+(Math.floor(i/n)+1)+'行第'+(i%n+1)+'列　'+ports(m)+'　'+(flow.connected.has(i)?'已接通':'未接通')}
          data-tip={highlight===i} data-initial={i===plan.inlet&&play&&!flow.done||undefined}
          disabled={!play||flow.done} onClick={()=>act('turn',i)}
          onKeyDown={e=>{
            const k=['ArrowUp','ArrowRight','ArrowDown','ArrowLeft'].indexOf(e.key)
            if(k<0)return
            e.preventDefault()
            const next=i+[-n,1,n,-1][k]
            if(b.tiles[next]&&Math.abs(next%n-i%n)<2)(board.current?.children[next] as HTMLElement)?.focus()
          }}/>:<span key={i}/>)}
        <b style={{top:(Math.floor(plan.inlet/n)+.5)*100/n+'%'}}>{entry.inlet}</b>
        {plan.outlets.map((i,k)=><b key={i} className="out" data-on={flow.live.includes(i)}
          style={{top:(Math.floor(i/n)+.5)*100/n+'%'}}>{entry.outlets[k]}</b>)}
      </div>
    </div>
    <article className="eev-scroll" key={intro?'arrival':page+b.step+flow.done}>
      <small>{page==='home'?'十月二十二日　／　周一':'十月二十一日　'+entry.time+'　／　0'+(b.step+1)+'　'+entry.place}</small>
      <h1>{heading}</h1>
      {intro?<><p>{arrivals[b.via]}</p><button className="lit" data-initial onClick={()=>{show(false);audio?.chapter('power')}}>打开控制盘</button></>:
       page==='manifest'?<>
        <p>建平推开了培训表。“那天我还在学校修灯。我只签自己坐过的车。”</p>
        {evidenceOptions.map(({text},i)=><button className="option" data-initial={i===0||undefined}
          key={text} onClick={()=>choose(i)}>{text}</button>)}
      </>:page==='decision'?<>
        <p>周三那张表作废了。站长在周五的回执上写明，临时借调的电工刘建平，随车去旧站台抢修。刘老师等墨迹干了，轻轻把纸折好。</p>
        <p>“建平，船来了。回去先上哪儿？”</p>
        <button data-initial onClick={()=>act('finish',0)}>去图书室还书</button>
        <button onClick={()=>act('finish',1)}>回学校交回执</button>
      </>:page==='home'?<>
        <p>{returns[answer].text}</p><small>三章完　·　证据册已收录　·　无限模式已开放</small>
        <button className="lit" data-initial onClick={quit}>回到站台</button>
      </>:flow.done?<><p>{entry.report}</p>
        <button className="lit" data-initial onClick={()=>b.step===2?turn('manifest'):act('advance')}>
          {['去道岔房','去报务台','核对车次'][b.step]}<span aria-hidden>　→</span></button></>:<>
        <p>{entry.objective}</p>
        <div className="charge"><i style={{width:100*flow.connected.size/flow.total+'%'}}/></div>
        <small aria-live="polite">接通 {flow.connected.size} / {flow.total}　·　点按顺时针转动</small>
        <button onClick={hint}>看维修笔记</button>
        <button onClick={()=>act('reset')}>重排本盘</button>
      </>}
      {tip&&<p role="status">{tip}</p>}
      {!saved&&<p role="status">记录仅保留到关闭页面。</p>}
    </article>
  </section>
}
