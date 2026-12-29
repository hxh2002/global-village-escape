import * as T from 'three'
import {CharacterRig} from '../art/Characters'
import {bind,box,brass,canvas,cherry,cyl,disposeSet,flat,glow,group,hoop,ink,orb,plane,rng,stroke} from '../cinema/Workshop'
import {getSettings} from '../core/Settings'
import {banks,river} from './River'
import type {Page} from './Records'
import {beam,docks,ferryWidth,floorAt,lamps,radius,stops,type CrossingRun} from './Crossing'

const slate=0x293349,cedar=0x693d32,dark=0x151728,cream=0xffe7a5
function landing(p:T.Group,w:number,seed:number,metal=false){
  const r=rng(seed)
  const n=Math.ceil(w/.52)
  for(let j=0;j<n;j++){
    const x=(j+.5)*w/n
    box(p,metal?slate:[0x835444,0x805445,0x704537,0x593939][Math.floor(r()*4)],w/n-.013,.15,1.58,x,-.078,0)
    for(let i=0;i<3;i++)box(p,r()>.5?0xb07c51:0x413036,.014,.003,r()*.84,x+r()*.37-.18,-.002,r()*.51-.24)
    box(p,brass,.044,.044,.016,x,-.088,.794)
  }
  for(const s of [-1,1]){
    box(p,ink,w,.24,.18,w/2,-.254,s*.623)
    box(p,metal?brass:cedar,w,.058,.07,w/2,-.242,s*.744)
    for(const a of [.08,.29,.5])box(p,0xffc25e,.108,.016,1.58,s>0?w-a:a,.003,0)
  }
  if(metal)return
  for(let i=0;i<=w-1;i+=2.24){
    const x=i+.44
    for(const side of [-1,1]){
      cyl(p,dark,.116,3.8,x,-1.99,side*.56,.145)
      for(const h of [-.49,-.63])cyl(p,brass,.142,.049,x,h,side*.56)
    }
    if(x+2.2<w){
      box(p,cedar,2.85,.14,.14,x+1.1,-1.06,.56,0,0,-.64)
      box(p,0x553537,2.85,.14,.14,x+1.1,-1.06,.49,0,0,.64)
    }
  }
  const posts=Math.max(2,Math.ceil(w/2.53))
  for(let j=0;j<=posts;j++){
    const x=.15+j*(w-.3)/posts
    cyl(p,ink,.063,.88,x,.39,-.7)
    cyl(p,brass,.077,.08,x,.839,-.7)
    if(j){
      const l=(w-.3)/posts
      stroke(p,0x855434,.023,[[x-l,.74,-.7],[x-l*.5,.45,-.71],[x,.74,-.7]])
    }
  }
}

function booth(p:T.Group,index:number){
  const enamel=[0x145459,0x813329,0x21444c,0x712126][index]
  const glass=flat(0xffba60)
  for(const s of [-1,1]){
    box(p,enamel,.83,2.68,1.4,s*1.43,1.34,0)
    for(let j=0;j<10;j++)box(p,cedar,.82,.018,.06,s*1.43,.24+j*.228,.7)
    box(p,cedar,.18,2.98,.21,s*1.05,1.47,.81)
    box(p,brass,.21,.13,.225,s*1.05,.91,.81)
    box(p,slate,2.53,.2,2.3,s*1.11,3.11,0,0,0,-s*.27)
    for(let k=0;k<12;k++)box(p,ink,2.56,.073,.085,s*1.11,3.23,-1.1+k*.197,0,0,-s*.27)
    box(p,cedar,2.58,.13,.139,s*1.12,3.09,1.17,0,0,-s*.27)
    box(p,brass,2.56,.03,.05,s*1.12,3.166,1.2,0,0,-s*.27)
  }
  box(p,ink,4,.28,1.88,0,2.66,0)
  box(p,dark,2.2,2.6,.22,0,1.25,0)
  box(p,glass,1.99,1.42,.07,0,1.62,.15)
  for(let j=-3;j<=3;j++)box(p,cedar,.058,1.59,.075,j*.285,1.67,.21)
  for(const h of [1.29,2.13])box(p,cedar,2,.04,.09,0,h,.22)
  box(p,enamel,3.86,.95,1.44,0,.42,0)
  box(p,cedar,3.96,.12,1.76,0,.913,0)
  box(p,brass,3.82,.034,.02,0,.82,.73)
  const sign=canvas(512,128,g=>{
    g.fillStyle='#142331';g.fillRect(0,0,512,128)
    g.strokeStyle=g.fillStyle='#ffe4a8';g.lineWidth=4;g.strokeRect(6,6,500,116)
    g.font='900 79px serif';g.textAlign='center'
    g.fillText(stops[index].name.split('').join('  '),256,90)
  })
  plane(p,new T.MeshBasicMaterial({map:sign}),2.18,.545,0,2.71,1.187).rotation.x=0
  const lantern=group(p,1.57,1.93,1.08)
  cyl(lantern,brass,.017,.44,0,.485,0)
  orb(lantern,flat(0xff652b),.244,.32,.244,0,0,0)
  for(const h of [.294,-.294])cyl(lantern,brass,.14,.087,0,h,0)
  for(const h of [-.55,-.46,-.37])cyl(lantern,cherry,.052,.12,0,h,0)
  glow(lantern,0,0,.22,1.7,0xff9226,.7)
  glow(p,0,1.61,.6,3.8,0xff8a29,.48)
  if(index===1){
    for(const x of [-2.4,2.4]){
      hoop(p,brass,.74,.09,x,1.05,.5)
      for(let j=0;j<6;j++)box(p,slate,.08,1.48,.08,x,1.05,.51,0,0,j*.524)
    }
  }
  if(index===3){
    box(p,cream,1.04,1.04,.06,-1.59,1.65,.9)
    for(let i=0;i<2;i++)box(p,cherry,.19,.79,.08,-1.59,1.65,1,0,0,i*Math.PI/2)
  }
}

function searchlight(scene:T.Scene,x:number){
  const post=group(scene,x,floorAt(x)!,-1.55)
  for(const s of [-1,1])box(post,ink,.139,6.6,.19,s*.51,2.85,0,0,0,s*.094)
  for(let j=0;j<6;j++){
    box(post,brass,1.59-j*.18,.068,.13,0,.71+j,0)
    box(post,slate,.085,1.56-.073*j,.126,0,.2+j,0,0,0,(j%2?1:-1)*(.87-.064*j))
  }
  box(post,ink,1.96,.262,1.42,0,5.44,0)
  const lamp=group(scene,x,5.41+floorAt(x)!,0)
  cyl(lamp,brass,.33,.66,0,0,0,.512)
  cyl(lamp,flat(cream),.477,.058,0,-.352,0)
  glow(lamp,0,-.37,.21,2.3,0xffb236,.72)
  const material=new T.MeshBasicMaterial({color:0xffbf66,transparent:true,opacity:.21,
    blending:T.AdditiveBlending,depthWrite:false,side:T.DoubleSide})
  const cone=new T.Mesh(new T.CylinderGeometry(.34,radius,1,28,1,true).translate(0,-.5,0),material)
  const pad=new T.Mesh(new T.CircleGeometry(1,40),material)
  pad.rotation.x=-Math.PI/2;pad.scale.set(radius,.82,1)
  scene.add(cone,pad)
  return (g:CrossingRun)=>{
    const target=beam(x,g.time),angle=Math.atan2(target-x,5.41)
    lamp.rotation.z=angle
    // Shear the cone so the footprint coincides exactly with the detector.
    cone.matrixAutoUpdate=false
    cone.matrix.set(1,x-target,0,x, 0,5.41,0,lamp.position.y, 0,0,1,0, 0,0,0,1)
    cone.matrixWorldNeedsUpdate=true
    pad.position.set(target,floorAt(x)!+.024,0)
    material.color.set(g.dim?0x30ebbd:g.lit?0xff5029:0xffd17a)
    material.opacity=g.dim?.07:g.lit?.30:.19
  }
}

export function quay(renderer:T.WebGLRenderer,refresh:()=>void){
  const scene=new T.Scene(),camera=new T.OrthographicCamera(-9,9,5,-5,.05,70)
  const settings=getSettings()
  const reduced=matchMedia('(prefers-reduced-motion: reduce)').matches
  const water=river(scene,refresh),reed=banks(scene,settings.quality==='low')
  const sun=new T.DirectionalLight(0xffdaac,2.12)
  sun.position.set(5,5,5)
  const rim=new T.DirectionalLight(0xffbf7c,3.1)
  rim.position.set(3,4,-6)
  scene.add(sun,rim,new T.HemisphereLight(0xb4eaff,0x9d7377,1.15))
  const blocks=docks.map(([a,b,h],i)=>{
    const dock=group(scene,a,h,0)
    landing(dock,b-a,91+i)
    return dock
  })
  const raft=group(scene)
  const lampsOnDeck=[flat(cream),flat(cream)]
  box(raft,cedar,3.25,.09,.09,1.8,.69,-.66)
  const halos:T.Sprite[]=[]
  landing(raft,ferryWidth,723,true)
  for(const h of [-.38,-.46])box(scene,0x443246,10,.055,.055,53.5,h,.5)
  for(const s of [-1,1]){
    const x=ferryWidth/2+s*1.59
    box(raft,brass,.089,1.03,.089,x,.52,-.66)
    const bulb=x-s*.49
    box(raft,brass,.59,.07,.09,x-s*.23,1.036,-.66)
    orb(raft,lampsOnDeck[s>0?1:0],.099,.132,.099,bulb,1.17,-.66)
    cyl(raft,slate,.059,.086,bulb,1.32,-.66,.139)
    halos.push(glow(raft,bulb,1.16,-.52,.91,0x7cffcc,.78))
    for(const h of [-.38,-.46]){
      hoop(raft,brass,.145,.036,x,h,.603)
      cyl(raft,ink,.133,.213,x,h,.51).rotation.x=Math.PI*.5
    }
  }
  const kiosks=stops.map(({x},i)=>{
    const k=group(scene,x,floorAt(x)!,-2.2)
    booth(k,i)
    return k
  })
  const spots=lamps.map(x=>searchlight(scene,x))
  const signal=group(scene)
  for(const a of [-1,1])box(signal,flat(0xffed89),.258,.055,.092,.086*a,0,0,0,0,a*.59)
  glow(signal,0,0,0,1,0xffb52e,.61)
  const shadow=plane(scene,new T.MeshBasicMaterial({map:canvas(128,128,c=>{
    const grad=c.createRadialGradient(64,64,0,64,64,60)
    grad.addColorStop(0,'#070517ef');grad.addColorStop(1,'#06051900')
    c.fillStyle=grad;c.fillRect(0,0,128,128)
  }),transparent:true,depthWrite:false}),1.66,.98,0,0,0)
  // Bind scenery once. Keep skinned characters out of the merge.
  const release=bind(scene)
  const actor=new CharacterRig('civilian',1)
  const light=glow(scene,0,0,-.65,3.1,0xffcc78,.34)
  scene.add(actor.root)
  let focus=0,lastY=0,air=false,first=true
  const ground=()=>lastY
  return {
    render(g:CrossingRun,dt:number,page:Page|null){
      const el=renderer.domElement,aspect=el.width/Math.max(1,el.height)
      const close=page==='call'||page==='gate'||page==='intro'||page==='end'
      const wide=aspect>1.22&&el.clientWidth>740
      const h=close?(wide?2.62:3.55):Math.max(7.6,Math.min(12.6,6.1/aspect)),w=h*aspect
      const desired=g.x+(close?w*(wide?.274:.025):Math.min(w*(aspect<.8?.226:.164),2.45))
      if(first||close||Math.abs(desired-focus)>w*.44||g.after>0)focus=desired
      first=false
      focus+=(desired-focus)*(1-Math.exp(-10*dt))
      const y=close?g.y+(wide?1.19:.61):h*(aspect<.9?.181:.174)+.24
      camera.left=-w/2;camera.right=w/2;camera.top=h/2;camera.bottom=-h/2
      camera.position.set(focus,4.1+y,23)
      camera.lookAt(focus,y,0)
      camera.updateProjectionMatrix()
      water.frame(reduced?0:g.time,aspect,focus)
      reed(reduced?0:g.time,g.x,focus,w,!reduced&&air&&g.grounded)
      blocks.forEach((d,i)=>d.visible=docks[i][0]<focus+w/2+1&&docks[i][1]>focus-w/2-1)
      kiosks.forEach(k=>k.visible=Math.abs(k.position.x-focus)<w/2+4)
      for(const update of spots)update(g)
      raft.position.set(g.ferry-ferryWidth*.5,.15,0)
      lampsOnDeck[0].color.set(g.ferry<50.82?0x68ffbe:0xd65d36)
      lampsOnDeck[1].color.set(g.ferry>56.18?0x68ffbe:0xd65d36)
      halos[0].visible=g.ferry<50.82;halos[1].visible=g.ferry>56.18
      signal.visible=!close
      signal.position.set(g.target.x,floorAt(g.target.x)!+2.09+(reduced?0:.082*Math.sin(g.time*4.8)),.22)
      lastY=g.aboard?.15:floorAt(g.x)??-2
      shadow.visible=lastY>=0
      shadow.position.set(g.x,lastY+.023,0)
      const speed=close?0:Math.abs(g.vx)
      actor.root.position.set(g.x,g.y,0)
      light.position.set(g.x,g.y+1.07,-.69)
      actor.listen(page==='call')
      actor.setDocument(page==='gate')
      if(page==='gate')actor.readSlip()
      actor.update(dt,speed,close?(page==='call'?.55:.29):g.facing*(speed>.2?1.49:1.09),
        close?'idle':!g.grounded?'vault':speed>.25?'run':'idle','healthy',0,false,false,0,close?undefined:g.gait,ground)
      air=!g.grounded
      renderer.setRenderTarget(null)
      renderer.render(scene,camera)
    },
    dispose(){
      scene.remove(actor.root);actor.dispose()
      water.dispose();release();disposeSet(scene)
    }
  }
}
