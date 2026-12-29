import * as T from 'three'
import {bind,box,canvas,cyl,disposeSet,flat,glow,group,hoop,orb,plane,rng,stroke} from '../cinema/Workshop'
import {dirs,inspect,plans,rotate,type BoardSave} from './Switchboard'
import {diorama} from './Diorama'

const jet=0x0a1621,iron=0x25384a,copper=0xb86939,gold=0xfac176,seam=0x512a26
const {PI,sin,cos}=Math
function disk(parent:T.Group|T.Scene,mat:T.Material|number,r:number,x:number,y:number,z:number,depth=.06){
  return cyl(parent,mat,r,depth,x,y,z).rotateX(PI/2)
}
function gear(parent:T.Group,x:number,y:number,r:number){
  const wheel=group(parent,x,y,-.79)
  hoop(wheel,seam,r,.16,0,0,0)
  hoop(wheel,copper,r-.12,.05,0,0,.12)
  for(let i=0;i<32;i++){
    const a=i*PI/16
    box(wheel,copper,.128,.28,.13,-r*sin(a),r*cos(a),.04,0,0,a)
    if(i%4===0)box(wheel,iron,.14,r,.11,-r*.5*sin(a),r*.5*cos(a),0,0,0,a)
  }
  disk(wheel,copper,.21,0,0,.13)
  return wheel
}
function forge(scene:T.Scene,step:number){
  const random=rng(719)
  const base=group(scene)
  box(base,0x112032,48,24,.07,0,0,-2)
  // Recessed windows and heavy flanged pipes at the sides of the cabinet.
  const gears:T.Group[]=[]
  for(const s of [-1,1]){
    for(let j=0;j<5;j++){
      const x=s*(3.6+j*1.27)
      box(base,0x183545,1.26,14,.11,x,0,-1.84)
      for(let k=0;k<7;k++){
        box(base,flat(k>3?0xf0ac5a:0x457276),1.16,.84,.04,x,k-2.3,-1.74)
        for(let b=0;b<2;b++)box(base,iron,.034,1,.052,x+(b-.5)*.38,k-2.3,-1.66)
      }
      box(base,jet,.117,12,.15,x+.63,0,-1.5)
    }
    for(let j=0;j<4;j++){
      const x=s*(3.3+j*.46)
      cyl(base,j%2?iron:seam,.189,13,x,0,-1.3)
      for(let k=-4;k<=4;k+=2){
        cyl(base,copper,.207,.074,x,k+j*.31,-1.3)
        cyl(base,jet,.212,.044,x,k+.049+j*.31,-1.3)
      }
    }
    glow(base,s*4,2.76,-1.56,6,0xffad52,.6)
    gears.push(gear(base,s*3.68,-1.4,1.43),gear(base,s*3.26,.98,.935))
    box(base,iron,5.9,.23,.39,0,s*2.71,0)
    box(base,iron,.24,5.38,.33,s*2.71,0,0)
    for(const h of [2.57,2.82]){
      box(base,copper,5.66,.035,.052,0,s*h,.2)
      box(base,copper,.035,5.66,.052,s*h,0,.2)
    }
    for(let i=-5;i<=5;i++){
      for(const [x,y] of [[i*.54,s*2.7],[s*2.7,i*.54]]){
        disk(base,gold,.045,x,y,.214)
        box(base,seam,.013,.071,.015,x,y,.249,0,0,random()*PI)
      }
    }
    for(let j=0;j<6;j++){
      box(base,iron,13,.36,.28,0,s*(3.36+j*.417),-1.03)
      box(base,jet,13,.03,.28,0,s*(3.54+j*.417),-.99)
    }
  }
  box(base,jet,5.4,5.42,.14,0,0,-.135)
  const n=plans[step].n,size=5/n
  const liveColor=[0x85ffee,0xffdf6c,0xafffc1][step]
  const lit=flat(liveColor),off=flat(0xbc7447)
  const tile=(i:number)=>[(i%n+.5-n/2)*size,(n/2-Math.floor(i/n)-.5)*size]
  const rotors=plans[step].goal.map((mask,i)=>{
    const [x,y]=tile(i)
    const seat=group(base,x,y,0)
    seat.scale.set(size,size,.92)
    box(seat,mask?0x264352:0x14283a,.978,.978,.088)
    box(seat,mask?0x152637:0x1a3040,.927,.927,.045,0,0,.048)
    for(const s of [-1,1])for(const t of [-1,1]){
      disk(seat,mask?copper:iron,.025,s*.415,t*.415,.08)
    }
    const rotor=group(seat,0,0,.1)
    const glass:T.Mesh[]=[]
    if(!mask){
      // Cast-iron grille with brass station rosette.
      for(let j=-3;j<=3;j++)box(seat,jet,.74-.041*Math.abs(j),.052,.026,0,j*.108,.086)
      disk(seat,iron,.167,0,0,.116)
      hoop(seat,0x775139,.131,.013,0,0,.153)
      for(let j=0;j<3;j++)box(seat,0x775139,.022,.163,.043,0,0,.156,0,0,j*PI/3)
    }else{
      disk(rotor,jet,.399,0,0,.01)
      hoop(rotor,copper,.395,.019,0,0,.055)
      hoop(rotor,iron,.338,.013,0,0,.056)
      for(let j=0;j<32;j++){
        const a=j*PI/16
        box(rotor,j%4?copper:gold,.011,j%4?.04:.074,.015,-.366*sin(a),.366*cos(a),.062,0,0,a)
      }
      dirs.forEach((bit,d)=>{
        if(!(mask&bit))return
        const arm=group(rotor)
        arm.rotation.z=-d*PI/2
        cyl(arm,copper,.117,.495,0,.249,.136)
        for(const k of [.204,.412,.468])cyl(arm,gold,.13,.043,0,k,.135)
        box(arm,seam,.132,.498,.024,0,.249,.263)
        glass.push(box(arm,off,.082,.5,.024,0,.25,.28))
      })
      disk(rotor,seam,.188,0,0,.193,.165)
      disk(rotor,gold,.154,0,0,.27)
      disk(rotor,jet,.119,0,0,.3)
      glass.push(disk(rotor,off,.085,0,0,.34))
      orb(rotor,flat(0xffefd0),.023,.012,.004,-.029,.031,.375)
    }
    const light=mask?glow(rotor,0,0,.41,1.05,liveColor,.53):null
    return {rotor,glass,light,angle:0,mask}
  })
  const ends=[plans[step].inlet,...plans[step].outlets].map((index,i)=>{
    const [x,y]=tile(index),s=i?1:-1
    const end=group(base,x+s*size/2,y,.22)
    box(end,seam,.81,.31,.18,s*.39,0,0)
    const line=box(end,off,.8,.089,.08,s*.39,0,.112)
    disk(end,gold,.185,s*.62,0,.15)
    const eye=disk(end,off,.135,s*.62,0,.193)
    const halo=glow(end,s*.62,0,.25,1.37,liveColor,.79)
    return {index,eye,line,halo}
  })
  const plate=canvas(512,84,g=>{
    g.fillStyle='#281812';g.fillRect(0,0,512,84)
    g.strokeStyle=g.fillStyle='#ffdb9d';g.lineWidth=3;g.strokeRect(5,5,502,74)
    g.font='bold 43px serif';g.textAlign='center'
    g.fillText(['引　水　／　Ⅰ','道　岔　／　Ⅱ','复　电　／　Ⅲ'][step],256,58)
  })
  plane(base,new T.MeshBasicMaterial({map:plate}),2.07,.34,0,2.712,.275).rotation.x=0
  const sweeps=Array.from({length:3},(_,i)=>{
    const needle=group(base,(i-1)*1.36,-3.42,-.43)
    disk(base,jet,.512,needle.position.x,-3.42,-.63)
    disk(base,0xb78251,.454,needle.position.x,-3.42,-.57)
    hoop(base,copper,.455,.034,needle.position.x,-3.42,-.513)
    for(let k=-5;k<=5;k++){
      const a=k*.325
      box(base,jet,.027,k%2?.063:.097,.021,needle.position.x-.36*sin(a),-3.42+.36*cos(a),-.49,0,0,a)
    }
    stroke(needle,seam,.021,[[0,-.064,0],[0,.121,0],[0,.336,0]])
    disk(needle,jet,.061,0,0,.015)
    return needle
  })
  const animate=diorama(base,step)
  const release=bind(base)
  return {rotors,gears,sweeps,ends,off,lit,animate,dispose(){
    scene.remove(base);release();disposeSet(base);lit.dispose();off.dispose()
  }}
}
export function engineRoom(renderer:T.WebGLRenderer,target:HTMLElement){
  const scene=new T.Scene()
  const camera=new T.OrthographicCamera(-6,6,4,-4,.1,28)
  camera.position.z=13
  const lamp=new T.DirectionalLight(0xffdca2,2.43)
  lamp.position.set(-3,5,4)
  const fill=new T.DirectionalLight(0x82c6ff,1.64)
  fill.position.set(5,-2,2)
  scene.add(lamp,fill,new T.AmbientLight(0xffddc2,.82))
  const still=matchMedia('(prefers-reduced-motion: reduce)').matches
  let stage=-1,desk:ReturnType<typeof forge>|undefined
  let last:BoardSave|undefined,t=0,level=0,done=false
  return {
    frame(b:BoardSave,dt:number){
      const first=b.step!==stage
      if(first){desk?.dispose();desk=forge(scene,b.step);stage=b.step}
      const {rotors,gears,ends,off,lit,sweeps}=desk!
      if(last!==b){
        const flow=inspect(plans[b.step],b.tiles)
        done=flow.done
        level=flow.connected.size/flow.total
        rotors.forEach((r,i)=>{
          if(!r.mask)return
          const power=flow.connected.has(i)
          for(const m of r.glass)m.material=power?lit:off
          for(let j=0;j<3&&r.mask!==b.tiles[i];j++){
            r.mask=rotate(r.mask);r.angle-=PI*.5
          }
          if(first||still)r.rotor.rotation.z=r.angle
        })
        ends.forEach(({index,eye,line,halo},i)=>{
          const on=!i||flow.live.includes(index)
          eye.material=line.material=on?lit:off;halo.visible=on
        })
        last=b
      }
      if(!still)t+=dt
      desk!.animate(t,level,done,still)
      for(const r of rotors){
        r.rotor.rotation.z+=(r.angle-r.rotor.rotation.z)*(1-Math.exp(-23*dt))
        if(r.light){
          r.light.visible=r.glass[0].material===lit
          r.light.material.opacity=.4+.16*sin(4*t+r.rotor.parent!.position.x)
        }
      }
      gears.forEach((g,i)=>g.rotation.z=(i%2?-.246:.16)*t)
      sweeps.forEach((s,i)=>s.rotation.z=1.37-2.74*level+.052*sin(3.5*t+i*2))
      const rect=target.getBoundingClientRect(),view=renderer.domElement.getBoundingClientRect()
      const scale=5/Math.max(1,rect.width)
      camera.left=(view.left-rect.left)*scale-2.5;camera.right=camera.left+view.width*scale
      camera.top=(rect.top-view.top)*scale+2.5;camera.bottom=camera.top-view.height*scale
      camera.updateProjectionMatrix()
      renderer.setRenderTarget(null)
      renderer.render(scene,camera)
    },
    dispose(){desk?.dispose()}
  }
}
