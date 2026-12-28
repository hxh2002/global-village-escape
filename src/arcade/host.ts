import type {Cue} from './game'

type Rect={width:number;height:number;bottom:number;left:number;right:number;top:number}
type View={windowWidth:number;windowHeight:number;safeArea?:Rect;gestureArea?:Rect;menuButtons?:Partial<Record<'capsule'|'back'|'me'|'share',Rect>>}
type Launch={miniToolEnv?:{buildVersion?:number|string;windowInfo?:View}}
type Bridge={
  getLaunchOptions?():Promise<Launch>
  getWindowInfo?():Promise<View>
  getStorage?(p:{key:string}):Promise<{data:string|null}>
  setStorage?(p:{key:string;data:string}):Promise<{errMsg:string}>
}
type Shell=Window & {xhs?:{launchOptions?:Launch;miniTool?:Bridge}}
const xhs=(window as Shell).xhs
const key='night.express.best.v1'
type Status='本次最佳'|'个人最佳'|'未能读取纪录'|'纪录未保存'
function version(launch?:Launch){
  const n=String(launch?.miniToolEnv?.buildVersion)
  return /^[1-9]\d{6,}$/.test(n)&&Number.isSafeInteger(+n)?Math.floor(+n/1000):0
}
export class Host{
  best=0
  status:Status='本次最佳'
  private sdk=xhs?.miniTool
  private build=0
  private ready=false
  private queued=false
  private writing=false
  private serial=0
  constructor(private redraw:()=>void){}
  private insets(info?:View){
    if(!info)return
    const safe=info.safeArea
    const m=info.menuButtons
    const visible=(r?:Rect)=>r&&r.width>0&&r.height>0
    const buttons=visible(m?.capsule)?[m?.capsule]:[m?.share,m?.back,m?.me]
    const top=buttons.reduce((a,b)=>visible(b)?Math.max(a,b!.bottom):a,safe?.top||0)
    const values={top,bottom:safe?info.windowHeight-safe.bottom:0,
      left:Math.max(safe?.left||0,info.gestureArea?.right||0),right:safe?info.windowWidth-safe.right:0}
    for(const [k,v] of Object.entries(values)){
      if(Number.isFinite(v))document.documentElement.style.setProperty('--'+k,Math.max(0,v)+'px')
    }
    this.redraw()
  }
  async measure(){
    if(this.build<9490||typeof this.sdk?.getWindowInfo!=='function')return
    const id=++this.serial
    try{
      const info=await this.sdk.getWindowInfo()
      if(id===this.serial)this.insets(info)
    }catch{/* The CSS safe area remains available. */}
  }
  async connect(){
    let opt=xhs?.launchOptions
    if(!version(opt)&&typeof this.sdk?.getLaunchOptions==='function'){
      try{opt=await this.sdk.getLaunchOptions()}catch{return}
    }
    this.build=version(opt)
    if(this.build>=9490){this.insets(opt?.miniToolEnv?.windowInfo);void this.measure()}
    if(this.build<9460||typeof this.sdk?.getStorage!=='function'||typeof this.sdk?.setStorage!=='function')return
    try{
      const {data}=await this.sdk.getStorage({key})
      const prior=data===null||data===''?0:JSON.parse(data)
      if(!Number.isSafeInteger(prior)||prior<0)throw Error()
      this.best=Math.max(this.best,prior)
      this.ready=true;this.status='个人最佳'
      if(this.best>prior)void this.save()
    }catch{this.status='未能读取纪录'}
    this.redraw()
  }
  record(n:number){
    if(n<=this.best)return
    this.best=n
    if(this.ready)void this.save()
  }
  private async save(){
    this.queued=true
    if(this.writing)return
    this.writing=true
    while(this.queued){
      this.queued=false
      try{
        const result=await this.sdk!.setStorage!({key,data:JSON.stringify(this.best)})
        this.status=result.errMsg==='setStorage:ok'?'个人最佳':'纪录未保存'
      }catch{this.status='纪录未保存'}
    }
    this.writing=false;this.redraw()
  }
}

// Short, non-musical arcade feedback. Failure to unlock audio never blocks play.
const tones:Record<Cue,number[]>={
  jump:[360,870,.13],skill:[240,1060,.26],catch:[1070,1520,.065],hurt:[190,42,.25],
  shot:[168,90,.045],clear:[545,1440,.28],over:[335,67,.37],click:[630,420,.065],dodge:[470,690,.08],
}
export class AudioFX{
  private ctx?:AudioContext
  muted=false
  unlock(){
    if(this.muted)return
    try{
      const Audio=window.AudioContext||(window as Window & {webkitAudioContext?:typeof AudioContext}).webkitAudioContext
      if(!this.ctx&&Audio)this.ctx=new Audio()
      if(this.ctx?.state==='suspended')this.ctx.resume().catch(()=>{})
    }catch{this.muted=true}
  }
  play=(cue:Cue)=>{
    const a=this.ctx
    if(this.muted||!a||a.state!=='running')return
    const osc=a.createOscillator(),vol=a.createGain(),t=a.currentTime
    const [from,to,dur]=tones[cue]
    osc.type=cue==='hurt'?'sawtooth':cue==='shot'?'triangle':'square'
    osc.frequency.setValueAtTime(from,t);osc.frequency.exponentialRampToValueAtTime(to,t+dur)
    vol.gain.setValueAtTime(.037,t);vol.gain.exponentialRampToValueAtTime(.0002,t+dur)
    osc.connect(vol);vol.connect(a.destination);osc.start(t);osc.stop(t+dur)
  }
}
