import {cutOpacity} from './cutaway'
import {breeze} from './climate'
import type {Canal} from './water'
import {dice,seedAt} from '../../engine/random'
import {project,clipReceiver,type Picture,type Stage} from '../../engine/render'
import {type Stack,type Species,treeModel,distantSpruce,treeSeed,species} from '../models'
import {exposedAt,receivers} from '../surface'
import {basis,worldAxes,at,plane} from './projection'
import {type Ctx,rect,layer,oval} from './pixel'
import {gateFrame,GATE_HALF} from '../../world/MapData'
import {gardenTrees} from '../../world/Ground'
import {elevation} from '../../world/Levels'
import type {Point} from '../../core/Pursuit'

type Tree=Point&{kind:Species;seed:number;size:number;far:boolean}
export const trees:Tree[]=[]
function plant(x:number,z:number,kind:Species,size=.15,far=false){
  const seed=treeSeed(x,z)
  trees.push({x,z,kind,seed,size:size*(.97+(seed%3)*.03),far})
}
// Keep trunks by existing walls or on the embankment.
// Keep the approach to the gate, both stair openings and the track clear.
for(const b of gardenTrees){
  const kind:Species=b.seed%4===0?'maple':b.seed%4===1?'birch':'camphor'
  plant(b.x,b.z,kind)
}
for(const x of [-32,-23,-14,-9.4,8.55,19,24,35])
  plant(x,28.96,'willow',.141)
const edge:Species[]=['spruce','birch','camphor','maple','spruce']
for(let x=-39;x<40;x+=3)if(Math.abs(x-gateFrame('exit_a').x)>GATE_HALF+1)plant(x,-30-seedAt(x,-30)%5,edge[seedAt(x,3)%5])
for(let z=-25;z<=28;z+=4)for(const x of [-41,41])if(Math.abs(z)>3)
  plant(x,z,z>=18?'willow':edge[seedAt(x,z)%5])

const random=dice(502)
for(let z=-46;z>=-68;z-=4)for(let x=-62;x<66;x+=3)
  plant(x+random(3),z+random(3),'spruce',.236+random(4)*.026,true)
for(const d of [-1,1])for(let z=-42;z<28;z+=3)for(let i=0;i<5;i++){
  if(Math.abs(z)<4||Math.abs(z+25)<2)continue
  plant(d*(46+i*3+random(3)),z+random(3),'spruce',.24+random(4)*.023,true)
}

type Crown={model:Stack;shade?:HTMLCanvasElement;angle?:number;pic?:Picture}
const crowns=new Map<Tree,Crown>()
function crown(p:Tree){
  let entry=crowns.get(p)
  if(!entry){
    const model=p.far?distantSpruce(p.seed):treeModel(p.kind,p.seed)
    entry={model}
    if(crowns.size>=160)crowns.delete(crowns.keys().next().value!)
  }else crowns.delete(p)
  crowns.set(p,entry)
  if(!entry.pic||entry.angle!==basis.angle){
    entry.pic=project(entry.model,worldAxes(p.size),true)
    entry.pic.finish='foliage'
    entry.angle=basis.angle
  }
  return entry
}
export function* prepareTrees(){
  for(const p of trees)if(!p.far&&Math.abs(p.x)<12&&p.z>15){crown(p);yield}
}

// Project actual upward-facing leaves down the same world direction as
// architecture. Openings in the crown let small patches of sky through.
function leafShadow(model:Stack,size:number){
  const c=layer(156,156),k=size*16
  for(const cell of model.cells){
    if(cell.mask&16||cell.y<6)continue
    const x=78+Math.round((cell.x+cell.y*.37)*k)
    const z=78+Math.round((cell.z+cell.y*.29)*k)
    rect(c,x,z,Math.ceil(k),Math.ceil(k),'#04122d6c')
  }
  return c.canvas
}
export function coversActor(pic:Picture,dx:number,dy:number,dz:number){
  for(let up=4;up<=32;up+=4){
    const j=dy-up-pic.top
    if(j<0||j>=pic.h)continue
    for(let side=-8;side<=8;side+=4){
      const i=dx+side-pic.left
      if(i>=0&&i<pic.w&&pic.z[j*pic.w+i]>dz+up)return true
    }
  }
  return false
}
const land=(['grass','cobble','gravel','concrete'] as const).reduce(
  (all,m)=>all.concat(receivers(m)),[] as ReturnType<typeof receivers>)
export function grove(c:Ctx,stage:Stage,canal:Canal,actors:Point[],t:number,dust:boolean,visible:(u:number,v:number,r:number)=>boolean){
  const gust=breeze(t)
  const targets=actors.map(p=>({...at(p),depth:basis.depth(p.x,p.z,elevation(p.x,p.z))}))
  for(const p of trees){
    const {x,y}=at(p)
    const direct=visible(x,y-27,54)
    const reflected=canal.active&&p.z>=25&&!p.far&&visible(x,y+62,58)
    if(!direct&&!reflected)continue
    const tree=crown(p),pic=tree.pic!,depth=basis.depth(p.x,p.z,elevation(p.x,p.z))
    const phase=p.seed%628*.01
    const wind=dust?Math.sin(t*1.39+p.z*.22+p.x*.17)+Math.sin(t*2.9+phase)*.36:0
    const sway=wind*gust*(p.kind==='willow'?2.25:p.kind==='spruce'?.85:1.52)
    if(reflected)canal.stamp(tree.model,p.x,p.z,p.size,0,0,sway)
    if(!direct)continue
    let opacity=1
    if(!p.far){
      c.save()
      plane(c,x,y)
      if(clipReceiver(c,land,p.x,p.z,5.5)){
        if(!tree.shade)tree.shade=leafShadow(tree.model,p.size)
        c.globalAlpha=.56
        c.drawImage(tree.shade,-78+Math.round(sway*.7),-78)
        oval(c,0,0,8,6,'#040d23ca')
      }
      c.restore()
      // Compare the projected points at feet, torso and head, including
      // depth. A tree behind the actor keeps its colour at close range.
      for(const who of targets){
        if(Math.abs(who.x-x)>46||Math.abs(who.y-y)>80)continue
        if(coversActor(pic,who.x-x,who.y-y,who.depth-depth)){opacity=cutOpacity;break}
      }
      if(dust&&p.kind!=='spruce'&&exposedAt(p.x+1,p.z-.4)==='grass'){
        const q=(t*.21+phase)%1
        const color=species[p.kind].leaves[3]
        rect(c,x+Math.sin(9*q+phase)*8+q*16,y-34+q*32,2,1,'#'+color.toString(16))
      }
    }
    stage.put(pic,x,y,depth,opacity,sway)
  }
}
