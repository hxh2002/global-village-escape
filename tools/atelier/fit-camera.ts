// Offline only. Same locked skeleton, light and orthographic scale for all rounds.
import * as T from 'three'
import { CharacterRig } from '../../src/art/Characters'
import { prepareCast } from '../../src/art/CharacterSkin'
const renderer=new T.WebGLRenderer({antialias:true,alpha:true,preserveDrawingBuffer:true})
renderer.setSize(768,1024)
const scene=new T.Scene()
const camera=new T.OrthographicCamera(-1.2,1.2,1.6,-1.6,.1,30)
const key=new T.DirectionalLight(0xffdfac,2.3),rim=new T.DirectionalLight(0xa8d8f0,2.5)
scene.add(key,rim,new T.HemisphereLight(0xe8efff,0x989795,1.18))
const ready=new Promise<void>((resolve,reject)=>{
  T.DefaultLoadingManager.onLoad=resolve
  T.DefaultLoadingManager.onError=reject
  prepareCast(true)
})
let rig:CharacterRig
Object.assign(window,{
  async fit(index:number,classic=false){
    await ready
    if(rig){scene.remove(rig.root);rig.dispose()}
    let seed=1447
    Math.random=()=>((seed=Math.imul(seed,1664525)+1013904223>>>0)/4294967296)
    rig=new CharacterRig(index===4?'custodian':'civilian',index,0,'story',!classic)
    scene.add(rig.root)
    // Match the A pose on the plates. Keep every accessory in frame.
    const angle=[.42,.49,.66,.52,.51][index]
    rig['armL'].rotation.z=-angle
    rig['armR'].rotation.z=angle
    rig['legL'].rotation.z=-.046
    rig['legR'].rotation.z=.046
  },
  motion(index:number,step:number){
    const guard=index===4
    const action=step===0?'run':step===1?(guard?'swing':'vault'):step===2?(guard?'pickup':'rescue'):index===1?'idle':'work'
    rig.listen(step===3)
    if(guard)rig.setFaceAlert(1)
    for(let i=0;i<36;i++)rig.update(1/60,step===0?5:0,0,action,'healthy')
  },
  capture(yaw:number,elevation:number,light:number){
    key.position.set([-4,4,-1,2][light],[6,2,3,5][light],[4,4,-4,1][light])
    rim.position.set(3,3,-4)
    key.color.set([0xffdfac,0x98d7ff,0xffb874,0xffefdf][light])
    const t=yaw*Math.PI/180,p=elevation*Math.PI/180
    camera.position.set(6*Math.sin(t)*Math.cos(p),1.1+6*Math.sin(p),6*Math.cos(t)*Math.cos(p))
    camera.lookAt(0,1.1,0)
    renderer.render(scene,camera)
    return renderer.domElement.toDataURL().split(',')[1]
  }
})
