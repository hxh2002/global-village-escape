import type { Unit, MatchState } from './GameLogic';
import { currentTask } from './Inquiry';
import { range, type Point } from './Pursuit';

export function guideTarget(me:Unit,s:MatchState){
  const civilian=me.role==='civilian';
  const nearest=<T extends Point>(options:T[])=>options.sort((a,b)=>range(a,me)-range(b,me))[0];
  if(me.carrying){
    const post=nearest(s.posts.filter(p=>!p.occupant));
    return post && {site:post,label:'登记桩',verb:'送往'};
  }
  if(civilian && s.order?.helper===me.id){
    const friend=s.units.find(u=>u.id===s.order?.target);
    if(friend)return {site:friend,label:friend.name,verb:'救援'};
  }
  if(!civilian && s.heard)return {site:s.heard,label:'声源',verb:'调查'};
  if(s.inquiry?.dispatch && s.inquiry.holder===me.id)
    return {site:s.tasks[0],label:'电报所',verb:'发报'};
  if(s.exits.some(e=>e.powered)){
    const open=civilian&&s.exits.some(e=>e.open);
    const e=s.exits.find(e=>e.id===s.inquiry?.destination)??nearest(s.exits.filter(e=>!open||e.open));
    return {site:e,label:e.label,verb:civilian?(e.open?'撤离':'拉闸'):'巡查'};
  }
  if(s.inquiry){
    const site=currentTask(s.tasks,s.inquiry);
    if(site)return {site,label:site.label,verb:site.lockedFor>0?'封锁 '+Math.ceil(site.lockedFor)+'s':'前往'};
  }
  const t=nearest(s.tasks.filter(t=>!t.done && t.lockedFor<=0));
  return t && {site:t,label:t.label,verb:civilian?(range(t,me)<=1.5?'停下操作':'前往'):'巡查'};
}
