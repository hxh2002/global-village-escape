import { deepStrictEqual, equal } from 'node:assert/strict';
import { FrameWindow, Playtest } from '../src/core/Playtest';
import { DEFAULT_SETTINGS } from '../src/core/Settings';

const sample=new FrameWindow(1,'high+rain');
sample.record(1300);
for(let i=0;i<98;i++)sample.record(16.3);
sample.record(375);
const stats=sample.summary();
equal(stats.p95ms,16.3);
equal(stats.p99ms,375);
equal(stats.peakMs,1300);
equal(stats.over100ms,2);

const test=new Playtest();
const frame=(now:number,active=true,rain=true)=>test.frame(now,active,{...DEFAULT_SETTINGS,quality:'low',particles:rain});
frame(1);
test.begin();
frame(10);frame(43);frame(1000,false);frame(2000);frame(2033);
test.visibility(true);frame(3000);test.visibility(false);
frame(4000);frame(4033,true,false);
deepStrictEqual(test.report().windows.map(w=>[w.frames,w.mode,w.peakMs]),[[2,'low+rain',33],[1,'low-rain',33]]);
for(let t=4066;t<=64200;t+=33)frame(t,true,false);
equal(test.report().windows.at(-1)?.minute,2);
console.log('Playtest stalls, pause, background, quality and minute boundaries OK');
