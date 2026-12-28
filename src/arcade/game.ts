// Simulation is in lane coordinates. Height is measured upwards from the platform.
// Horizontal distance is normalised so that telegraphs last as long on narrow screens.
export const runners = [
  {name:'林秋', role:'图书管理员', skill:'纸页风暴', tip:'卷起书页，清场并高速连击', cd:6, color:'#44f2d4'},
  {name:'玛拉', role:'电报员', skill:'雷霆电报', tip:'呼叫落雷，击中首领并麻痹 2 秒', cd:7, color:'#ffbd42'},
  {name:'陈守时', role:'修表匠', skill:'时间回拨', tip:'减缓敌方时间，射速翻倍 4 秒', cd:8, color:'#5acaff'},
  {name:'伊莱亚斯', role:'医务员', skill:'急救胶囊', tip:'回复一颗心，获得 2 秒保护', cd:11, color:'#ff86aa'},
  {name:'小满', role:'乘务员', skill:'星轨冲刺', tip:'化为流星穿透攻击，吸票 3 秒', cd:7, color:'#b8a1ff'},
  {name:'阿炭', role:'站长的猫', skill:'九命分身', tip:'召唤两只影猫协同攻击 3 秒', cd:8, color:'#ff9753'},
]
export type Attack = 'bell'|'book'|'train'|'beacon'|'speaker'|'cone'|'ray'|'drone'|'fence'
type Boss = {name:string; place:string; tip:string; color:string; pattern:Attack[]}
export const bosses:Boss[] = [
  {name:'校长',place:'学校礼堂',color:'#ff7982',tip:'跳过点名铃，贴地避开卷宗',pattern:['bell','bell','book','bell','book','bell']},
  {name:'巡夜人',place:'换班街口',color:'#ffbc52',tip:'跳过探照光束，警灯经过时贴地',pattern:['ray','beacon','ray','drone','ray']},
  {name:'测量员',place:'维修车间',color:'#ffaa64',tip:'跳过路锥，遇到高围栏时连跳',pattern:['cone','beacon','cone','fence','drone']},
  {name:'播音员',place:'广播塔',color:'#57eafa',tip:'跃过扩音器，贴地躲开巡线机',pattern:['speaker','drone','speaker','beacon','ray']},
  {name:'园丁',place:'东区粮仓',color:'#b6eb68',tip:'双跳越过护栏，巡线机经过时贴地',pattern:['cone','fence','drone','fence','beacon']},
  {name:'转运员',place:'转运站入口',color:'#ff8f6d',tip:'跳过转运车，注意随后的低位光束',pattern:['train','ray','beacon','train','drone','cone']},
]
// The second circuit pairs the same six guardians with faster mixed attacks.
export const stops=Array.from({length:6},(_,i)=>({
  pair:[2*(i%3),2*(i%3)+1], lap:i<3?'一周目':'二周目', number:i%3+1,
  reward:runners[i+1]?.name??'1V4 监护者'
}))
const enhanced:Attack[][]=[
  ['book','bell','bell','drone','bell'],['ray','drone','cone','beacon','ray'],
  ['fence','cone','drone','ray','cone'],['speaker','book','ray','speaker','drone'],
  ['cone','fence','beacon','speaker','fence'],['train','drone','fence','ray','train','beacon']
]
export const canPlay=(cleared:number,pilot:number,hunter=false)=>
  hunter?cleared===stops.length:pilot>=0&&pilot<runners.length&&pilot<=cleared
export const perks = [
  {name:'汽水补给',tip:'心上限 +1，回复两颗心',icon:'heart'},
  {name:'双响炮',tip:'每两发追加一枚追弹',icon:'bolt'},
  {name:'票根磁铁',tip:'自动吸取沿途所有车票',icon:'magnet'},
  {name:'发条加速',tip:'绝技冷却加快 50%',icon:'clock'},
  {name:'弹簧靴',tip:'在空中可以再多跳一次',icon:'boot'},
  {name:'玻璃护盾',tip:'每站抵挡一次伤害',icon:'shield'},
  {name:'烫金车票',tip:'车票得分翻倍，威力 +1',icon:'ticket'},
  {name:'火花芯片',tip:'普通射击伤害 +2',icon:'flame'},
  {name:'连发机关',tip:'普通射击间隔缩短 25%',icon:'star'},
  {name:'返程票',tip:'每收集 12 张车票，回复一颗心',icon:'ticket'},
  {name:'过载线圈',tip:'每第 5 次射击附加 10 点伤害',icon:'bolt'},
  {name:'夜行披风',tip:'绝技的无敌时间延长 1 秒',icon:'star'},
  {name:'备用电池',tip:'每 6 张车票即可充满随身道具',icon:'clock'},
]
export const kits=[
  {name:'闪光弹',tip:'清除眼前的威胁，获得 1 秒保护',icon:'star'},
  {name:'绷带',tip:'恢复一颗心，满血时保留',icon:'cross'},
  {name:'怀表',tip:'立刻重置绝技冷却',icon:'clock'},
]
// Each entry is the ability taken on first clear. Derive unlocks from the
// same ticket so a failed write cannot split abilities from level progress.
export function validPass(pass:unknown):pass is number[]{
  return Array.isArray(pass)&&pass.length<=stops.length&&new Set(pass).size===pass.length&&
    pass.every(i=>Number.isInteger(i)&&i>=0&&i<perks.length)
}
export function award(pass:number[],fight:Run){
  if(fight.stop!==pass.length||fight.phase!=='won'||fight.cleared!==2)return pass
  if(!pass.every((id,i)=>fight.items[i]===id)||fight.items.length!==pass.length+1||!validPass(fight.items))return pass
  return fight.items.slice()
}
// Bounds relative to the track, and horizontal half-width in seconds of travel.
export const hit:Record<Attack,[number,number,number]> = {
  bell:[0,22,.066],book:[49,67,.09],train:[0,33,.12],beacon:[54,78,.085],
  speaker:[1,29,.055],cone:[0,36,.078],ray:[0,14,.195],drone:[45,63,.12],fence:[0,57,.08],
}
export type Hazard = {kind:Attack; left:number; duration:number; passed:boolean; scout?:'clerk'|'kite'}
export type Ticket = {left:number; height:number}
export type Shot = {p:number; y:number; damage:number; extra:boolean}
export type Effect = {x:number; y:number; life:number; color:string; label:string}
export type Cue='alert'|'jump'|'land'|'skill'|'catch'|'hurt'|'shot'|'clear'|'over'|'click'|'dodge'
export type Phase = 'run'|'break'|'pick'|'won'|'lost'
export const maxHeart=4
export const travel=1.44
const mix = (a:number[],random:()=>number) => {
  const next=a.slice()
  for(let i=next.length-1;i>0;i--){
    const j=Math.floor(random()*(i+1))
    const temp=next[i]; next[i]=next[j]; next[j]=temp
  }
  return next
}

export class Run {
  phase:Phase='run'
  sequence:number[]
  stage=0
  cleared=0
  hp=maxHeart
  hearts=maxHeart
  armor=false
  score=0
  tickets=0
  charge=0
  scouts=0
  streak=0
  bestStreak=0
  elapsed=0
  distance=0
  clock=0
  y=0
  vy=0
  jumps=0
  invincible=0
  cooldown=0
  power=0
  flash=0
  shake=0
  bossHP=0
  bossMax=0
  bossFlash=0
  hazards:Hazard[]=[]
  loot:Ticket[]=[]
  shots:Shot[]=[]
  effects:Effect[]=[]
  items:number[]=[]
  choices:number[]=[]
  private fireIn=0
  private spawnIn=0
  private attack=0
  private recentJumps=0
  private lastAttack:Attack|null=null
  private shotCount=0
  private buffered=0
  private breakTime=0
  private sound:(cue:Cue,attack?:Attack)=>void
  constructor(public hero:number,readonly stop:number|null,sound:(cue:Cue,attack?:Attack)=>void=()=>{},
    private random=Math.random,powers:number[]=[],readonly gear=0){
    this.sound=sound
    this.sequence=stop===null?mix(bosses.map((_,i)=>i),random):stops[stop].pair
    this.items=powers.slice()
    this.hp=this.hearts=maxHeart+Number(this.items.includes(0))
    this.arrive()
  }
  get challenge(){return this.stop!==null}
  get elite(){return this.stop===null?this.stage>=6:this.stop>=3}
  get difficulty(){return this.stop===null?Math.min(10,this.stage+4):this.stop*2+this.stage}
  get enemy(){return this.sequence[this.stage%this.sequence.length]}
  get info(){return bosses[this.enemy]}
  get pilot(){return runners[this.hero]}
  get jumpMax(){return this.items.includes(4)?3:2}
  get speed(){
    if(this.power>0 && this.hero===1) return 0
    return this.power>0 && this.hero===2 ? .38 : 1
  }
  private arrive(){
    this.phase='run'
    this.bossHP=this.bossMax=this.stop===null?290+this.stage*36:
      Math.round((132+this.enemy*18)*(this.elite?1.65:1))
    this.fireIn=.12
    this.spawnIn=this.elite?.52:.88
    this.attack=this.shotCount=this.clock=this.bossFlash=0
    this.recentJumps=0
    this.lastAttack=null
    this.invincible=this.cooldown=this.power=this.buffered=0
    this.charge=0
    this.armor=this.items.includes(5)
    this.loot=[{left:1.1,height:14},{left:1.34,height:14},{left:1.58,height:14}]
  }
  jump(){
    if(this.phase!=='run')return
    if(this.jumps===this.jumpMax){ if(this.vy<0)this.buffered=.12;return }
    this.vy=this.jumps===0?235:204
    this.jumps++
    this.recentJumps=Math.min(3,this.recentJumps+1)
    this.buffered=0
    this.sound('jump')
    this.fx(0,this.y+2,'#bdfff7')
  }
  private fx(x:number,y:number,color:string,label=''){
    this.effects.push({x,y,color,label,life:.55})
  }
  get kit(){return kits[this.gear]}
  get canUse(){return this.phase==='run'&&!this.charge&&(this.gear===1?this.hp<this.hearts:this.gear===2?this.cooldown>0:true)}
  useKit(){
    if(!this.canUse)return
    this.charge=this.items.includes(12)?6:12
    this.sound('skill')
    if(this.gear===0){
      this.dispel()
      this.invincible=Math.max(this.invincible,1)
      this.flash=.16
    }else if(this.gear===1)this.hp++
    else this.cooldown=0
    this.fx(0,this.y+44,'#8cffdc',this.kit.name)
  }
  private dispel(){
    for(const h of this.hazards){
      if(h.left<0)continue
      if(h.scout){this.scouts++;this.score+=100}
      this.fx(h.left/h.duration,hit[h.kind][1],this.pilot.color,h.scout?'+100':'')
    }
    this.hazards=[]
  }
  special(){
    if(this.phase!=='run'||this.cooldown>0)return
    this.sound('skill')
    this.flash=.25
    this.cooldown=this.pilot.cd
    this.power=[1.5,2,4,2,3,3][this.hero]
    this.invincible=Math.max(this.invincible,[1.5,2.4,1,2,3,1][this.hero])
    if(this.items.includes(11))this.invincible++
    if(this.hero===0||this.hero===4)this.dispel()
    if(this.hero===1)this.damage(24)
    if(this.hero===3){
      if(this.hp<this.hearts)this.fx(0,this.y+35,'#78ffae','+1')
      this.hp=Math.min(this.hearts,this.hp+1)
    }
    if(this.hero===4)this.damage(22)
    this.fx(.12,this.y+46,this.pilot.color,this.pilot.skill)
  }
  private damage(n:number){
    this.bossHP=Math.max(0,this.bossHP-n)
    this.bossFlash=.095
    this.fx(1,55,'#fff6a0','−'+n)
    this.sound('shot')
  }
  private spawn(){
    const pattern=this.elite?enhanced[this.enemy]:this.info.pattern
    let kind=pattern[this.attack%pattern.length]
    // Keep the tutorial and each boss's opening tells. Respond to the
    // previous interval only. Once announced, an attack never changes.
    if(this.stop!==0&&this.attack>=2){
      const aerial=this.recentJumps>=2
      const counter=pattern.filter(a=>(hit[a][0]>26)===aerial&&a!==this.lastAttack)
      const chance=(this.elite?.33:.18)+(this.bossHP<this.bossMax*.35?.08:0)
      if(counter.length&&this.random()<chance)kind=counter[Math.floor(this.random()*counter.length)]
    }
    this.recentJumps=0
    this.attack++
    // Replace an existing beat, never add an unavoidable simultaneous hit.
    const scout=this.attack%3===0&&kind!=='fence'?
      (hit[kind][0]>26?'kite':'clerk'):undefined
    if(scout)kind=scout==='kite'?'drone':'bell'
    this.lastAttack=kind
    const duration=travel-Math.min(this.difficulty,10)*.036
    this.sound('alert',kind)
    this.hazards.push({left:duration,kind,duration,passed:false,scout})
    const high=hit[kind][0]>26
    for(let i=-2;i<=2;i++){
      this.loot.push({left:duration+i*.15,height:high?14:(kind==='fence'?99:66)-i*i*8})
    }
    this.spawnIn=(this.elite?1.76:2.16)-this.difficulty*.046+(kind==='fence'?.18:0)
  }
  private hurt(){
    if(this.invincible>0)return
    if(this.armor) this.armor=false
    else this.hp--
    this.invincible=1.55
    this.streak=0
    this.shake=.25
    this.sound('hurt')
    this.fx(0,this.y+18,'#ff5e81')
    if(!this.hp){this.phase='lost';this.sound('over')}
  }
  private clear(){
    this.cleared++
    this.phase='break'
    this.hazards=[];this.shots=[];this.loot=[]
    this.breakTime=.88
    this.shake=.23
    const bonus=500+this.hp*100
    this.score+=bonus
    this.fx(1,60,'#ffcf43','+'+bonus)
    this.sound('clear')
  }
  choose(item:number){
    if(this.phase!=='pick'||!this.choices.includes(item))return
    if(!this.items.includes(item)) this.items.push(item)
    if(item===0){
      this.hearts=Math.min(7,this.hearts+1)
      this.hp=Math.min(this.hearts,this.hp+2)
    }
    this.stage++
    this.hp=Math.min(this.hearts,this.hp+1)
    this.arrive()
  }
  step(dt:number){
    if(this.phase!=='run'&&this.phase!=='break')return
    this.elapsed+=dt
    this.distance+=dt*92
    this.shake=Math.max(0,this.shake-dt)
    this.flash=Math.max(0,this.flash-dt)
    this.bossFlash=Math.max(0,this.bossFlash-dt)
    for(const e of this.effects)e.life-=dt
    this.effects=this.effects.filter(e=>e.life>0)
    this.y+=this.vy*dt-250*dt*dt
    this.vy-=500*dt
    this.buffered=Math.max(0,this.buffered-dt)
    if(this.y<=0){
      if(this.jumps&&this.phase==='run'){
        this.sound('land')
        this.fx(0,0,'#8bebeb')
      }
      this.y=this.vy=this.jumps=0
      if(this.buffered)this.jump()
    }
    if(this.phase==='break'){
      this.breakTime-=dt
      if(this.breakTime<=0){
        if(this.challenge&&this.cleared===2)this.phase='won'
        else {
          this.choices=mix(perks.map((_,i)=>i).filter(i=>!this.items.includes(i)||!this.challenge&&i===0),this.random).slice(0,3)
          this.phase='pick'
        }
      }
      return
    }
    if(this.bossHP<=0){this.clear();return}
    this.clock+=dt
    this.cooldown=Math.max(0,this.cooldown-dt*(this.items.includes(3)?1.5:1))
    this.invincible=Math.max(0,this.invincible-dt)
    this.power=Math.max(0,this.power-dt)
    const beat=dt*this.speed
    this.spawnIn-=beat
    if(this.spawnIn<=0)this.spawn()
    this.fireIn-=dt
    if(this.fireIn<=0){
      const active=this.power>0
      const n=active&&this.hero===5?3:this.items.includes(1)&&this.shotCount%2===1?2:1
      const burst=active&&this.hero===0
      const charged=this.items.includes(10)&&this.shotCount%5===4
      for(let i=0;i<n;i++)this.shots.push({p:-i*.09,y:this.y+19+i*7,
        damage:(burst?6:4)+(this.items.includes(7)?2:0)+(this.items.includes(6)?1:0)+(charged&&i===0?10:0),extra:i>0})
      this.shotCount++
      this.fireIn=burst?.22:(active&&this.hero===2?.195:.39)*(this.items.includes(8)?.75:1)
    }
    for(const s of this.shots){
      s.p+=dt*2.55
      if(s.p>=1)this.damage(s.damage)
    }
    this.shots=this.shots.filter(s=>s.p<1)
    if(this.bossHP<=0){this.clear();return}
    for(const h of this.hazards){
      h.left-=beat
      const [bottom,top,width]=hit[h.kind]
      if(h.scout&&!h.passed&&Math.abs(h.left)<width+.035&&this.vy<0&&this.y>=top-1&&this.y<=top+10){
        h.passed=true;h.left=-1;this.scouts++
        this.score+=150;this.vy=156;this.jumps=1
        this.sound('dodge');this.fx(0,this.y+20,'#ffe785','踩击 +150')
        this.damage(8)
        continue
      }
      if(Math.abs(h.left)<width+.035&&this.y<top-1&&this.y+24>bottom)this.hurt()
      if(this.hp===0)return
      if(!h.passed&&h.left< -width-.035){
        h.passed=true
        if(this.invincible<=0){
          this.score+=50;this.sound('dodge');this.fx(0,this.y+30,'#86ffd6','+50')
        }
      }
    }
    this.hazards=this.hazards.filter(h=>h.left>-.6)
    const magnetic=this.items.includes(2)||(this.power>0&&this.hero===4)
    for(const t of this.loot){
      t.left-=beat
      if(t.left<.35&&t.left>0&&magnetic)t.height+=(this.y+14-t.height)*Math.min(1,dt*18)
      if(Math.abs(t.left)<.1&&(magnetic||Math.abs(this.y+14-t.height)<21)){
        this.streak++;this.tickets++
        if(this.charge)this.charge--
        if(this.items.includes(9)&&this.tickets%12===0&&this.hp<this.hearts){
          this.hp++;this.fx(0,this.y+42,'#87fff2','+1')
        }
        this.bestStreak=Math.max(this.streak,this.bestStreak)
        this.score+=(10+Math.min(10,this.streak))*(this.items.includes(6)?2:1)
        this.cooldown=Math.max(0,this.cooldown-.13)
        this.fx(0,this.y+14,'#ffdf64')
        t.left=-2;this.sound('catch')
      }
    }
    this.loot=this.loot.filter(t=>t.left>-.48)
  }
}
