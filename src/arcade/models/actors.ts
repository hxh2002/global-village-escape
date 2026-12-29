import {dress,type FootPair} from './animation'
import {Stack,rgb,glow} from '../../engine/model'
import rigs from './rigs.json'
import {Joint,Sculpture,type BoneLine} from '../../engine/model'
import {guardian} from './guardians'

import {suits,runnerHead as head} from '../../engine/model/heads'
export {suits}
const ink=0x120f31,gold=0xffbf38,ivory=0xfff4d9,red=0xf53b59,ice=0x71faff+glow
const sides=[-1,1]
export type Pose='scoop'|'throw'|'idle'|'walk'|'run'|'injured'|'down'|'carried'|'restrained'|'heal'|'work'|'vault'|'swing'|'carry'|'pickup'|'scan'|'lock'
export function model(id:number,boss:boolean,pose:Pose='idle',frame=0,bones?:BoneLine[]){
  const stack=new Sculpture(),root=new Joint(stack,undefined,undefined,undefined,undefined,bones)
  poseModel(root,id,boss,pose,frame)
  return settle(stack,bones)
}
export function poseModel(root:Joint,id:number,boss:boolean,pose:Pose,frame:number,feet?:FootPair){
  if(boss)return guardian(root,id,frame,pose,rigs[4],feet)
  const [dark,hair,rim,coat,hem,trim]=suits[id].map(rgb)
  const skin=id===5?hair:id===3?0xf1aa79:0xffcf95
  const palette=[0,coat,hem,trim,0x273361,skin,ink,ivory,gold,0x8a3746,0x264073]
  const j=dress(root,rigs[[0,1,2,3,1,2][id]],pose,frame,palette,feet)
  const prone=pose==='down',carried=pose==='carried',wave=Math.sin(frame*Math.PI/2)
  j.torso.ball(0,9.3,0,7.38,2.8,5.18,trim)
    .box(0,6.1,4,3.2,6,1.26,ivory).ball(0,8.2,5,1.65,1.8,1.24,gold)
    .box(0,4,-4.16,8,8,3.7,hem).box(0,5,-6,8.7,4.18,1.8,coat)
    .box(0,3,-6.8,2.34,2.48,1.37,gold)
  if(id===3)j.torso.box(0,4,-7,6,2,1.6,red).box(0,4,-7,2,6,1.6,red)
  if(id===0){
    const scarf=j.torso.joint(-5,9,-3,.16*wave)
    scarf.link(0,0,0,-5,-2,-5,2.2,trim)
    const end=scarf.joint(-5,-2,-5,.27*Math.sin(frame*Math.PI/2-.85),.24,-.16)
    end.link(0,0,0,-7,-1,-6,1.83,trim).link(-6,-1,-5,-9,0,-8,1.25,red)
    end.link(-5,-1,-5,-6,-1,-6,.95,gold)
  }
  if(id===5){
    const tail=j.hips.joint(0,0,-3,.24,wave*.32)
    tail.link(0,0,0,6,1,-7,1.72,dark).link(6,1,-7,10,6,-10,1.97,hair)
      .link(10,6,-10,10,10,-11,1.9,rim)
  }
  for(const d of sides){
    const elbow=d<0?j.elbowL:j.elbowR,knee=d<0?j.kneeL:j.kneeR
    elbow.ball(0,-3.55,0,2.42,1.5,2.36,hem).ball(0,-5.1,.21,2.31,2.42,2.36,skin)
    knee.ball(0,-4.47,.65,2.6,1.41,4.14,ink).ball(0,-4,2.68,2.38,1.13,2.5,coat)
  }
  if(!prone&&!carried&&!['work','heal','restrained'].includes(pose)){
    const hand=(id===3?j.elbowR:j.elbowL).joint(id===3?2:-2,-5,1,id===0?1.5:.16,0,-.1)
    if(id===0)hand.box(0,0,1,6,7,3.6,0xad2844).box(0,0,3,5,5.9,1.3,trim)
      .box(0,0,4,2.9,1.66,1.25,ivory).box(0,3.6,1,4.88,1,2,ivory)
    if(id===1)hand.box(0,0,0,4.75,6,4,hem).box(0,.71,2,3,2,1,ice)
      .link(-1,2,0,-2,8,0,1,ink).ball(-2,8,0,1.2,1.2,1.2,ice)
    if(id===2)hand.link(0,-2,0,-2,5,0,1.18,rim).link(-2,5,0,-4,7,0,1.32,hair)
      .link(-2,5,0,0,7,0,1.32,hair)
    if(id===3)hand.box(0,-2,0,7,6,5,red).box(0,-2,2.5,4,1.72,1.25,ivory).box(0,-2,2.5,1.62,4,1.25,ivory)
    if(id===4)hand.ball(0,0,1,3.5,3.6,2.29,gold).ball(0,0,3,2.39,2.42,1.2,ivory+glow)
  }
  // Keep the larger head balanced on the animated neck even in a crawl.
  const h=j.head.joint(0,prone?10:9,0,-.135,0,0).asHead()
  head(h,id,skin,frame,carried||prone)
  return h
}

function settle(stack:Stack,bones?:BoneLine[]){
  const delta=stack.finish().ground()
  if(bones&&delta){
    for(const point of new Set(bones.flat()))point[1]+=delta
  }
  return stack
}
