// A clock owns one pending callback. Never catch up time spent paused.
// A simulation may stop/reset from inside tick(), including on a level change.
export class FixedStep{
  private last:number|undefined
  private remainder=0
  constructor(readonly step=1/60,readonly maxDelta=.09){
    if(!(step>0&&maxDelta>=step))throw RangeError('Invalid simulation step')
  }
  reset(){this.last=undefined;this.remainder=0}
  advance(now:number,tick?:(dt:number)=>void|boolean){
    const dt=this.last===undefined?0:Math.max(0,Math.min(this.maxDelta,(now-this.last)/1000))
    this.last=now
    if(!tick){this.remainder=0;return dt}
    this.remainder+=dt
    // A 60 Hz clock often delivers alternating 16.6 and 16.7 ms stamps.
    // Borrow only the rounding error and repay it on the next callback.
    const tolerance=Math.min(.00025,this.step*.02)
    while(this.remainder+tolerance>=this.step){
      this.remainder-=this.step
      if(tick(this.step)===false){this.remainder=0;break}
    }
    return dt
  }
}

export class FrameLoop{
  private pending:number|undefined
  readonly clock=new FixedStep()
  constructor(private render:(now:number)=>void){}
  request(){
    if(this.pending!==undefined)return
    this.pending=requestAnimationFrame(now=>{this.pending=undefined;this.render(now)})
  }
  stop(){
    if(this.pending!==undefined)cancelAnimationFrame(this.pending)
    this.pending=undefined;this.clock.reset()
  }
}
