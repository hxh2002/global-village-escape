import {districts} from '../world/Districts'
import {hasLineOfSight} from '../world/MapData'
import {GameLogic,type Input,type Role} from '../core/GameLogic'
import {Navigation} from '../core/Navigation'
import {guideTarget} from '../core/Guide'
import {departed,mobile,range} from '../core/Pursuit'
import {observer} from '../core/Sight'
import {bosses,runners} from './game'
import {stationEvent,type PlaySound} from './audio'
import {cordon} from '../core/Quick'
import {StationView,worldInput,sx,type Ctx} from './render'

export const neutral=():Input=>({mx:0,mz:0,sprint:false,interact:false,skill1:false,skill2:false})
export class Station{
  engine:GameLogic
  private nav=new Navigation()
  readonly view=new StationView(this)
  private note=''
  private until=0
  private patrolId=''
  state
  constructor(readonly side:Role,readonly pilot:number,readonly boss:number,private sound:PlaySound,readonly district=0){
    this.engine=new GameLogic(side,Date.now()%100000,false,undefined,
      {runner:pilot,boss,name:runners[pilot].name,bossName:bosses[boss].name,district})
    this.state=this.engine.getState()
    this.engine.inDistrict(()=>{this.navigate();this.view.update(0)})
  }
  get me(){return this.state.units.find(u=>u.isLocal)!}
  get guard(){return this.side==='custodian'}
  get listener(){return observer(this.state.units)!}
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
    if(s.time<2.5&&!this.until&&!s.prompt&&!s.trail?.following)return districts[this.district].name+' · '+(this.guard?'阻止逃离':'修好四处电箱')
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
    if(m.action==='rescue')return '解救中 '+Math.floor(m.actionProgress*100)+'%'
    if(m.action==='heal')return '治疗中 '+Math.floor(m.actionProgress*100)+'%'
    if(m.action==='lever')return '拉闸中 '+Math.floor(m.actionProgress*100)+'%'
    if(s.prompt)return s.prompt
    if(!this.guard&&s.canVault)return '点翻墙越过矮墙'
    if(this.guard)return m.carrying?'送往红色拘束桩':this.target?.verb==='追击'?'靠近攻击 · 两次命中击倒':s.heard?'附近有动静！':'点巡逻沿红点走 · 点名找人'
    return s.trail?.following?'自动带路 · 移动取消':s.exits[0].powered?'前往出口，拉闸撤离':'点带路找电箱 · 停下点维修'
  }
  turn(direction:number){this.view.camera.turn(direction)}
  release(){this.engine.releaseControls();this.nav.stop()}
  step(dt:number,input:Input){this.engine.inDistrict(()=>this.advance(dt,input))}
  private advance(dt:number,input:Input){
    const s=this.state
    worldInput(input)
    this.nav.steer(input,s.trail)
    this.engine.update(dt,input)
    this.state=this.engine.getState()
    this.navigate()
    this.view.update(dt)
    for(const e of this.engine.drainEvents()){
      this.view.event(e)
      stationEvent(this.state,e,this.sound,sx)
      if(e.type==='chime'&&e.cue==='power'){
        this.note=['校订完成 · 维修加速','干扰生效 · 点名中断','封锁已解除','急救成功','疾行中','幻影保护中'][this.pilot]
        this.until=this.state.time+1.2
      }
      if(e.type==='exitsPowered'||e.type==='gateOpen'||e.type==='rescued'||e.type==='escaped'||e.type==='taskDone'||e.type==='restrained'||e.type==='lock'){
        const names={exitsPowered:'出口通电！',gateOpen:'闸门已开！',rescued:'成功解救',escaped:'有人逃出了闸门',taskDone:'维修完成',restrained:'有人被拘束',lock:'设施被封锁'}
        this.note=names[e.type];this.until=this.state.time+1.5
      }
    }
  }
  draw(c:Ctx,dt=0){this.engine.inDistrict(()=>this.view.draw(c,dt))}
  map(c:Ctx){this.engine.inDistrict(()=>this.view.map(c))}
}
