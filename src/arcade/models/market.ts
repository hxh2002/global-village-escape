import {Stack,glow} from '../../engine/model'

// Half spans are measured to the outside of the columns. The eaves can
// project past them, but the visible plinth always follows the collider.
export const marketPitch=.16
const wood=0x492239,red=0xae3533,gilt=0xe7aa59,stone=0x59607a
const gold=glow+0xffc765,light=glow+0xff9a43,flame=glow+0xff3c20
const edges=[-1,1]
function lantern(s:Stack,x:number,y:number,z:number,jade=false){
  s.box(x,y-5,z,1,10,1,gilt)
  s.ball(x,y,z,2,3,2,jade?0x197071:0xad2331)
  s.ball(x,y,z,2,2,2,jade?glow+0x36ffce:flame)
  for(const a of edges){
    s.box(x-1,y+3*a,z-1,3,1,3,gilt)
    s.put(x+2*a,y,z,gold).put(x,y,z+2*a,gold)
  }
}
// Build a sagging cord and its lanterns in the same local frame. Store
// the actual light positions so that a camera turn cannot separate them.
export function lanternRow(dx:number,dz:number,change:number){
  const s=new Stack(),lamps:{x:number;z:number;y:number}[]=[]
  const count=Math.round(Math.hypot(dx,dz)/1.38),n=Math.ceil(Math.hypot(dx,dz)/marketPitch)
  const knot=(q:number)=>[Math.round(dx*q/marketPitch),Math.round((change*q-2.36*q*(1-q))/marketPitch),Math.round(dz*q/marketPitch)]
  for(let i=0;i<=n;i++){
    const [x,y,z]=knot(i/n)
    s.put(x,y,z,wood)
  }
  for(let i=1;i<count;i++){
    const [x,y,z]=knot(i/count)
    lantern(s,x,y-4,z)
    lamps.push({x:x*marketPitch,y:(y-4)*marketPitch,z:z*marketPitch})
  }
  return {lamps,shape:s.finish()}
}
export function lanternPost(powered:boolean){
  const s=new Stack()
  s.box(-1,0,-1,3,3,3,stone).box(-1,3,-1,2,25,2,wood)
  s.box(0,3,0,1,25,1,red).box(-2,28,-1,5,1,10,wood)
  s.box(-1,29,-1,3,1,10,gilt).box(0,23,0,1,5,3,red)
  lantern(s,0,24,6,powered)
  return s.finish()
}
// The eaves rise most sharply at the four corners. Rows of pantiles
// follow each slope to the hips, capped by a high ridge and two chiwei.
function eaves(s:Stack,w:number,d:number,y:number,rise:number,tower=false,hue=0){
  const ridge=tower?0:Math.max(1,w-Math.round(Math.min(w*.62,d*.68)))
  const tiles=hue%2?[0x183248,0x245062,0x428381]:[0x182641,0x294260,0x507190]
  for(let z=-d;z<=d;z++)for(let x=-w;x<=w;x++){
    const side=(Math.abs(x)-ridge)/(w-ridge),front=Math.abs(z)/d
    const slope=Math.max(side,front),corner=(Math.abs(x)/w)**5*front**4
    const h=y+Math.round(rise*(1-slope)**1.45+3.5*corner)
    const rib=side>front?z:x
    const tile=tiles[rib%3===0?2:(rib%3+3)%3]
    s.put(x,h,z,tile).put(x,h-1,z,slope===1?gilt:tiles[0])
    if(slope===1)s.put(x,h-2,z,wood)
    if(Math.abs(side-front)<.55/d)s.put(x,h+1,z,0x81a9a6)
  }
  const top=y+rise
  if(tower){
    s.box(-1,top-1,-1,3,7,3,gilt).box(0,top,0,1,13,1,gold)
    for(const j of [2,5,8])s.ball(0,top+j,0,2,1,2,j===8?gold:0xba7a39)
  }else{
    s.box(-ridge,top,-1,ridge*2+1,2,3,tiles[1]).box(-ridge,top+2,0,ridge*2+1,1,1,gilt)
    for(const a of edges)s.box(ridge*a-1,top+1,-1,3,3,3,tiles[2]).box((ridge+2)*a,top+3,0,1,3,1,gilt)
  }
  for(const a of edges)for(const b of edges){
    s.box(w*a,y+3,d*b,1,3,1,gilt).put((w+1)*a,y+6,(d+1)*b,gold)
  }
}
function storey(s:Stack,w:number,d:number,y:number,h:number,seed:number){
  s.box(-w,y,-d,w*2+1,1,d*2+1,stone)
  for(const side of [false,true])for(const a of edges){
    const r=side?d:w,face=side?w:d
    const beam=(u:number,b:number,v:number,length:number,height:number,thick:number,col:number)=>{
      const z=a>0?face+v:1-face-v-thick
      if(side)s.box(z,y+b,u,thick,height,length,col)
      else s.box(u,y+b,z,length,height,thick,col)
    }
    beam(-r,1,-1,r*2+1,h-1,1,wood)
    beam(-r,1,0,r*2+1,2,1,0x848399)
    beam(-r,4,0,r*2+1,1,1,red)
    const bays=Math.max(2,Math.round(r/5))
    for(let i=0;i<bays;i++){
      const l=Math.round(i*2*r/bays)-r,n=Math.round((i+1)*2*r/bays)-r-l
      const pane=(i+seed+Number(side))%5
      beam(l+1,5,0,n-1,h-9,1,pane===0?0x7c4644:pane===2?gold:light)
      for(let j=2;j<n;j+=3)beam(l+j,5,1,1,h-9,1,wood)
      beam(l,6,1,n,1,1,wood)
      beam(l,h-7,1,n,1,1,wood)
      beam(l,2,1,2,h-2,1,red)
      beam(l,h-4,2,2,3,1,gilt)
      beam(l-1,h-3,3,4,1,1,0x36888a)
      beam(l-2,h-2,4,6,1,1,red)
    }
    beam(-r-1,h-4,1,2*r+3,2,1,wood)
    beam(-r-2,h-2,2,2*r+5,1,1,gilt)
    beam(-r-3,h-1,3,2*r+7,1,1,red)
    // Low balustrades at the upper galleries.
    if(y>1){
      beam(-r-2,1,2,2*r+5,1,2,red)
      beam(-r-2,4,3,2*r+5,1,1,gilt)
      for(let i=-r;i<=r;i+=3)beam(i,2,3,1,2,1,red)
    }
    if(!side){
      for(const sign of edges)lantern(s,sign*(r-2),y+h-6,a*(face+4))
      if(r>=11&&y<2){
        beam(-6,h-13,3,13,12,1,gilt)
        beam(-5,h-12,4,11,10,1,0x14243c)
        // 九格木匾。由上到下依次刻出「東」「茶」「米」。
        const mark=[
          [16,511,16,254,146,254,56,84,403],
          [68,511,68,16,108,387,124,84,146],
          [16,146,84,16,511,56,84,146,273],
        ][seed%3]
        mark.forEach((row,j)=>{for(let i=0;i<9;i++)if(row&(1<<i))beam(i-4,h-3-j,5,1,1,1,0xffcc83)})
      }
    }
  }
}
export function hall(w:number,d:number,seed:number,levels=1,pagoda=false){
  const s=new Stack()
  let y=0
  for(let i=0;i<levels;i++){
    const top=i===levels-1,h=i?14:18
    storey(s,w,d,y,h,pagoda&&levels===3?0:i+seed)
    y+=h
    eaves(s,w+5,d+5,y+1,top?(pagoda?12:Math.max(5,Math.round(d*.53))):6,top&&pagoda,seed)
    w=Math.max(5,w-3);d=Math.max(5,d-2)
    y+=5
  }
  return s.finish()
}
export function tiledCanopy(w:number,d:number){
  const s=new Stack()
  eaves(s,w+2,d+2,2,Math.min(9,Math.round(d*.5)),false,1)
  return s.finish()
}
export function marketGate(){
  const s=new Stack()
  for(const a of edges){
    s.box(15*a-1,0,-2,3,21,5,red).box(15*a-2,0,-3,5,4,7,stone)
    s.box(15*a-1,15,-2,3,1,5,gilt)
    for(const b of edges)lantern(s,15*a,17,5*b)
  }
  s.box(-18,19,-2,37,4,5,wood).box(-19,22,-3,39,1,7,gilt)
  eaves(s,21,7,24,6,false,1)
  return s.finish()
}
export function stall(w:number,d:number,seed:number,canopy=true){
  const s=new Stack(),cloth=[0xc94034,0x158587,0xb63c53,0xd48037][seed%4]
  s.box(-w,0,-d,w*2+1,7,d*2+1,wood).box(-w,2,-d,w*2+1,4,d*2+1,red)
  s.box(-w,7,-d,w*2+1,1,d*2+1,gilt)
  for(let x=1-w;x<w;x+=3)for(let z=1-d;z<d;z+=3){
    s.ball(x,8,z,1,1,1,[light,0x9eb941,0xff5531,0xffdf99][(seed+x+z)&3])
    if((x-z)%3===0)s.put(x,10,z,0xffd995)
  }
  if(canopy){
    for(const a of edges)for(const b of edges)s.box(a*(w-1),0,b*(d-1),1,17,1,wood)
    for(let x=-w-1;x<=w+1;x++){
      const col=(x+w)%6===0?0xf9c887:cloth
      for(let z=-d-2;z<=d+2;z++)s.box(x,17-Math.round(Math.abs(z)*.52),z,1,2,1,col)
      for(const a of edges)s.box(x,14-Math.round((d+2)*.52)+Number(x%4===0),a*(d+2),1,3,1,col)
    }
    for(const a of edges)lantern(s,a*(w-1),12,-a*(d+3))
  }
  return s.finish()
}
