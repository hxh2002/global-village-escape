export type Rect={x0:number;x1:number;z0:number;z1:number}
export type Region<M>=Rect&{value:M}
export const contains=(r:Rect,x:number,z:number,pad=0)=>
  x>=r.x0-pad&&x<=r.x1+pad&&z>=r.z0-pad&&z<=r.z1+pad

// Compile overlays once. Later layers win, including a shared boundary.
// The same disjoint rectangles answer point queries and bound entire decals.
export class SurfaceMap<M>{
  private cells:Region<M>[]=[]
  private layers:Region<M>[]=[]
  constructor(bounds:Rect,base:M){this.paint(bounds,base)}
  paint(bounds:Rect,value:M){
    const {x0,x1,z0,z1}=bounds
    if(!(x1>x0&&z1>z0))throw RangeError('Invalid surface bounds')
    const next:Region<M>[]=[]
    for(const c of this.cells){
      const l=Math.max(c.x0,x0),r=Math.min(c.x1,x1),t=Math.max(c.z0,z0),b=Math.min(c.z1,z1)
      if(l>=r||t>=b){next.push(c);continue}
      if(c.z0<t)next.push({...c,z1:t})
      if(c.z1>b)next.push({...c,z0:b})
      if(c.x0<l)next.push({...c,z0:t,z1:b,x1:l})
      if(c.x1>r)next.push({...c,z0:t,z1:b,x0:r})
    }
    const region={x0,x1,z0,z1,value}
    this.layers.push(region);next.push(region)
    this.cells=next
    return this
  }
  at(x:number,z:number){
    for(let i=this.layers.length-1;i>=0;i--){
      const r=this.layers[i]
      if(contains(r,x,z))return r.value
    }
  }
  regions(value:M):readonly Readonly<Rect>[] {return this.cells.filter(c=>c.value===value)}
}
