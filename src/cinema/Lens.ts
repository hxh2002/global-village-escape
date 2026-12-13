import * as T from 'three';
import { FullScreenQuad } from 'three/examples/jsm/postprocessing/Pass.js';
import type { Cut } from './Direction';
import type { Settings } from '../core/Settings';

// One bounded offscreen pass. The reading plane is kept sharp, even on low.
export function lens(renderer:T.WebGLRenderer,settings:Settings){
  const low=settings.quality==='low';
  const film=new T.WebGLRenderTarget(1,1,{depthTexture:new T.DepthTexture(1,1),colorSpace:T.SRGBColorSpace,generateMipmaps:true,minFilter:T.LinearMipmapLinearFilter});
  const u={
    frame:{value:film.texture},depthMap:{value:film.depthTexture},offset:{value:new T.Vector2()},
    range:{value:new T.Vector2()},focus:{value:0},station:{value:false},paint:{value:settings.palette},
    portrait:{value:false}
  };
  const shader=new T.ShaderMaterial({
    uniforms:u,depthWrite:false,depthTest:false,
    defines:{TAPS:low?3:settings.quality==='medium'?6:10},
    vertexShader:'varying vec2 v; void main(){v=uv;gl_Position=vec4(position.xy,0.,1.);}',
    fragmentShader:`
      varying vec2 v;
      uniform sampler2D frame,depthMap;
      uniform vec2 offset,range;
      uniform float focus;
      uniform bool station,paint,portrait;
      void main(){
        float z=texture2D(depthMap,v).r;
        float d=range.x*range.y/mix(range.y,range.x,z);
        float blur=station?smoothstep(12.,18.,d):smoothstep(.115,.47,abs(d-focus));
        vec3 c=texture2D(frame,v).rgb;
        // Skip the blur kernel on the focal plane (text, eyes and hands).
        if(blur>.018){
        vec3 sum=c;
        for(int i=0;i<TAPS;i++){
          float a=float(i)*2.39996;
          vec2 delta=offset*vec2(cos(a),sin(a))*sqrt((float(i)+.5)/float(TAPS));
          sum+=textureLod(frame,v+delta*mix(.5,portrait?7.:5.,blur),2.2*blur).rgb;

        }
        c=mix(c,sum/float(TAPS+1),blur);
        }
        if(paint){
          vec2 uv=v-vec2(.5,.58);
          float falloff=smoothstep(.038,.44,dot(uv,uv));
          float l=dot(c,vec3(.26,.62,.12));
          vec3 night=vec3(.009,.025,.057);
          c*=mix(vec3(.71,.81,1.08),vec3(1.11,1.025,.93),smoothstep(.035,.35,l));
          if(station)c=mix(c,night+vec3(.019,.069,.092),.53*smoothstep(8.,17.,d));
          c+=night*(1.-smoothstep(.0,.155,l))*.55;
          vec3 halo=textureLod(frame,v,4.4).rgb;
          c+=max(halo-.31,vec3(0.))*(station?.42:.17);
          c*=1.-.64*falloff;
          c=c/(.84+c*.27);
          float fibre=fract(52.982*fract(dot(gl_FragCoord.xy,vec2(.06711,.00584))))-.5;
          c*=1.+.046*fibre;
        }
        gl_FragColor=vec4(c,1.);
        #include <colorspace_fragment>
      }`
  });
  const quad=new FullScreenQuad(shader);
  return {
    render(scene:T.Scene,camera:T.PerspectiveCamera,cut:Cut,focus:number){
      const {width,height}=renderer.domElement;
      const scale=Math.min(1,(low?960:settings.quality==='medium'?1350:1760)/Math.max(width,height,1));
      const w=Math.max(1,Math.round(width*scale)),h=Math.max(1,Math.round(height*scale));
      film.setSize(w,h);
      u.offset.value.set(1/w,1/h).multiplyScalar(Math.min(w,h)/720);
      u.focus.value=focus;u.portrait.value=cut==='portrait'||cut==='parcel';u.station.value=cut==='station';
      u.range.value.set(camera.near,camera.far);
      renderer.setRenderTarget(film);renderer.render(scene,camera);
      renderer.setRenderTarget(null);quad.render(renderer);
    },
    dispose(){film.depthTexture?.dispose();film.dispose();quad.dispose();shader.dispose()}
  };
}
