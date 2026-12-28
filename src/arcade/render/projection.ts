import type {Input,MatchState} from '../../core/GameLogic'
import {visibleThreat,type Point} from '../../core/Pursuit'
import {observer} from '../../core/Sight'
import {elevation} from '../../world/Levels'

import {Projection,axesFor,Spring} from '../../engine/render'

export const basis=new Projection()
export const {sx,sy,point,plane,ray:viewRay}=basis
export const orient=(angle:number)=>basis.orient(angle)
export const worldAxes=(step:number,rot=0)=>axesFor(basis,step,rot)
export const at=(p:Point)=>({x:Math.round(sx(p.x,p.z)),y:Math.round(sy(p.x,p.z,elevation(p.x,p.z)))})
export function worldInput(i:Input){
  if(!i.mx&&!i.mz)return
  const {x,z}=basis.direction(i.mx,i.mz)
  i.mx=x;i.mz=z
}

export class Camera{
  private who=''
  private x=new Spring(0)
  private z=new Spring(0)
  private height=new Spring(0)
  private angle=0
  private goal=0
  constructor(){orient(0)}
  turn(dir:number){this.goal+=dir*Math.PI/4}
  get moving(){return this.angle!==this.goal}
  private reduced=window.matchMedia('(prefers-reduced-motion: reduce)').matches
  update(s:MatchState,dt:number){
    if(this.moving){
      const d=this.goal-this.angle
      this.angle=this.reduced||Math.abs(d)<.012?this.goal:this.angle+d*(1-Math.exp(-dt*13))
      orient(this.angle)
    }
    const m=observer(s.units)!
    const danger=visibleThreat(m,s.units[4])
    let x=m.x,z=m.z
    if(!this.reduced){
      const ahead=Math.min(1,m.speedNow/4)*(danger?.68:1.25)
      x+=Math.sin(m.rot)*ahead;z+=Math.cos(m.rot)*ahead
      if(danger){
        const pull=Math.min(.23,1/Math.max(1,Math.hypot(m.x-danger.x,m.z-danger.z)))
        x+=(danger.x-m.x)*pull;z+=(danger.z-m.z)*pull
      }
    }
    const y=elevation(m.x,m.z)
    if(this.who!==m.id||this.reduced){
      this.x=new Spring(x);this.z=new Spring(z);this.height=new Spring(y);this.who=m.id
    }else{
      this.x.update(x,dt);this.z.update(z,dt);this.height.update(y,dt)
    }
  }
  offset(w:number,h:number){
    const x=w*.5-sx(this.x.value,this.z.value),y=h*.47-sy(this.x.value,this.z.value,this.height.value)
    const ix=Math.round(x),iy=Math.round(y)
    return {x:ix,y:iy,fx:Math.round(2*(x-ix))*.5,fy:Math.round(2*(y-iy))*.5}
  }
}
