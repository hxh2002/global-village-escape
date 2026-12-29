import type { Bone } from 'three';
import measures from './glove-last.json';

// Common sole-to-costume height. The actual skull is one sixth of its
// anatomical height, without counting the cap, bun or stray locks.
export const uniformHeight={civilian:2,guard:2.44};

export function shoulder(index:number){
  // Average the two female fitting studies and allow for coat ease.
  const [elodie,jiyoon,sybilla,yannick,tariq,giacomo]=measures.shoulders;
  return [(elodie+jiyoon)*.5+.038,sybilla+.003,yannick-.008,tariq-.008,
    giacomo*uniformHeight.guard*.5-.038][index];
}

export function fitPortrait(head:Bone,torso:Bone,index:number,waist:number){
  const jaw=.04, crown=.454;
  const ornament=[.563,.542,.498,.491][index];
  const unit=uniformHeight.civilian/(5*(crown-jaw)+ornament-jaw);
  const neutral=uniformHeight.civilian-unit*ornament;
  head.scale.set([.677,.654,.763,.726][index]/torso.scale.x,unit/torso.scale.y,unit*.94/torso.scale.z);
  head.position.y=(neutral-waist-torso.position.y)/torso.scale.y;
}
