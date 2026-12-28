import {type Ctx,layer,rect,paint,star} from './pixel'
import {point,sx,sy} from './projection'
import {dice} from './city'
import {pool} from './lighting'
import type {Stage} from './stack'
import {plane,materialAt,reflective,type Material} from './surface'

// Openings in the canopy along the streets, freight yard and waterfront.
// Keep them on exposed paving, away from floor changes and indoor objectives.
const gaps=[
  [-34,1],[-23,-6],[-14,1],[-4,-2],[6,1],[15,-2],[27,1],[37,-1],
  [-17,-17],[-6,-19],[5,-14],[26,-14],[-30,20],[-17,15],[-6,10],
  [1,17],[11,14],[22,8],[33,20],[-21,26],[-9,24],[2,26],[15,26],[27,27],
  [-29,32],[-13,33],[5,32],[21,32],[36,31],
]

// Paint broken banks in two scales of short, flat strokes. Each stamp
// drifts as one shape; the fine grain never re-rolls between frames.
function bank(seed:number){
  const c=layer(144,44),random=dice(seed)
  for(let i=0;i<12;i++){
    const u=14+random(108),v=14+random(16)
    const r=9+random(16)
    for(let j=0;j<16;j++){
      const x=u+random(2*r)-r,y=v+random(14)-7
      const width=4+random(r)
      rect(c,x,y,width,1+random(4),j%4?'#417bb629':'#569ad044')
      if(j%3===0)rect(c,x-4,y-2,width*.65,1,'#94ecf135')
    }
  }
  return c.canvas
}
function beams(seed:number){
  const c=layer(100,124),rand=dice(seed)
  for(const [center,w,ink] of [[47,31,'#589cef17'],[46,13,'#70d4fd2b'],[27,3,'#93eded30'],
    [60,4,'#96eaff21'],[72,8,'#5ac9ff1c'],[81,1,'#9edef638']] as const){
    // Vary the broken tips across each ribbon, like a dry brush.
    const from=rand(14),to=104+rand(8)
    for(let x=-w;x<w;x++){
      const k=Math.abs(x/w)
      const top=from+rand(13)+Math.round(k*k*16)
      const end=to+rand(11)-Math.round(k*k*9)
      for(let i=top;i<end;i++)if(k<.52+.48*i/110)rect(c,center+x,i,1,1,ink)
    }
  }
  for(let i=0;i<32;i++)rect(c,18+rand(59),104+rand(19),3+rand(13),1,'#9efaff35')
  return c.canvas
}
let plumes:HTMLCanvasElement[]|undefined,rays:HTMLCanvasElement[]|undefined
type Visible=(x:number,y:number,r:number)=>boolean

export function moonlight(c:Ctx,stage:Stage,t:number,visible:Visible,moving:boolean){
  if(!plumes||!rays){
    plumes=[bank(71),bank(833),bank(543)]
    rays=[beams(121),beams(782)]
  }
  const turn=sx(-3.85,-1.8),rise=118-sy(-3.85,-1.8)
  const time=moving?t:0
  c.save();c.globalCompositeOperation='lighter'
  for(let i=0;i<gaps.length;i++){
    const [x,z]=gaps[i],height=z>29?-1.4:0
    const [u,v]=point(x,z,height)
    if(!visible(u,v-35,128))continue
    const wind=Math.sin(time*.41+i*7.2),q=i*2.3+time*.29
    const material=materialAt(x,z),water=material==='water'
    const bright=i%3!==1
    const spread=bright?1:.67
    if(bright){
      c.save()
      c.translate(Math.round(u+wind*4),Math.round(v))
      c.transform(1,0,-turn/124,rise/124,0,0)
      c.globalAlpha=.56+.14*Math.sin(q)
      paint(c,rays[i%2],-50,-120)
      c.restore()
      stage.illuminate(u,v-21,sy(x,z)+height*12+19,68,0x164e7a,'sky')
    }
    c.save();plane(c,u,v)
    c.globalAlpha=water?.54:material==='grass'?.26:.32
    paint(c,plumes[i%3],-72+wind*15,-25+3*Math.sin(q))
    c.globalAlpha=1
    for(let j=0;j<13;j++){
      const a=Math.sin(i*5+j*13+time*1.4),b=Math.sin(j*31+i*7)
      const x=b*29+a*3,y=Math.sin(j*47)*10+a*1.5
      if(material==='grass'){
        rect(c,x,y,2,3,'#60c09182');rect(c,x+a,y-1,2,1,'#abf6bd74')
      }else if(material==='gravel')rect(c,x,y,2,1,'#d1b99b70')
      else rect(c,x,y,water?11+j%13:3+j%6,1,j%3?'#54bdd945':'#96ebff73')
    }
    c.restore()
    if(!moving)continue
    for(let j=0;j<(bright?12:6);j++){
      const f=(time*(.068+.012*(j%4))+j*.618+i*.45)%1
      const p=u+Math.sin(i*72+j*12)*37*spread+Math.sin(f*7+j)*6+turn*f*.26
      const h=v+6-f*(bright?72:38)
      const warm=(j+i)%4===0
      const color=warm?'#ffcd74':'#80fff0'
      if(f<.12||f>.9)continue
      if(j%4===0){
        pool(c,p,h,5,4,color+'8b')
        if(Math.sin(time*2+j+i)>.7)star(c,p,h,color,2)
      }
      rect(c,p,h,1,1,color)
    }
  }
  c.restore()
}

// Work in the receiving surface's frame. The canal carries long ripples,
// while highlights on paving stop at the next mortar joint.
export function reflection(c:Ctx,x:number,y:number,t:number,hue:string,seed:number,width:number,m:Material){
  if(!reflective(m))return
  c.save();plane(c,x,y)
  for(let n=0;n<18;n++){
    const a=n*2.13+seed,b=Math.sin(a+t*2.6)
    const u=Math.cos(a)*width*.62+width*.21*b,v=n*1.56+Math.sin(a*5+t)
    const len=m==='water'?width*(1+.6*b):m==='metal'?9:2+width*(.33+.19*Math.sin(a*3))
    rect(c,u-len*.5,v,len,1,hue+(n<8?'92':n<14?'61':'3c'))
    if(b>.65)rect(c,u,v,2+n%4,1,'#fffbd69b')
  }
  c.restore()
}
