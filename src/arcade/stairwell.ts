import {stairs,substation,inside} from '../world/Levels'
import {Stack,glow,project,worldAxes,retained,type Picture} from './stack'
import {basis} from './projection'

// Keep the two 50 cm retaining walls inside the existing collision strips.
// Each four-voxel run descends a full tread (25 cm). The coping stays at
// street level while the brass rail descends with the player.
export const wells=stairs.filter(a=>a.room===substation)
export const pitch=1/8
export function wellWall(a:typeof wells[number],side:number){
  const stack=new Stack(),x=(side<0?a.x0:a.x1-.5)/pitch
  const inner=side<0?x+3:x
  const courses=[0x475778,0x364866,0x435674,0x56647d]
  for(let j=0;j<48;j++){
    const z=a.lip/pitch+(a.sign>0?j:-1-j)
    const floor=a.room.level/pitch+2*(j>>2)
    // Stagger the joints in each course of exposed damp brick.
    for(let y=floor;y<0;y++){
      const row=(-y-1)>>2,col=(j+(row%2)*4)%8
      const brick=courses[(row*3+(j>>3))%4]
      stack.box(x,y,z,4,1,1,col===0||(-y%4===0)?0x203252:brick)
    }
    stack.box(x,0,z,4,2,1,0x344569)
    stack.box(x,2,z,4,1,1,j%8?0x78889e:0x46556d)
    stack.put(inner,2,z,(j>>2)%2?0x242c46:0xffb440)
    if(j%12===1||j===46)stack.box(inner,floor,z,1,8,1,0x277680)
    stack.put(inner,floor+8,z,0xffb957)
    if(j%12===4){
      stack.box(inner,floor+3,z,1,3,4,0x183651)
      stack.box(inner,floor+4,z+1,1,1,2,glow|0x78fcef)
    }
    if(j===2||j===45){
      stack.box(x,3,z,4,2,3,0x243856)
      stack.box(x+1,5,z,2,2,3,glow|(j===2?0x7affec:0xffd37a))
      stack.box(x,7,z,4,1,3,0x4d6487)
    }
  }
  return stack.finish()
}

// The pump floor and both flights share a depth stamp. The floor is one
// cell below the walk plane because a voxel's upper face supplies its height.
function pumpFloor(){
  const s=new Stack(),room=substation,base=room.level/pitch
  const x0=room.x0/pitch,z0=room.z0/pitch
  const w=(room.x1-room.x0)/pitch,h=(room.z1-room.z0)/pitch
  for(let i=0;i<w;i++)for(let j=0;j<h;j++){
    const seam=i%8===0||j%8===0
    const side=Math.abs(i-w/2),offset=Math.abs(j-h/2)
    let col=seam?0x263953:((i>>3)+(j>>3))%2?0x385572:0x405d76
    if(side===28||side===29)col=j%4?0x354459:0xb88e56
    if(side>7&&side<34&&offset===2)col=side%12===8?0xf6bb64:0x45a7a6
    if(side<9&&offset>23&&offset<27)col=i%2?0x618396:0x162b46
    // Narrow bands of light from the pump-room grille. This is floor
    // material, so the spill stops at the well and turns with the room.
    if(side<20&&j>8&&j<26&&(i+(j>>2))%6<3)
      col=seam?0x325765:0x437e89
    s.put(x0+i,base-1,z0+j,col)
  }
  for(const a of wells){
    for(let j=0;j<48;j++){
      const z=a.lip/pitch+(a.sign>0?j:-1-j),tier=j>>2
      const top=base+2*tier+1
      for(let i=0;i<24;i++){
        const x=a.x0/pitch+i
        const tread=tier<4?0x304e68:tier<8?0x435e7d:0x627895
        const lip=i<6||i>=18?0xffce68:tier%3?0x839bb8:0x73eee4
        s.put(x,top-1,z,j%4?tread:lip)
        if(j%4===0)s.put(x,top-2,z,0x1b304c)
      }
    }
  }
  return s.finish()
}
let floor:Stack|undefined
let cached:{angle:number;exposed:boolean;pic:Picture;front:Float32Array}|undefined
export function basement(exposed:boolean){
  if(cached&&cached.angle===basis.angle&&cached.exposed===exposed)return cached
  if(!floor)floor=pumpFloor()
  const pic=project(floor,worldAxes(pitch),true)
  const {xx,xz,yx,yz}=basis,det=xx*yz-xz*yx,front=new Float32Array(pic.z.length)
  for(let j=0;j<pic.h;j++)for(let i=0;i<pic.w;i++){
    const n=j*pic.w+i,u=pic.left+i+.5,v=pic.top+j+.5
    // Intersect the viewing ray with Y=0. Outside the three actual
    // openings, intact street conceals every object below it.
    const x=(yz*u-xz*v)/det,z=(xx*v-yx*u)/det
    const hole=inside(substation,x,z)||inside(wells[0],x,z)||inside(wells[1],x,z)
    if(!hole){
      front[n]=v
      if(!exposed||!pic.pixels[n]||retained(pic.left+i,pic.top+j,.25)){
        pic.pixels[n]=0;pic.z[n]=v
      }
    }else{
      // A ray through a hatch can strike the inside wall above the
      // lower floor. Back the masonry with darkness, never street grass.
      if(!pic.pixels[n]){pic.pixels[n]=0xff34200c;pic.z[n]=v-76}
      front[n]=pic.z[n]
    }
  }
  return cached={angle:basis.angle,exposed,pic,front}
}
