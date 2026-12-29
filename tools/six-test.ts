import {strict as assert} from 'node:assert'
import {Vector3} from 'three'
import {uniformHeight} from '../src/art/Proportions'
import {CharacterRig} from '../src/art/Characters'
import {costumes} from '../src/art/Costumes'

const point=new Vector3()
for(let actor=0;actor<=4;actor++){
  const guard=actor===4,kind=guard?'custodian':'civilian'
  for(let style=0;style<(guard?1:costumes.length);style++){
    const rig=new CharacterRig(kind,actor,style)
    const {skeleton,geometry}=rig.surface
    const expected=guard?uniformHeight.guard:uniformHeight.civilian
    assert(Math.abs(rig.height-expected)<.004,'costume and AI ownership must not set scale')
    // Include shoulder pads and rain capes, excluding hands, held luggage,
    // hats and coat tails. No civilian outfit may fill the guard's frame.
    const pos=geometry.attributes.position
    let floor=Infinity,leftEdge=Infinity,rightEdge=-Infinity
    for(let j=0;j<pos.count;j++){
      const y=pos.getY(j)
      floor=Math.min(floor,y)
      if(y>expected*.56&&y<expected*.77){
        leftEdge=Math.min(leftEdge,pos.getX(j))
        rightEdge=Math.max(rightEdge,pos.getX(j))
      }
    }
    assert(Math.abs(floor)<.005,'measured sole stays on the ground')
    const width=rightEdge-leftEdge
    assert(guard?width>.95:width>.54&&width<.93,'check the dressed silhouette at chest level')
    const left=rig['armL'].getWorldPosition(point).x
    const span=rig['armR'].getWorldPosition(point).x-left
    assert(guard?span>.6:span>=.37&&span<=.465)
    if(!guard){
      const skull=rig['head']
      const crown=skull.localToWorld(point.set(0,.454,0)).y
      const chin=skull.localToWorld(point.set(0,.04,0)).y
      assert(Math.abs(crown/(crown-chin)-6)<.001)
      assert.equal(skeleton.bones.filter(b=>b.name.startsWith('wrist.')).length,18)
      const finger=rig.root.getObjectByName('wrist.R.1.tip')!
      rig.update(.05,5,0,'run','healthy')
      assert(finger.rotation.x<-.2,'bend fingers while moving or holding the bag')
    }
    const hem=skeleton.bones.filter(b=>b.name.startsWith('hem.'))
    assert.equal(hem.length,56)
    assert.equal(skeleton.bones.filter(b=>b.name.startsWith('fold.')).length,4)
    assert.equal(skeleton.bones.filter(b=>b.name.startsWith('cape.')).length,style===0&&(guard||actor===0)?2:0)
    const v=geometry.attributes.skinWeight
    for(let i=0;i<v.count;i++){
      const sum=v.getX(i)+v.getY(i)+v.getZ(i)+v.getW(i)
      assert(Math.abs(sum-1)<1e-5)
    }
    let peak=0
    for(const action of ['run','vault','rescue','work','idle'] as const){
      const running=action==='run'
      for(let j=0;j<30;j++){
        rig.update([0,1/120,1/60,1/30,.075][j%5],running?5:0,running?j*.073:2.1,action,'healthy')
        rig.root.updateMatrixWorld(true)
        skeleton.update()
        assert(skeleton.boneMatrices.every(Number.isFinite))
        for(const b of hem){
          const idx=Number(b.name.slice(4))
          const offset=b.position.length()
          if(idx%28<7)assert(offset<1e-6,'pinned waist')
          peak=Math.max(peak,offset)
        }
      }
    }
    assert(peak>.006&&peak<1.6,'finite motion on both short jackets and long coats')
    const still=hem.map(b=>b.position.clone())
    rig.update(0,0,2.1,'idle','healthy')
    hem.forEach((b,i)=>assert(b.position.equals(still[i])))
    for(let i=0;i<120;i++)rig.update(1/60,0,2.1,'idle','healthy')
    assert(Math.max(...hem.map(b=>b.position.length()))<peak,'the hem settles')
    rig.dispose()
  }
}
console.log('Station cast: height classes, anatomical proportions, articulated hands, cape, pinned hems and joint weights OK')
