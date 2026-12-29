import * as T from 'three'
import {rng} from '../cinema/Workshop'
import {arrival,pressure} from './Wind'
import shore from '../art/plates/shore.webp'

// The painting stays fixed on a distant plane. Moving glints are separate
// pieces of light on the water, driven by two crossing trains of waves.
export function river(scene:T.Scene,refresh:()=>void){
  let disposed=false
  const map=new T.TextureLoader().load(shore,()=>{if(!disposed)refresh()})
  map.colorSpace=T.SRGBColorSpace
  const t={value:0}, window={value:new T.Vector2(0,1)}
  const surface=new T.Mesh(new T.PlaneGeometry(2,2),new T.ShaderMaterial({
    uniforms:{plate:{value:map},clock:t,span:window},
    vertexShader:`
      varying vec2 coord;
      void main(){coord=uv;gl_Position=vec4(position.xy,0.99999,1.);}
    `,
    fragmentShader:`
      uniform sampler2D plate;
      uniform vec2 span;
      uniform float clock;
      varying vec2 coord;
      float hash(vec2 a){return fract(52.982*fract(dot(a,vec2(.06711,.00584))));}
      void main(){
        vec2 uv=vec2(span.x+coord.x*span.y,coord.y);
        vec3 col=texture2D(plate,uv).rgb;
        float depth=clamp((.427-uv.y)*2.5,0.,1.);
        float x=(uv.x-.695)*115., z=16./(depth+.15);
        float time=clock*1.52;
        float w=sin(x*1.7+z*3.7+time*1.4)+.68*sin(x*3.7-z*1.26+time*2.3)
                +.33*cos(x*6.9+z*8.2-time*.85);
        float fleck=smoothstep(1.12,1.86,w+.27*hash(floor(uv*vec2(380.,520.))));
        vec3 flash=mix(vec3(.09,.42,.46),vec3(1.32,.71,.24),exp(-.006*x*x));
        col=col*(1.-.13*w*depth)+flash*fleck*smoothstep(.0,.28,depth);
        float dusk=1.-smoothstep(.07,.37,uv.y);
        col=mix(col,vec3(.006,.026,.056),dusk*.70);
        col*=1.-.26*dot(coord-.5,coord-.5);
        gl_FragColor=vec4(col,1.);
        #include <colorspace_fragment>
      }
    `,
    depthWrite:false
  }))
  surface.frustumCulled=false;surface.renderOrder=-30;scene.add(surface)
  return {
    frame(time:number,aspect:number,x:number){
      t.value=time
      const span=Math.min(1,aspect*763/2061)
      window.value.set((1-span)*(.14+.81*x/102),span)
    },
    dispose(){disposed=true;map.dispose()}
  }
}

// A cluster keeps its root fixed, including a dark underpaint at rest.
// Neighbouring stalks share delayed gusts. Only the flexible tips bend.
export function banks(scene:T.Scene,low:boolean){
  const random=rng(717)
  const roots:{obj:T.Mesh; x:number;y:number;delay:number;flex:number}[]=[]
  const gusts=new Float32Array(12)
  let next=0,last=-10
  const bark=new T.MeshBasicMaterial({vertexColors:true,side:T.DoubleSide})
  const time={value:0}
  bark.onBeforeCompile=shader=>{
    shader.uniforms.breeze=time
    shader.vertexShader='uniform float breeze;\n'+shader.vertexShader.replace('#include <begin_vertex>',`
      #include <begin_vertex>
      float leaf = smoothstep(.44,.94,position.y);
      float wave = sin(5.3*breeze+position.x*20.+modelMatrix[3].x+position.z*8.);
      transformed.xy += vec2(.007,.004)*leaf*wave;`)
  }
  const color=new T.Color()
  function tuft(x:number,y:number,z:number,size:number,tree:boolean){
    const points:number[]=[],colors:number[]=[]
    function strip(ax:number,ay:number,bx:number,by:number,w:number,v:number,d:number,c:number){
      const a=Math.atan2(by-ay,bx-ax),dx=-Math.sin(a),dy=Math.cos(a)
      const l=[ax+w*dx,ay+w*dy,d],r=[ax-w*dx,ay-w*dy,d]
      const m=[bx+v*dx,by+v*dy,d-.02],n=[bx-v*dx,by-v*dy,d-.02]
      points.push(...l,...r,...m,...r,...m,...n)
      color.set(c)
      for(let i=0;i<6;i++)colors.push(color.r,color.g,color.b)
    }
    const count=tree?(low?116:209):(low?18:32)
    if(tree){
      const paint=[0x102036,0x19263c,0x1a3347,0x194554,0x2f6261,0x809057,0xd68b3f,0xffcb63]
      // Broken gold along the sunward edge, rough vertical strokes inside.
      function limb(ax:number,ay:number,bx:number,by:number,w:number,v:number){
        strip(ax,ay,bx,by,w,v,-.02,0x192337)
        for(let i=0;i<9;i++){
          const s=2*i/9-1,k=random()*.45,l=.55+random()*.44
          strip(ax+k*(bx-ax)+s*(w+k*(v-w)),ay+k*(by-ay),
            ax+l*(bx-ax)+s*(w+l*(v-w)),ay+l*(by-ay),
            w*.07,v*.018,.012+i*.002,i===8?0x985639:i%2?0x293346:0x101c31)
        }
      }
      limb(0,0,-.111,.315,.053,.035)
      limb(-.11,.30,-.138,.522,.036,.027)
      limb(-.138,.51,-.101,.69,.029,.022)
      limb(-.101,.68,-.039,1,.022,.006)
      for(let j=0;j<14;j++){
        const dx=(random()-.54)*.87,dy=.74+random()*.35-.26*Math.abs(dx)
        const elbow=dx*.63-.047
        const joint=.522+random()*.148
        limb(-.138+(joint-.522)*.204,joint,elbow,dy-.094,.013,.007)
        strip(elbow,dy-.094,dx,dy,.008,.003,-.01,0x242539)
        let u0=dx,v0=dy
        for(let i=0;i<count;i++){
          const a=random()*6.28,r=.192*Math.sqrt(random())
          if(i%7===0){
            u0=dx+r*Math.cos(a);v0=dy+r*.55*Math.sin(a)
            strip(dx,dy,u0,v0,.0022,.0008,.001,0x24283a)
          }
          const u=u0+.039*Math.cos(a),v=v0+.033*Math.sin(a)
          const tone=Math.floor(Math.min(7,Math.max(0,(v-dy)*23+(u-dx)*7+random()*2.7+1.64)))
          const d=.04+random()*.095,bend=.023*Math.sin(13*a)+.009
          const width=.004+random()**2*.011,len=.013+random()*.021
          strip(u,v,u+len,v+bend,width*.32,width,d,paint[tone])
          strip(u+len,v+bend,u+len*1.7,v+bend*1.15-.005,width,.0006,d-.02,paint[Math.min(7,tone+1)])
        }
      }
    }else{
      for(let i=0;i<count;i++){
        const s=random()-.5,h=.23+random()*.69,u=s*.85
        const c=[0x0b182a,0x13213b,0x122e40,0x1c4850,0x467768,0xd58849]
        const k=Math.floor(random()*4)
        strip(u,-1.5,u+s*.19,h*.66,.036,.007,0,c[k])
        strip(u+s*.19,h*.66,u+s*.56+.06,h,.007,.001,0,c[k+1])
        if(i%8===0)strip(u+s*.56+.06,h,u+s*.68+.092,h+.13,.01,.004,.01,c[5])
      }
    }
    const geo=new T.BufferGeometry()
    geo.setAttribute('position',new T.Float32BufferAttribute(points,3))
    geo.setAttribute('color',new T.Float32BufferAttribute(colors,3))
    const obj=new T.Mesh(geo,bark)
    obj.position.set(x,y,z);obj.scale.setScalar(size)
    scene.add(obj)
    const u=x*21,v=300+z*33
    roots.push({obj,x:u,y:v,delay:arrival(u,v),flex:tree?.028:.22})
  }
  for(const x of [-2,18,37.7,60,89,103]){
    tuft(x,-1.62,-4.5,5.6+random()*1.9,true)
    for(let i=0;i<8;i++)tuft(x-2+random()*4,-1.06,-2.7,1.05+random()*.92,false)
  }
  for(let i=0;i<142;i++){
    const x=random()*111-3
    if(x<48||x>58)tuft(x,-1.91,1.75,.59+random()*1.14,false)
  }
  // Wind tears leaves free above the far side of the walkway. A leaf
  // falls along its own arc, then drifts on the water for two seconds.
  const falling=Array.from({length:low?19:38},(_,i)=>{
    const start=[-2,18,37.7,60,89,103][i%6]+random()*3-1.5
    const geo=new T.BufferGeometry()
    geo.setAttribute('position',new T.Float32BufferAttribute([
      -.096,0,0,.02,.027,-.046,.092,0,0, -.096,0,0,.092,0,0,.02,.027,.046,
    ],3))
    const leaf=new T.Mesh(geo,new T.MeshBasicMaterial({
      color:[0xffb048,0xd96c31,0xf5da84,0x9f973e][i%4],side:T.DoubleSide
    }))
    scene.add(leaf)
    return {leaf,start,phase:random()*10,duration:6+random()*3,z:-3+random()*1.91}
  })
  return (t:number,x:number,focus:number,width:number,land:boolean)=>{
    time.value=t
    for(const {leaf,start,phase,duration,z} of falling){
      const u=((t+phase)%duration)/duration
      const v=Math.min(1,u/.74),w=Math.max(0,u-.74)
      leaf.visible=Math.abs(start+2-focus)<width/2+5
      if(!leaf.visible)continue
      const sway=phase+v*13
      leaf.position.set(start+v*3.83+.56*Math.sin(sway)+w*3.7,
        -.91+5.12*(1-v)+.14*Math.sin(sway*1.43)*(1-v)+.02*Math.sin(t*7+phase),z+.6*v)
      leaf.rotation.set(Math.cos(sway)*(1-v)*2,phase+v*8,.56*Math.sin(sway)*(1-v))
      leaf.scale.setScalar(Math.min(1,(1-u)*10,u*12))
    }
    if(land&&t-last>.15){
      gusts.set([x*21,300,t,1],next);last=t;next=(next+4)%gusts.length
    }
    for(const r of roots){
      r.obj.visible=Math.abs(r.obj.position.x-focus)<width/2+6
      if(r.obj.visible)r.obj.rotation.z=-r.flex*pressure(r.x,r.y,t,gusts,r.delay)
    }
  }
}
