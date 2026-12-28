import * as T from 'three'
import {OrbitControls} from 'three/examples/jsm/controls/OrbitControls.js'
import {runners,bosses} from '../src/arcade/game'
import type {Pose} from '../src/arcade/models'
import {cycleFor,phasesFor,puppet} from '../src/arcade/render'
import {density,poseSlices} from '../src/arcade/models'
import {texture} from '../src/arcade/render'
import {glow} from '../src/arcade/models'
import {traits,talents} from '../src/core/Quick'
import type {BoneLine} from '../src/arcade/models'

const $=(id:string)=>document.getElementById(id)!
const actor=$('actor') as HTMLSelectElement,pose=$('pose') as HTMLSelectElement,slice=$('slice') as HTMLInputElement
const canvas=$('view') as HTMLCanvasElement,live=($('live') as HTMLCanvasElement).getContext('2d')!
const renderer=new T.WebGLRenderer({canvas,alpha:true,antialias:true})
renderer.setPixelRatio(Math.min(devicePixelRatio,2))
const scene=new T.Scene(),camera=new T.OrthographicCamera(-42,42,42,-42,.1,500)
const orbit=new OrbitControls(camera,canvas)
orbit.enablePan=false;orbit.minZoom=.58;orbit.maxZoom=5.5
const light=new T.DirectionalLight(0xfff1ce,2.06),rim=new T.DirectionalLight(0x8cffff,1.72)
light.position.set(-.4,1,.72);rim.position.set(.66,.48,-1)
const grid=new T.GridHelper(128,32,0x6598b9,0x416686)
grid.position.y=-.65
scene.add(grid,light,rim,new T.HemisphereLight(0xdfeaff,0xbc8eea,1.7))
const size=.99/density
const cube=new T.BoxGeometry(size,size,size),normal=new T.MeshLambertMaterial(),emission=new T.MeshBasicMaterial()
const solid=new T.InstancedMesh(cube,normal,70000),hot=new T.InstancedMesh(cube,emission,6000)
solid.frustumCulled=hot.frustumCulled=false
const lines=new T.LineSegments(new T.BufferGeometry(),new T.LineBasicMaterial({color:0xffcc65,depthTest:false,transparent:true,depthWrite:false}))
const pivots=new T.Points(lines.geometry,new T.PointsMaterial({color:0x8ffff2,size:5,depthTest:false,transparent:true,depthWrite:false,sizeAttenuation:false}))
lines.renderOrder=3;pivots.renderOrder=4
scene.add(solid,hot,lines,pivots)
const actions:Record<Pose,string>={
  idle:'待机',walk:'行走',run:'奔跑',injured:'受伤',work:'维修',vault:'翻墙',down:'倒地',heal:'施救',
  restrained:'拘束',carried:'挣扎',scan:'点名',lock:'封锁',pickup:'带走',swing:'拦截',carry:'搬运'
}
let id=0,guard=false,frame=0,playing=false,skeleton=false
function draw(){
  grid.visible=camera.position.y>0
  renderer.render(scene,camera)
  // Projection uses the same facing and sprite cache as the in-game gallery.
  const p=puppet(id,guard,-orbit.getAzimuthalAngle(),frame,pose.value as Pose,true)
  live.clearRect(0,0,220,180)
  live.drawImage(texture(p),110+p.left,160+p.top)
}
function update(){
  const bones:BoneLine[]=[]
  const action=pose.value as Pose
  const {pieces,foot}=poseSlices(id,guard,action,frame,bones)
  // Keep cube centres AND cube axes in the joint's basis. Only the inspection
  // plane uses world-space layers, so turning never rebuilds the face.
  let top=0
  for(const {joint,shell,a,v,u} of pieces)for(const {data} of shell.surfaces)
    for(let i=0;i<data.length;i+=3)
      top=Math.max(top,(joint.origin[1]-foot)*density+a[1]*data[i]+v[1]*data[i+1]+u[1]*data[i+2])
  const layers=Math.floor(top)+1,cut=Math.ceil(layers*Number(slice.value)/100)
  const m=new T.Matrix4(),color=new T.Color()
  solid.count=hot.count=0
  for(const {joint,shell,a,v,u} of pieces){
    m.makeBasis(new T.Vector3(...a),new T.Vector3(...v),new T.Vector3(...u))
    const [x,y,z]=joint.origin
    for(const {data,col} of shell.surfaces){
      const mesh=col&glow?hot:solid
      color.setHex(col&0xffffff)
      for(let i=0;i<data.length;i+=3){
        const l=data[i],j=data[i+1],k=data[i+2]
        const height=(y-foot)*density+a[1]*l+v[1]*j+u[1]*k
        if(height>=cut)continue
        if(mesh.count>=mesh.instanceMatrix.count)throw Error('Preview instance capacity exceeded')
        m.setPosition(x+(a[0]*l+v[0]*j+u[0]*k)/density,height/density,z+(a[2]*l+v[2]*j+u[2]*k)/density)
        mesh.setMatrixAt(mesh.count,m)
        mesh.setColorAt(mesh.count++,color)
      }
    }
  }
  for(const mesh of [solid,hot]){
    mesh.instanceMatrix.needsUpdate=true
    if(mesh.instanceColor)mesh.instanceColor.needsUpdate=true
    mesh.material.transparent=skeleton
    mesh.material.opacity=skeleton?.095:1
    mesh.material.needsUpdate=true
  }
  lines.geometry.dispose()
  lines.geometry=pivots.geometry=new T.BufferGeometry().setFromPoints(bones.flat().map(([x,y,z])=>new T.Vector3(x,y-foot,z)))
  lines.visible=pivots.visible=skeleton
  $('count').textContent=(solid.count+hot.count).toLocaleString('zh-CN')+' 个表面体素 · 第 '+(Math.round(frame*phasesFor(action))+1)+' 帧'
  $('sliceLabel').textContent=cut+' / '+layers+' 层'
  draw()
}
function angle(x:number,y:number,z:number){
  const at=guard?29:22
  camera.position.set(x,y,z).normalize().multiplyScalar(138).y+=at
  orbit.target.set(0,at,0)
  camera.zoom=guard?1:1.2
  camera.updateProjectionMatrix()
  orbit.update();draw()
}
function select(){
  guard=actor.selectedIndex>=6;id=actor.selectedIndex%6
  const options:Pose[]=guard?['idle','walk','run','scan','lock','pickup','swing','carry']:
    ['idle','walk','run','work','heal','vault','injured','down','restrained','carried']
  const name=pose.value
  pose.replaceChildren(...options.map(k=>new Option(actions[k],k)))
  if(options.some(a=>a===name))pose.value=name
  $('title').textContent=guard?bosses[id].name:runners[id].name
  $('serial').textContent=(guard?'监护者':'逃生者')+'  /  0'+(id+1)
  const [skill,desc]=(guard?traits:talents)[id]
  $('hint').textContent=[guard?bosses[id].place:runners[id].role,skill,desc].join(' · ')
  slice.value='100';frame=0;update();angle(-.57,.32,1)
}
function next(){
  const action=pose.value as Pose,phases=phasesFor(action)
  frame=(Math.round(frame*phases)+1)%(cycleFor(action)*phases)/phases
  update()
}
for(const [n,p] of [...runners,...bosses].entries())actor.add(new Option((n<6?'逃生者':'监护者')+'  /  '+p.name,String(n)))
actor.onchange=select
pose.onchange=()=>{frame=0;update()}
$('front').onclick=()=>angle(0,0,1)
$('back').onclick=()=>angle(0,0,-1)
$('side').onclick=()=>angle(-1,0,0)
$('top').onclick=()=>angle(0,1,.0001)
$('bottom').onclick=()=>angle(0,-1,.0001)
$('reset').onclick=()=>{slice.value='100';angle(-.57,.32,1);update()}
$('rig').onclick=()=>{skeleton=!skeleton;$('rig').setAttribute('aria-pressed',String(skeleton));update()}
$('play').onclick=()=>{
  playing=!playing
  $('play').textContent=playing?'暂停':'播放'
  $('play').setAttribute('aria-pressed',String(playing))
}
$('next').onclick=next
slice.oninput=update
orbit.addEventListener('change',draw)
select()
new ResizeObserver(()=>{
  const {width,height}=canvas.getBoundingClientRect(),scale=42/Math.min(width,height)
  camera.top=height*scale;camera.bottom=-camera.top;camera.right=width*scale;camera.left=-camera.right
  camera.updateProjectionMatrix()
  renderer.setSize(width,height,false);draw()
}).observe(canvas)
setInterval(()=>{if(playing&&!document.hidden)next()},35)
