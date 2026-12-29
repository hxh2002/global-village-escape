import {Bone, MathUtils} from 'three';
import {Kit, type Part} from './CharacterSkin';
import {loft, mix, sweep, tone, type Section} from './Sculpt';
import last from './glove-last.json';

// The five human studies in armature-fit.py share one glove pattern. The
// fingers have independent knuckles. A second bend folds the tip into a grip.
export class Grip {
  readonly wrist=new Bone();
  private fingers:{base:Bone,tip:Bone}[]=[];
  private thumb=new Bone();
  private bend=0;

  constructor(elbow:Bone,parts:Part[],skinColor:number,private side:number,private holding:boolean){
    const hand=this.wrist;
    elbow.add(hand);
    hand.name=side<0?'wrist.L':'wrist.R';
    hand.position.y=-.277;
    const palm=new Kit(hand,parts);
    const skin={...tone(skinColor),surface:'skin' as const};
    const nail={...skin,color:mix(skinColor,0xffd2bc,.33)};
    const size=.085;
    const section=last.palm.map(([w,h],i):Section=>[
      -size*[.05,.32,.68,.93][i],w*.038,h*.038,i*.0015,
    ]);
    loft(palm,skin,[[-.092,.028,.01,.005],...section.reverse(),[.018,.035,.031]],.79,16);
    palm.orb(skin,0,-.106,.009,.037,.037,.021,0,'proxy');
    for(let i=0;i<4;i++){
      const [knuckle,length,ratio]=last.digits[i+1];
      const r=.0106-.0005*i;
      const a=length*size*ratio,b=length*size*(1-ratio)+.018;
      const base=new Bone(),tip=new Bone();
      hand.add(base);base.add(tip);
      base.name=hand.name+'.'+i;tip.name=base.name+'.tip';
      base.position.set(side*(i-1.5)*.0194,-size*knuckle,.005);
      tip.position.y=-a;
      this.fingers.push({base,tip});
      const root=new Kit(base,parts);
      root.orb(skin,0,0,0,r,r*1.08,r);
      sweep(root,skin,[[0,.006,0,r],[0,-a*.44,-.001,r],[0,-a,0,r*.92]],1);
      const end=new Kit(tip,parts);
      end.orb(skin,0,0,0,r*.95,r,r*.94);
      sweep(end,skin,[[0,0,0,r*.92],[0,-b*.5,.002,r*.83],[0,-b*.87,.006,r*.73],
        [0,-b,.008,.001]],1);
      end.orb(nail,0,-b*.76,-.002,r*.55,.006,.0019);
    }
    const [start,len]=last.digits[0];
    this.thumb.position.set(-side*.021,-start*size,.013);
    hand.add(this.thumb);
    const thumb=new Kit(this.thumb,parts);
    sweep(thumb,skin,[[0,.01,0,.013],[-side*.014,-.01,.009,.015],
      [-side*.022,-len*.58*size,.018,.011],[-side*.024,-len*.79*size,.024,.009],
      [-side*.023,-len*.91*size,.026,.001]],.95,[0,0,1],true);
  }

  pose(dt:number,energy:number,work:boolean,holding:boolean){
    const full=this.holding||holding;
    this.bend=MathUtils.damp(this.bend,full?.99:work?.28:.12+.49*energy,17,dt);
    const b=this.bend;
    this.wrist.rotation.y=-this.side*(full?.13:work?.49:1.21+.18*energy);
    this.wrist.rotation.x=work?.145:-.072*b;
    this.thumb.rotation.y=this.side*b*.79;
    for(let i=0;i<4;i++){
      const {base,tip}=this.fingers[i];
      base.rotation.x=-b*(.7+i*.08);
      base.rotation.z=this.side*(i-1.5)*.055*(1-b);
      tip.rotation.x=-b*(1.24+.11*i);
    }
  }
}
