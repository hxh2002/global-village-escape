import type {FootPair} from './animation'
import {poseModel,type Pose} from './actors'
import {Joint,type Parts,type BoneLine,samplePose} from '../../engine/model'

export function poseSlices(id:number,boss:boolean,pose:Pose,frame:number,bones?:BoneLine[],feet?:FootPair,reflection=false){
  const parts:Parts=new Map()
  const head=poseModel(new Joint(parts,undefined,undefined,undefined,undefined,bones),id,boss,pose,frame,feet)
  const sample=samplePose((boss?'guardian/':'runner/')+id,parts,head,feet?0:undefined,reflection?1:2)
  return sample
}
