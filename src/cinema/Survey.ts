import type { OrthographicCamera, Vector3 } from 'three';
import type { FirstJob } from '../core/CaseNotes';
import { depot, registry, substation, type Room } from '../world/Levels';

// Frame the public entrance of each building. The street artist and stair
// builders share the same thresholds, even if a district moves in a new map.
type Look = { room:Room; yaw:number; pitch:number; field:number; elevation:number; depth:number };
const locations:Record<FirstJob,Look>={
  task_4:{room:registry, yaw:.39, pitch:.371, field:14.88, elevation:4.66, depth:-1.26},
  task_1:{room:depot, yaw:.53, pitch:.49, field:10.67, elevation:2.03, depth:-1.46},
  task_3:{room:substation, yaw:-.382, pitch:.79, field:12.7, elevation:-.26, depth:-.46}
};

export class Survey {
  private job?: FirstJob;
  private elapsed=0;
  get open(){return this.job!==undefined}
  choose(job?: FirstJob) {
    if(job===this.job)return;
    this.job=job;
    this.elapsed=0;
  }
  render(camera:OrthographicCamera,focus:Vector3,aspect:number,dt:number,still:boolean) {
    const site=locations[this.job!];
    const {room}=site;
    this.elapsed+=dt;
    const travel=still?1:1-Math.exp(-this.elapsed*.44);
    const yaw=site.yaw+(travel-1)*.17, pitch=site.pitch;
    const portrait=aspect<=1;
    const height=site.field*(1.09-.09*travel)*(portrait?1.32/aspect:Math.max(1,1.52/aspect));
    const width=height*aspect;
    // Leave negative space for the route list, not a second 3D viewport.
    const pivotX=portrait?.5:.69, pivotY=portrait?.211:.45;
    focus.set(room.south*.6+(room.x0+room.x1)*.2,site.elevation,room.z1+site.depth);
    if(portrait&&room===registry)focus.y-=.63;
    camera.position.set(Math.sin(yaw)*Math.cos(pitch),Math.sin(pitch),Math.cos(yaw)*Math.cos(pitch))
      .multiplyScalar(50).add(focus);
    camera.lookAt(focus);
    camera.left=-width*pivotX;
    camera.right=width*(1-pivotX);
    camera.top=height*pivotY;
    camera.bottom=height*(pivotY-1);
    camera.updateProjectionMatrix();
    return height;
  }
}
