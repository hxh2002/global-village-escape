import * as T from 'three'
import {runnerHead,schoolHead,suits,type HeadPen} from '../engine/model/heads'
import {glow,rgb} from '../engine/model/volume'
import {Kit,type Part} from './CharacterSkin'
import type {Outfit} from './Characters'
import {proportions} from './Proportions'

export function uniform(o:Outfit,index:number,style:number):Outfit{
  const [,,,top,topDark,accent]=suits[index].map(rgb)
  return {...o,skin:index===3?0xf1aa79:0xffcf95,...(style?{}:{top,topDark,accent,pants:0x273361,shoes:0x191737})}
}

export function waistBand(hip:Kit,index:number,coat:number){
  const [y,w,d]=[[.119,.204,.158],[.226,.177,.148],[.119,.25,.194],
    [.114,.215,.165],[.1,.246,.185]][index]
  const band={color:[0x283058,0x994334,0x633443,0x345369,0x171636][index],rough:.72}
  const edge={color:0xffc267,metal:.29,rough:.47}
  // A continuous facing between the pinned row and belt keeps the open
  // vents clear of the trouser yoke as the pelvis twists.
  hip.cutCloth({color:coat,rough:.84},[[y-.102,w*.94,d*.98],[y-.053,w*.99,d*.99],[y-.018,w*.97,d*.96]])
  hip.cutCloth(band,[[y-.055,w*.99,d],[y-.046,w,d],[y+.003,w,d],[y+.009,w*.96,d*.95]])
  hip.box(edge,.078,.059,.017,0,y-.02,d)
  hip.box(band,.059,.04,.018,0,y-.02,d+.005)
  hip.box(edge,.04,.007,.011,-.018,y-.02,d+.015)
  for(const side of [-1,1])
    hip.box(edge,.012,.05,.018,side*w*.61,y-.02,d*.87,0,side*.48)
}

// Compile static sub-joints directly into the bind mesh. Only moving parts
// (the eyes and visor) cost an extra bone at runtime.
class MeshPen implements HeadPen {
  constructor(private k:Kit,private transform=new T.Matrix4()){}
  joint(x:number,y:number,z:number,rx=0,ry=0,rz=0){
    const local=new T.Matrix4().makeRotationFromEuler(new T.Euler(rx,ry,rz)).setPosition(x,y,z)
    return new MeshPen(this.k,this.transform.clone().multiply(local))
  }
  private draw(g:T.BufferGeometry,c:number,keep=true){
    this.k.shape({color:c&0xffffff,light:c>=glow?.75:0,rough:.76},g.applyMatrix4(this.transform),keep)
    return this
  }
  ball(x:number,y:number,z:number,u:number,v:number,w:number,c:number){
    // The pixel mouth sits on the lower spectacle rim at full resolution.
    if(c===0x973f47){y=-5.85;v=.52;z=10.68}
    const size=Math.max(u,v,w)
    const n=size>=9?20:size>=4?12:8
    return this.draw(new T.SphereGeometry(1,n,n/2+2).scale(u,v,w).translate(x,y,z),c,size>=3||c>=glow)
  }
  box(x:number,y:number,z:number,w:number,h:number,d:number,c:number){
    // The lattice needs a solid voxel at the temples. A mesh can take
    // thinner wire frames without losing the joins in oblique views.
    if(c===0x120f31){
      if(w<2)w=.61
      if(h<2)h=.58
      d=.69
      z+=.26
    }
    return this.draw(new T.BoxGeometry(w,h,d).translate(x,y,z),c)
  }
  link(x:number,y:number,z:number,x2:number,y2:number,z2:number,r:number,c:number){
    if(c===0x120f31)r*=.51
    const axis=new T.Vector3(x2-x,y2-y,z2-z)
    const g=new T.CapsuleGeometry(r,axis.length(),2,7)
    g.applyQuaternion(new T.Quaternion().setFromUnitVectors(new T.Vector3(0,1,0),axis.normalize()))
    return this.draw(g.translate((x+x2)/2,(y+y2)/2,(z+z2)/2),c,false)
  }
}

export function illustratedHead(parent:T.Bone,parts:Part[],index:number,neckY:number,scale=1){
  const {width,unit,center}=proportions(index)
  const skull=new T.Bone()
  parent.add(skull)
  skull.name='crown'
  skull.position.y=(center-neckY)*scale
  skull.scale.set(width*scale,unit*scale,unit*.92*scale)
  const h=new MeshPen(new Kit(skull,parts))
  const eye=new T.Bone()
  skull.add(eye)
  eye.name=index===4?'visor':'blink'
  eye.position.y=index===4?-.13:-1.45
  const inset=new MeshPen(new Kit(eye,parts),new T.Matrix4().makeTranslation(0,-eye.position.y,0))
  if(index===4)schoolHead(h,0x272745,0x484075,0xf3b960,0x8c83ae,0xff626b+glow,inset)
  else runnerHead(h,index,index===3?0xf1aa79:0xffcf95,0,false,inset)
  if(index<4){
    // Draw a raised upper lash and a smaller reflected fleck on each iris.
    for(const side of [-1,1]){
      inset.link(3.35*side,.56,10.86,6.17*side,index===1?1.04:.39,10.38,.46,0x1b1534)
      inset.ball(5.05*side,-3.04,11.97,.55,.36,.19,[0x88cdff,0xffbd72,0x91fff7,0xffc3a0][index])
      const brow=rgb(suits[index][0])
      h.link(3.27*side,1.92,10.98,6.65*side,index===2?2.68:2.17,9.46,.42,brow)
    }
    if(index===2){
      for(const side of [-1,1])
        h.link(.6*side,-4.63,11.95,3.69*side,-5.36,10.82,.89,0x384875)
    }
  }
  if(index===0){
    h.link(-10,2.05,8.28,-6.6,2.84,10.15,.51,0xff7760)
    for(const s of [-1,1])h.ball(8.33*s,-1.1,10.83,.52,.47,.42,0xffd370)
  }
  if(index===1){
    h.ball(-12.4,-1,3,2.55,3.85,3.79,0x252043)
     .ball(-14,-1,3,1.1,2.9,2.92,0xffbf38)
     .link(-13,-2,4,-11,-5.8,9,.48,0x29274d).link(-11,-5.8,9,-6,-6,11,.48,0x29274d)
     .ball(-6,-6,11,1.46,.93,.83,0x252043)
  }
  return eye
}
