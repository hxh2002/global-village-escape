/**
 * 饰物使用刚性绑定。六头身外套在布片控制点间插值，旧造型仍用腿与衣摆枢轴。
 * 大轮廓的索引排在前面，远景只缩短 drawRange，两个 LOD 共用骨架和缓存。
 */
import * as THREE from 'three';
import { matInstance } from './Mat';
import type { Tailoring } from './Drape';

export type Cut = 'lin'|'mara'|'chen'|'elias'|'guard';
export interface Paint {
  cut?:Cut;
  color: number;
  rough: number;
  metal?: number;
  light?: number;
  surface?:'skin'|'hair'|'iris'|'ink'|'portrait'|'front'|'back';
}

export interface Part {
  flex?:[THREE.Bone,THREE.Bone];
  form?:THREE.BufferGeometry;
  keep?:boolean|'proxy';
  pivot: THREE.Bone;
  follow?: THREE.Bone;
  paint: Paint;
  top: number; base: number; height: number; depthTop: number; depthBase: number;
  x: number; y: number; z: number;
  rx: number; ry: number; rz: number;
  cut: number;
  dropFront: number; dropBack: number;
}

export class Kit {
  constructor(private pivot: THREE.Bone, private parts: Part[], private flex?:Part["flex"]) {}

  // All curved parts are baked into the same indexed, bone-bound draw.
  shape(p:Paint,form:THREE.BufferGeometry,keep:boolean|'proxy'=false,follow?:THREE.Bone){
    this.box(p,0,0,0,0,0,0);
    const part=this.parts[this.parts.length-1];
    part.follow=follow;part.form=form;part.flex=this.flex;part.keep=keep;
    return this;
  }
  orb(p:Paint,x:number,y:number,z:number,w:number,h:number,d:number,rz=0,keep:boolean|'proxy'=false){
    return this.shape(p,new THREE.SphereGeometry(1,12,8).scale(w,h,d).rotateZ(rz).translate(x,y,z),keep);
  }
  // Bottom-to-top profiles for sleeves and tailored, pleated cloth. The last
  // component moves the centre of a section towards the front of the body.
  cutCloth(p:Paint,rows:[number,number,number,number?][],pleats=0,tilt=0,x=0,z=0){
    const g=new THREE.LatheGeometry(rows.map(([y,r])=>new THREE.Vector2(r,y)),pleats?32:16);
    const v=g.attributes.position, tint=[];
    for(let i=0;i<v.count;i++){
      const [y,w,d,shift=0]=rows[i%rows.length];
      const a=Math.atan2(v.getX(i),v.getZ(i));
      const fold=pleats*Math.cos(a*8+.6*y);
      const side=Math.sin(a),front=Math.cos(a);
      const soften=(f:number)=>Math.sign(f)*Math.pow(Math.abs(f),.8);
      const level=.9+fold*1.7+.095*Math.sin((i%rows.length)*1.8);
      tint.push(level,level,level);
      v.setXYZ(i,x+soften(side)*w*(1+fold),y+side*tilt,z+soften(front)*d*(1+fold)+shift);
    }
    g.setAttribute('color',new THREE.Float32BufferAttribute(tint,3));
    return this.shape(p,g,true);
  }
  line(p:Paint,r:number,...points:[number,number,number][]){
    const rail=new THREE.CatmullRomCurve3(points.map(v=>new THREE.Vector3(...v)));
    return this.shape(p,new THREE.TubeGeometry(rail,(points.length-1)*3,r,5,false));
  }
  ring(p:Paint,x:number,y:number,z:number,r:number,width:number,sy=1,keep=false){
    return this.shape(p,new THREE.TorusGeometry(r,width,5,24).scale(1,sy,1).translate(x,y,z),keep);
  }

  box(p: Paint, w: number, h: number, d: number, x: number, y: number, z: number, rx = 0, ry = 0, rz = 0) {
    return this.taper(p, w, w, h, d, d, x, y, z, rx, ry, rz);
  }

  /** cut 是四角切去的边长比例，0 即方截面。 */
  taper(p: Paint, wt: number, wb: number, h: number, dt: number, db: number,
        x: number, y: number, z: number, rx = 0, ry = 0, rz = 0, cut = 0) {
    this.parts.push({
      pivot: this.pivot, paint: p, top: wt, base: wb, height: h, depthTop: dt, depthBase: db,
      x, y, z, rx, ry, rz, cut, dropFront: 0, dropBack: 0,
    });
    return this;
  }

  slope(p: Paint, w: number, h: number, d: number, x: number, y: number, z: number,
        front: number, back = 0, rx = 0, ry = 0, rz = 0) {
    this.box(p, w, h, d, x, y, z, rx, ry, rz);
    const last = this.parts[this.parts.length - 1];
    last.dropFront = front;
    last.dropBack = back;
    return this;
  }
}

// Shared across the stage, dressing room and story cameras. Packaged
// locally. Neutral pigment is available even if the asset fails to load.
let atlas:THREE.Texture|undefined;
const ready = {value:0};
function portraitSheet(){
  if(!atlas&&typeof document!=='undefined'&&typeof Image!=='undefined'){
    atlas=new THREE.TextureLoader().load('./assets/people/railway-faces.webp',()=>{ready.value=1;});
    atlas.colorSpace=THREE.SRGBColorSpace;
    atlas.anisotropy=4;
  }
  return atlas??null;
}
// Bind by character rather than per piece. Both halves use the same rig and
// shader. A delayed or missing half falls back to its own dyed base, and
// other actors do not need to wait for it.
function print(cut?:Cut){
  const load=(side:string)=>{
    const ready={value:0};
    if(!cut||typeof document==='undefined'||typeof Image==='undefined')return {ready,value:null};
    const value=new THREE.TextureLoader().load('./assets/people/'+cut+'-'+side+'.webp',()=>{ready.value=1;});
    value.colorSpace=THREE.SRGBColorSpace;
    value.anisotropy=4;
    return {ready,value};
  };
  return {front:load('front'),back:load('back')};
}
const prints=new Map<Cut,ReturnType<typeof print>>();
const plain=print();
function wardrobe(cut?:Cut) {
  if(!cut)return plain;
  const pair=prints.get(cut)??print(cut);
  prints.set(cut,pair);
  return pair;
}
export function prepareCast(all=false){
  portraitSheet();
  if(all)for(const id of ['lin','mara','chen','elias','guard'] as const)wardrobe(id);
}

function outfitMaterial(cut?:Cut) {
  const {front,back}=wardrobe(cut);
  const m = matInstance({ vertexColors: true, flat:false, ao: 0.33, aoH: 0.7, rim: .085, rimColor: 0xb5e7ee });
  // 保留全场统一的月光和接地处理。每片的粗糙度、金属度、设备灯通量随顶点传入。
  const base = m.onBeforeCompile;
  const gaze=new THREE.Vector2();
  m.userData.gaze=gaze;
  const key = m.customProgramCacheKey();
  m.customProgramCacheKey = () => key + '|gouache';
  m.onBeforeCompile = (shader, renderer) => {
    base.call(m, shader, renderer);
    // 织纹和厚涂共用绑定姿态坐标，缩小时衰减以抑制闪点。
    shader.uniforms.eyeFocus={value:gaze};
    shader.uniforms.garmentFront=front;
    shader.uniforms.garmentBack=back;
    shader.uniforms.frontReady=front.ready;
    shader.uniforms.backReady=back.ready;
    shader.uniforms.faceSheet={value:portraitSheet()};
    shader.uniforms.faceReady=ready;
    const varyings = 'varying vec3 vFabric; varying float vRound; varying vec3 vPaint;\n';
    shader.vertexShader = 'attribute vec3 fabric; attribute float rounding; attribute vec3 paintInk; ' + varyings + shader.vertexShader
      .replace('#include <begin_vertex>', '#include <begin_vertex>\nvFabric = fabric; vRound = rounding; vPaint = paintInk;');
    shader.fragmentShader = 'uniform sampler2D garmentFront, garmentBack; uniform float frontReady, backReady; uniform sampler2D faceSheet; uniform float faceReady; uniform vec2 eyeFocus;\n'+varyings + shader.fragmentShader
      .replace('#include <normal_fragment_begin>', `#include <normal_fragment_begin>
  vec3 facet=normalize(cross(dFdx(vViewPosition),dFdy(vViewPosition)));
  normal=normalize(mix(facet,normal,min(1.,vRound)));
  nonPerturbedNormal=normal;
`)
      .replace('#include <color_fragment>', `#include <color_fragment>
{
  float wool = smoothstep(.61,.79,vFabric.x)*(1.-step(.1,vFabric.y));
  float thread = sin(vOil.y*347.+vOil.x*98.)*sin(vOil.x*261.-vOil.z*157.);
  float close = 1.-smoothstep(.002,.009,length(fwidth(vOil)));
  diffuseColor.rgb *= 1.+wool*(.075*thread*close-.14*(1.-smoothstep(.4,1.,vOil.y)));
}`)
      .replace('#include <opaque_fragment>', `
{
  // Keep station lights and cast shadows in the fill. Shape the key into
  // two brush-edged bands, with warmer terminators on skin. Ink coordinates
  // travel with the face, including the lid bones and the eye direction.
  vec3 N = normalize(nonPerturbedNormal);
  vec3 V = isOrthographic ? vec3(0.,0.,1.) : normalize(vViewPosition);
  float edge = 1.-clamp(dot(N,V),0.,1.);
  float value = dot(N,normalize(vec3(-.54,.72,.56)));
  float fine = 1.-smoothstep(.002,.017,length(fwidth(vOil)));
  float dabs = sin(dot(vOil,vec3(76.,-142.,69.))+sin(vOil.x*57.))*.6
             + sin(dot(vOil,vec3(-195.,320.,99.)))*.4;
  float ramp = value + .043*dabs*fine;
  float shadow = smoothstep(-.04,.055,ramp);
  float sun = smoothstep(.57,.645,ramp);
  vec3 paint = vColor.rgb;
  vec3 light = mix(vec3(.28,.28,.46),vec3(.81,.81,.94),shadow);
  light += sun*vec3(.38,.26,.17)+.13*value;
  vec3 pigment = paint*light;
  float metal = clamp(vFabric.y*1.8,0.,1.);
  vec3 sky = vec3(.39,.66,.87)*smoothstep(.12,.73,N.y+N.x*.34);
  float rim = smoothstep(.51,.79,edge);
  float type = vPaint.z;
  if(type<.5){
    vec3 cloth = mix(pigment,outgoingLight,.42)+paint*(.045*dabs*fine+vFabric.z*.34);
    cloth += (.026+.088*rim)*pow(edge,3.)*sky;
    vec3 alloy = mix(pigment,outgoingLight,.49) + paint*1.1*smoothstep(.75,.8,value)
        + paint*.67*rim;
    outgoingLight = mix(cloth,alloy,metal);
  }else if(type<1.5){
    vec3 under = mix(vec3(.57,.30,.38),vec3(1.08,.97,.92),smoothstep(-.27,.10,ramp));
    under += vec3(.13,.15,.13)*sun + vec3(.06,.015,.015)*value;
    vec3 skin=mix(paint*under,outgoingLight,.20);
    outgoingLight=skin+sky*rim*.135;
  }else if(type<2.5){
    vec3 hair = mix(pigment,outgoingLight,.17);
    float stripe = dot(N,normalize(vec3(.02,.89,.42))) + .07*dabs*fine;
    float shine = smoothstep(.78,.83,stripe)*(1.-smoothstep(.88,.96,stripe));
    // Tapered sweeps carry their own horizontal and longitudinal axes.
    // Fine strands fade before they are smaller than a screen pixel.
    float streak = vPaint.x*34.+2.7*sin(vPaint.y*6.1+vPaint.x*2.9);
    float visible = (1.-smoothstep(.65,3.1,fwidth(streak)))*fine;
    float fibres=(.4*sin(streak)+.21*sin(streak*2.77))*.32*visible;
    hair*=1.+fibres;
    hair+=vec3(.042,.022,.015)*(shine+.32*max(0.,fibres))*(.46+.54*shadow)+sky*(rim*.117+.019*sun);
    outgoingLight=hair;
  }else if(type<3.5){
    vec2 p=vPaint.xy-eyeFocus;
    float r=length(p);
    float aa=clamp(fwidth(r)*.58,.013,.24);
    vec3 iris=paint*(.25+1.62*(1.-smoothstep(-.84,.44,p.y)));
    iris*=1.+.15*sin(atan(p.y,p.x)*31.+r*5.);
    iris+=paint*1.8*exp(-pow(abs(r-.66)*7.,2.))*max(0.,-p.y);
    vec3 ink=vec3(.014,.006,.021);
    iris=mix(ink,iris,smoothstep(.41-aa,.41+aa,r)*(1.-smoothstep(.82,1.,r)));
    vec3 sclera=mix(vec3(1.,.9,.82),vec3(.37,.25,.32),smoothstep(.14,.86,vPaint.y));
    vec3 eye=mix(iris,sclera,smoothstep(1.-aa,1.+aa,r));
    eye*=1.-.56*smoothstep(.26,.87,vPaint.y);
    eye+=vec3(1.6,1.48,1.26)*(1.-smoothstep(.136-aa,.15+aa,length(p-vec2(-.32,.35))));
    eye+=vec3(1.,.86,.67)*(1.-smoothstep(.065-aa,.073+aa,length(p-vec2(.39,-.41))));
    outgoingLight=eye;
  }else if(type<4.5){
    outgoingLight=paint*(.83+vFabric.z);
  }else if(type<6.5){
    // Keep the original painter's value groups, including the eye and lip
    // lines. Let the sun, wet ambient and backlit outline turn with the head.
    float irisMotion=max(vRound-1.,0.);
    vec2 look=clamp(eyeFocus,vec2(-.4),vec2(.4))*vec2(.016,.009);
    vec3 printed=texture2D(faceSheet,vPaint.xy-look*irisMotion).rgb;
    vec3 baseFace=mix(paint,printed,faceReady*clamp(type-5.,0.,1.));
    vec3 under=mix(vec3(.53,.42,.54),vec3(1.21,1.07,1.01),smoothstep(-.42,.14,ramp));
    vec3 litFace=baseFace*(under+sun*vec3(.18,.145,.098));
    outgoingLight=litFace*(.90+.10*clamp(length(outgoingLight),0.,1.6))+sky*rim*.072;
  }else{
    vec4 dye = type<7.5 ? texture2D(garmentFront,vPaint.xy) : texture2D(garmentBack,vPaint.xy);
    if(vRound>1.){
      vec4 facing = type<7.5 ? texture2D(garmentBack,vFabric.xz) : texture2D(garmentFront,vFabric.xz);
      dye=mix(dye,facing,(vRound-1.)*frontReady*backReady);
    }
    float valid=(type<7.5 ? frontReady : backReady)*smoothstep(.37,.96,dye.a);
    vec3 fabricColor=mix(paint,dye.rgb*(1.20+.08*dabs*fine),valid);
    float luma=dot(fabricColor,vec3(.22,.67,.11));
    float braid=smoothstep(.075,.3,luma)*smoothstep(.075,.29,fabricColor.r-fabricColor.b);
    vec3 under=mix(vec3(.47,.49,.69),vec3(.99,.975,.99),smoothstep(-.4,.23,ramp));
    under+=vec3(.22,.16,.091)*sun;
    // Use the light accumulated by the rest of the scene as a fill. This
    // keeps contact shadows and the flicker of nearby lamps in the paint.
    vec3 lightAtThread=clamp(outgoingLight/(paint+.025),vec3(.08),vec3(2.5));
    outgoingLight=fabricColor*mix(under,lightAtThread,.23)+sky*rim*.067;
    outgoingLight+=braid*(.045+.3*sun+.13*rim)*vec3(1.,.67,.32);

  }
  // Keep the dark edge on the shadow side, with cool breaks in the ink.
  float outline=smoothstep(.69,.88,edge)*(1.-smoothstep(-.28,.36,N.y+.3*N.x));
  outgoingLight=mix(outgoingLight,vec3(.026,.014,.052),.46*outline*fine*(1.-metal));

}
#include <opaque_fragment>`)
      .replace('#include <roughnessmap_fragment>', '#include <roughnessmap_fragment>\nroughnessFactor = vPaint.z>6.5 ? .78 : vFabric.x;')
      .replace('#include <metalnessmap_fragment>', '#include <metalnessmap_fragment>\nmetalnessFactor = vFabric.y;')
      .replace('#include <emissivemap_fragment>', '#include <emissivemap_fragment>\ntotalEmissiveRadiance += diffuseColor.rgb * (vPaint.z>6.5 ? .14 : vFabric.z + .14);');
  };
  return m;
}

// Three bands of pigment, a cool shadow, warm key and narrow edge light.
// The live light field still contributes to the value and to specular glints.
function inkMaterial(cut?:Cut){
  const m=new THREE.MeshStandardMaterial({vertexColors:true,roughness:.79})
  const {front,back}=wardrobe(cut)
  m.userData.gaze=new THREE.Vector2()
  m.onBeforeCompile=shader=>{
    Object.assign(shader.uniforms,{garmentFront:front,garmentBack:back,frontReady:front.ready,backReady:back.ready})
    const vary='varying vec3 vFabric,vPaint; varying float vRound;\n'
    shader.vertexShader=vary+'attribute vec3 fabric,paintInk; attribute float rounding;\n'+shader.vertexShader
      .replace('#include <begin_vertex>','#include <begin_vertex>\nvFabric=fabric; vPaint=paintInk; vRound=rounding;')
    shader.fragmentShader=vary+'uniform sampler2D garmentFront,garmentBack; uniform float frontReady,backReady;\n'+shader.fragmentShader.replace('#include <opaque_fragment>',`
      vec3 base=diffuseColor.rgb;
      float glow=vFabric.z;
      if(vPaint.z>6.5){
        // Printed folds and embroidery are registered on the old body cut.
        // Keep the saddle leather and gold while dyeing large areas anew.
        bool front=vPaint.z<7.5;
        vec4 dye=front?texture2D(garmentFront,vPaint.xy):texture2D(garmentBack,vPaint.xy);
        if(vRound>1.){
          vec4 peer=front?texture2D(garmentBack,vFabric.xz):texture2D(garmentFront,vFabric.xz);
          dye=mix(dye,peer,(vRound-1.)*frontReady*backReady);
        }
        float value=dot(dye.rgb,vec3(.22,.67,.11));
        float braid=smoothstep(.025,.13,dye.r-dye.b);
        // Pull ochre midtones towards the uniform. Preserve narrow metallic highlights.
        float thread=braid*(.29+.71*smoothstep(.095,.23,value));
        vec3 printColor=mix(base*(.61+.73*smoothstep(.009,.21,value)),dye.rgb*1.38,.15+.76*thread);
        base=mix(base,printColor,smoothstep(.36,.9,dye.a)*(front?frontReady:backReady));
        glow=0.;
      }
      float key=dot(normal,normalize(vec3(-.52,.76,.49)));
      float facing=abs(dot(normal,normalize(vViewPosition)));
      float edge=1.-smoothstep(.03,.27,facing);
      float paper=smoothstep(-.14,-.05,key);
      float glint=smoothstep(.61,.69,key);
      vec3 tint=mix(vec3(.37,.35,.55),vec3(.79,.73,.78),paper);
      tint+=glint*vec3(.28,.26,.19);
      vec3 ink=base*tint;
      ink=mix(ink,vec3(.011,.008,.042),.72*edge);
      ink+=vec3(.11,.19,.21)*smoothstep(.14,.49,normal.y)*edge;
      outgoingLight=ink*.88+min(outgoingLight,vec3(1.3))*.14+
        totalEmissiveRadiance*.86+base*glow;
      #include <opaque_fragment>`)
  }
  return m
}

export class CharacterSkin {
  private readonly mesh: THREE.SkinnedMesh<THREE.BufferGeometry, THREE.MeshStandardMaterial>;
  private readonly farCount: number;
  private readonly nearStart:number;
  readonly height: number;
  private distant = false;

  constructor(root: THREE.Group, parts: Part[], heels?: ReadonlyMap<THREE.Bone,THREE.Bone>,six=false,tailor?:Tailoring) {
    root.updateMatrixWorld(true);
    const bones: THREE.Bone[] = [];
    let height = 0;
    const vertices: number[] = [], colors: number[] = [], fabric: number[] = [];
    const paintInk:number[]=[], rounding:number[]=[], joints: number[] = [], weights: number[] = [];
    const proxy:number[]=[],silhouette: number[] = [], detail: number[] = [];
    const pos = new THREE.Vector3(), rotation = new THREE.Euler(), tint = new THREE.Color();
    const boneId=(b:THREE.Bone)=>{
      const index=bones.indexOf(b);
      return index<0?bones.push(b)-1:index;
    };
    for (const p of parts) {
      const bone=boneId(p.pivot);
      const legs=p.flex?.map(boneId);
      const ankle=heels?.get(p.pivot);
      const shoe=ankle?boneId(ankle):-1;
      const start = vertices.length / 3;
      const surface=p.paint.surface?{skin:1,hair:2,iris:3,ink:4,portrait:5,front:7,back:8}[p.paint.surface]:0;
      if(p.form){
        const {position:points,color:paint,uv,follow,pigment,drape,gaze,join}=p.form.attributes;
        const secondary=p.follow?boneId(p.follow):-1;
        const fold=tailor?.folds.get(p.pivot);
        const mantle=p.form.userData.mantle;
        const pattern=p.form.attributes.pattern;
        const ids=p.form.index;
        for(let i=0;i<points.count;i++){
          paintInk.push(uv?.getX(i)??0,uv?.getY(i)??0,surface+(pigment?.getX(i)??0));
          rounding.push(join?1+join.getZ(i):surface===5?1+(gaze?.getX(i)??0):surface===1?.999:surface===2?.91:p.paint.rough<.7?.9:.78);
          pos.fromBufferAttribute(points,i).applyMatrix4(p.pivot.matrixWorld);
          vertices.push(pos.x,pos.y,pos.z);
          height=Math.max(height,pos.y);
          tint.setHex(p.paint.color);
          colors.push(tint.r*(paint?.getX(i)??1),tint.g*(paint?.getY(i)??1),tint.b*(paint?.getZ(i)??1));
          fabric.push(join?.getX(i)??p.paint.rough,p.paint.metal??0,join?.getY(i)??p.paint.light??0);
          if(tailor&&pattern){
            tailor.cloth.bind(pattern.getX(i),pattern.getY(i),boneId,joints,weights);
          }else if(tailor&&p.pivot===tailor.torso&&p.paint.cut&&points.getY(i)<.255){
            const q=THREE.MathUtils.smoothstep(points.getY(i),.121,.255);
            joints.push(bone,boneId(tailor.hips),0,0);weights.push(q,1-q,0,0);
          }else if(tailor&&mantle){
            const q=THREE.MathUtils.smoothstep(Math.abs(points.getX(i)),.105,.365);
            joints.push(bone,boneId(tailor.shoulders[mantle<0?0:1]),0,0);
            weights.push(1-q,q,0,0);
          }else if(secondary>=0&&follow){
            const q=follow.getX(i);
            joints.push(bone,secondary,0,0);weights.push(1-q,q,0,0);
          }else if(fold&&Math.abs(points.getY(i)-fold.y)<fold.band){
            const q=THREE.MathUtils.smoothstep(Math.abs(points.getY(i)-fold.y),.009,fold.band);
            joints.push(boneId(fold.middle),bone,0,0);weights.push(1-q,q,0,0);
          }else if(ankle){
            // Blend through the boot leather. The heel and sole stay rigid.
            const q=1-THREE.MathUtils.smoothstep(points.getY(i)-ankle.position.y,-.031,.071);
            joints.push(bone,shoe,0,0);weights.push(1-q,q,0,0);
          }else if(legs){
            const pull=drape?.getX(i)??.94*THREE.MathUtils.smoothstep(-points.getY(i),.055,.225);
            const right=THREE.MathUtils.smoothstep(points.getX(i),-.105,.105);
            joints.push(bone,legs[0],legs[1],0);
            weights.push(1-pull,pull*(1-right),pull*right,0);
          }else{
            joints.push(bone,0,0,0);weights.push(1,0,0,0);
          }
        }
        // Reuse the bind vertices at a coarser step. Always sample the two
        // boundaries and junctions so neighbouring halves meet at a distance.
        const panel=p.paint.cut&&p.keep&&p.form.userData.panel;
        if(panel){
          const {columns,rows,reverse}=panel;
          const stride=columns+1,dx=columns>=16?4:2,dy=rows>13?3:2;
          for(let y=0;y<rows;y+=dy)for(let x=0;x<columns;x+=dx){
            const a=start+y*stride+x,b=a+Math.min(dx,columns-x);
            const down=Math.min(dy,rows-y)*stride;
            if(reverse)proxy.push(a,a+down,b,b,a+down,b+down);
            else proxy.push(a,b,a+down,b,b+down,a+down);
          }
        }
        const dst=panel?detail:p.keep==='proxy'?proxy:p.keep?silhouette:detail;
        for(let i=0;i<(ids?.count??points.count);i++)dst.push(start+(ids?.getX(i)??i));
        p.form.dispose();
        continue;
      }
      const w = Math.max(p.top, p.base), d = Math.max(p.depthTop, p.depthBase);
      const area = Math.max(w * d, p.height * Math.max(w, d));
      const index = area >= 0.009 || p.paint.light ? silhouette : detail;
      const corners = p.cut ? 8 : 4;
      rotation.set(p.rx, p.ry, p.rz);
      tint.setHex(p.paint.color);
      // 横截面沿 XZ 平面正向绕行，底面朝下。每个顶点只写一次，片元以面导数求平直法线。
      for (let layer = 0; layer < 2; layer++) {
        for (let k = 0; k < corners; k++) {
          const edge = p.cut ? k >> 1 : k;
          const dx = edge === 0 || edge === 3 ? -1 : 1;
          const dz = edge < 2 ? -1 : 1;
          const cutX = ((edge + k) & 1) !== 0;
          const x = dx * (0.5 - (cutX ? p.cut : 0)) * (layer ? p.top : p.base);
          const z = dz * (0.5 - (cutX ? 0 : p.cut)) * (layer ? p.depthTop : p.depthBase);
          const y = (layer - 0.5) * p.height - (layer ? (dz > 0 ? p.dropFront : p.dropBack) : 0);
          rounding.push(0);paintInk.push(0,0,surface);
          pos.set(x, y, z).applyEuler(rotation);
          pos.x += p.x; pos.y += p.y; pos.z += p.z;
          pos.applyMatrix4(p.pivot.matrixWorld);
          vertices.push(pos.x, pos.y, pos.z);
          height = Math.max(height, pos.y);
          const shade = layer || p.paint.light ? 1 : 0.84;
          colors.push(tint.r * shade, tint.g * shade, tint.b * shade);
          fabric.push(p.paint.rough, p.paint.metal ?? 0, p.paint.light ?? 0);
          joints.push(bone, 0, 0, 0);
          weights.push(1, 0, 0, 0);
        }
      }
      for (let k = 0; k < corners; k++) {
        const a = start + k, b = start + (k + 1) % corners;
        index.push(a, a + corners, b, b, a + corners, b + corners);
        if (k > 0 && k < corners - 1) {
          index.push(start, a, b, start + corners, b + corners, a + corners);
        }
      }
    }
    this.height = height;
    this.nearStart=proxy.length;
    this.farCount = proxy.length+silhouette.length;
    const geo = new THREE.BufferGeometry();
    geo.setAttribute('position', new THREE.Float32BufferAttribute(vertices, 3));
    geo.setAttribute('color', new THREE.Float32BufferAttribute(colors, 3));
    geo.setAttribute('paintInk',new THREE.Float32BufferAttribute(paintInk,3));
    geo.setAttribute('rounding', new THREE.Float32BufferAttribute(rounding, 1));
    geo.setAttribute('fabric', new THREE.Float32BufferAttribute(fabric, 3));
    geo.setAttribute('skinIndex', new THREE.Uint16BufferAttribute(joints, 4));
    geo.setAttribute('skinWeight', new THREE.Float32BufferAttribute(weights, 4));
    geo.setIndex(proxy.concat(silhouette,detail));
    geo.setDrawRange(this.nearStart,Infinity);
    geo.computeVertexNormals();
    const cut=parts.find(p=>p.paint.cut)?.paint.cut;
    this.mesh = new THREE.SkinnedMesh(geo, six?inkMaterial(cut):outfitMaterial(cut));
    root.add(this.mesh);
    this.mesh.bind(new THREE.Skeleton(bones));
    this.mesh.castShadow = this.mesh.receiveShadow = true;
    // 包含趴下、伸臂、举手的最大包络，避免逐帧 CPU 蒙皮计算包围球。
    this.mesh.boundingSphere = new THREE.Sphere(new THREE.Vector3(0, 1, 0), 2.15);
  }

  get surface(){return this.mesh;}

  aim(x:number,y:number){
    this.mesh.material.userData.gaze.set(x,y);
  }

  update(distance: number, hurt: number) {
    // 正交相机沿地面按焦点距离分档，迟滞区防止在边界连续切换。
    const far = distance > (this.distant ? 8 : 9.5);
    if (far !== this.distant) {
      this.distant = far;
      this.mesh.geometry.setDrawRange(far?0:this.nearStart, far ? this.farCount : Infinity);
    }
    this.mesh.material.emissive.setRGB(hurt * 0.22, hurt * 0.16, hurt * 0.10);
  }

  dispose() {
    this.mesh.skeleton.dispose();
    this.mesh.geometry.dispose();
    this.mesh.material.dispose();
  }
}
