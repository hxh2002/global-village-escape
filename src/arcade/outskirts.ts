import {type Ctx,oval,rect,line} from './pixel'
import {type Stage} from './stack'
import {prop,type Prop} from './fixtures'
import {point,sy,basis} from './projection'
import {pool} from './lighting'
import {plane} from './surface'
import {dice} from './city'

type Scenery={kind:Prop;x:number;z:number;size:number;turn:number;variant:number}
const objects:Scenery[]=[],rand=dice(502)
function place(kind:Prop,x:number,z:number,size:number,turn=0,variant=0){
  objects.push({kind,x,z,size,turn,variant})
}
// All solid scenery is outside the collision limits. Keep the two gates
// readable from the reverse view and leave clear gaps for the railway.
for(let z=-46;z>=-68;z-=4)for(let x=-62;x<66;x+=3)
  place('cedar',x+rand(3),z+rand(3),.136+rand(5)*.016)
for(let x=-50;x<55;x+=8){
  place('shed',x,-40+rand(3),.19,0,rand(3))
  if(x%3)place('cargo',x+1,-35,.14,0,rand(2))
  else place('signal',x,-34,.135,0,1)
}
for(const d of [-1,1]){
  for(let z=-42;z<28;z+=3)for(let i=0;i<5;i++){
    if(Math.abs(z)<4||Math.abs(z+25)<2)continue
    place('cedar',d*(46+i*3+rand(3)),z+rand(3),.14+rand(4)*.018)
  }
  for(let z=-21;z<=26;z+=6){
    if(Math.abs(z)<4)continue
    place('cargo',d*44,z,.16,Math.PI/2,rand(2))
    if(z<0)place('cargo',d*44,z+3.3,.16,Math.PI/2,rand(2))
    else place('reeds',d*41,z+1.5,.145)
  }
  for(let z=-25;z<29;z++){
    if(d===1&&Math.abs(z)<3)continue
    place(z%9?'barrier':'bollard',40*d,z,.064,Math.PI/2)
  }
  for(const z of [-27.4,-23.6])place('signal',d*39.9,z,.14,0,1)
  for(const z of [-3.4,3.4])place('signal',d*42,z,.125,Math.PI/2,1)
}
for(const x of [-36,-19,-7,10,27,39]){
  place('pier',x,31.4,.14)
  place('skiff',x+(x>0?-3.5:3.5),34,.127,.13*(rand(5)-2))
  for(let i=0;i<4;i++)place('reeds',x+2+i*.95,29.7+rand(6)*.1,.125)
}
for(let x=-56;x<60;x+=6)place('buoy',x,38+rand(6),.105,0,rand(2))

// Extend the two transport corridors into the tree line. The track does
// not end at the edge of the ground texture when the camera turns.
export function beyond(c:Ctx){
  c.save()
  c.transform(basis.xx/16,basis.yx/16,basis.xz/16,basis.yz/16,0,0)
  rect(c,-1300,-1280,2600,1744,'#10283e')
  for(const d of [-1,1]){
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

export function outskirts(c:Ctx,stage:Stage,t:number,visible:(x:number,y:number,r:number)=>boolean,
  powered:boolean,dust:boolean,overhead:(()=>void)[]){
  function draw(p:Scenery){
    const {kind,x,z,turn,size,variant}=p
    const floats=kind==='skiff'||kind==='buoy'
    const height=z>29?-1.4+(floats?.105*Math.sin(t*2.35+x*.79):0):0
    const [u,v]=point(x,z,height)
    if(!visible(u,v,kind==='cedar'?65:75))return
    const depth=sy(x,z)+height*12
    const state=kind==='signal'&&powered?0:variant
    const img=prop(kind,state,turn,size)
    if(floats||z<29&&kind!=='barrier'){
      const a=kind==='skiff'?34:kind==='shed'?45:kind==='cedar'?24:10
      c.save();plane(c,u,v+2)
      oval(c,0,0,a,Math.floor(a*.48),'#040f2e8f')
      c.restore()
    }
    stage.put(img,u,v,depth)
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
    if(floats||kind==='pier'){
      const hue=kind!=='buoy'?'#ffaa58':state?'#68efdf':'#fc6f91'
      const a=kind==='buoy'?7:21
      c.save();plane(c,...point(x,z,-1.4))
      pool(c,0,7,a*1.5,a,hue+'3c')
      for(let j=0;j<12;j++){
        const offset=Math.sin(j*2.1+t*2.75+z)*a*.42
        const length=(1-j/14)*(.5+.35*Math.sin(t*3+j*5))*a
        rect(c,offset-length*.5,5+j*2,length,1,hue+(j<6?'7b':'40'))
      }
      if(kind==='skiff'){
        for(let j=0;j<3;j++){
          const q=(t*.43+j/3)%1
          c.globalAlpha=.48*(1-q)
          for(let n=0;n<32;n++){
            const a=n*Math.PI/16
            rect(c,Math.cos(a)*(18+q*31),Math.sin(a)*(8+q*15),2+Math.abs(Math.sin(a))*3,1,'#87dffd')
          }
          c.globalAlpha=1
        }
      }
      c.restore()
    }
    if(kind==='signal'||kind==='buoy'){
      const y=kind==='signal'?(20+state*5)*size*12:8*size*12
      const color=(kind==='signal'?state:!state)?'#ff525d':'#56ffe2'
      overhead.push(()=>{
        if(stage.covered(u,v-y,depth+y+9))return
        const k=.55+.4*Math.sin(t*3.1+x*.4+z)
        pool(c,u,v-y,10+k*7,11+k*6,color+'80')
      })
    }
  }
  for(const obj of objects)draw(obj)
  // A ferry beyond the channel markers, with a trailing double wake.
  const x=(t*2.7+49)%132-66
  const [u,v]=point(x,46,-1.42)
  if(visible(u,v,160)){
    for(const d of [-1,1])for(let i=0;i<14;i++){
      const q=i*.38+t*.9%1
      line(c,...point(x-2-q,46+d*(.4+q*.34),-1.4),...point(x-2.3-q,46+d*(.5+q*.34),-1.4),'#7ad9ed65')
    }
    draw({kind:'skiff',x,z:46,turn:0,size:.17,variant:0})
  }
}
