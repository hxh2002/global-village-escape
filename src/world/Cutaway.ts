import * as T from 'three';
import type {Rect} from './Levels';
import type {Volume} from './Occlusion';
export {obstructs,type Subject,type Volume} from './Occlusion';

export interface Cutaway extends Volume {
  material:T.MeshStandardMaterial;
  attachments:T.Object3D[];
  slice:T.Vector2;
  open:number;
  hold:number;
  sill:number;
}

// Keep a physical sill and an opaque depth buffer. This is a camera-only cut:
// the original roof still casts a shadow and blocks rain and navigation.
export function cutaway(mesh:T.Mesh,bounds:Rect,canopy=false):Cutaway {
  const box=new T.Box3().setFromObject(mesh);
  const bottom=box.min.y,h=box.max.y;
  const slice=new T.Vector2(h+.1,0);
  const source=mesh.material as T.MeshStandardMaterial;
  const mat=source.clone(),key=source.customProgramCacheKey();
  mat.customProgramCacheKey=()=>key+'|section';
  mat.onBeforeCompile=(shader,renderer)=>{
    source.onBeforeCompile.call(mat,shader,renderer);
    shader.uniforms.stationSlice={value:slice};
    shader.fragmentShader='uniform vec2 stationSlice;\n'+shader.fragmentShader.replace(
      '#include <opaque_fragment>',`
      if(stationSlice.y>0.){
        float gap=stationSlice.x-vEevWP.y;
        if(gap<0.)discard;
        float edge=(1.-smoothstep(.008,.054,gap))*stationSlice.y;
        outgoingLight=mix(outgoingLight,vec3(.68,.34,.104),edge*.67);
      }
      #include <opaque_fragment>`);
  };
  mesh.material=mat;
  // Use the actual eaves, top storey and tower heights, including overhangs.
  return {x0:Math.min(bounds.x0,box.min.x),z0:Math.min(bounds.z0,box.min.z),
    x1:Math.max(bounds.x1,box.max.x),z1:Math.max(bounds.z1,box.max.z),
    bottom,h,canopy,sill:canopy?bottom-.09:bottom+.25,material:mat,
    slice,attachments:[],open:0,hold:0};
}

export function advanceCut(o:Cutaway,hit:boolean,dt:number,snap:boolean){
  if(hit)o.hold=.18;
  else o.hold=snap?0:Math.max(0,o.hold-dt);
  const target=hit||o.hold>0?1:0;
  if(o.open===target)return;
  o.open=snap?target:target?Math.min(1,o.open+dt/.118):Math.max(0,o.open-dt/.26);
  const ease=o.open*(2-o.open);
  o.slice.set(T.MathUtils.lerp(o.h+.1,o.sill,ease),o.open);
  for(const prop of o.attachments)prop.visible=o.open===0||prop.position.y<o.slice.x;

}
