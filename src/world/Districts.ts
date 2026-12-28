import {TASKS,EXITS,CIV_SPAWNS,CUSTODIAN_SPAWN,type Block,type Spot} from './MapData'

function scenery(...rows:[number,number,number,number][]){
  return rows.map(([x,z,turn,hall])=>{
    const pitch=hall?.19:.16,dx=pitch*(hall?15:10),dz=pitch*(hall?7:6)
    const w=turn?dz:dx,h=turn?dx:dz
    const shape:Block={x0:x-w,x1:x+w,z0:z-h,z1:z+h,h:hall?3.8:2.6,kind:hall?'house':'crates',blocksSight:true}
    return {...shape,x,z,model:hall?'hall' as const:'stall' as const,angle:turn*Math.PI/2}
  })
}
type Spawn=[number,number]
export interface District{
  name:string;landmark:string;ink:string;route:string
  cover:ReturnType<typeof scenery>
  crew:Spawn[];hunter:Spawn;sites:Spot[];exits:Spot[]
}
const site=(slot:number,x:number,z:number,label:string,rot=0):Spot=>({id:'task_'+slot,x,z,label,rot})
// Keep objective IDs stable for the HUD, guide and AI.
export const districts:District[]=[
  {name:'转运总站',landmark:'夜班列车',ink:'#7dffec',route:'南岸集合，沿主街分头进站。',
    cover:[],crew:CIV_SPAWNS,hunter:CUSTODIAN_SPAWN,sites:TASKS,exits:EXITS},
  {name:'东塔夜市',landmark:'琉璃塔与灯市',ink:'#ffb66e',route:'在东塔下集合，穿过灯市与茶楼，修好四处电箱。',
    cover:scenery([23,-15,1,0],[18.5,7,1,0],[14,-6,0,0],[24.5,-21,0,1],[26.5,5,1,0],
      [23.5,9.5,1,0],[13.5,18,1,0],[-22,24,1,1],[-28.5,-15,1,0],[7,25.5,0,0],[-8,24.5,0,0]),
    crew:[[18.7,-.4],[16.9,-1.3],[20.5,-1.1],[22,.7]],hunter:[-17,8],
    exits:EXITS.map((e,i)=>({...e,label:i?'东市坊门':'北街坊门'})),
    sites:[site(0,15.5,-11.6,'戏楼鼓机'),site(1,9,10,'茶院水车'),site(2,-13.5,9,'西廊绞盘'),
      site(3,27.4,-7.5,'东塔灯枢'),site(4,31,11.5,'藏书楼二层'),site(5,21,24.5,'河埠更钟',Math.PI)]},
]
