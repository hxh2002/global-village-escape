import assert from 'node:assert/strict'
import {readdirSync,readFileSync} from 'node:fs'
import {resolve,dirname,join,sep} from 'node:path'
import {seedAt,growTree,type TreeRecipe,Stack,ModelLibrary,Joint,samplePose,projectPose,Projection,axesFor,project,
  SurfaceMap,contains,visibility,obstructs,FixedStep,retained,inLampCone,type Parts} from '../src/engine'

// A new game must be able to copy the directory without the station. Check
// type-only imports too, since bundlers erase those before generating JS.
const engine=resolve('src/engine')
function check(path:string){
  for(const f of readdirSync(path,{withFileTypes:true})){
    const p=join(path,f.name)
    if(f.isDirectory()){check(p);continue}
    if(!p.endsWith('.ts'))continue
    const src=readFileSync(p,'utf8')
    for(const match of src.matchAll(/(?:from\s*|import\s*\(?\s*)['"]([^'"]+)['"]/g)){
      const module=match[1]
      assert(module.startsWith('.')&&resolve(dirname(p),module).startsWith(engine+sep),p+' imports '+module)
    }
  }
}
check(engine)

const map=new SurfaceMap<string>({x0:-6,x1:6,z0:-6,z1:6},'soil')
  .paint({x0:-5,x1:5,z0:-1,z1:1},'road')
  .paint({x0:-1,x1:1,z0:-5,z1:5},'canal')
  .paint({x0:-1,x1:1,z0:-1,z1:1},'bridge')
assert.equal(map.at(1,0),'bridge')
assert.equal(map.at(7,0),undefined)
const names=['soil','road','canal','bridge']
for(let x=-5.95;x<6;x+=.13)for(let z=-5.94;z<6;z+=.17){
  const matching=names.filter(m=>map.regions(m).some(b=>contains(b,x,z)))
  assert.deepEqual(matching,[map.at(x,z)])
}
const wide=new Stack().put(512,0,0,1).put(0,1,0,2).finish()
assert.equal(wide.cells.length,2)
assert.throws(()=>new Stack().put(NaN,3,0,2))
const library=new ModelLibrary((_:string,v)=>new Stack().box(-1,0,-1,3,3,3,1+v).finish())
const block=library.get('block')
assert.equal(block.cells.length,26)
assert.equal(block,library.get('block'))
assert.notEqual(block,library.get('block',1))
library.clear()
assert.notEqual(block,library.get('block'))
const testSpecies:TreeRecipe={
  bark:[1,2,3],leaves:[4,5,6,7,8],trunk:2,
  tiers:[[10,3,3,3,6],[15,0,3,2,1]],
}
const sameSeed=seedAt(1.2,4.2,57)
const original=growTree(testSpecies,sameSeed)
assert.notDeepEqual(growTree(testSpecies,seedAt(-1.2,-4.2,57)),original)
assert.deepEqual(growTree(testSpecies,seedAt(1.2,4.2,57)),original)
assert.throws(()=>growTree({...testSpecies,tiers:[]},1))
const a=new Projection(),b=new Projection()
const roof=new Stack().box(-11,0,-12,21,5,26,0x426a98).finish()
const deck=new Stack().box(-4,2,-4,8,2,8,0xee2233).box(-4,4,-4,8,2,8,0x3355ee).finish()
for(let i=0;i<32;i++){
  a.orient(i*Math.PI/16)
  const x=-1.713,z=4.31,y=2.5
  const back=a.unproject(...a.point(x,z,y),a.depth(x,z,y))
  assert(Math.hypot(back.x-x,back.z-z,back.y-y)<1e-10)
  assert.equal(b.sx(1,0),16)
  assert(project(block,axesFor(a,.25)).faces.some(n=>n===16))
  const axes=axesFor(a,.22)
  // The red underside and blue roof cannot appear on the same horizontal
  // face. Both projections must reuse a single immutable stack.
  for(const mirrorY of [true,false]){
    const p=project(deck,{...axes,mirrorY},true)
    let visible=0
    for(let n=0;n<p.faces.length;n++)if(p.faces[n]===16){
      const red=p.pixels[n]&255,blue=p.pixels[n]>>16&255
      assert.equal(red>blue,mirrorY)
      visible++
    }
    assert(visible>100)
  }
  const full=project(roof,axes),crop=project(roof,axes,false,{x0:-8,y0:-7,x1:10,y1:6})
  for(let v=-7;v<6;v++)for(let u=-8;u<10;u++)
    assert.equal(crop.pixels[(v-crop.top)*crop.w+u-crop.left],full.pixels[(v-full.top)*full.w+u-full.left])
}
const parts:Parts=new Map(),root=new Joint(parts)
root.box(0,2,0,3,4,3,0x123456)
const head=root.joint(0,5,0).asHead().ball(0,0,0,2,2,2,0x789abc)
const pose=samplePose('test',parts,head)
assert.equal(pose.foot,0)
assert(projectPose(pose,.3,2).pixels.some(Boolean))

const field=new Uint8Array(100)
visibility({min:0,size:10,cell:1,rays:180,step:.2,blocked:(x)=>x>=5&&x<6})(field,2,4,9)
assert(field[45]&&!field[47])
assert(obstructs({x0:-2,x1:2,z0:2,z1:3,bottom:0,h:5},
  {x:0,y:0,z:0,height:1,radius:.25},b.ray))
assert.equal(Array.from({length:16},(_,i)=>retained(i%4,i>>2,.25)).filter(Boolean).length,4)
assert(inLampCone(0,-32,32)&&!inLampCone(0,4,-4))

const clock=new FixedStep()
let ticks=0
const tick=()=>{ticks++}
clock.advance(0,tick);clock.advance(50,tick)
assert.equal(ticks,3)
clock.advance(10000,tick)
assert.equal(ticks,8)
clock.reset()
clock.advance(20000,tick)
assert.equal(ticks,8)
clock.advance(20100,()=>{ticks++;return false})
assert.equal(ticks,9)
clock.reset()
ticks=0
for(let i=0;i<=600;i++){
  clock.advance(Math.floor(i*10000/60)/10,tick)
  assert.equal(ticks,i,'fractional display timing must not skip or double a frame')
}
console.log('Engine standalone imports, materials, volume, poses, projection, visibility and clock passed.')
