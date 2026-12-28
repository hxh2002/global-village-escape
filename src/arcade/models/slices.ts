import {poseModel,type Pose} from './actors'
import {Joint,type Parts,type BoneLine,samplePose} from '../../engine/model'

export function poseSlices(id:number,boss:boolean,pose:Pose,frame:number,bones?:BoneLine[]){
  const parts:Parts=new Map()
  const head=poseModel(new Joint(parts,undefined,undefined,undefined,undefined,bones),id,boss,pose,frame)
  return samplePose((boss?'guardian/':'runner/')+id,parts,head)
}
