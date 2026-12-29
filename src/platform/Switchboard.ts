// The brass relief on the dispatcher's desk is a map of the old platform.
// Bits run clockwise from north. Empty stations are solid mounting plates.
export const dirs=[1,2,4,8]
export const rotate=(mask:number)=>((mask<<1)&15)|(mask>>3)
export const ports=(mask:number)=>dirs.map((d,i)=>mask&d?'上右下左'[i]:'').join('')
type MapPlan={
  n:number;inlet:number;outlets:number[];goal:number[];initial:number[]
}
function plan(n:number,runs:number[][],turns:number[]):MapPlan{
  const goal=Array(n*n).fill(0) as number[]
  const inlet=runs[0][0]
  goal[inlet]=8
  const outlets=runs.map(path=>{
    for(let i=1;i<path.length;i++){
      const prev=path[i-1],curr=path[i]
      const d=[-n,1,n,-1].indexOf(curr-prev)
      goal[prev]|=dirs[d]
      goal[curr]|=dirs[(d+2)%4]
    }
    const end=path[path.length-1]
    goal[end]|=2
    return end
  })
  const initial=goal.map((mask,i)=>{
    for(let j=0;j<turns[i];j++)mask=rotate(mask)
    return mask
  })
  return {n,inlet,outlets,goal,initial}
}
export const plans=[
  plan(3,[[3,4,1,2,5]],[0,3,1,0,3,0,0,0,0]),
  plan(4,[[12,8,9,5,1,2,6,10,11,7]],[0,2,3,0,0,1,1,3,1,3,0,2,3,0,0,0]),
  plan(5,[[10,11,16,17,12,7,8,3,4],[17,22,23,18,19]],[
    0,0,0,2,1,0,0,2,1,0,1,3,0,0,0,0,3,1,2,0,0,0,1,3,0
  ])
]
export function inspect(plan:MapPlan,tiles:number[]){
  const {n,inlet,outlets}=plan
  const connected=new Set<number>()
  const todo=tiles[inlet]&8?[inlet]:[]
  let broken=0
  for(let i=0;i<todo.length;i++){
    const at=todo[i]
    if(connected.has(at))continue
    connected.add(at)
    dirs.forEach((port,d)=>{
      if(!(tiles[at]&port))return
      if((at===inlet&&port===8)||(outlets.includes(at)&&port===2))return
      const to=at+[-n,1,n,-1][d]
      if(to<0||to>=n*n||Math.abs(to%n-at%n)>1||!(tiles[to]&dirs[(d+2)%4]))broken++
      else if(!connected.has(to))todo.push(to)
    })
  }
  const live=outlets.filter(i=>connected.has(i)&&(tiles[i]&2))
  const total=tiles.filter(Boolean).length
  return {connected,live,total,done:broken===0&&connected.size===total&&live.length===outlets.length}
}
// A hint walks the drawn route from its feed, never an arbitrary empty cell.
export function assist(p:MapPlan,tiles:number[]){
  const route=inspect(p,p.goal).connected
  for(const i of route)if(tiles[i]!==p.goal[i]){
    let mask=tiles[i],steps=0
    while(steps<3&&mask!==p.goal[i]){mask=rotate(mask);steps++}
    return {i,steps}
  }
}
export type BoardSave={step:number;tiles:number[];via:0|1}
export function validBoard(s?:BoardSave):s is BoardSave{
  if(!s||!Number.isInteger(s.step)||!plans[s.step]||(s.via!==0&&s.via!==1))return false
  const goal=plans[s.step].goal
  if(!Array.isArray(s.tiles)||s.tiles.length!==goal.length)return false
  return goal.every((mask,i)=>{
    for(let k=0;k<4;k++){
      if(mask===s.tiles[i])return true
      mask=rotate(mask)
    }
    return false
  })
}
