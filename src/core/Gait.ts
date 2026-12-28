// Coordinates are in metres. A beat is one successive left/right footfall.
// Both animation and the step event consume the collision-resolved path.
type Point={x:number;z:number}
type Print=Point&{heading:number}
export type Gait={
  beat:number;length:number;stance:number;width:number;heading:number
  plant:Print;trailing:Print;at:Point
}
export type Sole=Print&{lift:number;planted:boolean}
export type Feet=[Sole,Sole]
const side=(beat:number)=>Math.floor(beat)%2?1:-1
const smooth=(x:number)=>x*x*(3-2*x)
function foot(x:number,z:number,heading:number,along:number,across:number):Print{
  const a=Math.cos(heading),b=Math.sin(heading)
  return {x:x+along*b+across*a,z:z+along*a-across*b,heading}
}
// Keep the support foot fixed even while turning. A change in stride
// length takes effect on the next landing, never halfway through a plant.
export function advanceGait(previous:Gait|undefined,from:Point,to:Point,guard:boolean,
    running:boolean,loaded:boolean,injured:boolean){
  const dx=to.x-from.x,dz=to.z-from.z,distance=Math.hypot(dx,dz)
  if(distance<1e-6)return
  const heading=Math.atan2(dx,dz),width=guard?.245:.134
  const length=guard?(loaded?1.14:1.26):injured?.88:running?1.22:.96
  const stance=guard?.8:injured?.86:running?.57:.78
  let g=previous
  if(!g||Math.hypot(g.at.x-from.x,g.at.z-from.z)>.01){
    g={beat:.5,length,stance,width,heading,at:from,
      plant:foot(from.x,from.z,heading,0,-width),trailing:foot(from.x,from.z,heading,-length,width)}
  }
  const remain=(1-g.beat%1)*g.length
  const at={x:to.x,z:to.z}
  if(distance+1e-8<remain)return {...g,at,heading,beat:g.beat+distance/g.length}
  const beat=Math.floor(g.beat)+1
  // The maximum simulation tick travels less than one step. Locate the
  // heel strike within that tick and carry the remaining distance forward.
  const offset=Math.max(0,distance-remain)
  const plant=foot(to.x,to.z,heading,length*stance*.5-offset,width*side(beat))
  return {beat:beat+offset/length,at,heading,plant,trailing:g.plant,length,width,stance}
}
export function feetAt(g:Gait):Feet{
  const {beat,stance,length,width,heading,at}=g
  const sample=(age:number,print:Print,s:number):Sole=>{
    // A reversal can leave the planted foot on the far side of the body.
    // Release that shoe early instead of stretching a leg across the turn.
    const limit=Math.hypot(width,length*stance*.5)+.055
    const excess=Math.hypot(at.x-print.x,at.z-print.z)-limit
    if(age<=stance&&excess<=0)return {...print,lift:0,planted:true}
    const t=Math.max(0,(age-stance)/(2-stance)),q=smooth(t)
    const reach=Math.max(-.53,Math.min(.53,length*(stance*.5-age+2*q)))
    const p=foot(at.x,at.z,heading,reach,s*width)
    // Ease out of the old print before swinging towards the new heading.
    const blend=smooth(Math.min(1,Math.max(t*3,excess/.25)))
    const x=print.x+(p.x-print.x)*blend,z=print.z+(p.z-print.z)*blend
    const lift=Math.max(Math.sin(t*Math.PI)**2*(stance<.7?.31:.205),
      Math.min(.11,Math.max(0,excess))*(1-q))
    const turn=heading-print.heading
    return {x,z,lift,heading:print.heading+Math.atan2(Math.sin(turn),Math.cos(turn))*q,planted:false}
  }
  const s=side(beat),phase=beat%1
  const a=sample(phase,g.plant,s),b=sample(phase+1,g.trailing,-s)
  return s===-1?[a,b]:[b,a]
}
export function gaitFrame(g:Gait,carry=false){
  // The source clips contact on keys 6 and 2, or 3 and 1 when loaded.
  return ((6+4*(g.beat%2))%8)*(carry?.5:1)
}
