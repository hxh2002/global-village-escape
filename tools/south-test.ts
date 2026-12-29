import {strict as assert} from 'node:assert'
import {CrossingRun,beam,lamps,type Cue} from '../src/south/Crossing'
import {reject,welcome} from '../src/south/Records'
import {crossing,readJournal,saveSouth,canPlayInfinite,type Journal} from '../src/core/NightShift'
import {pressure} from '../src/south/Wind'

const proof={paper:true,wire:true}
const old:Journal={runs:2,finds:0,cleared:1,pages:4,endings:['paper','wire','dark']}
assert.deepEqual(crossing(old),{paper:false,wire:true,detained:undefined})
assert.notEqual(welcome({...proof,detained:true}),welcome({...proof,detained:false}))
assert(reject('motor',0)&&reject('motor',2)&&!reject('motor',1))
assert(reject('shift',1)&&!reject('shift',0))
assert(reject('dial',0)&&reject('dial',2)&&!reject('dial',1))
assert.notEqual(pressure(13,55,1,[]),pressure(13,55,1,[13,55,.87,1]))
const storage=Object.getOwnPropertyDescriptor(globalThis,'localStorage')
let data=JSON.stringify({...old,cleared:0})
Object.defineProperty(globalThis,'localStorage',{configurable:true,value:{
  getItem:()=>data,setItem:(_:string,s:string)=>{data=s}
}})
assert(!saveSouth(3,1))
data=JSON.stringify({...old,south:95,replies:3})
assert.equal(readJournal().south,0)
assert.equal(readJournal().replies,0)
assert(!saveSouth(1,0))
for(const i of [0,1] as const){
  assert(!saveSouth(3,i))
  assert(!saveSouth(2))
  for(const s of [1,2,3]){assert(saveSouth(s));assert.equal(readJournal().south,s)}
  if(i===0){
    data=JSON.stringify({...JSON.parse(data),crossing:proof})
    assert.equal(crossing(readJournal()).paper,false,'Keep evidence on replay of chapter one')
  }
  assert(saveSouth(3,i))
  assert.equal(readJournal().cleared,2)
  assert(!canPlayInfinite())
  assert.equal(readJournal().south,0)
}
assert.equal(readJournal().replies,3)
assert.deepEqual(readJournal().endings,old.endings)
if(storage)Object.defineProperty(globalThis,'localStorage',storage)
else Reflect.deleteProperty(globalThis,'localStorage')

for(const hz of [30,60,120]){
  const miss=new CrossingRun(proof)
  assert(!miss.confirm())
  for(let i=0;i<hz*3&&!miss.after;i++)miss.advance(1/hz,1)
  assert.equal(miss.failure,'water')
  assert.equal(miss.x,7.3)
  const scan={paper:false,wire:true}
  const caught=new CrossingRun(scan,1)
  for(let i=0;i<hz*4&&!caught.after;i++)caught.advance(1/hz,Number(caught.x<24))
  assert(!caught.failures)
  const seen=new CrossingRun(scan,1)
  for(let i=0;i<hz*7&&!seen.after;i++)seen.advance(1/hz,Number(i>=hz*3.6))
  assert.equal(seen.failure,'lamp')
  assert(new CrossingRun(proof,1).dim&&new CrossingRun(proof,3).dim)
  for(const carry of [proof,{wire:true,paper:false},{paper:true,wire:false}]){
    const sounds:Cue[]=[]
    const run=new CrossingRun(carry,0,c=>sounds.push(c))
    let docked=false,answer=false
    for(let i=0;i<hz*85;i++){
      if(run.near){
        if(run.stage===3){answer=true;break}
        assert(run.confirm())
        if(run.stage===1)assert.equal(run.dim,carry.paper)
        if(run.stage===3)assert.equal(run.dim,carry.wire)
      }
      const {x,grounded}=run
      let right=true
      if(run.aboard){
        docked=true
        if(run.ferry<56.18)right=false
      }else if(x>48.4&&x<49)right=run.ferry<=50.8
      else if(!run.dim&&lamps.some(l=>Math.abs(x-beam(l,run.time))<1.4))right=false
      const jump=grounded&&[9,31,70,91].some(b=>b-x<.82&&b-x>0)
      run.advance(1/hz,+right,jump)
    }
    assert(answer&&docked,JSON.stringify({hz,carry,x:run.x,stage:run.stage,reason:run.failure,count:run.failures}))
    for(const cue of ['wood','jump','land','metal','ready','warning'] as const)assert(sounds.includes(cue),cue)
    assert(!run.failures,'Clean crossing at '+hz+' Hz')
  }
}
console.log('South · 9 complete crossings, boarding, jump, exposure, audio, records and chapter locks OK')
