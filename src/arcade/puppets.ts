import {model,type Pose} from './actors'
import {type Stack,project,objectAxes,texture,type Picture} from './stack'
import {layer,paint,rect} from './pixel'
import {bosses,runners} from './game'

const profiles=new Map<string,Stack>()
const frames=new Map<string,Picture>()
const portraits=new Map<Picture,HTMLCanvasElement>()

export function puppet(id:number,boss:boolean,angle:number,frame:number,pose:Pose='idle',large=false){
  const n=32,heading=(Math.round(angle*n/(2*Math.PI))%n+n)%n
  frame%=pose==='walk'||pose==='run'||pose==='injured'?8:4
  const k=[id,+boss,pose,frame].join(),key=[k,heading,+large].join()
  let p=frames.get(key)
  if(!p){
    let body=profiles.get(k)
    if(!body){
      if(profiles.size>=42)profiles.delete(profiles.keys().next().value!)
      profiles.set(k,body=model(id,boss,pose,frame))
    }
    p=project(body,objectAxes(heading*2*Math.PI/n,large?1.12:boss?.85:.88,large?.20:.30),true)
    if(frames.size>=150)frames.delete(frames.keys().next().value!)
    frames.set(key,p)
  }
  return p
}

// Stage, portraits and chase share the same poses. Centre their bounds for
// presentation where the historical UI expects a fixed-size square cell.
export function cast(id:number,boss:boolean,angle:number,frame=0,pose:Pose='idle'){
  const pic=puppet(id,boss,angle,frame,pose,true)
  let img=portraits.get(pic)
  if(!img){
    const w=boss?66:44,h=boss?64:46
    const c=layer(w,h)
    let low=pic.h,high=0,left=pic.w,right=0
    for(let i=0;i<pic.pixels.length;i++)if(pic.pixels[i]){
      const x=i%pic.w,y=Math.floor(i/pic.w)
      low=Math.min(low,y);high=Math.max(high,y)
      left=Math.min(left,x);right=Math.max(right,x)
    }
    const width=right-left+1,height=high-low+1
    const scale=Math.min(w/width,h/height)
    c.drawImage(texture(pic),left,low,width,height,Math.round((w-width*scale)*.5),
      h-Math.round(height*scale),Math.round(width*scale),Math.round(height*scale))
    img=c.canvas
    if(portraits.size>70)portraits.clear()
    portraits.set(pic,img)
  }
  return img
}
export function avatar(id:number,boss=false){
  const g=layer(40,40)
  rect(g,0,0,40,40,boss?'#442652':'#203472')
  rect(g,0,30,40,10,boss?bosses[id].color:runners[id].color)
  if(boss)paint(g,cast(id,true,-.27),-4,-2,.74)
  else paint(g,cast(id,false,.3),-8,-1,1.25)
  return g.canvas
}
