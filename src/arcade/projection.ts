import type {Input,MatchState} from '../core/GameLogic'
import {visibleThreat,type Point} from '../core/Pursuit'
import {observer} from '../core/Sight'
import {elevation} from '../world/Levels'

// Rotate the whole ground basis. The inverse is used for steering, the same
// view direction for the depth test, cutaways and the radar.
export const viewRay={x:-.375,y:12.5/12,z:1}
export const basis={xx:16,xz:6,yx:-4,yz:11,angle:0}
export function orient(angle:number){
  const c=Math.cos(angle),s=Math.sin(angle)
  Object.assign(basis,{xx:16*c-6*s,xz:6*c+16*s,yx:-4*c-11*s,yz:11*c-4*s,angle})
  viewRay.x=-.375*c-s;viewRay.z=c-.375*s
}
export const sx=(x:number,z:number)=>basis.xx*x+basis.xz*z
export const sy=(x:number,z:number,y=0)=>basis.yx*x+basis.yz*z-12*y
export const point=(x:number,z:number,y=0):[number,number]=>[sx(x,z),sy(x,z,y)]
export const at=(p:Point)=>({x:Math.round(sx(p.x,p.z)),y:Math.round(sy(p.x,p.z,elevation(p.x,p.z)))})
export function worldInput(i:Input){
  const dx=i.mx,dz=i.mz
  if(!dx&&!dz)return
  const x=basis.yz*dx-basis.xz*dz,z=basis.xx*dz-basis.yx*dx
  const gain=Math.hypot(dx,dz)/Math.hypot(x,z)
  i.mx=x*gain;i.mz=z*gain
}

class Spring{
  speed=0
  constructor(public value:number){}
  update(target:number,dt:number){
    const k=10,q=Math.exp(-k*dt),delta=target-this.value
    this.value+=delta*(1-(1+k*dt)*q)+dt*this.speed*q
    this.speed=this.speed*(1-k*dt)*q+delta*k*k*dt*q
  }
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
