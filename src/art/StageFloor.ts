import { rooms, stairs, type Rect } from '../world/Levels';

// Use the actual walkable surface as the ambient-occlusion datum. The top
// side of the archive slab is on 2F, its exterior foundation is at grade.
// Emitting constants here also keeps the shader and collision ramps together.
const f=(n:number)=>n.toFixed(5);
const bounds=(r:Rect)=>'p.x>='+f(r.x0)+'&&p.x<='+f(r.x1)+'&&p.z>='+f(r.z0)+'&&p.z<='+f(r.z1);
export const stageFloor=`
float eevAboveFloor(vec3 p){
  float level=0.;
  ${rooms.filter(r=>r.level!==0).map(r=>'if('+bounds(r)+')level='+f(r.level)+';').join('\n  ')}
  ${stairs.map(r=>'if('+bounds(r)+')level='+f(r.room.level)+'*(1.-abs(p.z-'+f(r.lip)+')/'+f(r.z1-r.z0)+');').join('\n  ')}
  return p.y-(level>0.&&p.y<level-.16?0.:level);
}`;
