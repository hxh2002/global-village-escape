import {strict as assert} from 'node:assert';
import {readdirSync} from 'node:fs';
import * as THREE from 'three';
import {direct,dawnFacts,dragAmount,ShotClock} from '../src/cinema/Direction';
import {captions,breaks,captionAt} from '../src/cinema/Subtitles';
import {GameLogic} from '../src/core/GameLogic';
import {documents,telegram,finales,type Ending} from '../src/core/NightShift';
import {steamBank} from '../src/art/Steam';
import {Receipt} from '../src/art/Receipt';
import {CharacterRig} from '../src/art/Characters';

const opening=direct('opening',0),wire=direct('wire',0);
assert.deepEqual(opening.filter(s=>s.action).map(s=>s.cut),['lift','align']);
assert.equal(telegram.received,'21:06');
assert.equal(telegram.revoked,'21:12');
assert.ok(wire[1].place.includes(telegram.received)&&wire[1].place.includes(telegram.revoked));
assert.ok(documents[2].title.includes(telegram.number)&&documents[3].body.includes(telegram.number));
assert.ok(documents[3].body.indexOf(telegram.received)<documents[3].body.indexOf(telegram.revoked));
assert.ok(documents[4].body.includes(telegram.address));
assert.ok(opening.some(shot=>shot.who==='校长 · 站内广播'));
const clock=new ShotClock();
clock.tick(99);clock.tick(199);clock.stop();clock.tick(60000);
assert.equal(clock.seconds,.1);
clock.tick(60050);
assert.ok(Math.abs(clock.seconds-.15)<.0001);
clock.seconds=200;
assert.equal(opening[0].cut,'lift');
assert.equal(clock.advance(opening[0],false),false);
assert.equal(clock.advance(opening[1],false),true);
assert.equal(opening.findIndex(s=>s.cut==='book'),opening.findIndex(s=>s.cut==='align')+1);
assert.ok(opening.length<=9);
assert.ok(opening.reduce((t,s)=>t+s.seconds,0)<75);
assert.equal(clock.advance(opening.find(s=>s.cut==="lift")!,false),false);
assert.equal(clock.advance(wire[0],false),false);
assert.equal(clock.advance(wire[1],true),false);
for (const [w,h] of [[320,568],[568,320],[1280,720]]){
  assert.equal(dragAmount('lift',w,0,w,h),0);
  assert.equal(dragAmount('lift',-w,0,w,h),1);
  assert.equal(dragAmount('align',0,-h,w,h),1);
  assert.equal(dragAmount('reels',w,0,w,h),1);
}

const clips=new Set<string>();
function expectVoices(shots:ReturnType<typeof direct>){
  for(const shot of shots) {
    const key=shot.voice??shot.cut;
    if(!shot.written)clips.add(key+'.mp3');
    const lines=captions(shot);
    assert.equal(lines.map(l=>l.text).join(''),shot.text);
    if(!shot.written)assert.equal(lines.length,(breaks[key]?.length??0)+1,key);
    assert.equal(captionAt(lines,0),lines[0]);
    for (let i=1;i<lines.length;i++){
      const time=lines[i].at;
      assert.ok(time>lines[i-1].at && time<shot.seconds,key);
      assert.equal(captionAt(lines,time-.01),lines[i-1]);
      assert.equal(captionAt(lines,time),lines[i]);
    }
    assert.equal(captionAt(lines,999),lines[lines.length-1]);
  }
}
for(const actor of [0,1,2,3] as const)expectVoices(direct('opening',actor));
expectVoices(wire);
const reached=new Set<Ending>();
for(const escaped of [0,1,2,3,4])for(const sent of [false,true])for(const safe of [false,true]){
  if(escaped===0&&safe)continue;
  const s=new GameLogic('civilian',12,false,1).getState();
  s.stats.escaped=escaped;
  s.units.filter(u=>u.role==='civilian').forEach((u,i)=>u.state=i>=4-escaped?'escaped':'removed');
  Object.assign(s.inquiry!,{sent,paper:safe?'safe':'lost',holder:null});
  const before=JSON.stringify(s);
  const facts=dawnFacts(s);
  const shots=direct('morning',1,facts);
  expectVoices(shots);
  reached.add(facts.id);
  assert.equal(shots[0].who,'刘老师');
  assert.equal(shots.at(-1)!.who.includes('留言'),escaped<4);
  assert.equal(facts.original,safe);
  if(sent&&safe)assert.equal(facts.id,'home','both copies reached the school, regardless of the head count');
  assert.equal(JSON.stringify(s),before);
  const duration=[...opening,...wire,...shots].reduce((sum,shot)=>sum+shot.seconds,0);
  assert.ok(duration>=60&&duration<=140);
}
assert.equal(reached.size,6);
assert.deepEqual([...clips].sort(),readdirSync('public/voice').filter(n=>n.endsWith('.mp3')&&!/^station-[0-3]/.test(n)).sort());

for(let i=0;i<3;i++){
  const hi=steamBank(i,false),low=steamBank(i,true);
  assert.ok(hi.index!.count>low.index!.count&&low.index!.count>100);
  for(const geo of [low,hi]){
    assert.equal(geo.attributes.position.count,geo.attributes.color.count);
    assert.ok(geo.attributes.position.array.every(Number.isFinite));
    assert.ok(geo.attributes.color.array.every(Number.isFinite));
    assert.ok(geo.index!.array.every(v=>v<geo.attributes.position.count));
    geo.dispose();
  }
}
const s=new GameLogic('civilian',43,false,0).getState();
const a=new CharacterRig('civilian',0),b=new CharacterRig('civilian',1);
const [giver,receiver]=s.units;
b.root.position.x=1.2;
const views=new Map([[giver.id,{rig:a}],[receiver.id,{rig:b}]]);
const page=new Receipt();
s.inquiry!.holder=receiver.id;
page.begin(giver.id,receiver.id);page.update(.1,s,views);
assert.ok(page.visible&&page.position.toArray().every(Number.isFinite));
receiver.action='run';page.update(.016,s,views);assert.equal(page.visible,false);
receiver.action='idle';page.begin(giver.id,receiver.id);page.update(.33,s,views);
assert.equal(page.visible,false);
assert.equal(s.inquiry!.holder,receiver.id);
const point=a.paperPoint(new THREE.Vector3());
assert.ok(point.toArray().every(Number.isFinite));a.dispose();b.dispose();
console.log('GV-01 · 3D cues, input, 6 dawn sets, both steam meshes and interrupted handoff OK');
