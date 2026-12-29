import * as T from 'three'
import {CharacterRig} from '../../src/art/Characters'
import {prepareCast} from '../../src/art/CharacterSkin'

let seed=1253
Math.random=()=>((seed=Math.imul(seed,1664525)+1013904223>>>0)/4294967296)
const scene=new T.Scene()
const renderer=new T.WebGLRenderer({antialias:true,preserveDrawingBuffer:true})
renderer.setSize(1920,800)
scene.background=new T.Color(0x152237)
const camera=new T.OrthographicCamera(-4.8,4.8,2,-2,.1,30)
camera.position.set(0,2.1,8)
camera.lookAt(0,1.39,0)
const key=new T.DirectionalLight(0xffdfac,2.3),rim=new T.DirectionalLight(0xa8d8f0,2.5)
key.position.set(-4,6,4)
rim.position.set(3,3,-4)
scene.add(key,rim,new T.HemisphereLight(0xe8efff,0x989795,1.18))
const ready=new Promise<void>((resolve,reject)=>{
  T.DefaultLoadingManager.onLoad=resolve
  T.DefaultLoadingManager.onError=reject
  prepareCast(true)
})
const names=['林秋','玛拉','陈守时','伊莱亚斯','校长']
const form=document.createElement('canvas')
form.width=1920;form.height=800
const paint=form.getContext('2d')!
let rigs:CharacterRig[]=[]
Object.assign(window,{
  async start(){
    await ready
    rigs=names.map((_,i)=>{
      const rig=new CharacterRig(i===4?'custodian':'civilian',i,0,'story',true)
      scene.add(rig.root)
      rig.root.position.x=(i-2)*1.72
      for(let j=0;j<6;j++){
        const shadow=new T.Mesh(new T.CircleGeometry(.68-.05*j,40),new T.MeshBasicMaterial({color:0x030510,transparent:true,opacity:.15,depthWrite:false}))
        shadow.rotation.x=-Math.PI/2
        shadow.scale.y=.67
        shadow.position.set(rig.root.position.x,.004,0)
        scene.add(shadow)
      }
      return rig
    })
  },
  sample(frame:number){
    const t=frame/24
    const ease=(start:number,length:number)=>T.MathUtils.smootherstep(t,start,start+length)
    const angle=-.19-1.13*ease(.25,1.68)-1.89*ease(2.12,1.48)-2.23*ease(3.4,1.52)-.71*ease(5.34,1.28)
    rigs.forEach((rig,i)=>{
      if(frame===147&&i===4)rig.signal('scan')
      const move=5*ease(.32,.5)*(1-ease(4.76,.54))
      const act:Parameters<CharacterRig['update']>[3]=move>.15?'run':t<5.4||t>7.25?'idle':(['work','idle','rescue','rescue','swing'] as const)[i]
      rig.setFaceAlert(t>.5&&t<7?1:0)
      rig.listen(t>=5.35&&t<7.25)
      for(let j=0;j<3;j++)rig.update(1/72,move,angle,act,'healthy')
    })
    renderer.render(scene,camera)
    paint.drawImage(renderer.domElement,0,0)
    paint.fillStyle='#edcd91';paint.textAlign='left';paint.font='bold 23px Microsoft YaHei'
    paint.fillText('逃离地球村     /     夜班车',40,44)
    paint.fillStyle='#97bfce';paint.textAlign='right';paint.font='19px Microsoft YaHei'
    paint.fillText('8.0     /     剧情版动作测试',1880,44)
    paint.fillStyle='#b38d50';paint.fillRect(40,61,1840,1)
    paint.textAlign='center';paint.fillStyle='#f2d9b2';paint.font='22px Microsoft YaHei'
    names.forEach((name,i)=>paint.fillText(name,960+(i-2)*344,750))
    paint.fillStyle='#e3ad62';paint.fillRect(40,780,1840*(frame+1)/192,2)
    return form.toDataURL('image/jpeg',.96).split(',')[1]
  }
})
