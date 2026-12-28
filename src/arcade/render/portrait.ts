import {poseSlices,type Pose} from '../models'
import {projectPose,type Portrait} from '../../engine/render'
export type {Portrait}

export function portraitFrame(id:number,boss:boolean,angle:number,frame:number,pose:Pose,large:boolean,scale=1):Portrait{
  return projectPose(poseSlices(id,boss,pose,frame),angle,(large?2.24:boss?1.7:1.76)*scale,large?.2:.30)
}
