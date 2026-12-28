import {growTree,Stack,type TreeRecipe} from '../../engine/model'
import {dice,seedAt} from '../../engine/random'

// Palette values describe foliage in shadow, before local lighting.
// Preserve the species' vertical envelope and branch tiers across a stand.
export const species={
  camphor:{
    name:'香樟',trunk:3,bark:[0x453048,0x995948,0x633548],
    leaves:[0x102f3c,0x11504d,0x247866,0x4c9e71,0x93c886],
    tiers:[[15,6,5,3,7],[20,4,6,4,5],[24,1,5,3,3]],
  },
  maple:{
    name:'红枫',trunk:2,bark:[0x372441,0x90554d,0x50293a],
    leaves:[0x412343,0x823454,0xc55357,0xf18156,0xffbd76],
    tiers:[[15,7,4,2,6],[19,5,4,3,5],[23,3,4,2,4],[26,0,3,2,1]],
  },
  birch:{
    name:'白桦',trunk:2,bark:[0x786779,0xe1cda9,0x3c3757],
    leaves:[0x30394a,0x70623c,0xb59044,0xeaba57,0xffe8a6],
    tiers:[[17,4,3,3,5],[23,3,4,4,4],[29,2,3,4,3],[33,0,2,2,1]],
  },
  willow:{
    name:'垂柳',trunk:3,droop:13,bark:[0x362943,0x87564b,0x472944],
    leaves:[0x113545,0x17605e,0x328878,0x5eada0,0xa7d6a6],
    tiers:[[17,7,4,3,10],[21,4,5,3,5],[23,0,4,3,1]],
  },
  spruce:{
    name:'云杉',trunk:2,whorls:true,bark:[0x34283c,0x795046,0x281f35],
    leaves:[0x102940,0x123e54,0x1d5c6a,0x347d88,0x72b2ab],
    tiers:[[9,5,4,2,7],[14,4,4,2,6],[19,3,4,2,5],[24,2,3,2,4],[28,1,2,2,3],[31,0,1,2,1]],
  },
} as const satisfies Record<string,TreeRecipe&{name:string}>
export type Species=keyof typeof species
export const treeKinds=Object.keys(species) as Species[]
export const treeSeed=(x:number,z:number)=>seedAt(x,z,71309)
export const treeModel=(kind:Species,seed:number)=>growTree(species[kind],seed)

// Low density conifers at the far edge: a few staggered boughs on a narrow
// centre instead of a complete near-camera crown for every tree in the forest.
export function distantSpruce(seed:number){
  const rand=dice(seed),s=new Stack(),colors=species.spruce.leaves
  const h=17+rand(3),lean=rand(3)-1
  s.box(0,0,0,1,h,1,0x362640)
  for(let j=0;j<4;j++){
    const y=h-14+j*4,x=j>1?lean:0,w=5-j
    s.ball(x,y,0,w,2,w,colors[0])
    s.ball(x,y+1,0,w-1,2,w-1,colors[1])
    for(let i=0;i<5;i++){
      const a=i*1.257+rand(7)*.1
      s.box(x+Math.cos(a)*(w-1)-1,y+rand(2),Math.sin(a)*(w-1)-1,2,2,2,colors[1+rand(2)])
    }
    s.ball(x,y+2,0,Math.max(1,w-2),2,Math.max(1,w-2),colors[2])
  }
  s.box(lean,h,0,1,3,1,colors[3])
  return s.finish()
}
