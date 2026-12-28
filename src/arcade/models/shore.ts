import {dice,seedAt} from '../../engine/random'
import {glow,type Stack} from '../../engine/model'

// Use the planting site or permanent berth, never the boat's current X.
// The low bits select a family. The rest describe a particular specimen.
export function siteVariant(x:number,z:number,kind:'bush'|'reeds'|'skiff'|'pier'){
  return seedAt(x,z,{bush:2147,reeds:3521,skiff:7529,pier:1777}[kind])
}

const shrubs=[
  [0x103849,0x185559,0x277975,0x48aa87,0xffda8e],
  [0x3c2445,0x753458,0xae5166,0xf69068,0xffcc88],
  [0x173450,0x185070,0x288096,0x46aeba,0xb6e4e1],
]
export function shrub(s:Stack,seed:number){
  const roll=dice(seed),family=seed%3,ink=shrubs[family]
  const lobes=6+roll(5),bend=roll(5)-2,angle=roll(628)*.01
  const height=family===0?6:family===1?4:5
  s.ball(0,2,0,4,2,4,ink[0])
  for(let j=0;j<lobes;j++){
    const a=angle+j*2.4,r=2+roll(2),d=1+roll(4)
    const y=height+roll(3)-Math.floor(d*.65)
    const x=Math.round(Math.sin(a)*d+bend*.55),z=Math.round(Math.cos(a)*d*.82)
    s.ball(x,y-1,z,r,Math.min(y-1,r),r,ink[roll(2)])
    s.ball(x-1,y,z,r-1,1+roll(2),r-1,ink[2+roll(2)])
    if(family===2||roll(3)===0)s.box(x,y+1,z,1,2+roll(3),1,ink[3])
    if(roll(5)<(family===1?3:1))s.put(x,y+2,z+1,ink[4])
  }
}

export function reedBed(s:Stack,seed:number){
  const roll=dice(seed),bend=roll(3)-1,stalks=7+roll(6)
  const cattail=seed%3!==0,base=4+roll(4)
  for(let i=0;i<stalks;i++){
    const x=roll(11)-5,z=roll(6)-3,h=base+roll(5)
    const tip=x+bend+roll(3)-1
    s.box(x,-1,z,1,h-1,1,roll(2)?0x235765:0x154755)
    s.box(Math.round((x+tip)*.5),h-3,z,1,3,1,0x2f807c)
    s.box(tip,h-1,z,1,2,1,0x56af90)
    if(cattail&&i%3===0)s.box(tip,h,z,1,2+roll(2),1,roll(2)?0xe4a067:0xae5744)
  }
}

const boats=[
  // hull, rub rail, cabin, roof, pennant
  [0x813f4f,0xf9b179,0x374f79,0x486aaa,0xef5852],
  [0x1f5362,0xf0bb76,0xb67451,0x286567,0x7df3cf],
  [0x424478,0x8fd1df,0x526d9a,0x874263,0xffb955],
  [0x814331,0xffdb90,0x255463,0x307d86,0xf57474],
]
export function workboat(s:Stack,seed:number){
  const roll=dice(seed),[hull,trim,cabin,roof,flag]=boats[seed%4]
  const dark=0x192445,wood=0x482843,amber=glow+0xffc353
  const half=6+roll(2),length=17+roll(3),bow=7+roll(4)
  for(let x=-length;x<=length;x++){
    const w=half-Math.floor(Math.max(0,Math.abs(x)-bow)*(half-2)/(length-bow))
    // The submerged part keeps the keel below the surface at peak heave.
    s.box(x,-2,-w,1,2,w*2,wood).box(x,0,-w,1,4,w*2,hull)
      .box(x,4,-w,1,1,w*2,x%4?0xc57757:0xac6255)
    for(const z of [-w,w-1])s.box(x,4,z,1,2,1,wood).put(x,5,z,trim)
  }
  // Fixed light centres (-7, 12, 0) and (13, 12, 0) match the world pass.
  const span=5+roll(3),back=-7-span,front=-7+span,top=14+roll(2)
  s.box(back,5,-5,span*2+1,5,10,cabin).box(back+1,10,-5,span*2-1,top-10,10,amber)
    .box(back-1,top,-6,span*2+3,2,12,dark).box(back,top+2,-5,span*2+1,1,10,roof)
  for(const z of [-6,5])for(const x of [back,-7,front])s.box(x,9,z,1,top-9,1,dark)
  const mast=-10+roll(5),h=top+8+roll(4)
  s.box(mast,top+3,0,1,h-top-3,1,dark).box(mast+1,h-3,0,4+roll(4),3,1,flag)
    .box(13,5,0,1,6,1,dark).box(12,11,-1,3,3,3,amber).box(12,14,-1,3,1,3,dark)
  // Pick cargo, a fishing winch, or an open passenger deck.
  const job=roll(3)
  if(job===0){
    for(const z of [-4,0])s.box(3,5,z,6,4+roll(3),4,0xa55b3d).box(5,5,z,1,5,4,trim)
  }else if(job===1){
    s.box(4,5,-3,2,8,2,dark).box(5,11,-3,6,2,2,trim).box(10,7,-3,1,4,1,dark)
    s.ball(6,6,2,3,2,2,0x487e80)
  }else for(const x of [3,7,10])s.box(x,5,-4,2,2,8,trim)
  for(const z of [-half-1,half])for(const x of [-6,4]){
    s.box(x,2,z,3,4,1,dark).put(x+1,5,z,trim)
  }
}
