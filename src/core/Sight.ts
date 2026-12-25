import type {Unit} from './GameLogic';
import {hasLineOfSight} from '../world/MapData';

export const viewRange={civilian:24,custodian:20} as const;

export function observer<T extends Pick<Unit,'role'|'isLocal'|'state'>>(units:readonly T[]){
  const me=units.find(u=>u.isLocal);
  return me&&me.state!=='escaped'&&me.state!=='removed'?me:
    units.find(u=>u.role==='civilian'&&u.state!=='escaped'&&u.state!=='removed')??me;
}

// Sound is available via MatchState.threat. It never grants a line of sight.
// The map can still show the position of a teammate behind a wall.
export function canSee(from:Unit,to:Unit){
  if(to.state==='removed'||to.state==='escaped'||to.hidden)return false;
  if(from===to||from.role===to.role)return true;
  if(from.role==='custodian'&&(to.revealed>0||to.state==='restrained'||to.state==='carried'))return true;
  return Math.hypot(from.x-to.x,from.z-to.z)<viewRange[from.role]&&
    hasLineOfSight(from.x,from.z,to.x,to.z);
}
