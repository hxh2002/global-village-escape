import {type Pose} from '../models'
import {portraitFrame} from './portrait'
import {texture,type Picture} from '../../engine/render'
import {layer,paint,rect,footMargin} from './pixel'
import {bosses,runners} from '../game'

const frames=new Map<string,Picture>()
const portraits=new WeakMap<Picture,HTMLCanvasElement>()

export const phasesFor=(pose:Pose)=>pose==='idle'?8:pose==='swing'||pose==='vault'||pose==='scoop'||pose==='throw'?6:3
export const cycleFor=(pose:Pose)=>pose==='walk'||pose==='run'||pose==='injured'?8:4

export function puppet(id:number,boss:boolean,angle:number,frame:number,pose:Pose='idle',large=false,scale=1,below=false){
  // Normalise full turns for cache reuse without quantising to a direction atlas.
  const turn=2*Math.PI,heading=Math.round(((angle%turn+turn)%turn)*1e5)/1e5
  const phases=phasesFor(pose)
  frame=Math.round(frame*phases)%(phases*cycleFor(pose))/phases
  const key=[id,+boss,pose,frame,heading,+large,scale,+below].join()
  let p=frames.get(key)
  if(!p){
    p=portraitFrame(id,boss,heading,frame,pose,large,scale,below)
    if(frames.size>=136)frames.delete(frames.keys().next().value!)
  }else frames.delete(key)
  frames.set(key,p)
  return p
}

// Give hair, equipment and feet room to move around a fixed ground pivot.
// Render directly at this scale so changing pose bounds never rescale a face.
export function cast(id:number,boss:boolean,angle:number,frame=0,pose:Pose='idle',below=false){
  const pic=puppet(id,boss,angle,frame,pose,true,boss?.89:.88,below)
  let img=portraits.get(pic)
  if(!img){
    const size=boss?160:116,c=layer(size,size)
    c.drawImage(texture(pic),size/2+pic.left,size-footMargin+pic.top)
    img=c.canvas
    portraits.set(pic,img)
  }
  return img
}
export function avatar(id:number,boss=false){
  const g=layer(80,80)
  rect(g,0,0,80,80,boss?'#442652':'#203472')
  rect(g,0,60,80,20,boss?bosses[id].color:runners[id].color)
  if(boss)paint(g,cast(id,true,-.27),-19,-22,.74)
  else paint(g,cast(id,false,.3),-33,-22,1.25)
  return g.canvas
}
