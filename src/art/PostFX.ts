import { stageFloor } from './StageFloor';
import { OccludedOutline } from './OccludedOutline';
import * as THREE from 'three';
import { SMAAPass } from 'three/examples/jsm/postprocessing/SMAAPass.js';
import { FullScreenQuad } from 'three/examples/jsm/postprocessing/Pass.js';
import type { Quality, Settings } from '../core/Settings';

const vertexShader = 'varying vec2 v; void main(){ v=uv; gl_Position=vec4(position.xy,0.,1.); }';
function shader(fragmentShader: string, uniforms: Record<string, THREE.IUniform>) {
  return new THREE.ShaderMaterial({
    vertexShader, fragmentShader: 'varying vec2 v;\n' + fragmentShader, uniforms,
    depthTest: false, depthWrite: false,
  });
}

// A continuous color transform. Tetrahedral palette snapping would reintroduce
// visible contours in the half-tones around the windows.
function pigmentLUT() {
  const n = 32, a = new Uint8Array(n ** 3 * 4);
  let i = 0;
  for (let z = 0; z < n; z++) for (let y = 0; y < n; y++) for (let x = 0; x < n; x++) {
    const r = x / 31, g = y / 31, b = z / 31;
    const l = .213 * r + .715 * g + .072 * b;
    // 午夜蓝的暗部，青色半调，保住琥珀灯和纸面上的高光。
    const blue = THREE.MathUtils.clamp((b-r)*4.5+.3,0,1);
    const shadow = (1-l)**3;
    const jade = blue*Math.max(0,1-3.3*Math.abs(l-.42));
    a[i++] = 255*THREE.MathUtils.clamp(1.06*r-.046*blue+.032*shadow,0,1);
    a[i++] = 255*THREE.MathUtils.clamp(1.12*g-.082+.049*jade+.013*shadow,0,1);
    a[i++] = 255*THREE.MathUtils.clamp(1.07*b+.035*blue+.02*shadow-.08*(1-blue),0,1);
    a[i++] = 255;
  }
  const t = new THREE.Data3DTexture(a, n, n, n);
  t.minFilter = t.magFilter = THREE.LinearFilter;
  t.needsUpdate = true;
  return t;
}

// Log-average metering in a single fragment, with two 1x1 history buffers.
// The result never crosses the CPU/GPU boundary.
const METER = `
uniform sampler2D src, previous;
uniform float blend;
void main() {
  float sum=0.;
  for (int y=0;y<8;y++) for (int x=0;x<8;x++){
    vec3 c=texture2D(src,(vec2(x,y)+.5)/8.).rgb;
    sum+=log2(clamp(dot(c,vec3(.2126,.7152,.0722)),.004,.5));
  }
  float goal=clamp(.046/exp2(sum/64.),.78,1.38);
  float ev=mix(texture2D(previous,vec2(.5)).r*2.,goal,blend);
  gl_FragColor=vec4(ev*.5,0.,0.,1.);
}`;

const BLUR = `
uniform sampler2D src;
uniform vec2 texel;
uniform bool up, extract;
vec3 tap(float x,float y) {
  vec3 c=texture2D(src,v+vec2(x,y)*texel).rgb;
  if(!extract)return c;
  float l=dot(c,vec3(.32,.57,.11));
  float knee=clamp(l-.48,0.,.54);
  float excess=max(l-.75,knee*knee/1.08);
  return c*(min(excess,.88)/max(l,.001));
}
void main(){
  vec3 col;
  if(up){
    col=(tap(2.,0.)+tap(-2.,0.)+tap(0.,2.)+tap(0.,-2.)
       +2.*(tap(1.,1.)+tap(-1.,1.)+tap(1.,-1.)+tap(-1.,-1.)))/12.;
  }else{
    col=(4.*tap(0.,0.)+tap(-1.,-1.)+tap(-1.,1.)+tap(1.,-1.)+tap(1.,1.))/8.;
  }
  gl_FragColor=vec4(col,1.);
}`;

const GRADE = `
${stageFloor}
uniform sampler2D src, depthMap, glow, meter, vision, shelter;
uniform sampler2D silhouette, foreground;
uniform bool behind;
uniform vec4 crop;
uniform highp sampler3D lut;
uniform mat4 invVP, vp;
uniform int steps;
uniform vec3 ray;
uniform vec4 rect, lights[5];
uniform vec2 cones[5];
uniform vec3 hues[5];
uniform vec2 texel, subject;
uniform float time, bloom, flash, distant, threat, dim, saturation, vignette;
uniform bool lighting, hasVision, autoEV, palette, outline, grain, crt, dither, cheap, dynamicNoise;
float hash(vec2 p){vec3 q=fract(p.xyx*.1031); q+=dot(q,q.yzx+33.33); return fract((q.x+q.y)*q.z);}
float field(vec2 p){
  vec2 i=floor(p), f=fract(p); f=f*f*(3.-2.*f);
  return mix(mix(hash(i),hash(i+vec2(1,0)),f.x),mix(hash(i+vec2(0,1)),hash(i+1.),f.x),f.y);
}
// Orthographic reflection. Trace through the actual scene depth, then
// refine the crossing. Reject foreground silhouettes and frame edges.
vec3 wetStreet(vec3 c, vec3 p, vec2 uv, float z, float cover){
  float water=(1.-smoothstep(.022,.046,abs(p.y)))*(1.-cover);
  if(cheap || water<=0.)return c;
  float wet=smoothstep(.31,.76,field(p.xz*.42)*.65+field(p.xz*1.7+11.)*.35);
  wet*=water;
  if(wet<=0.)return c;
  vec2 curl=vec2(field(p.xz*vec2(4.,19.)),field(p.xz*vec2(9.,3.)+13.))-.5;
  vec3 d=reflect(-ray,normalize(vec3(curl.x*.085,1.,curl.y*.061)));
  vec3 stepUV=(vp*vec4(d,0.)).xyz*.5;
  vec3 start=vec3(uv,z);
  float last=.07;
  for(int i=1;i<=12;i++){
    if(i>steps)break;
    float t=float(i)*5.8/float(steps);
    vec3 pt=start+stepUV*t;
    if(any(greaterThan(abs(pt.xy-.5),vec2(.5))))break;
    if(pt.z>texture2D(depthMap,pt.xy).r){
      for(int j=0;j<3;j++){
        float mid=(last+t)*.5;
        pt=start+stepUV*mid;
        if(pt.z>texture2D(depthMap,pt.xy).r)t=mid; else last=mid;
      }
      pt=start+stepUV*t;
      float miss=pt.z-texture2D(depthMap,pt.xy).r;
      vec2 border=min(pt.xy,1.-pt.xy);
      float w=smoothstep(0.,.045,min(border.x,border.y))*(1.-smoothstep(.001,.006,miss));
      vec3 refl=texture2D(src,pt.xy).rgb;
      return mix(c,min(refl,vec3(1.35)),.22*wet*w*(1.-smoothstep(3.,5.8,t)));
    }
    last=t;
  }
  return c;
}
// 只做明度与冷暖分组。笔触法线在模型着色器中参与照明，不跨越深度轮廓。
vec3 paint(vec3 c,vec3 p,float cover){
  float outside=smoothstep(.63,2.12,distance(p.xz,subject));
  float value=dot(c,vec3(.22,.64,.14));
  float lum=sqrt(value/(value+.33));
  float halfBand=clamp(fwidth(lum)*.54,.036,.094);
  vec3 edge=vec3(.18,.43,.74);
  vec3 levels=smoothstep(edge-halfBand,edge+halfBand,vec3(lum));
  float band=.123+dot(levels,vec3(.18,.235,.297));
  c*=mix(1.,clamp(band/max(.09,lum),.64,1.32),.46*outside);
  c+=vec3(.001,.006,.012)*levels.x*(1.-levels.y)*outside;
  c*=1.-.23*(1.-smoothstep(.045,.22,eevAboveFloor(p)))*(1.-outside);
  if(!lighting)return c;
  c*=1.+vec3(-.10,-.055,.12)*(1.-levels.y)*outside;

  // 虚像只在灯下的湿地出现。水波扰动倒影位置，亮度在遮雨边缘和地面以上连续衰减。
  float sky=(1.-cover)*(1.-smoothstep(.022,.052,abs(p.y)));
  if(sky>0.){
    vec2 across=vec2(ray.z,-ray.x)/max(.001,length(ray.xz));
    vec2 along=vec2(-across.y,across.x);
    vec2 uv=vec2(dot(p.xz,across),dot(p.xz,along));
    float breakUp=field(uv*vec2(3.1,6.3)+7.);
    float ripple=field(uv*vec2(6.2,22.)+1.6*breakUp);
    float grit=field(p.xz*17.);
    float wet=smoothstep(.23,.83,field(p.xz*.49+4.)+.24*(breakUp-.5));
    vec3 glint=vec3(0.);
    for(int i=0;i<5;i++){
      vec2 d=p.xz-lights[i].xz-ray.xz*lights[i].y/ray.y;
      float dx=dot(d,across)+.57*(breakUp-.5)+.39*(ripple-.5)+.34*(grit-.5);
      float dz=dot(d,along);
      float spec=max(0.,1.-dx*dx*1.14-dz*dz*.091);
      vec3 incident=lights[i].xyz-p;
      float cone=smoothstep(cones[i].x,cones[i].y,incident.y/max(.001,length(incident)));
      glint+=hues[i]*lights[i].w*spec*spec*cone;
    }
    float shine=smoothstep(.32,.85,.57*ripple+.18*breakUp+.25*grit);
    float road=mix(.38,1.,smoothstep(.003,.01,p.y));
    c+=glint*sky*road*mix(.32,1.,outside)*(.22+wet)*(.062+.94*shine*shine);
  }
  return c;
}
// Ordered cuts must not spawn a second dark outline round every dot.
float edgeZ(vec2 uv) {
  float d=texture2D(depthMap,uv).r;
  if(behind && texture2D(src,uv).a<.49)return 1.;
  return d;
}
vec3 air(vec3 c,vec3 p,float cover){
  // Integrate exp(-height/H) along the orthographic sightline, from the
  // visible surface to the top of the mist. The emitter response is integrated
  // as a finite segment through a smooth, inverse-square scattering kernel.
  float h=max(p.y,0.);
  float extent=max(0.,6.8-h)/ray.y;
  vec2 q=(p.xz+ray.xz*1.4)*vec2(.16,.24)+vec2(time*.035,time*.012);
  float density=(.014+.039*field(q))*(1.+.56*field(q*2.13+9.))*(1.-.84*cover);
  // 云团沿风向缓慢漂移。扭曲采样位置，避免在道路上铺出平行的雾条。
  float bank=0.;
  if(!cheap){
    vec2 drift=mat2(.87,.49,-.49,.87)*q+vec2(time*.017,0.);
    vec2 bend=vec2(field(drift*1.7),field(drift*1.7+17.))-.5;
    drift+=.68*bend;
    bank=.7*field(drift)+.3*field(drift*2.6+4.);
    bank=smoothstep(.18,.92,bank)*smoothstep(1.8,8.,distance(p.xz,subject));
    bank*=(1.-cover)*exp(-h*.74);
    density+=bank*.049;
  }
  float optical=density*(exp(-h*.53)-exp(-3.604))/(.53*ray.y);
  vec3 sky=vec3(.009,.052,.139)+vec3(.19,.28,.44)*distant*(.5+.5*v.y);
  vec3 fog=mix(c,sky+bank*vec3(.052,.112,.145),1.-exp(-max(0.,optical)));
  if(lighting && !cheap && extent>0.){
    for(int i=0;i<5;i++){
      vec3 d=lights[i].xyz-p;
      float t=dot(d,ray), b=sqrt(max(.46,dot(d,d)-t*t+.46));
      // Integrate only up to the opening. Sample three segments of the
      // visible ray, never the occluded portion behind the depth buffer.
      float stop=min(extent,max(0.,d.y/ray.y));
      if(stop<=.001||lights[i].w<.001)continue;
      float integral=0.;
      for(int j=0;j<3;j++){
        float lo=stop*float(j)/3., hi=lo+stop/3.;
        vec3 at=d-ray*((lo+hi)*.5);
        float cone=smoothstep(cones[i].x,cones[i].y,at.y/max(.001,length(at)));
        integral+=cone*(atan((hi-t)/b)-atan((lo-t)/b))/b;
      }
      float fade=1.-smoothstep(1.,6.,b);
      float alt=exp(-max(0.,h+ray.y*clamp(t,0.,extent))*.31);
      fog+=hues[i]*(lights[i].w*density*integral*fade*alt*1.26);
    }
  }
  return fog;
}
void main() {
  vec2 mid=v-.5;
  // Keep the warped corners inside the buffer instead of stretching its last pixel.
  vec2 uv=crt?.5+mid*((1.+dot(mid,mid)*.042)/1.021):v;
  // Depth is nearest-filtered. Unproject the same source texel centre at
  // every render scale or the height mask bands across level surfaces.
  vec2 pixelUV=(floor(uv/texel)+.5)*texel;
  float z=texture2D(depthMap,pixelUV).r;
  vec4 world=invVP*vec4(pixelUV*2.-1.,z*2.-1.,1.);
  vec3 p=world.xyz/world.w;
  vec3 c=max(vec3(0.),texture2D(src,uv).rgb);
  if(outline) {
    vec2 a=vec2(texel.x,0.), b=vec2(0.,texel.y);
    float s=min(min(edgeZ(pixelUV-a),edgeZ(pixelUV+a)),min(edgeZ(pixelUV-b),edgeZ(pixelUV+b)));
    c*=1.-.34*smoothstep(.0016,.006,z-s);
  }
  float cover=texture2D(shelter,p.xz/80.+.5).r*(1.-smoothstep(2.6,3.45,p.y));
  c=wetStreet(c,p,pixelUV,z,cover);
  if(palette)c=paint(c,p,cover);
  c=air(c,p,cover);
  if(bloom>0.)c+=texture2D(glow,uv).rgb*bloom;
  if(hasVision) {
    vec2 m=texture2D(vision,(p.xz-rect.xy)/rect.zw).rg;
    c*=.49+.13*m.g+.38*m.r;
  }
  if(autoEV)c*=texture2D(meter,vec2(.5)).r*2.;
  float radial=dot(mid,mid);
  c*=1.-smoothstep(.045,.55,radial)*vignette*.46;
  c+=flash*vec3(.08,.12,.145);
  // Soft shoulder compresses radiance smoothly; retain the warm/cool split.
  c=1.-exp(-c*1.62);
  c*=mix(vec3(.81,.89,.98),vec3(1.),smoothstep(vec3(0.),vec3(.16),c));
  c=mix(12.92*c,1.055*pow(c,vec3(1./2.4))-.055,step(vec3(.0031308),c));
  float l=dot(c,vec3(.213,.715,.072));
  c=mix(vec3(l),c,saturation*(1.-dim));
  if(palette)c=texture(lut,clamp(c,0.,1.)*(31./32.)+.5/32.).rgb;
  float fine=hash(gl_FragCoord.xy)-.5;
  float speck=dynamicNoise?hash(gl_FragCoord.xy+floor(time*20.))-.5:fine;
  if(dither)c+=fine/255.;
  if(grain)c+=speck*.017;
  if(crt)c*=.975+.025*cos(gl_FragCoord.y*3.14159);
  c+=threat*smoothstep(.16,.44,radial)*vec3(.044,.116,.136)*(dynamicNoise?1.+speck:1.);
  if(behind){
    vec2 q=(pixelUV-crop.xy)/crop.zw;
    if(all(greaterThan(q,vec2(0.)))&&all(lessThan(q,vec2(1.)))&&
       texture2D(foreground,q).r>.5 && texture2D(silhouette,q).r<.99999){
      vec2 line=max(vec2(.0045),1.65*texel/crop.zw);
      vec2 dx=vec2(line.x,0.),dy=vec2(0.,line.y);
      float bound=max(max(texture2D(silhouette,q+dx).r,texture2D(silhouette,q-dx).r),
                      max(texture2D(silhouette,q+dy).r,texture2D(silhouette,q-dy).r));
      if(bound>.99999)c=mix(c,vec3(1.,.868,.576),.95);
    }
  }
  gl_FragColor=vec4(clamp(c,0.,1.),1.);
}`;

export class PostFX {
  readonly occlusion=new OccludedOutline();
  readonly state = { flash: 0, staticI: 0, desat: 0, saturation: 1, vignette: .72, distant: 0 };
  readonly size = { w: 1, h: 1 };
  readonly cones=Array.from({length:5},()=>new THREE.Vector2(.44,.82));
  readonly lamps = Array.from({ length: 5 }, () => new THREE.Vector4(0,0,0,0));
  readonly subject = new THREE.Vector2(100,100);
  readonly colors = Array.from({ length: 5 }, () => new THREE.Color());
  private readonly quad = new FullScreenQuad();
  private readonly smaa = new SMAAPass(1, 1);
  private readonly lut = pigmentLUT();
  private readonly scene: THREE.WebGLRenderTarget;
  private readonly color = new THREE.WebGLRenderTarget(1,1,{depthBuffer:false});
  private readonly blur: THREE.WebGLRenderTarget[];
  private readonly history: THREE.WebGLRenderTarget[];
  private readonly adapt = shader(METER,{src:{value:null}, previous:{value:null},blend:{value:1}});
  private readonly blurPass = shader(BLUR, { src:{value:null},texel:{value:new THREE.Vector2()},up:{value:false},extract:{value:false} });
  private readonly grade = shader(GRADE, {
    subject:{value:this.subject},lighting:{value:true},shelter:{value:null},steps:{value:0},vp:{value:new THREE.Matrix4()},
    silhouette:{value:this.occlusion.patch.depthTexture},foreground:{value:this.occlusion.patch.texture},
    behind:{value:false},crop:{value:this.occlusion.rect},
    src:{value:null},depthMap:{value:null},invVP:{value:new THREE.Matrix4()},ray:{value:new THREE.Vector3()},
    glow:{value:null},meter:{value:null},vision:{value:null},rect:{value:new THREE.Vector4()},
    lut:{value:this.lut},texel:{value:new THREE.Vector2()},time:{value:0},bloom:{value:0},
    lights:{value:this.lamps},cones:{value:this.cones},hues:{value:this.colors},flash:{value:0},distant:{value:0},threat:{value:0},
    dim:{value:0},saturation:{value:1},vignette:{value:0},hasVision:{value:false},autoEV:{value:true},
    palette:{value:true},outline:{value:true},grain:{value:false},crt:{value:false},dither:{value:true},
    cheap:{value:false},dynamicNoise:{value:true},
  });
  private quality: Quality = 'medium';
  private useSMAA = true;
  private pixel = false;
  private bloom = true;
  private historyIndex = 0;
  private fresh = true;
  private scale = 1;
  get strained(){return this.scale<.85}
  private samples = 0;
  private frameTime = 0;

  constructor(private renderer: THREE.WebGLRenderer) {
    const type = renderer.extensions.has('EXT_color_buffer_float') ? THREE.HalfFloatType : THREE.UnsignedByteType;
    this.scene = new THREE.WebGLRenderTarget(1,1,{type, depthTexture:new THREE.DepthTexture(1,1)});
    const target = () => new THREE.WebGLRenderTarget(1,1,{type,depthBuffer:false});
    this.blur = [target(),target(),target()];
    this.history = [target(),target()];
    this.smaa.edgesRT.texture.type = this.smaa.weightsRT.texture.type = THREE.UnsignedByteType;
    this.smaa.renderToScreen = true;
    this.grade.uniforms.src.value = this.scene.texture;
    this.grade.uniforms.depthMap.value = this.scene.depthTexture;
  }

  configure(s: Settings) {
    const u=this.grade.uniforms;
    u.lighting.value=s.lights;
    u.palette.value=s.palette; u.grain.value=s.grain; u.crt.value=s.crt;
    u.outline.value=s.outline; u.dither.value=s.dither; u.dynamicNoise.value=s.flashes;
    if(u.autoEV.value !== s.autoExposure) this.fresh=true;
    u.autoEV.value=s.autoExposure;
    u.cheap.value=s.quality==='low';
    u.steps.value=s.quality==='high'?12:6;
    this.useSMAA=s.smaa && !u.cheap.value && !s.pixel;
    this.bloom=s.kawaseBloom && !u.cheap.value;
    if(this.quality!==s.quality || this.pixel!==s.pixel){
      this.scale=1;this.samples=this.frameTime=0;
    }
    this.quality=s.quality; this.pixel=s.pixel;
    this.resize();
  }

  setShelter(map: THREE.Texture) { this.grade.uniforms.shelter.value=map; }

  setVision(texture: THREE.Texture|null, x:number,z:number,w:number,h:number) {
    const u=this.grade.uniforms;
    u.vision.value=texture; u.hasVision.value=!!texture; u.rect.value.set(x,z,w,h);
  }

  // Hysteresis and discrete steps keep transient stalls from reallocating buffers.
  adaptSize(ms:number) {
    if(ms<=0 || ms>1000 || this.pixel) return;
    this.frameTime+=Math.min(100,ms);
    if(++this.samples<45) return;
    const avg=this.frameTime/this.samples;
    this.samples=this.frameTime=0;
    const next=THREE.MathUtils.clamp(this.scale+(avg>35?-.1:avg<23?.05:0),.7,1);
    if(Math.abs(next-this.scale)>.001) { this.scale=next; this.resize(); }
  }

  resize() {
    const canvas=this.renderer.domElement;
    const base=this.quality==='high'?1:this.quality==='medium'?.9:.68;
    const ratio=this.pixel?.5:Math.min(base,1440/Math.max(canvas.width,canvas.height))*this.scale;
    const w=this.size.w=Math.max(1,Math.round(canvas.width*ratio));
    const h=this.size.h=Math.max(1,Math.round(canvas.height*ratio));
    this.scene.setSize(w,h); this.color.setSize(w,h); this.smaa.setSize(w,h);
    for(let i=0;i<3;i++) this.blur[i].setSize(Math.max(1,w>>(i+1)),Math.max(1,h>>(i+1)));
    this.grade.uniforms.texel.value.set(1/w,1/h);
    this.scene.texture.magFilter=this.pixel?THREE.NearestFilter:THREE.LinearFilter;
  }

  private pass(m:THREE.ShaderMaterial, target:THREE.WebGLRenderTarget|null) {
    this.quad.material=m;
    this.renderer.setRenderTarget(target);
    this.quad.render(this.renderer);
  }

  render(scene:THREE.Scene, camera:THREE.OrthographicCamera, dt:number, actor?:THREE.SkinnedMesh) {
    const r=this.renderer, u=this.grade.uniforms, s=this.state;
    // Keep the HUD, the near lights and the silhouette pass at all budgets.
    u.cheap.value=this.quality==='low'||this.strained;
    u.steps.value=this.quality==='high'&&this.scale>.95?12:6;
    r.setRenderTarget(this.scene);
    r.render(scene,camera);
    u.behind.value=this.occlusion.draw(r,camera,actor,this.size.w,this.size.h);
    if(u.autoEV.value) {
      const a=this.adapt.uniforms;
      a.src.value=this.scene.texture; a.previous.value=this.history[this.historyIndex].texture;
      a.blend.value=this.fresh?1:1-Math.exp(-dt*.82);
      this.historyIndex=1-this.historyIndex;
      this.pass(this.adapt,this.history[this.historyIndex]);
      u.meter.value=this.history[this.historyIndex].texture;
      this.fresh=false;
    }
    u.bloom.value=this.bloom&&!this.strained?.23:0;
    if(u.bloom.value>0) {
      const b=this.blurPass.uniforms, depth=this.quality==='high'?3:2;
      let src=this.scene;
      for(let j=0;j<depth*2-1;j++) {
        const dest=this.blur[j<depth?j:2*depth-2-j];
        b.up.value=j>=depth; b.extract.value=j===0;
        b.texel.value.set(.72/src.width,.72/src.height);
        b.src.value=src.texture; this.pass(this.blurPass,dest); src=dest;
      }
      u.glow.value=src.texture;
    }
    u.vp.value.multiplyMatrices(camera.projectionMatrix,camera.matrixWorldInverse);
    u.invVP.value.multiplyMatrices(camera.matrixWorld,camera.projectionMatrixInverse);
    u.ray.value.setFromMatrixColumn(camera.matrixWorld,2);
    u.time.value+=dt; u.flash.value=u.dynamicNoise.value?s.flash:0;
    u.distant.value=s.distant; u.threat.value=s.staticI;
    u.saturation.value=s.saturation; u.dim.value=s.desat; u.vignette.value=s.vignette;
    const aa=this.useSMAA && !this.strained && this.smaa.areaTexture.image.naturalWidth && this.smaa.searchTexture.image.naturalWidth;
    this.pass(this.grade,aa?this.color:null);
    if(aa)this.smaa.render(r,this.color,this.color,dt,false);
  }

  dispose() {
    this.occlusion.dispose();
    this.smaa.dispose(); this.quad.dispose(); this.lut.dispose();
    this.scene.depthTexture?.dispose();
    for(const res of [this.scene,this.color,...this.history,...this.blur,this.grade,this.adapt,this.blurPass])res.dispose();
  }
}
