import {strict as assert} from 'node:assert'
import {Vector3} from 'three'
import {CharacterRig} from '../src/art/Characters'
import {costumes,setSixHeads} from '../src/art/Costumes'

const point=new Vector3()
for(let actor=0;actor<=4;actor++){
  const guard=actor===4,kind=guard?'custodian':'civilian'
  for(let style=0;style<(guard?1:costumes.length);style++){
    const rig=new CharacterRig(kind,actor,style,'story',true)
    const {skeleton,geometry}=rig.surface
    const skull=rig.root.getObjectByName('crown')!
    const crown=skull.localToWorld(point.set(0,guard?12:13.5,0)).y
    const chin=skull.localToWorld(point.set(0,guard?-12:-9.9,0)).y
    assert(Math.abs(crown/(crown-chin)-6)<.001)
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
setSixHeads(false)
const legacy=new CharacterRig('civilian')
assert(!legacy.root.getObjectByName('crown'))
legacy.dispose()
setSixHeads(true)
console.log('Illustrated cast · proportions, cape, elbow and knee bindings, 17 simulated garments and legacy selection OK')
