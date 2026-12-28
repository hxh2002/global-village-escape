import {Stack} from './volume'
import {dice} from '../random'

// Every ring fixes the height, spread and taper of one tier. A seed can
// move a branch within its tier but cannot turn a spire into a broad crown.
export type CrownTier=readonly [height:number,spread:number,radius:number,rise:number,count:number]
export type TreeRecipe={
  tiers:readonly CrownTier[]
  bark:readonly [shade:number,light:number,scar:number]
  leaves:readonly [deep:number,shade:number,body:number,light:number,tip:number]
  trunk:number
  droop?:number
  whorls?:boolean
}

export function growTree(recipe:TreeRecipe,seed:number){
  const tree=new Stack(),rand=dice(seed),{tiers,leaves,bark,trunk,droop=0,whorls}=recipe
  if(!tiers.length||trunk<1)throw RangeError("Missing crown or trunk")
  const phase=rand(360)*Math.PI/180,leanX=rand(3)-1,leanZ=rand(3)-1
  const top=tiers[tiers.length-1][0],lift=rand(3)-1
  const accent=rand(4),wide=rand(3)*.08+.92
  function branch(x:number,y:number,z:number,u:number,v:number,w:number){
    const length=Math.max(1,Math.ceil(Math.hypot(u-x,v-y,w-z)))
    for(let j=0;j<=length;j++){
      const t=j/length
      tree.put(x+(u-x)*t,y+(v-y)*t,z+(w-z)*t,j%5===0?bark[1]:bark[0])
    }
  }
  for(let y=0;y<=top+lift;y++){
    const k=y/top,r=y>tiers[0][0]?1:trunk
    const x=Math.round(leanX*k),z=Math.round(leanZ*k)
    tree.box(x-(r>>1),y,z-(r>>1),r,1,r,bark[0])
    tree.put(x-(r>>1),y,z+((r-1)>>1),rand(8)?bark[1]:bark[2])
    if(y%3===0)tree.put(x+((r-1)>>1),y,z+((r-1)>>1),bark[2])
  }
  if(trunk>1)for(let i=0;i<4;i++){
    const a=phase+i*1.571
    branch(0,3,0,Math.cos(a)*3,0,Math.sin(a)*3)
  }
  for(const [level,spread,r,h,count] of tiers){
    const offset=phase+level*.42
    for(let i=0;i<count;i++){
      const a=offset+Math.PI*2*(i+(rand(31)-15)*.01)/count
      const reach=spread?spread*wide+(rand(5)-2)*(whorls?.32:.57):0
      const x=Math.round(leanX*level/top+Math.cos(a)*reach)
      const z=Math.round(leanZ*level/top+Math.sin(a)*reach)
      const y=level+lift+(count===1?0:whorls?rand(3)-1:rand(5)-2)
      const width=r+(count===1?0:(rand(3)-1)*.63)
      const sun=(x+z<=1?1:0)+(level===top?1:0)
      const tint=whorls?Math.min(1,sun):sun
      branch(0,level-6,0,x,y,z)
      // The same clump carries a shaded underside, mid-tone and a broken
      // highlight. Grouping highlights avoids independent per-voxel noise.
      tree.ball(x,y,z,width,h,width,leaves[0])
      tree.ball(x,y+1,z,width,h,width,leaves[1])
      tree.ball(x-1,y+2,z-1,Math.max(1,r-1),h,Math.max(1,r-1),leaves[2])
      for(let k=0;k<3;k++){
        // Pull the root of each highlight onto the actual clump. Points
        // near a square's corners otherwise appear to float on rotation.
        const u=rand(r*2)-r,v=rand(r*2)-r
        const scale=Math.min(1,Math.max(0,width-.72)/(Math.hypot(u,v)||1))
        const dx=Math.round(u*scale),dz=Math.round(v*scale)
        const ty=y+1+Math.floor(h*Math.sqrt(Math.max(0,1-(dx*dx+dz*dz)/(width*width))))
        const light=k===accent&&tint?4:Math.min(3,2+tint)
        tree.box(x+dx,ty,z+dz,1+rand(3),1+rand(2),2,leaves[light])
      }
      if(droop&&spread)for(let k=-1;k<=1;k++){
        const b=a+k*.18,down=Math.floor(droop*.52)+rand(Math.ceil(droop*.48))
        const u=Math.round(x+Math.cos(b)*r),v=Math.round(z+Math.sin(b)*r)
        branch(x,y,z,u,y,v)
        for(let j=0;j<down;j++){
          const d=j>down*.6?1:0
          tree.put(u+d,y-j,v,leaves[j<3?2:j===down-1?3:1])
          if(rand(3)===0)tree.put(u+d,y-j,v+1,leaves[2])
        }
      }
    }
  }
  return tree.finish()
}
