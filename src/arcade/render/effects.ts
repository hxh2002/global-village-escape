import {type Ctx,line,rect,white,oval} from './pixel'

// Like the original particle emitter, evaluate a burst from event age.
// No extra simulation ticks or random numbers from the gameplay stream.
export function sparks(c:Ctx,x:number,y:number,age:number,color:string,size:number,seed:number){
  for(let i=0;i<Math.ceil(6*size);i++){
    const a=i*2.4+seed,k=.5+.5*Math.sin(i*43+seed)
    const t=age/(.34+.28*k)
    if(t<0||t>=1)continue
    const dx=Math.cos(a)*(11+12*k)*size,dy=Math.sin(a)*13-19*k
    const v=y+t*(dy+27*t),u=x+dx*t
    const p=Math.max(0,t-.12*(1-t))
    line(c,x+dx*p,y+p*(dy+27*p),u,v,color)
    if(t<.46)rect(c,u,v,1,1,white)
  }
}

// The train vents in three stepped layers, with the lit lip on the
// window side of the plume. Keep all of it behind the platform and actors.
export function steam(c:Ctx,x:number,y:number,t:number){
  for(let i=0;i<8;i++){
    const a=(t*.68+i/8)%1,r=Math.round(2+a*7)
    const u=x-a*a*28+Math.sin(i*2+t*3)*a*6,v=y-a*39
    const col=a>.73?'#90d7e624':a>.36?'#84abc547':'#9bdad65e'
    oval(c,u,v,r,Math.ceil(r*.65),col)
    rect(c,u-r*.5,v-r*.63,r,1,a>.6?'#a0d6f04a':'#ffdb957d')
    if(a<.36)rect(c,u-1,v-2,3,3,'#fff8bb69')
  }
}
