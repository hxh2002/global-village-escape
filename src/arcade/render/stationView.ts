import {gaitFrame} from '../../core/Gait'
import {footing} from './footing'
import {portraitFrame} from './portrait'
import type {Station} from '../station'
import type {Unit,GameEvent} from '../../core/GameLogic'
import {BLOCKS,hasLineOfSight} from '../../world/MapData'
import {range,departed} from '../../core/Pursuit'
import {observer} from '../../core/Sight'
import {bosses,runners} from '../game'
import {footprint} from './receivers'
import {wetPortrait,nearStreet} from './reflections'
import type {Pose} from '../models'
import {puppet} from './puppets'
import {texture} from '../../engine/render'
import {elevation} from '../../world/Levels'
import {type Ctx,viewport,rect,star,label,ink,gold,mint,white,oval} from './pixel'
import {Landscape} from './landscape'
import {at,Camera,sx,sy,basis} from './projection'
import {Atmosphere,CastShadow,pool,shade} from './lighting'

const danger='#ff5673'
export function bar(c:Ctx,x:number,y:number,w:number,value:number,color:string){
  rect(c,x-1,y-1,w+2,5,ink)
  rect(c,x,y,w,3,'#3e4064')
  rect(c,x,y,w*value,3,color)
}
function bolt(c:Ctx,x:number,y:number){
  for(let i=0;i<5;i++){rect(c,x+1-i,y-5+i,4,1,gold);rect(c,x-i+1,y+i,3,1,gold)}
  rect(c,x-3,y-1,7,1,gold)
}
function chevron(c:Ctx,x:number,y:number,color:string){
  for(let i=0;i<5;i++)rect(c,x-5+i,y+i,11-i*2,1,color)
}
export class StationView{
  readonly scene=new Landscape()
  readonly camera=new Camera()
  private atmosphere=new Atmosphere()
  private shadow=new CastShadow()
  private gesture:{start:number;pose:'scan'|'lock'}|null=null
  private hand:{pose:'scoop'|'throw';start:number}|null=null
  private pulse=0
  private ring:{x:number;z:number;r:number;age:number}|null=null
  private hasActed=false
  private motion=new Map<string,{pose:Pose;phase:number;yaw:number;time:number}>()
  constructor(private match:Station){}
  update(dt:number){
    const {me,state}=this.match
    this.camera.update(state,dt)
    if(me.speedNow>.1||me.action!=='idle')this.hasActed=true
    this.pulse=Math.max(0,this.pulse-dt)
    if(this.ring&&(this.ring.age+=dt)>1.25)this.ring=null
  }
  event(e:GameEvent){
    const {me,state}=this.match
    this.scene.event(e,state)
    if(e.type==='stone'){
      this.hand={pose:e.action==='picked'?'scoop':'throw',start:state.time}
      this.hasActed=true
    }
    if(e.type==='scan'||e.type==='lock')this.gesture={pose:e.type,start:state.time}
    if(e.type==='scan')this.ring={x:e.x,z:e.z,r:e.r,age:0}
    if(e.type==='hit'&&e.id===me.id)this.pulse=.28
  }
  private figure(c:Ctx,u:Unit,t:number,after:(()=>void)[]){
    const x=sx(u.x,u.z),y=sy(u.x,u.z,elevation(u.x,u.z)),stage=this.scene.stage,me=u.isLocal,bad=u.role==='custodian'
    const key=this.scene.key(u),id=bad?this.match.boss:u.charIndex===this.match.pilot%4?this.match.pilot:u.charIndex
    const walking=!!u.gait,swing=this.scene.swing(u.id,t),carry=u.state==='carried'
    const gesture=bad&&this.gesture&&t-this.gesture.start<.55?this.gesture:null
    const hand=me&&this.hand&&t-this.hand.start<.36?this.hand:null
    const action=u.action
    const pose:Pose=bad?(
      swing>0||action==='swing'?'swing':
      action==='pickup'||action==='place'||action==='search'?'pickup':
      u.carrying?'carry':gesture?gesture.pose:walking?'walk':'idle'
    ):carry?'carried':u.state==='down'?'down':u.state==='restrained'?'restrained':
      u.vault>0?'vault':action==='heal'||action==='rescue'?'heal':
      action==='work'||action==='lever'?'work':
      hand?hand.pose:walking?u.state==='injured'?'injured':action==='run'?'run':'walk':'idle'
    // Keep gait phase through walk/run transitions. A step is tied to
    // travel speed, while one-shots follow the simulation's actual timer.
    const yaw=(me&&!this.hasActed&&!bad?0:u.rot)+(u.cornerLook??0)
    let m=this.motion.get(u.id)
    if(!m){m={pose,phase:0,yaw,time:t};this.motion.set(u.id,m)}
    const dt=Math.min(.1,Math.max(0,t-m.time))
    m.time=t
    const delta=yaw-m.yaw
    m.yaw+=Math.atan2(Math.sin(delta),Math.cos(delta))*(1-Math.exp(-dt*23))
    const gait=u.gait
    if(m.pose!==pose){m.phase=0;m.pose=pose}
    m.phase+=dt*(pose==='idle'?2.8:7)
    const frame=pose==='swing'?(1-swing)*3:pose==='vault'?u.vault*3:
      hand&&pose===hand.pose?Math.min(3,(t-hand.start)*8.33):
      gesture&&pose===gesture.pose?Math.min(3,(t-gesture.start)*6):
      gait?gaitFrame(gait,pose==='carry'):pose==='carry'?0:m.phase
    const attack=1-swing
    const slash=swing>0?Math.max(0,Math.min(1,(attack-.52)*2.4)):0
    const theta=Math.atan2(basis.xz,basis.xx)+m.yaw+(swing>0?-.45*Math.sin(attack*Math.PI)+slash*.62:0)
    // Upper-body gestures can play without stealing a step. Moving
    // figures use the current sub-frame, including both planted soles.
    const image=(below=false)=>gait?
      portraitFrame(id,bad,theta,frame,pose,false,1,below,footing(gait,theta,bad,below)):
      puppet(id,bad,theta+(carry?Math.PI/2:0),frame,pose,false,1,below)
    const p=image()
    const rise=57.6*u.vault*(1-u.vault)+(carry?15:0)
    const rotX=Math.sin(u.rot),rotZ=Math.cos(u.rot)
    if(me){
      c.save()
      if(footprint(c,u.x,u.z,45)){
        const light=bad?'#ff4858':'#ffb23d'
        pool(c,rotX*11,rotZ*11,39,32,light+'47')
        pool(c,0,0,21,17,light+'51')
      }
      c.restore()
    }
    const z=sy(u.x,u.z)+12*elevation(u.x,u.z)
    if(!carry){
      const river=u.z>24&&this.scene.canal.active&&basis.xx>0
      const wet=nearStreet(u,4.5)
      if(river||wet){
        // Same joints and heading, viewed from below the reflecting plane.
        const underside=image(true)
        if(river)this.scene.canal.figure(underside,u.x,u.z,elevation(u.x,u.z)*12+rise)
        if(wet)wetPortrait(c,underside,u,this.atmosphere.particles?t:0,rise)
      }
      if(gait)this.shadow.draw(c,p,x,y,bad?52:41,key.x,key.y)
      else shade(c,texture(p),x,y,bad?52:41,key.x,key.y,p)
    }
    const shoulder=carry?12:0
    stage.figure(u.id,p,x+Math.cos(theta)*shoulder,y-rise-Math.sin(theta)*shoulder*.3,
      z+rise+(me?3:0)-Math.sin(theta)*shoulder,me?0xff95edff:bad?0xff8570ff:0xffdeff67,key.strength,key.color)
    if(bad&&id===1){
      for(let i=1;i<=5;i++){
        const ahead={x:u.x+rotX*i,z:u.z+rotZ*i}
        if(!hasLineOfSight(u.x,u.z,ahead.x,ahead.z))break
        const point=at(ahead)
        pool(c,point.x,point.y,13+4*i,10+2*i,'#ffb64229')
        stage.illuminate(point.x,point.y-8,sy(ahead.x,ahead.z)+8,38,0x794514)
      }
    }
    after.push(()=>{
      const tall=u.state==='down'?15:-p.top/2+rise
      if(me){
        rect(c,x-6,y+2,13,1,gold)
        chevron(c,x,y-tall-8+Math.sin(t*5),gold)
        if(walking&&!bad)bar(c,x-9,y+5,18,u.stamina,u.stamina>.26?mint:danger)
        if(!bad&&this.match.engine.talentLeft>(this.match.pilot===3?30:18))
          for(let j=0;j<6;j++)star(c,x+Math.sin(t*5+j)*17,y-14+Math.cos(t*5+j)*16,runners[this.match.pilot].color,2)

      }else rect(c,x-3,y-tall-2,7,2,bad?danger:mint)
      if(swing>0||u.action==='swing'){
        const dir=Math.atan2(sy(rotX,rotZ),sx(rotX,rotZ))
        c.save();c.translate(x,y-10);c.scale(1,.69)
        const edge=dir-1.4+2.8*slash
        c.beginPath();c.lineWidth=1;c.strokeStyle='#ff617887'
        c.arc(0,0,31,dir-1.4,dir+1.4);c.stroke()
        if(slash>0){
          for(let j=0;j<7;j++){
            c.beginPath();c.lineWidth=1+j*.54;c.globalAlpha=(j+1)/7
            c.strokeStyle=j===6?white:danger
            c.arc(0,0,31+j*.48,edge-(7-j)*.31,edge-(6-j)*.31+.05);c.stroke()
          }
        }
        c.restore()
      }
      if(u.state==='injured'||u.state==='down'||u.state==='restrained'){
        rect(c,x+8,y-19,9,3,danger);rect(c,x+11,y-22,3,9,danger)
      }
      if(u.actionProgress>0&&['rescue','heal','pickup','place'].includes(u.action))bar(c,x-13,y+6,26,u.actionProgress,mint)
      if(u.state==='restrained')bar(c,x-12,y+5,24,u.restraintLeft/u.restraintMax,danger)
    })
  }
  draw(c:Ctx,dt=0){
    const {width:w,height:h}=viewport(c)
    const s=this.match.state,m=observer(s.units)!,t=s.time
    const {x:dx,y:dy,fx,fy}=this.camera.offset(w,h)
    this.atmosphere.sample(dt)
    c.save();c.translate(fx,fy)
    const target=this.match.target,active=s.tasks.find(a=>a===target?.site)
    const actors=s.units.filter(u=>!departed(u)&&!u.hidden&&(u.visible||u.isLocal))
    const subjects=actors.map(u=>({x:u.x,z:u.z}))
    if(m.hidden)subjects.push(m)
    if(target&&range(m,target.site)<13)subjects.push(target.site)
    const frame={x:dx,y:dy,t,dt,waterTime:this.atmosphere.reduced?0:t,dust:this.atmosphere.particles,eye:m,guard:m.role==='custodian',rotating:this.camera.moving,boss:this.match.boss,district:this.match.district}
    this.scene.fog.field.update(dt,m)
    this.scene.begin(c,frame,s,subjects)
    if(this.ring){
      const r=this.ring,{x,y}=at(r)
      c.save();c.translate(x,y);c.transform(basis.xx/16,basis.yx/16,basis.xz/16,basis.yz/16,0,0)
      c.beginPath();c.strokeStyle=bosses[this.match.boss].color;c.lineWidth=2
      c.arc(0,0,r.r*16*Math.min(1,r.age*1.65),0,Math.PI*2);c.stroke();c.restore()
    }
    let px=m.x,pz=m.z
    for(const [xx,zz] of s.trail?.path??[]){
      const len=Math.hypot(xx-px,zz-pz)
      for(let i=t%.8;i<len;i+=.8){
        const {x,y}=at({x:px+(xx-px)*i/len,z:pz+(zz-pz)*i/len})
        rect(c,x-2,y-2,5,5,ink);rect(c,x-1,y-1,3,3,this.match.guard?danger:mint)
      }
      px=xx;pz=zz
    }
    const after:(()=>void)[]=[]
    for(const u of actors){
      const p=at(u)
      if(p.x+dx>=-45&&p.x+dx<=w+45&&p.y+dy>=-30&&p.y+dy<=h+88)this.figure(c,u,t,after)
    }
    this.scene.finish(c,dx,dy)
    for(const p of s.posts)if(m.carrying){
      const {x,y}=at(p)
      chevron(c,x,y-36,danger)
    }
    for(const a of s.tasks){
      const {x,y}=at(a),col=a.done?mint:a.lockedFor?danger:gold
      if(x+dx< -18||x+dx>w+18||y+dy< -12||y+dy>h+40)continue
      if(a!==active&&this.scene.stage.covered(x,y-14,sy(a.x,a.z)+elevation(a.x,a.z)*12+22))continue
      if(range(a,m)>2){
        if(a.done)star(c,x,y-9,mint,4)
        else if(a.lockedFor)label(c,x,y-9,'×',danger)
        else bolt(c,x,y-9)
        bar(c,x-12,y+4,24,a.progress,col)
        if(!a.done)chevron(c,x,y-30+Math.sin(t*5)*2,col)
      }
    }
    for(const e of s.exits){
      const {x,y}=at(e),col=e.open?mint:e.powered?gold:'#a798ce'
      if(x+dx< -24||x+dx>w+24||y+dy< -12||y+dy>h+56)continue
      if(range(e,m)>2){
        label(c,x,y-44,e.open?'撤离':e.powered?'拉闸':'出口',col)
        bar(c,x-14,y+4,28,e.progress,col)
      }
    }
    for(const draw of after)draw()
    // Shared progress belongs to the site. Show it once below the whole group.
    const nearby=[...s.tasks,...s.exits].find(a=>range(a,m)<=2)
    if(nearby){
      const a=at(nearby),p=at(m)
      if(nearby.progress>0&&nearby.progress<1)
        bar(c,(p.x+a.x)*.5-16,Math.max(p.y,a.y)+11,32,nearby.progress,mint)
    }
    if(active&&range(active,m)>2&&range(active,m)<13){
      const p=at(active)
      label(c,p.x,p.y-38,'电箱 '+(s.tasks.indexOf(active)+1),active.lockedFor?danger:gold)
    }
    if(s.heard){
      const p=at(s.heard)
      star(c,p.x,p.y,danger,7)
    }
    c.restore()
    if(this.pulse)rect(c,0,0,w,h,'#ff33572a')
    if(!this.match.guard&&s.threat>.25){
      const thickness=Math.round(2+s.threat*3)
      for(const x of [0,w-thickness]){
        rect(c,x,0,thickness,h,'#aa163a')
        for(let j=-18+Math.floor(t*26)%18;j<h;j+=18)
          rect(c,x,j,thickness,10,'#ff5361')
      }
    }
    if(s.skillCheck){
      const sc=s.skillCheck,x=Math.round(w/2)-63,y=Math.round(h*.56)
      rect(c,x-3,y-3,132,16,ink);rect(c,x,y,126,10,'#4e5390')
      rect(c,x+126*sc.z0,y,126*(sc.z1-sc.z0),10,gold)
      rect(c,x+126*sc.t-1,y-2,3,14,white)
    }
  }
  map(c:Ctx){
    const s=this.match.state
    rect(c,0,0,160,116,'#0c1842')
    c.save()
    c.translate(80,58);c.transform(basis.xx*.044,basis.yx*.046,basis.xz*.044,basis.yz*.046,0,0)
    for(const b of BLOCKS)rect(c,b.x0*2,b.z0*2,Math.max(1,(b.x1-b.x0)*2),Math.max(1,(b.z1-b.z0)*2),'#3b5075')
    c.restore()
    const xOf=(p:{x:number;z:number})=>Math.round(80+sx(p.x,p.z)*.088)
    const yOf=(p:{x:number;z:number})=>Math.round(58+sy(p.x,p.z)*.092)
    for(const a of s.tasks)rect(c,xOf(a)-3,yOf(a)-3,6,6,a.done?mint:a.lockedFor?danger:gold)
    for(const a of s.exits)rect(c,xOf(a)-3,yOf(a)-4,6,8,a.powered?mint:'#757eae')
    if(this.match.me.carrying)for(const a of s.posts)star(c,xOf(a),yOf(a),danger,4)
    for(const u of s.units){
      if((!u.visible&&!u.isLocal)||departed(u))continue
      const x=xOf(u),y=yOf(u)
      oval(c,x,y,5,5,ink);oval(c,x,y,4,4,u.role==='custodian'?danger:mint)
      if(u.isLocal)star(c,x,y,white,6)
    }
    const site=this.match.target?.site
    if(site&&range(this.match.me,site)>2){
      c.strokeStyle=white;c.lineWidth=2;c.strokeRect(xOf(site)-6,yOf(site)-6,12,12)
    }
  }
}
