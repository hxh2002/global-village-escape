import type { Input } from './GameLogic';

// A press just before reaching the handle counts. Ignore the tail of that
// same stride briefly, never a fresh press or a turn away from the handle.
export class Approach {
  private pending=0;
  private brake=0;
  private x=0;
  private z=0;

  clear(){this.pending=this.brake=0}

  step(i:Input,dt:number,busy:boolean){
    const length=Math.hypot(i.mx,i.mz);
    const moving=length>.1;
    this.brake=Math.max(0,this.brake-dt);
    this.pending=Math.max(0,this.pending-dt);
    if(moving&&(this.x*i.mx+this.z*i.mz)<.74*length)this.clear();
    if(!moving||!busy)this.brake=0;
    if(i.vault||i.skill1||i.send||i.point||i.route||busy)this.pending=0;
    else if(i.interact){
      this.pending=.21;
      this.x=length?i.mx/length:0;
      this.z=length?i.mz/length:0;
    }
    return moving&&!this.brake;
  }

  accept(i:Input,direct=false){
    if(!this.pending&&!direct)return false;
    this.clear();
    const length=Math.hypot(i.mx,i.mz);
    if(length>.1){
      this.brake=.23;
      this.x=i.mx/length;this.z=i.mz/length;
    }
    return true;
  }
}

export function stride(i:Input){
  const amount=Math.min(1,Math.hypot(i.mx,i.mz));
  return amount<=.1?0:.2+.8*(amount-.1)/.9;
}
