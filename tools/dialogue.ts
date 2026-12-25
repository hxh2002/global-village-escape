// Use the same script for recording, subtitle review and the archive.
import { direct, type Shot } from '../src/cinema/Direction';
import { finales, type Ending } from '../src/core/NightShift';
import { type Investigator } from '../src/core/Inquiry';
const lines=new Map<string,Shot>();
function collect(shots:Shot[]){
  for(const s of shots){
    if(s.written)continue;
    const key=s.voice??s.cut;
    if(lines.has(key)&&lines.get(key)?.text!==s.text)throw Error(key+' reuses a different line');
    lines.set(key,s);
  }
}
for(let actor=0;actor<4;actor++)collect(direct('opening',actor as Investigator));
collect(direct('wire',0));
for(const id of Object.keys(finales) as Ending[])for(const returned of [true,false])
  collect(direct('morning',0,{id,returned,count:returned?3:0,original:id==='home'||id==='paper'}));
console.log(JSON.stringify(Object.fromEntries(lines),null,2));
