import {validPass, type Cue} from './game'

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
// Keep the original score key and the progression ticket independent.
// Merge slow reads with local gains. A failed read must not overwrite a save.
class RecordValue<T extends number|number[]> {
  status:'session'|'ready'|'readError'|'writeError'|'saving'='session'
  private sdk?:Bridge
  private writing=false
  constructor(private key:string,public value:T,private valid:(n:unknown)=>boolean,private redraw:()=>void){}
  private level(n:T){return typeof n==='number'?n:n.length}
  async load(sdk:Bridge){
    try{
      const {data}=await sdk.getStorage!({key:this.key})
      const prior=data===null||data===''?(typeof this.value==='number'?0:[]):JSON.parse(data)
      if(!this.valid(prior))throw Error()
      if(this.level(prior)>=this.level(this.value))this.value=prior
      this.sdk=sdk
      this.status='ready'
      if(this.level(this.value)>this.level(prior))void this.save()
    }catch{this.status='readError'}
    this.redraw()
  }
  gain(n:T){
    if(!this.valid(n)||this.level(n)<this.level(this.value))return
    if(this.level(n)>this.level(this.value))this.value=n
    else if(this.status!=='writeError')return
    if(this.sdk&&!this.writing)void this.save()
  }
  private async save(){
    this.writing=true
    this.status='saving'
    let n
    do{
      n=this.value
      try{
        const r=await this.sdk!.setStorage!({key:this.key,data:JSON.stringify(n)})
        this.status=r.errMsg==='setStorage:ok'?'ready':'writeError'
      }catch{this.status='writeError'}
    }while(n!==this.value)
    this.writing=false
    this.redraw()
  }
}

function version(launch?:Launch){
  const n=String(launch?.miniToolEnv?.buildVersion)
  return /^[1-9]\d{6,}$/.test(n)&&Number.isSafeInteger(+n)?Math.floor(+n/1000):0
}
export class Host{
  private sdk=xhs?.miniTool
  private build=0
  private serial=0
  private score:RecordValue<number>
  private pass:RecordValue<number[]>
  constructor(private redraw:()=>void){
    this.score=new RecordValue<number>('night.express.best.v1',0,n=>typeof n==='number'&&Number.isSafeInteger(n)&&n>=0,redraw)
    this.pass=new RecordValue<number[]>('night.express.chase.v1',[],validPass,redraw)
  }
  get best(){return this.score.value}
  get cleared(){return this.pass.value.length}
  get powers(){return this.pass.value}
  get status(){
    return {session:'本次最佳',ready:'个人最佳',saving:'保存中',readError:'未能读取纪录',writeError:'纪录未保存'}[this.score.status]
  }
  get progress(){
    return {session:'进度仅本次有效',ready:'进度保存在本机',saving:'进度保存中',readError:'读取失败 · 进度仅本次有效',writeError:'进度未保存 · 仅本次有效'}[this.pass.status]
  }
  record(n:number){this.score.gain(n)}
  unlock(n:number[]){this.pass.gain(n)}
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
    // This branch is compiled out of the MiniTool ZIP. A missing or failed
    // container SDK must never redirect a container save into web storage.
    if(import.meta.env.MODE!=='minitool'){
      const browser:Bridge={
        getStorage:async({key})=>({data:localStorage.getItem(key)}),
        setStorage:async({key,data})=>{
          localStorage.setItem(key,data)
          return {errMsg:'setStorage:ok'}
        },
      }
      await Promise.all([this.score.load(browser),this.pass.load(browser)])
      return
    }
    let opt=xhs?.launchOptions
    if(!version(opt)&&typeof this.sdk?.getLaunchOptions==='function'){
      try{opt=await this.sdk.getLaunchOptions()}catch{return}
    }
    this.build=version(opt)
    if(this.build>=9490){this.insets(opt?.miniToolEnv?.windowInfo);void this.measure()}
    if(this.build<9460||typeof this.sdk?.getStorage!=='function'||typeof this.sdk?.setStorage!=='function')return
    await Promise.all([this.score.load(this.sdk),this.pass.load(this.sdk)])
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
