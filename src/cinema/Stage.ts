import * as T from 'three';
import { lens } from './Lens';
import type { Settings } from '../core/Settings';
import { bind, disposeSet, group } from './Workshop';
import { counter } from './Counter';
import { cast, platform } from './Platform';
import { telegraph } from './Telegraph';
import { ease, type Cut, type Dawn, type Film } from './Direction';

// The field and the film own different scenes but share one WebGL context.
// All camera sizes are measured at the subject, not at the near plane.
export function stage(renderer:T.WebGLRenderer,kind:Film,dawn:Dawn|undefined,settings:Settings){
  const scene=new T.Scene(), desk=group(scene), station=group(scene);
  const camera=new T.PerspectiveCamera(34,1,.012,60);
  const low=settings.quality==='low';
  const animateDesk=kind!=='wire'?counter(desk,dawn):null;
  const animateTape=kind==='wire'?telegraph(desk):null;
  const animateTrain=kind==='opening'?platform(station,low,settings.particles):null;
  const unbind=bind(scene);
  const actors=animateTrain?cast(station):null;
  scene.background=new T.Color(0x132637);
  const key=new T.DirectionalLight(0xffd28a,1.86);
  const rim=new T.DirectionalLight(0x72c9fa,2.05);
  const fill=new T.HemisphereLight(0xb2dbff,0xcf6841,1.09);
  key.position.set(-.81,1.7,.44);
  rim.position.set(.61,.45,-1.4);
  scene.add(key,key.target,rim,fill);
  key.castShadow=!low&&settings.lights;
  const sun=key.shadow;
  sun.mapSize.set(1024,1024);
  Object.assign(sun.camera,{near:.1,far:4,left:-.74,right:.74,bottom:-.74,top:.74});
  sun.camera.updateProjectionMatrix();
  sun.bias=-.00055;sun.normalBias=.0012;
  const target=new T.Vector3(), prompt=new T.Vector3(), print=lens(renderer,settings);
  const reduced=matchMedia('(prefers-reduced-motion: reduce)').matches||!settings.shake;
  function pose(x:number,y:number,z:number,cx:number,cy:number,cz:number,height:number,width:number,up=.11){
    const canvas=renderer.domElement;
    camera.aspect=canvas.width/Math.max(1,canvas.height);
    target.set(cx,cy,cz);
    const distance=camera.position.set(x,y,z).distanceTo(target);
    camera.lookAt(target);
    camera.fov=2*Math.atan(.5*Math.max(height,width/camera.aspect)/distance)*180/Math.PI;
    camera.updateProjectionMatrix();
    camera.projectionMatrix.elements[9]=-2*(canvas.clientHeight<430?up+.047:up);
    camera.projectionMatrixInverse.copy(camera.projectionMatrix).invert();
  }
  return {
    render(cut:Cut,time:number,drag:number,dt:number){
      const t=reduced?(cut==='proof'?1:cut==='parcel'?2.44:cut==='station'?time>=15.5?18:time>=6.5?9:6:7):time;
      const dolly=ease(t/6);
      station.visible=cut==='station';desk.visible=!station.visible;
      key.castShadow=!station.visible&&!low&&settings.lights;
      fill.intensity=station.visible?.64:dawn?1.61:1.07;
      if(station.visible){
        const portrait=renderer.domElement.width<renderer.domElement.height;
        actors?.frame(reduced?0:dt,portrait,t);animateTrain?.(t);
        if(t>=6.5&&t<15.5){
          const pan=ease((t-6.5)/9);
          pose(-2.21+pan*.9,1.75,8.19,portrait?-.35:-.91,1.2,4.6,3.1,2.84,.1);
        }else if(t>=15.5){
          pose(1.3,2.05,8.7,0,1.52,2.82,5.4,5.15,.095);
        }else pose(portrait?-.52+.35*dolly:-1.35+1.98*dolly,1.34+.58*dolly,9.6,.06,2.36,0,7.42,5.85,.055);
      }else if(animateTape){
        animateTape(t,drag,cut==='address');
        pose(.01,.97,.45,0,.04,.016,.65,.678,.079);
      }else{
        animateDesk?.(cut,t,drag);
        if(cut==='parcel'){
          const follow=ease((t-1.25)/2.35);
          pose(.299-.163*follow,.476-.042*follow,.433+.22*follow,
            .196-.235*follow,.106+.206*follow,-.031-.21*follow,.478+.327*follow,.419+.202*follow,.061);
        }else if(cut==='portrait'){
          pose(-.261+.13*dolly,.385,.521,.024,.381,-.254,.623-.08*dolly,.48,.04);
        }else if(cut==='book'||cut==='window'){
          pose(.214-.11*dolly,.529,.564,0,.04,.015,.493-.042*dolly,.57);
        }else{
          pose(-.019,.85,.33,0,.024,.02,cut==='delivery'?.51:.49,.493,.076);
        }
      }
      print.render(scene,camera,cut,target.distanceTo(camera.position));
    },
    // Project from the handle, card margin or free end of the tape.
    // Using the film camera keeps touch guides attached after rotation.
    prompt(cut: Cut, progress: number) {
      if(cut==='lift')prompt.set(-.095-.145*progress,.145,.011);
      else if(cut==='align')prompt.set(.194-.006*progress,.012,.069*(1-progress));
      else prompt.set(.064+.088*progress,.071,.158);
      return prompt.project(camera);
    },
    dispose(){actors?.dispose();print.dispose();unbind();disposeSet(scene)}
  };
}
