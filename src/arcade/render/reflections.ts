import {texture,type Picture} from '../../engine/render'
import {footprint} from './receivers'
import {type Ctx,rect} from './pixel'
import {basis} from './projection'
import {exposedAt,surfaces,lampReaches,receivers} from '../surface'
import {BLOCKS} from '../../world/MapData'
import {inside} from '../../world/Levels'
import {prop} from './fixtures'
import type {Prop} from '../models'
import type {Point} from '../../core/Pursuit'

// A dry verge can separate the object from its reflection. Test the
// projected footprint against wet ground, then clip in destination space.
const streets=['cobble','metal','concrete'] as const
export function nearStreet(p:Point,r:number){
  return !!exposedAt(p.x,p.z)&&streets.some(m=>receivers(m).some(b=>inside(b,p.x,p.z,r)))
}

function onStreet(c:Ctx,x:number,z:number,r:number,paint:(glint:number)=>void){
  for(const m of streets){
    c.save()
    if(footprint(c,x,z,r,m))paint(surfaces[m].glint)
    c.restore()
  }
}

function screenAxes(c:Ctx){
  const {xx,xz,yx,yz}=basis
  c.transform(yz*.08,-yx*.08,-xz*.08,xx*.08,0,0)
}

// Stop at the first solid surface, not at a change of ground material.
function clearRun(x:number,z:number,end:number){
  for(let d=1;d<=end;d+=2){
    const m=exposedAt(x-basis.xz*d/200,z+basis.xx*d/200)
    if(!m||m==='water')return d-1
  }
  return end
}

export function wetFixture(c:Ctx,p:Point,kind:Prop,state=0,turn=0){
  const {x,z}=p
  if(!nearStreet(p,kind==='pole'?5:3))return
  const pic=prop(kind,state,turn,undefined,true)
  const end=clearRun(x,z,pic.h+pic.top)
  if(end<=0)return
  const start=Math.max(0,-pic.top),img=texture(pic)
  onStreet(c,x,z,end*1.4+pic.w,(glint)=>{
    screenAxes(c)
    // Adjacent strips with equal opacity share one source rectangle.
    const bottom=Math.min(pic.h,end-pic.top)
    let j=start
    while(j<bottom){
      const y=j+pic.top,limit=y<12?12:y<27?27:Infinity
      const h=Math.min(4*Math.ceil((limit-y)/4),bottom-j)
      c.globalAlpha=glint*(y<12?.55:y<27?.44:.34)
      c.drawImage(img,0,j,pic.w,h,pic.left,y,pic.w,h)
      j+=h
    }
  })
}

// The lamp, obstacles and receiving planes are fixed while the camera
// translates. Cache only the visible ray, never the animated highlights.
const rays=new Map<string,number>()
let layout=BLOCKS,angle=NaN
function visibleRay(x:number,z:number,reach:number,width:number){
  if(layout!==BLOCKS||angle!==basis.angle){
    rays.clear();layout=BLOCKS;angle=basis.angle
  }
  const key=x+','+z+','+reach+','+width
  const cached=rays.get(key)
  if(cached!==undefined)return cached
  const source={x,z}
  let end=nearStreet(source,(reach*1.4+width)/16)?clearRun(x,z,reach):0
  for(let j=1;j<end;j++){
    if(!lampReaches(source,x-basis.xz*j/200,z+basis.xx*j/200)){end=j;break}
  }
  if(rays.size>=256)rays.clear()
  rays.set(key,end)
  return end
}

// Only the vertical extent of the reflection is screen-aligned. Lay the
// broken highlights along the grain of the receiving surface in map space.
export function reflection(c:Ctx,x:number,z:number,height:number,t:number,hue:string,seed:number,width:number){
  const length=height*12,reach=length+width*.8
  const alongX=basis.xx*basis.xx/292
  const end=visibleRay(x,z,reach,width)
  if(end<=1)return
  onStreet(c,x,z,reach*1.4+width,glint=>{
    for(let j=1;j<end;j++){
      const u=-basis.xz*.08*j,v=basis.xx*.08*j
      const wx=x+u/16,wz=z+v/16
      const wave=Math.sin(wx*5+wz*16+seed+t*1.9)+.68*Math.sin(wx*17-wz*9-t*2.4)
      if(wave<-.47)continue
      const peak=Math.abs(j-length)<width*.42
      const r=width*(peak?.55:.29+wave*.13)
      // Cross-fade the two paving axes as each becomes edge-on.
      const offset=wave*width*.21,gain=glint*(peak?.68:wave>.61?.42:.2)
      if(alongX>.04){
        c.globalAlpha=gain*alongX
        rect(c,u+offset-r,v,r*2,1,hue)
        if(wave>.22)rect(c,u+offset-.48*r,v,r,1,'#fff3b7')
      }
      if(alongX<.96){
        c.globalAlpha=gain*(1-alongX)
        rect(c,u,v+offset-r,1,r*2,hue)
        if(wave>.22)rect(c,u,v+offset-.48*r,1,r,'#fff3b7')
      }
    }
  })
}

// Preserve the receiver clip in device space. Use distance from the boot
// rather than the changing bounds of a pose to address the wet patches.
export function wetPortrait(c:Ctx,p:Picture,actor:Point,t:number,rise:number){
  const {x,z}=actor,{xx,xz}=basis
  const reach=clearRun(x,z,rise-p.top*.5)
  if(reach<=0)return
  onStreet(c,x,z,reach*1.4+p.w*.5,glint=>{
    screenAxes(c)
    const alpha=.48*glint,img=texture(p)
    c.translate(0,Math.round(2*rise)*.5)
    c.scale(.5,-.5)
    for(let row=0;row>p.top;row-=4){
      const d=rise-row*.5
      const wx=x-xz*d/200,wz=z+xx*d/200
      if(d>reach)break
      const k=Math.min(1,-row/84)
      const ripple=Math.sin(t*2.2+wx*8+wz*13)*k
      const y=Math.max(p.top,row-(ripple>.28?2:4))
      const h=Math.min(row-y,p.h+p.top-y)
      if(h<=0)continue
      c.globalAlpha=alpha*(k<.35?1:k<.72?.72:.46)
      c.drawImage(img,0,y-p.top,p.w,h,p.left+Math.round(ripple*3),y,p.w,h)
    }
  })
}
