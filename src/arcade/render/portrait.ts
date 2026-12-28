import type {FootPair} from '../models/animation'
import {poseSlices,type Pose} from '../models'
import {projectPose,type Portrait} from '../../engine/render'
export type {Portrait}
export const actorTilt=.30
export const actorZoom=(boss:boolean)=>boss?1.7:1.76

export function portraitFrame(id:number,boss:boolean,angle:number,frame:number,pose:Pose,large:boolean,scale=1,below=false,feet?:FootPair):Portrait{
  return projectPose(poseSlices(id,boss,pose,frame,undefined,feet,below&&!large),angle,(large?2.24:actorZoom(boss))*scale,(large?.2:actorTilt)*(below?-1:1))
}
