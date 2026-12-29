import type { Input, MatchState, TaskPoint, ExitPoint } from './GameLogic';
import { guideTarget } from './Guide';
import { mobile, range, visibleThreat, type Point } from './Pursuit';
import { findPath, hasLineOfSight } from '../world/MapData';

export interface Trail {
  path: [number,number][];
  bearing:number;
  metres:number;
  following:boolean;
  arrived:boolean;
  unsafe:boolean;
}

// The ground markers, the compass and optional walking assistance share one
// route. Never steer around an unseen pursuer or interact on the player's behalf.
export class Navigation {
  constructor(private readonly route=findPath){}
  private goal='';
  private path:Trail['path']=[];
  private from:Point={x:0,z:0};
  private end:Point={x:0,z:0};
  private walking=false;
  private blocked=0;
  private last=0;

  stop(){this.walking=false;this.blocked=0}
  reset(){this.stop();this.goal='';this.path=[]}

  steer(input:Input,trail?:Trail){
    if(!trail||input.mx||input.mz||input.vault||input.interact||input.route||input.point||
      input.skill1||input.skill2||input.exchange||input.send||trail.unsafe||trail.arrived||!trail.path.length){
      this.stop();return;
    }
    if(input.follow)this.walking=!this.walking;
    if(this.walking){
      input.mx=Math.sin(trail.bearing);
      input.mz=-Math.cos(trail.bearing);
    }
  }

  update(s:MatchState,practice?:TaskPoint|ExitPoint,patrol?:{site:Point;verb:string}):Trail|undefined{
    const u=s.units.find(o=>o.isLocal);
    if(!u||!mobile(u)||(!patrol&&u.role!=='civilian')||!['idle','walk','run','carry'].includes(u.action)||s.phase!=='playing'){
      this.reset();return;
    }
    const target=patrol??(practice?{site:practice,verb:'实习'}:guideTarget(u,s));
    if(!target){this.reset();return}
    const p=target.site;
    // A lock's remaining seconds change the label, never the destination.
    const goal=('id' in p?p.id:target.verb)+'/'+(target.verb==='撤离'?'exit':'approach');
    const unsafe=!!s.scanWarning||!!visibleThreat(u,s.units.find(o=>o.role==='custodian'));
    // On reaching a closed gate, stand back from the automatic escape radius.
    const near=target.verb==='撤离'?1.14:'open' in p?1.67:1.31;
    const arrived=range(p,u)<=near&&hasLineOfSight(u.x,u.z,p.x,p.z);
    if(goal!==this.goal||unsafe||arrived)this.stop();
    if(this.walking&&u.speedNow<.2)this.blocked+=Math.max(0,s.time-this.last);
    else this.blocked=0;
    if(this.blocked>.38)this.stop();
    this.last=s.time;
    if(this.goal!==goal||range(u,this.from)>.55||range(p,this.end)>.28||!this.path.length){
      this.from={x:u.x,z:u.z};this.end={x:p.x,z:p.z};
      this.goal=goal;this.path=this.route(u.x,u.z,p.x,p.z);
    }
    while(this.path.length>1&&Math.hypot(this.path[0][0]-u.x,this.path[0][1]-u.z)<.19)
      this.path=this.path.slice(1);
    let metres=0,x=u.x,z=u.z;
    for(const [a,b] of this.path){metres+=Math.hypot(a-x,b-z);x=a;z=b}
    const [nx,nz]=this.path[0]??[p.x,p.z];
    return {metres:metres||range(p,u),path:this.path,bearing:Math.atan2(nx-u.x,u.z-nz),
      following:this.walking,arrived,unsafe};
  }
}
