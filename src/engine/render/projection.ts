import type {Ctx} from './pixel'

// World X,Z are metres, Y points up. Screen y = ground - rise,
// depth = ground + rise. Each view owns its basis, including during a turn.
export class Projection{
  xx=16;xz=6;yx=-4;yz=11;angle=0
  readonly ray={x:-.375,y:12.5/12,z:1}
  orient(angle:number){
    const c=Math.cos(angle),s=Math.sin(angle)
    this.xx=16*c-6*s;this.xz=6*c+16*s
    this.yx=-4*c-11*s;this.yz=11*c-4*s;this.angle=angle
    this.ray.x=-.375*c-s;this.ray.z=c-.375*s
  }
  sx=(x:number,z:number)=>this.xx*x+this.xz*z
  sy=(x:number,z:number,y=0)=>this.yx*x+this.yz*z-12*y
  point=(x:number,z:number,y=0):[number,number]=>[this.sx(x,z),this.sy(x,z,y)]
  depth(x:number,z:number,y=0){return this.sy(x,z)+12*y}
  unproject(u:number,v:number,depth=v){
    const g=(v+depth)*.5
    return {x:(u*this.yz-g*this.xz)/200,z:(g*this.xx-u*this.yx)/200,y:(depth-v)/24}
  }
  plane=(c:Ctx,u=0,v=0)=>c.transform(this.xx/16,this.yx/16,this.xz/16,this.yz/16,u,v)
  direction(dx:number,dz:number){
    const x=this.yz*dx-this.xz*dz,z=this.xx*dz-this.yx*dx
    const gain=Math.hypot(dx,dz)/(Math.hypot(x,z)||1)
    return {x:x*gain,z:z*gain}
  }
}

export class Spring{
  speed=0
  constructor(public value:number){}
  update(target:number,dt:number){
    const k=10,q=Math.exp(-k*dt),delta=target-this.value
    this.value+=delta*(1-(1+k*dt)*q)+dt*this.speed*q
    this.speed=this.speed*(1-k*dt)*q+delta*k*k*dt*q
  }
}
