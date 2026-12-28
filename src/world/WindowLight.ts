import {rooms,stairs,inside} from './Levels';

const gradeBreaks=[...rooms,...stairs];
// Projected window light lives on the street plane. Truncate the whole
// trapezoid before it reaches an open stairwell, basement or raised floor.
export function projectionLength(x:number,z:number,dx:number,dz:number,width:number,length:number){
  const steps=Math.ceil(length/.09);
  for(let i=0;i<=steps;i++){
    const t=i/steps,reach=t*length,half=width*(.5+.55*t);
    for(const a of [-1,-.5,0,.5,1]){
      const px=x+dx*reach+dz*a*half,pz=z+dz*reach-dx*a*half;
      if(gradeBreaks.some(r=>inside(r,px,pz,.07)))return Math.max(0,(i-1)*length/steps);
    }
  }
  return length;
}
