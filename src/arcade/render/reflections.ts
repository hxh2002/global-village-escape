import {texture,type Picture} from '../../engine/render'
import {footprint} from './receivers'
import {type Ctx,rect} from './pixel'
import {basis} from './projection'
import {exposedAt,surfaces,lampReaches,type Material} from '../surface'
import type {Point} from '../../core/Pursuit'

// Only the vertical extent of the reflection is screen-aligned. Lay the
// broken highlights along the grain of the receiving surface in map space.
export function reflection(c:Ctx,x:number,z:number,height:number,t:number,hue:string,seed:number,width:number){
  const m=exposedAt(x,z)
  if(!m||m==='water'||!surfaces[m].glint)return
  const length=height*12,reach=length+width*.8
  const source={x,z},alongX=basis.xx*basis.xx/292
  c.save()
  if(!footprint(c,x,z,reach*1.4+width,m)){c.restore();return}
  for(let j=1;j<reach;j++){
    const u=-basis.xz*.08*j,v=basis.xx*.08*j
    const wx=x+u/16,wz=z+v/16
    if(exposedAt(wx,wz)!==m||!lampReaches(source,wx,wz))break
    const wave=Math.sin(wx*5+wz*16+seed+t*1.9)+.68*Math.sin(wx*17-wz*9-t*2.4)
    if(wave<-.47)continue
    const peak=Math.abs(j-length)<width*.42
    const r=width*(m==='metal'?.78:peak?.41:.24+wave*.13)
    // Cross-fade the two paving axes as each becomes edge-on.
    const offset=wave*width*.21,gain=surfaces[m].glint*(peak?.68:wave>.61?.42:.2)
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
  c.restore()
}

// Preserve the receiver clip in device space. Use distance from the boot
// rather than the changing bounds of a pose to address the wet patches.
export function wetPortrait(c:Ctx,p:Picture,actor:Point,t:number,rise:number,m:Material){
  const {x,z}=actor,{xx,xz,yx,yz}=basis
  const reach=rise-p.top*.5
  c.save()
  if(!footprint(c,x,z,reach*1.4+p.w*.25,m)){c.restore();return}
  c.transform(yz*.08,-yx*.08,-xz*.08,xx*.08,0,0)
  const img=texture(p),alpha=.43*surfaces[m].glint
  c.translate(0,Math.round(2*rise)*.5)
  c.scale(.5,-.5)
  for(let row=0;row>p.top;row-=4){
    const d=rise-row*.5
    const wx=x-xz*d/200,wz=z+xx*d/200
    if(d>0&&exposedAt(wx,wz)!==m)break
    const k=Math.min(1,-row/84)
    const ripple=Math.sin(t*2.2+wx*8+wz*13)*k
    const y=Math.max(p.top,row-(ripple>.28?2:4))
    const h=Math.min(row-y,p.h+p.top-y)
    if(h<=0)continue
    c.globalAlpha=alpha*(k<.35?1:k<.72?.72:.46)
    c.drawImage(img,0,y-p.top,p.w,h,p.left+Math.round(ripple*3),y,p.w,h)
  }
  c.restore()
}
