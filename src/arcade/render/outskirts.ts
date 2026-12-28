import {breeze} from './climate'
import {type Ctx,oval,rect,line} from './pixel'
import type {Stage} from '../../engine/render'
import {prop} from './fixtures'
import type {Prop} from '../models'
import {point,sy,basis} from './projection'
import {pool} from './lighting'
import {plane} from './projection'
import {rgb,fixture,mount,siteVariant} from '../models'
import {type Canal,bankDepth} from './water'
import {waterLevel} from '../surface'
import {FENCE_SEGMENTS,WORLD} from '../../world/MapData'
import {dice} from '../../engine/random'

type Scenery={kind:Prop;x:number;z:number;size:number;turn:number;variant:number}
const objects:Scenery[]=[],rand=dice(502)
function place(kind:Prop,x:number,z:number,size:number,turn=0,variant=0){
  if(kind==='skiff'||kind==='reeds'||kind==='pier')variant=siteVariant(x,z,kind)
  objects.push({kind,x,z,size,turn,variant})
}
// All solid scenery is outside the collision limits. Keep the two gates
// readable from the reverse view and leave clear gaps for the railway.
for(let x=-50;x<55;x+=8){
  place('shed',x,-40+rand(3),.19,0,rand(3))
  if(x%3)place('cargo',x+1,-35,.14,0,rand(2))
  else place('signal',x,-34,.135,0,1)
}
for(const d of [-1,1]){
  for(let z=-21;z<=26;z+=6){
    if(Math.abs(z)<4)continue
    place('cargo',d*44,z,.16,Math.PI/2,rand(2))
    if(z<0)place('cargo',d*44,z+3.3,.16,Math.PI/2,rand(2))
    else place('reeds',d*41,z+1.5,.145)
  }
  for(const z of [-27.4,-23.6])place('signal',d*41.2,z,.14,0,1)
  for(const z of [-3.4,3.4])place('signal',d*42,z,.125,Math.PI/2,1)
}
// Place complete rail spans, including the half pitch beside each gate.
// The southern edge has its own lower rail, reflected in the canal.
for(const [x0,z0,x1,z1] of FENCE_SEGMENTS){
  if(z0===WORLD.south&&z1===z0)continue
  const length=Math.hypot(x1-x0,z1-z0),count=Math.ceil(length/1.92)
  for(let i=0;i<count;i++){
    const k=(i+.5)/count
    place('fence',x0+(x1-x0)*k,z0+(z1-z0)*k,length/count/16,z0===z1?0:Math.PI/2,i%5===0?1:0)
  }
}
for(const x of [-36,-19,-7,10,27,39]){
  place('pier',x,31.4,.14)
  place('skiff',x+(x>0?-3.5:3.5),34,.127,.13*(rand(5)-2))
  for(let i=0;i<4;i++)place('reeds',x+2+i*.95,29.7+rand(6)*.1,.125)
}
for(let x=-56;x<60;x+=6)place('buoy',x,38+rand(6),.105,0,rand(2))

// Extend the two transport corridors into the tree line. The track does
// not end at the edge of the ground texture when the camera turns.
export function beyond(c:Ctx,market=false){
  c.save()
  c.transform(basis.xx/16,basis.yx/16,basis.xz/16,basis.yz/16,0,0)
  rect(c,-1300,-1280,2600,1744,'#10283e')
  if(!market)for(const d of [-1,1]){
    const x=d>0?640:-1300
    rect(c,x,-44,660,88,'#1d3452')
    rect(c,x,-427,660,42,'#101f39')
    for(let i=x;i<x+660;i+=12){
      rect(c,i,-425,5,36,'#61445a')
      if((i-x)%24===0)rect(c,i,-1,13,2,'#b5916e')
    }
    for(const y of [-418,-394,-42,40])rect(c,x,y,660,2,'#7586a4')
  }
  rect(c,-960,-526,1920,40,'#182f47')
  for(let i=-960;i<960;i+=22)rect(c,i,-521,14,2,'#97736b')
  c.restore()
}

// The ferry keeps its original berth seed for its entire crossing.
const ferrySeed=siteVariant(-66,46,'skiff')
export function* prepareShore(){
  for(const o of objects)if(Math.abs(o.x)<12&&o.z>29&&(o.kind==='skiff'||o.kind==='pier')){
    prop(o.kind,o.variant,o.turn,o.size)
    yield
  }
  prop('skiff',ferrySeed,0,.17)
  yield
}
const ferryX=(t:number)=>(t*2.7+49)%132-66

export function outskirts(c:Ctx,stage:Stage,canal:Canal,t:number,visible:(x:number,y:number,r:number)=>boolean,
  powered:boolean,dust:boolean,market=false){
  function draw(p:Scenery){
    const {kind,x,z,turn,size,variant}=p
    if(market&&(kind==='shed'||kind==='cargo'||kind==='signal'))return
    const floats=kind==='skiff'||kind==='buoy'
    const height=z>29?waterLevel+(floats?.105*Math.sin(t*2.35+x*.79):0):0
    const [u,v]=point(x,z,height)
    if(!visible(u,v,75))return
    const depth=sy(x,z)+height*12
    const state=kind==='signal'&&powered?0:variant
    const img=prop(kind,state,turn,size)
    if(z<29&&kind!=='fence'){
      const a=kind==='shed'?45:10
      c.save();plane(c,u,v+2)
      oval(c,0,0,a,Math.floor(a*.48),'#040f2e8f')
      c.restore()
    }
    const sway=kind==='reeds'&&dust?breeze(t)*Math.sin(t*1.9+z*.37+x*.46)*1.45:0
    stage.put(img,u,v,depth,1,sway,Infinity,z>29?bankDepth:undefined)
    if(kind==='shed'){
      pool(c,u,v,51,29,'#ff935b45')
      if(dust)for(let j=0;j<5;j++){
        const q=(t*.28+j*.2+x+100)%1
        const [a,b]=point(x-2+q*1.6,z+.35,4.3+q*2.7)
        c.globalAlpha=.22*(1-q)
        oval(c,a,b,Math.round(3+q*6),Math.round(2+q*4),'#8bb8d6')
        c.globalAlpha=1
      }
    }
    if(z>29){
      canal.stamp(fixture(kind,state),x,z,size,turn,height,sway)
      if(kind==='skiff'||kind==='pier'){
        const lamp=(a:number,b:number)=>{
          const lx=x+(a*Math.cos(turn)+b*Math.sin(turn))*size
          const lz=z+(b*Math.cos(turn)-a*Math.sin(turn))*size
          const h=height+mount(kind,size)
          stage.glint(...point(lx,lz,h),basis.depth(lx,lz,h)+5,11,0xff972f)
          stage.illuminate(...point(lx,lz,h),basis.depth(lx,lz,h),29,0xc36420)
        }
        if(kind==='pier'){lamp(-7,15);lamp(6,15)}
        else{lamp(-7,0);lamp(13,0)}
      }
    }
    if(kind==='signal'||kind==='buoy'){
      const y=kind==='signal'?(20+state*5)*size*12:8*size*12
      const color=(kind==='signal'?state:!state)?'#ff525d':'#56ffe2'
      const k=.55+.4*Math.sin(t*3.1+x*.4+z)
      stage.glint(u,v-y,depth+y+9,7+k*5,rgb(color))
    }
  }
  for(const obj of objects)draw(obj)
  // A ferry beyond the channel markers, with a trailing double wake.
  const x=ferryX(t)
  draw({kind:'skiff',x,z:46,turn:0,size:.17,variant:ferrySeed})
}

// The moorings heave in place. Only the passing ferry leaves a V wake.
export function wakes(c:Ctx,t:number,visible:(x:number,y:number,r:number)=>boolean){
  for(const p of objects){
    if(p.kind!=='skiff'&&p.kind!=='buoy')continue
    const [u,v]=point(p.x,p.z,waterLevel)
    if(!visible(u,v,62))continue
    c.save();plane(c,u,v);c.rotate(-p.turn)
    const skiff=p.kind==='skiff',width=skiff?38:7,height=skiff?15:6
    oval(c,0,0,width,height,'#07163666')
    for(let j=0;j<2;j++){
      const q=(t*.54+j*.5+p.z*.71)%1
      c.globalAlpha=.68*(1-q)
      for(let n=0;n<36;n++){
        const a=n*Math.PI/18
        if(Math.sin(n*5+q*4+p.x)<-.22)continue
        rect(c,Math.cos(a)*(width+q*15),Math.sin(a)*(height+q*10),skiff?4:2,1,'#9ceaff')
      }
    }
    c.restore()
  }
  const x=ferryX(t)
  if(!visible(...point(x,46,waterLevel),160))return
  for(const d of [-1,1])for(let i=0;i<18;i++){
    const q=(i+t*3%1)*.38
    line(c,...point(x-2-q,46+d*(.6+q*.34),waterLevel),
      ...point(x-2.3-q,46+d*(.7+q*.34),waterLevel),i<8?'#acfcffaf':'#7ad9ed65')
  }
}
