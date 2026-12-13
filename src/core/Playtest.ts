import type { Settings } from './Settings';
import type { MatchState } from './GameLogic';
import { ending } from './NightShift';

// Opt-in only. Keep aggregate counts in this tab, never player identifiers,
// key presses, or any network analytics. Pause, loading and cutscenes do not
// count as action frames. Split at both minute boundaries and setting changes.
export class FrameWindow {
  private counts=new Map<number,number>();
  frames=0;
  ms=0;
  stalls=0;
  peak=0;
  constructor(readonly minute:number,readonly mode:string){}
  record(dt:number){
    this.frames++;
    this.ms+=dt;
    this.peak=Math.max(this.peak,dt);
    if(dt>100)this.stalls++;
    const bin=Math.round(dt*10);
    this.counts.set(bin,(this.counts.get(bin)??0)+1);
  }
  private percentile(q:number,bins:[number,number][]){
    let required=Math.ceil(q*this.frames);
    for(const [dt,n] of bins)if((required-=n)<=0)return dt/10;
    return 0;
  }
  summary(){
    const bins=[...this.counts].sort((a,b)=>a[0]-b[0]);
    return {minute:this.minute,mode:this.mode,frames:this.frames,seconds:+(this.ms/1000).toFixed(2),
      fps:this.ms?+(this.frames*1000/this.ms).toFixed(2):0,p95ms:this.percentile(.95,bins),
      p99ms:this.percentile(.99,bins),over100ms:this.stalls,peakMs:Math.round(this.peak)};
  }
}

export class Playtest {
  private previous?:number;
  private bins:FrameWindow[]=[];
  private total=0;
  private runs:{wallSeconds:number;actionSeconds:number;result:string;kept:boolean;passed:number;escaped:number;skipped:string[]}[]=[];
  private current?:{at:number;actionStart:number;skips:string[]};
  private hiddenAt?:number;
  private hidden=0;
  private time(){return (this.hiddenAt??performance.now())-this.hidden}
  visibility(hidden:boolean){
    this.previous=undefined;
    if(hidden)this.hiddenAt??=performance.now();
    else if(this.hiddenAt!==undefined){
      this.hidden+=performance.now()-this.hiddenAt;
      this.hiddenAt=undefined;
    }
  }
  begin(){
    this.current={at:this.time(),actionStart:this.total,skips:[]};
    this.previous=undefined;
  }
  skip(film:string){this.current?.skips.push(film)}
  frame(now:number,acting:boolean,pref:Settings){
    if(!acting||this.hiddenAt!==undefined||!this.current){this.previous=undefined;return}
    const prev=this.previous;
    this.previous=now;
    if(prev===undefined||now<=prev)return;
    const dt=now-prev;
    const mode=pref.quality+(pref.particles?'+rain':'-rain');
    const minute=1+Math.floor(this.total/60000);
    let bin=this.bins[this.bins.length-1];
    if(!bin||bin.minute!==minute||bin.mode!==mode){
      bin=new FrameWindow(minute,mode);this.bins.push(bin);
    }
    bin.record(dt);this.total+=dt;
  }
  finish(s:MatchState){
    const c=s.inquiry,r=this.current;
    if(!c||!r)return;
    this.runs.push({wallSeconds:Math.round((this.time()-r.at)/1000),
      actionSeconds:Math.round((this.total-r.actionStart)/1000),
      result:ending(c,s.stats.escaped),kept:c.sent||c.paper==='safe',
      passed:c.handoffs,escaped:s.stats.escaped,skipped:r.skips});
    this.current=undefined;
  }
  report(){
    return {actionSeconds:Math.round(this.total/1000),runs:this.runs,
      windows:this.bins.map(bin=>bin.summary())};
  }
  download(){
    const blob=new Blob([JSON.stringify(this.report(),null,2)],{type:'application/json'});
    const link=document.createElement('a');
    link.download='GV-01-playtest.json';
    link.href=URL.createObjectURL(blob);
    document.body.appendChild(link);link.click();link.remove();
    setTimeout(()=>URL.revokeObjectURL(link.href),30000);
  }
}
export const review=typeof location!=='undefined'&&new URLSearchParams(location.search).get('trial')==='1'?
  new Playtest():null;
