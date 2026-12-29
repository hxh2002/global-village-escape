/** Local model inspection tool. Nothing in here is bundled into the H5. */
import {AmbientLight,BoxGeometry,Color,DirectionalLight,GridHelper,Group,InstancedMesh,
  Matrix4,Mesh,MeshStandardMaterial,OrthographicCamera,Scene,Vector3,WebGLRenderer} from 'three'
import {OrbitControls} from 'three/examples/jsm/controls/OrbitControls.js'
import {buildWorld} from '../src/world/WorldBuilder'
import {viewRay} from '../src/arcade/render'
import {pitchFor,voxelise,noise,type Block} from './voxel-surface'

const get=(id:string)=>document.getElementById(id)!
const status=get('count'),pane=document.querySelector('section')!
function inspect(){
  const render=new WebGLRenderer({canvas:document.querySelector('canvas')!,alpha:true,antialias:true})
  render.setPixelRatio(Math.min(2,devicePixelRatio))
  const scene=new Scene(),camera=new OrthographicCamera(-9,9,9,-9,.1,110)
  const orbit=new OrbitControls(camera,render.domElement)
  orbit.enablePan=false;orbit.minZoom=.6;orbit.maxZoom=4;orbit.maxPolarAngle=Math.PI*.55
  const root=new Group()
  scene.add(root,new AmbientLight(0xc1d8ff,1.45))
  const sun=new DirectionalLight(0xffecce,2.1),rim=new DirectionalLight(0x78eaff,2.4)
  sun.position.set(2,7,5);rim.position.set(-3,6,-7)
  scene.add(sun,rim)
  const grid=new GridHelper(34,34,0x619cad,0x436788)
  grid.material.transparent=true;grid.material.opacity=.36
  scene.add(grid)
  const world=buildWorld(0,'voxel')
  const members=world.root.children.filter((o):o is Mesh=>o instanceof Mesh)
  const wagon=world.occluders.find(o=>o.z0< -24&&o.x0<0&&o.x1>0)!
  const targets=[
    ['house-14','南街 · 青瓦房'],['house-15','南街 · 红瓦房'],['station-1','北站 · 站房'],
    ['tower-0','东街 · 铁塔'],['waterTower-0','西街 · 水塔'],['warehouse-2','货场 · 旧仓库'],
    ['wagon','货场 · 转运车'],['crates-33','货场 · 木箱'],['kiosk-21','钟楼街 · 报亭']
  ]
  const select=get('model') as HTMLSelectElement
  targets.forEach(([id,title])=>select.add(new Option(title,id)))
  const pitch=get('pitch') as HTMLInputElement,slice=get('slice') as HTMLInputElement
  const geo=new BoxGeometry(1,1,1),paint=new MeshStandardMaterial({roughness:.78})
  const emissive=new MeshStandardMaterial({emissive:0xff9e39,emissiveIntensity:.75})
  let model:Mesh,origin:Vector3,blocks:Block[]=[],step=0,span=1,min=0,max=0
  let solids:InstancedMesh,glow:InstancedMesh
  const draw=()=>render.render(scene,camera)
  function resize(){
    const {clientWidth:w,clientHeight:h}=pane,aspect=w/Math.max(h,1)
    const half=span/Math.min(1,aspect)
    camera.left=-half*aspect;camera.right=half*aspect;camera.top=half;camera.bottom=-half
    camera.updateProjectionMatrix();render.setSize(w,h);draw()
  }
  function mode(source:boolean){
    model.visible=source;solids.visible=glow.visible=!source
    pitch.disabled=slice.disabled=source
    get('source').setAttribute('aria-pressed',String(source))
    get('blocks').setAttribute('aria-pressed',String(!source))
    const n=source?model.geometry.index!.count/3:solids.count+glow.count
    status.textContent=n.toLocaleString('zh-CN')+(source?' 个三角面':' 个表面方块')
    draw()
  }
  function refresh(){
    const v=Number(slice.value)
    get('height').textContent=v+'%'
    const cap=min+(max-min+1)*v/100
    const shape=new Matrix4(),tint=new Color()
    solids.count=glow.count=0
    for(const b of blocks){
      if(b.y>=cap)break
      const batch=b.lit?glow:solids,i=batch.count++
      const d=step*.982
      shape.makeScale(d,d,d).setPosition((b.x+.5)*step,(b.y+.5)*step,(b.z+.5)*step)
      batch.setMatrixAt(i,shape)
      batch.setColorAt(i,tint.setHex(b.rgb).multiplyScalar(.94+noise(b.x,b.y,b.z)*.12))
    }
    for(const batch of [solids,glow]){
      batch.instanceMatrix.needsUpdate=true
      if(batch.instanceColor)batch.instanceColor.needsUpdate=true
    }
    mode(false)
  }
  function regenerate(){
    step=Number(pitch.value)/100
    get('size').textContent=pitch.value+' cm'
    blocks=Array.from(voxelise(model,select.value,step).values()).sort((a,b)=>a.y-b.y)
    min=blocks[0].y;max=blocks[blocks.length-1].y
    if(solids){root.remove(solids,glow);solids.dispose();glow.dispose()}
    solids=new InstancedMesh(geo,paint,blocks.length)
    glow=new InstancedMesh(geo,emissive,blocks.filter(b=>b.lit).length)
    solids.frustumCulled=glow.frustumCulled=false
    root.add(solids,glow)
    refresh()
  }
  function reset(){
    if(model)root.remove(model)
    const id=select.value
    model=members.find(m=>id==='wagon'?m.material===wagon.material:m.name===id)!
    root.add(model)
    model.geometry.computeBoundingBox()
    const bounds=model.geometry.boundingBox!
    origin=bounds.getCenter(new Vector3())
    root.position.copy(origin).negate()
    grid.position.y=bounds.min.y-origin.y-.25
    span=bounds.getSize(new Vector3()).length()*.59
    camera.position.copy(viewRay).normalize().multiplyScalar(35)
    camera.zoom=1;orbit.target.set(0,0,0);orbit.update()
    pitch.value=String(pitchFor(id)*100);slice.value='100'
    regenerate();resize()
  }
  reset()
  orbit.addEventListener('change',draw)
  window.addEventListener('resize',resize)
  select.onchange=reset;get('reset').onclick=reset
  get('source').onclick=()=>mode(true);get('blocks').onclick=()=>mode(false)
  let frame=0
  pitch.oninput=()=>{cancelAnimationFrame(frame);frame=requestAnimationFrame(regenerate)}
  slice.oninput=refresh
}
try{inspect()}catch(e){
  status.textContent='无法启动三维预览，请检查 WebGL 2 支持'
  throw e
}
