import { useEffect, useRef, useState } from 'react';
import * as T from 'three';
import { CharacterRig, OUTFITS } from '../art/Characters';
import { costumes, dress, dye, equipped, sixHeads, setSixHeads } from '../art/Costumes';
import { uniform } from '../art/Illustration';
import { railwayColours } from '../art/NightTailor';
import { crew } from '../core/Inquiry';
import { Overlay } from './Overlay';
import { Mark, Portrait } from './Marks';
import './wardrobe.css';

function Fitting({actor,style,six,toggle}:{actor:number;style:number;six:boolean;toggle:()=>void}){
  const surface=useRef<HTMLCanvasElement>(null);
  const [bust,focus]=useState(false),[walk,move]=useState(false);
  const drag=useRef<number>(), yaw=useRef(-.29);
  const preview=useRef<{rig?:CharacterRig;zoom:boolean;walk:boolean}>({zoom:false,walk:false});
  const [failed,fallback]=useState(false);
  useEffect(()=>{
    const canvas=surface.current!, p=preview.current;
    let renderer:T.WebGLRenderer;
    try{renderer=new T.WebGLRenderer({canvas,antialias:true,alpha:true})}
    catch(error){console.warn('无法打开衣装预览',error);fallback(true);return}
    const scene=new T.Scene(),camera=new T.PerspectiveCamera(25,1,.1,12);
    const key=new T.DirectionalLight(0xffdab4,2.05),rim=new T.DirectionalLight(0x88eaff,3.05);
    key.position.set(-2,3,3);rim.position.set(1,2,-2);
    scene.add(key,rim,new T.HemisphereLight(0xc5efff,0xffcdab,1.4));
    let prev=performance.now(), frame=0, rig:CharacterRig|undefined;
    const resize=new ResizeObserver(()=>{
      const w=canvas.clientWidth,h=canvas.clientHeight;
      if(!w||!h)return;
      renderer.setPixelRatio(Math.min(devicePixelRatio,2));
      renderer.setSize(w,h,false);
      camera.aspect=w/h;
    });
    resize.observe(canvas);
    const draw=(now:number)=>{
      frame=requestAnimationFrame(draw);
      if(!p.rig||document.hidden)return;
      const dt=Math.max(.001,Math.min(.05,(now-prev)/1000));prev=now;
      if(rig!==p.rig){
        if(rig)scene.remove(rig.root);
        rig=p.rig;scene.add(rig.root);
      }
      rig.update(dt,p.walk?4.9:0,0,p.walk?'run':'idle','healthy',0,false,true);
      rig.root.rotation.y=yaw.current;
      const target=1.69+(rig.height-1.99)*.64-(p.walk?.09:0);
      const h=p.zoom?(p.walk?.95:.818):2.46;
      camera.fov=2*Math.atan(h*Math.max(1,(p.zoom?.82:.48)/camera.aspect)/9)*180/Math.PI;
      camera.position.set(0,p.zoom?target+.118:1.27,4.5);
      camera.lookAt(0,p.zoom?target:1.015,0);camera.updateProjectionMatrix();
      renderer.render(scene,camera);
    };
    frame=requestAnimationFrame(draw);
    return ()=>{cancelAnimationFrame(frame);resize.disconnect();renderer.dispose()};
  },[]);
  useEffect(()=>{
    const p=preview.current;
    p.rig=new CharacterRig('civilian',actor,style,'story',six);
    return ()=>{p.rig?.dispose();p.rig=undefined};
  },[actor,style,six]);
  useEffect(()=>{preview.current.zoom=bust;preview.current.walk=walk},[bust,walk]);
  return <div className="tailor-view">
    <div className="tailor-dial" aria-hidden/>
    {failed?<div className="tailor-fallback">无法预览 3D 模型，仍可换装</div>:
    <canvas ref={surface} aria-label="拖动旋转角色，左右方向键也可旋转" tabIndex={0}
      onPointerDown={e=>{e.currentTarget.setPointerCapture(e.pointerId);drag.current=e.clientX}}
      onPointerMove={e=>{if(drag.current!==undefined){yaw.current+=(e.clientX-drag.current)*.014;drag.current=e.clientX}}}
      onLostPointerCapture={()=>{drag.current=undefined}}
      onKeyDown={e=>{if(['ArrowLeft','ArrowRight'].includes(e.key)){yaw.current+=e.key==='ArrowRight'?.25:-.25;e.preventDefault()}}}
      onDoubleClick={()=>focus(!bust)}/>}
    <div className="tailor-tools">
      <button className="eev-btn" aria-pressed={six} title="切换全员造型" onClick={toggle}>六头身</button>
      <button className="eev-btn" onClick={()=>{yaw.current=-.29}}>复位</button>
      <button className="eev-btn" aria-pressed={bust} onClick={()=>focus(!bust)}>{bust?'全身':'近景'}</button>
      <button className="eev-btn" aria-pressed={walk} onClick={()=>move(!walk)}>{walk?'站立':'试跑'}</button>
    </div>
  </div>
}
const hex=(n:number)=>'#'+n.toString(16).padStart(6,'0');
export function Wardrobe({close}:{close:()=>void}){
  const [six,switchModel]=useState(sixHeads);
  const [actor,select]=useState(0),[style,tryOn]=useState(()=>equipped(0));
  const [current,wear]=useState(()=>equipped(0)),[saved,save]=useState(true);
  return <Overlay title="同行者衣装" close={close}>
    <article className="tailor eev-anim-slide">
      <header><Mark name="coat" size={26}/><b>同行者衣装</b><small>第七示范村　/　裁缝铺</small>
        <button className="eev-btn" data-initial-focus onClick={close}>返回 <Mark name="close" size={16}/></button>
      </header>
      <Fitting actor={actor} style={style} six={six} toggle={()=>{setSixHeads(!six);switchModel(!six)}}/>
      <section className="tailor-stock eev-scroll">
        <div className="tailor-cast">
          {crew.map((u,i)=><button key={u.name} className="eev-btn" aria-pressed={i===actor} aria-label={u.name}
            onClick={()=>{select(i);tryOn(equipped(i));wear(equipped(i))}}><Portrait index={i}/></button>)}
        </div>
        <h2>{crew[actor].name} <small>／ {crew[actor].job}</small></h2>
        <div className="tailor-cloth">
          {costumes.map(({name},i)=>{
            const base=railwayColours(dye(OUTFITS[actor],i),i);
            const set=six?uniform(base,actor,i):base;
            return <button className="eev-btn" key={name} aria-pressed={style===i} onClick={()=>tryOn(i)}>
              <span style={{background:`linear-gradient(128deg,${hex(set.topDark)} 0 31%,${hex(set.top)} 31% 69%,${hex(set.accent)} 69%)`}}/>
              {name}{i===current&&<i aria-label="已穿戴">✓</i>}
            </button>
          })}
        </div>
        <p aria-live="polite">{costumes[style].description}</p>
        <button className="eev-btn tailor-apply" disabled={style===current} onClick={()=>{save(dress(actor,style));wear(style)}}>
          {style===current?'已穿戴':'穿上这套衣装'} <Mark name="arrow" size={18}/>
        </button>
        <small>{saved?'拖动旋转　·　全员使用'+(six?'六头身':'经典造型'):'浏览器未能保存，仅本次有效'}</small>
      </section>
    </article>
  </Overlay>
}
