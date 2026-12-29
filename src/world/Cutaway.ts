import * as T from 'three';
import type {Rect} from './Levels';
import type {Volume} from './Occlusion';
export {obstructs,type Subject,type Volume} from './Occlusion';

export interface Cutaway extends Volume {
  mesh:T.Mesh;
  group?:object;
  material:T.MeshStandardMaterial;
  attachments:T.Object3D[];
  slice:T.Vector2;
  open:number;
  hold:number;
  sill:number;
}

// Linked shells share one ordered coverage pattern. Using the same samples
// across the entire stack prevents two roof layers doubling the opacity.
// This changes the camera pass only, never shadows, rain or navigation.
export function cutaway(mesh:T.Mesh,bounds:Rect,canopy=false):Cutaway {
  const box=new T.Box3().setFromObject(mesh);
  const bottom=box.min.y,h=box.max.y;
  const slice=new T.Vector2(h+.1,0);
  const source=mesh.material as T.MeshStandardMaterial;
  const mat=source.clone(),key=source.customProgramCacheKey();
  mat.customProgramCacheKey=()=>key+'|stippled-shell';
  mat.onBeforeCompile=(shader,renderer)=>{
    source.onBeforeCompile.call(mat,shader,renderer);
    shader.uniforms.stationSlice={value:slice};
    shader.fragmentShader='uniform vec2 stationSlice;\n'+shader.fragmentShader.replace(
      'void main() {',`void main() {
      if(stationSlice.y>0.){
        vec2 p=floor(mod(gl_FragCoord.xy,4.));
        vec2 q=mod(p,2.);
        float lo=2.*abs(q.x-q.y)+q.y;
        vec2 h=floor(p*.5);
        float hi=2.*abs(h.x-h.y)+h.y;
        float order=(4.*lo+hi+.5)/16.;
        float cover=mix(1.,.125,stationSlice.y*(2.-stationSlice.y));
        if(order>cover)discard;
      }`).replace('#include <opaque_fragment>',`
      // Desaturate the remaining points, especially the emissive windows.
      float value=dot(outgoingLight,vec3(.2126,.7152,.0722));
      vec3 ink=mix(outgoingLight,vec3(.6,.8,1.)*value,.39);
      outgoingLight=mix(outgoingLight,min(ink*.51,vec3(.58)),stationSlice.y);
      #include <opaque_fragment>
      if(stationSlice.y>.01)gl_FragColor.a=.05;`);
  };
  mesh.material=mat;
  // Use the actual eaves, top storey and tower heights, including overhangs.
  return {x0:Math.min(bounds.x0,box.min.x),z0:Math.min(bounds.z0,box.min.z),
    x1:Math.max(bounds.x1,box.max.x),z1:Math.max(bounds.z1,box.max.z),
    bottom,h,canopy,mesh,sill:canopy?bottom-.09:bottom+.25,material:mat,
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
