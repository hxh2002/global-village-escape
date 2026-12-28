import {worldAxes} from './projection'
import {fixture,fixtures,type Prop} from '../models'
import {project,type Picture} from '../../engine/render'
import {basis} from './projection'

const sprites=new Map<string,Picture>()
let azimuth=-1
export function prop(kind:Prop,state=0,turn=0,scale:number=fixtures[kind][0],mirrorY=false){
  if(azimuth!==basis.angle){sprites.clear();azimuth=basis.angle}
  const key=kind+state,k=key+':'+turn+':'+scale+(mirrorY?':wet':'')
  let pic=sprites.get(k)
  if(!pic){
    const model=fixture(kind,state)
    pic=project(model,{...worldAxes(scale,turn),mirrorY},true)
    if(pic.w)pic.finish=fixtures[kind][1]
    if(sprites.size>148)sprites.delete(sprites.keys().next().value!)
    sprites.set(k,pic)
  }
  return pic
}
