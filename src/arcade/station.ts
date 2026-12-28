import {BLOCKS,hasLineOfSight} from '../world/MapData'
import {GameLogic,type Input,type Role,type Unit} from '../core/GameLogic'
import {Navigation} from '../core/Navigation'
import {guideTarget} from '../core/Guide'
import {departed,mobile,range} from '../core/Pursuit'
import {observer} from '../core/Sight'
import {bosses,runners} from './game'
import type {PlaySound} from './audio'
import {sheltered,materialAt,reflective} from './surface'
import {cordon} from '../core/Quick'
import type {Pose} from './actors'
import {puppet} from './puppets'
import {texture} from './stack'
import {elevation} from '../world/Levels'
import {type Ctx,viewport,rect,halo,star,label,ink,gold,mint,white,oval} from './pixel'
import {Landscape} from './landscape'
import {at,Camera,worldInput,sx,sy,basis} from './projection'
import {Atmosphere,pool,shade} from './lighting'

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
export const neutral=():Input=>({mx:0,mz:0,sprint:false,interact:false,skill1:false,skill2:false})
export class Station{
  engine:GameLogic
  private nav=new Navigation()
  private scene=new Landscape()
  private camera=new Camera()
  private atmosphere=new Atmosphere()
  private gesture:{start:number;pose:'scan'|'lock'}|null=null
  private pulse=0
  private ring:{x:number;z:number;r:number;age:number}|null=null
  private note=''
  private until=0
  private patrolId=''
  private hasActed=false
  private motion=new Map<string,{pose:Pose;phase:number;yaw:number;time:number;stride:number}>()
  state
  constructor(readonly side:Role,readonly pilot:number,readonly boss:number,private sound:PlaySound){
    this.engine=new GameLogic(side,Date.now()%100000,false,undefined,
      {runner:pilot,boss,name:runners[pilot].name,bossName:bosses[boss].name})
    this.state=this.engine.getState()
    this.navigate()
    this.camera.update(this.state,0)
  }
  get me(){return this.state.units.find(u=>u.isLocal)!}
  get guard(){return this.side==='custodian'}
  get sheltered(){return sheltered(observer(this.state.units)!)}
  get target(){
    const me=this.me
    if(this.guard&&!me.carrying){
      const seen=this.state.units.filter(u=>u.visible&&!u.isLocal&&(mobile(u)||u.state==='down'))
        .sort((a,b)=>range(a,me)-range(b,me))[0]
      if(seen)return {site:seen,label:seen.name,verb:'追击'}
      if(!this.state.heard){
        const posts=this.state.exits[0].powered?this.state.exits:
          this.state.tasks.filter(a=>!a.done&&a.lockedFor<=0)
        const post=posts.find(a=>a.id===this.patrolId)
        if(post)return {site:post,label:post.label,verb:'巡逻'}
      }
    }
    return guideTarget(me,this.state)
  }
  private navigate(){
    if(this.guard&&!this.me.carrying){
      const s=this.state,m=this.me
      const sites=s.exits[0].powered?s.exits:s.tasks.filter(a=>!a.done&&a.lockedFor<=0)
      const index=sites.findIndex(a=>a.id===this.patrolId)
      if(sites.length){
        // Stop at each checkpoint. A second tap takes the next leg, even
        // when the previous checkpoint is still the nearest one.
        if(index===-1){
          const near=sites.slice().sort((a,b)=>range(a,m)-range(b,m))[0]
          this.patrolId=near.id
        }else if(range(sites[index],m)<1.35&&hasLineOfSight(m.x,m.z,sites[index].x,sites[index].z)){
          this.patrolId=sites[(index+1)%sites.length].id
        }
      }
    }
    this.state.trail=this.nav.update(this.state,undefined,this.guard?this.target:undefined)
  }
  get gone(){return departed(this.me)}
  get points(){
    const {stats,tasksDone}=this.state
    return this.guard?stats.removed*650+stats.hits*125:stats.escaped*500+tasksDone*150+stats.rescues*100
  }
  get message(){
    const s=this.state,m=this.me
    if(this.gone)return '已离场 · 可快进结算'
    if(m.state==='restrained')return '等待营救 '+Math.ceil(m.restraintLeft)+' 秒'
    if(m.state==='carried')return '被带走 · 挣脱中'
    if(m.state==='down')return this.pilot===3&&!this.engine.talentLeft?'点急救站起来':'倒地 · 呼叫救援'
    if(s.scanWarning)return '点名预警 · 停下或进柜 '+s.scanWarning.toFixed(1)+' 秒'
    if(s.skillCheck)return '指针进入黄区时点校验'
    if(s.checkSoon)return '准备校验'
    if(s.time<this.until)return this.note
    if(s.message)return s.message
    if(!this.guard&&m.revealed>0)return '被点名！位置暴露 '+Math.ceil(m.revealed)+' 秒'
    if(!this.guard&&cordon(this.boss,s.tasks,m))return this.boss===2?'封路区 · 离开黄线后可翻墙':'园丁围栏 · 离开绿线恢复移速'
    if(!this.guard&&s.threat>.5)return '危险！附近有监护者'
    if(m.hidden)return '躲藏中 · 移动离开'
    if(m.action==='work')return '维修中 '+Math.floor(m.actionProgress*100)+'%'
    if(m.action==='lever')return '拉闸中 '+Math.floor(m.actionProgress*100)+'%'
    if(s.prompt)return s.prompt
    if(this.guard)return m.carrying?'送往红色拘束桩':this.target?.verb==='追击'?'靠近攻击 · 两次命中击倒':s.heard?'附近有动静！':'点巡逻沿红点走 · 点名找人'
    return s.trail?.following?'自动带路 · 移动取消':s.exits[0].powered?'前往出口，拉闸撤离':'点带路找电箱 · 停下点维修'
  }
  turn(direction:number){this.camera.turn(direction)}
  release(){this.engine.releaseControls();this.nav.stop()}
  step(dt:number,input:Input){
    const s=this.state
    worldInput(input)
    this.nav.steer(input,s.trail)
    this.engine.update(dt,input)
    this.state=this.engine.getState()
    this.navigate()
    this.camera.update(this.state,dt)
    if(this.me.speedNow>.1||this.me.action!=='idle')this.hasActed=true
    this.pulse=Math.max(0,this.pulse-dt)
    if(this.ring&&(this.ring.age+=dt)>1.25)this.ring=null
    const listener=observer(this.state.units)!
    const nearby=(cue:Parameters<PlaySound>[0],p:{x:number;z:number},radius:number,heavy=false)=>{
      const volume=1-range(listener,p)/radius
      if(volume<=.02)return
      this.sound(cue,volume,sx(p.x-listener.x,p.z-listener.z)/108,heavy)
    }
    for(const e of this.engine.drainEvents()){
      this.scene.event(e,this.state)
      if(e.type==='scan'||e.type==='lock')this.gesture={pose:e.type,start:this.state.time}
      if(e.type==='scan'){
        this.ring={x:e.x,z:e.z,r:e.r,age:0}
        if(range(listener,e)<=e.r+3)this.sound('scan')
      }
      if(e.type==='hit'&&e.id===this.me.id)this.pulse=.28
      if(e.type==='step'||e.type==='swing'||e.type==='hit'){
        const u=this.state.units.find(u=>u.id===e.id)
        // Keep unseen opponents anonymous. Threat already drives the heartbeat.
        if(!u||u.hidden||(!u.isLocal&&!u.visible))continue
        if(e.type==='step')nearby(e.surface,e,e.heavy?26:14,e.heavy)
        else if(e.type==='swing')nearby('swing',u,15)
        else nearby('hurt',e,15)
      }
      if(e.type==='clank')nearby('metal',e,e.source==='decoy'?34:e.source==='wall'?17:5,true)
      if(e.type==='taskTick'){
        const task=this.state.tasks.find(a=>a.id===e.id)
        if(task)nearby('relay',task,3)
      }
      if(e.type==='gateOpen'){
        const exit=this.state.exits.find(a=>a.id===e.exitId)
        if(exit)nearby('gate',exit,17)
      }
      if(e.type==='actionStart')this.sound('click')
      if((e.type==='chime'&&e.cue!=='school')||e.type==='skillCheck')this.sound('skill')
      if(e.type==='chime'&&e.cue==='power'){
        this.note=['校订完成 · 维修加速','干扰生效 · 点名中断','封锁已解除','急救成功','疾行中','幻影保护中'][this.pilot]
        this.until=this.state.time+1.2
      }
      if(e.type==='skillResult')this.sound(e.ok?'catch':'hurt')
      if(e.type==='exitsPowered'||e.type==='gateOpen'||e.type==='rescued'||e.type==='escaped'||e.type==='taskDone'||e.type==='restrained'||e.type==='lock'){
        const names={exitsPowered:'出口通电！',gateOpen:'闸门已开！',rescued:'成功解救',escaped:'有人逃出车站',taskDone:'维修完成',restrained:'有人被拘束',lock:'设施被封锁'}
        this.note=names[e.type];this.until=this.state.time+1.5;this.sound('catch')
      }
    }
  }
  private figure(c:Ctx,u:Unit,t:number,after:(()=>void)[]){
    const x=sx(u.x,u.z),y=sy(u.x,u.z,elevation(u.x,u.z)),stage=this.scene.stage,me=u.isLocal,bad=u.role==='custodian'
    const key=this.scene.key(u),id=bad?this.boss:me?this.pilot:u.charIndex
    const walking=u.speedNow>.18,swing=this.scene.swing(u.id,t),carry=u.state==='carried'
    const gesture=bad&&this.gesture&&t-this.gesture.start<.55?this.gesture:null
    const action=u.action
    const pose:Pose=bad?(
      swing>0||action==='swing'?'swing':
      action==='pickup'||action==='place'||action==='search'?'pickup':
      u.carrying?'carry':gesture?gesture.pose:walking?'walk':'idle'
    ):carry?'carried':u.state==='down'?'down':u.state==='restrained'?'restrained':
      u.vault>0?'vault':action==='heal'||action==='rescue'?'heal':
      action==='work'||action==='lever'?'work':
      walking?u.state==='injured'?'injured':action==='run'?'run':'walk':'idle'
    // Keep gait phase through walk/run transitions. A step is tied to
    // travel speed, while one-shots follow the simulation's actual timer.
    const yaw=(me&&!this.hasActed&&!bad?0:u.rot)+(u.cornerLook??0)
    let m=this.motion.get(u.id)
    if(!m){m={pose,phase:0,yaw,time:t,stride:0};this.motion.set(u.id,m)}
    const dt=Math.min(.1,Math.max(0,t-m.time))
    m.time=t
    const delta=yaw-m.yaw
    m.yaw+=Math.atan2(Math.sin(delta),Math.cos(delta))*(1-Math.exp(-dt*23))
    const stride=pose==='walk'||pose==='run'||pose==='injured'||pose==='carry'
    if(m.pose!==pose){m.phase=0;m.pose=pose}
    m.stride+=dt*Math.min(19,u.speedNow*(bad?2.65:3.38))
    m.phase+=dt*(pose==='idle'?2.8:7)
    const frame=pose==='swing'?(1-swing)*3:pose==='vault'?u.vault*3:
      gesture&&pose===gesture.pose?Math.min(3,(t-gesture.start)*6):
      stride?m.stride:m.phase
    const attack=1-swing
    const slash=swing>0?Math.max(0,Math.min(1,(attack-.52)*2.4)):0
    const theta=Math.atan2(basis.xz,basis.xx)+m.yaw+(swing>0?-.45*Math.sin(attack*Math.PI)+slash*.62:0)
    const p=puppet(id,bad,theta+(carry?Math.PI/2:0),frame,pose)
    const rise=57.6*u.vault*(1-u.vault)+(carry?15:0)+(stride?Math.sin(m.stride*Math.PI/2)*.58:0)
    const rotX=Math.sin(u.rot),rotZ=Math.cos(u.rot)
    if(me){
      const r=52+Math.sin(t*5.3)*2+Math.sin(t*11)
      const light=bad?'#ff4858':'#ffb23d'
      pool(c,x+sx(rotX,rotZ),y+sy(rotX,rotZ),r,r*.72,light+'55')
      pool(c,x,y,24,15,light+'65')
      halo(c,x,y-13,21,light+'44')
    }
    const z=sy(u.x,u.z)+12*elevation(u.x,u.z)
    if(!carry){
      if(this.atmosphere.particles&&!sheltered(u)&&reflective(materialAt(u.x,u.z)))this.scene.reflect(c,p,x,y,t)
      shade(c,texture(p),x,y,bad?52:41,key.x,key.y,p)
    }
    const shoulder=carry?12:0
    stage.figure(u.id,p,x+Math.cos(theta)*shoulder,y-rise-Math.sin(theta)*shoulder*.3,
      z+rise+(me?3:0)-Math.sin(theta)*shoulder,me?0xff95edff:bad?0xff8570ff:0xffdeff67,key.amber)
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
        if(!bad&&this.engine.talentLeft>(this.pilot===3?30:18))
          for(let j=0;j<6;j++)star(c,x+Math.sin(t*5+j)*17,y-14+Math.cos(t*5+j)*16,runners[this.pilot].color,2)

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
    const s=this.state,m=observer(s.units)!,t=s.time
    const {x:dx,y:dy,fx,fy}=this.camera.offset(w,h)
    this.atmosphere.sample(dt)
    c.save();c.translate(fx,fy)
    const target=this.target,active=s.tasks.find(a=>a===target?.site)
    const actors=s.units.filter(u=>!departed(u)&&!u.hidden&&(u.visible||u.isLocal))
    const subjects=actors.map(u=>({x:u.x,z:u.z}))
    if(m.hidden)subjects.push(m)
    if(target&&range(m,target.site)<13)subjects.push(target.site)
    const frame={x:dx,y:dy,t,dt,dust:this.atmosphere.particles,eye:m,guard:m.role==='custodian',rotating:this.camera.moving,boss:this.boss}
    this.scene.fog.field.update(dt,m)
    this.scene.begin(c,frame,s,subjects)
    if(this.ring){
      const r=this.ring,{x,y}=at(r)
      c.save();c.translate(x,y);c.transform(basis.xx/16,basis.yx/16,basis.xz/16,basis.yz/16,0,0)
      c.beginPath();c.strokeStyle=bosses[this.boss].color;c.lineWidth=2
      c.arc(0,0,r.r*16*Math.min(1,r.age*1.65),0,Math.PI*2);c.stroke();c.restore()
    }
    let px=m.x,pz=m.z
    for(const [xx,zz] of s.trail?.path??[]){
      const len=Math.hypot(xx-px,zz-pz)
      for(let i=t%.8;i<len;i+=.8){
        const {x,y}=at({x:px+(xx-px)*i/len,z:pz+(zz-pz)*i/len})
        rect(c,x-2,y-2,5,5,ink);rect(c,x-1,y-1,3,3,this.guard?danger:mint)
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
    if(!this.guard&&s.threat>.25){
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
    const s=this.state
    rect(c,0,0,160,116,'#0c1842')
    c.save()
    c.translate(80,58);c.transform(basis.xx*.044,basis.yx*.046,basis.xz*.044,basis.yz*.046,0,0)
    for(const b of BLOCKS)rect(c,b.x0*2,b.z0*2,Math.max(1,(b.x1-b.x0)*2),Math.max(1,(b.z1-b.z0)*2),'#3b5075')
    c.restore()
    const xOf=(p:{x:number;z:number})=>Math.round(80+sx(p.x,p.z)*.088)
    const yOf=(p:{x:number;z:number})=>Math.round(58+sy(p.x,p.z)*.092)
    for(const a of s.tasks)rect(c,xOf(a)-3,yOf(a)-3,6,6,a.done?mint:a.lockedFor?danger:gold)
    for(const a of s.exits)rect(c,xOf(a)-3,yOf(a)-4,6,8,a.powered?mint:'#757eae')
    if(this.me.carrying)for(const a of s.posts)star(c,xOf(a),yOf(a),danger,4)
    for(const u of s.units){
      if((!u.visible&&!u.isLocal)||departed(u))continue
      const x=xOf(u),y=yOf(u)
      oval(c,x,y,5,5,ink);oval(c,x,y,4,4,u.role==='custodian'?danger:mint)
      if(u.isLocal)star(c,x,y,white,6)
    }
    const site=this.target?.site
    if(site&&range(this.me,site)>2){
      c.strokeStyle=white;c.lineWidth=2;c.strokeRect(xOf(site)-6,yOf(site)-6,12,12)
    }
  }
}
