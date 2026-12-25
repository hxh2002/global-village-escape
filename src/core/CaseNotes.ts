// These notes belong to the current night. A previous ending in localStorage
// must never tell the player where the train went, or who is still out there.
import type { MatchState } from './GameLogic';
import { currentTask, jobs, paperLabel, progressTitle, relays } from './Inquiry';
import { documents, evidence, telegram } from './NightShift';

export const friends = [
  '建平每周五来还书。那张注销单还压在我的印章底下。',
  '昨晚收报的是我。站长叫我把那封电报划掉。我留了底。',
  '车站的钟一直是我在修。侧门断了电，我知道上哪儿接。',
  '建平的药是我开的。只要能查到地方，我就能联系那里的医务室。'
];
export const watch = '“校长”是学校的监护机器。夜里它在车站巡逻，会把没证的人押去登记，等车来接。';
export const starts = [
  {id:'task_4', place:'东楼二层', name:'查客车名单'},
  {id:'task_1', place:'乙仓', name:'找货车交接单'},
  {id:'task_3', place:'地下泵房', name:'给出口接电'}
] as const;
export type FirstJob=typeof starts[number]['id'];

export const reasons:Record<string,string>={
  task_4:'村委说他周三坐客车走了。名单上有他吗？',
  task_1:'玛拉在乙仓听到有人喊他。随车人员都得签字。',
  task_0:'用交接单上的车号找回电，看哪一站接了人。查完把出口拨到放行。',
  task_3:'楼梯通往地下室。接上闸门电源，还能让校长停用点名 45 秒。',
  task_2:'接上闸门电源，两道闸都能提前拉开四成。',
  task_5:'接上闸门电源，广播塔会响铃 20 秒，把校长引过去。'
};
export function nightClock(time:number){
  const sec=Math.min(22*3600,21*3600+52*60+Math.floor(time));
  return [Math.floor(sec/3600),Math.floor(sec/60)%60,sec%60].map(n=>String(n).padStart(2,'0')).join(':');
}

export function investigation(s:MatchState){
  const c=s.inquiry!,known=evidence(s);
  if(c.sent||c.paper==='safe')return '让大家平安回去';
  if(c.paper==='lost')return '把同伴带回去';
  if(known&4)return '把消息送回学校';
  if(known===3)return '谁接走了他？';
  if(known===2)return '他坐过周三的客车吗？';
  if(known===1)return '他跟货车走了吗？';
  return '刘师傅上了哪班车？';
}

export function tonight(s:MatchState){
  const c=s.inquiry!, known=evidence(s), open=s.exits.some(e=>e.open);
  const me=s.units.find(u=>u.isLocal)!;
  const carrier=s.units.find(u=>u.id===c.holder);
  const entries=[
    {source:'周三　10 月 17 日　·　村委的说法',title:'“坐客车去东镇培训”',body:'周六送到图书室的申请写着刘建平这天离村，要注销他的借书证。'},
    {source:'周五　10 月 19 日　·　林秋亲眼所见',title:'他还在村里',body:'建平亲手还了《铁路沿线植物图册》，说要去车站修电机，托林秋给他留一本书，周一再来拿。'},
    {source:'周六　10 月 20 日　·　刘老师来找林秋',title:'弟弟没回家，常用药还在',body:'车站要求家属填车次才肯查。林秋没盖注销章，叫上读书会的朋友来查昨晚的车。十点封站，旧单据会被夜班车带走。'}
  ];
  for(let i=0;i<3;i++)if(known&(1<<i))entries.push(documents[i+1]);
  if(known&4)entries.push({...documents[4],source:'回电上的寄件地址'});
  const stage=investigation(s);
  const t=currentTask(s.tasks,c);
  const rescue=s.order?.helper===me.id?s.units.find(u=>u.id===s.order?.target):null;
  const job=rescue?'救援'+rescue.name:open&&!c.dispatch?'穿过闸门离站':progressTitle(s.tasks,c);
  let next=t?reasons[t.id]:open?'沿箭头走出开着的闸门。':'到出口停下拉闸，闸开后走出去。';
  if(t?.id==='task_4'&&known&2)next='交接单上有他的签名。再核对周三的客车名单，查清村委说的是不是实情。';
  if(t?.id==='task_1'&&known&1)next='客车上没他。周五加开的货车呢？随车人员要在乙仓签字。';
  if(c.dispatch&&carrier===me)next='带交接单到电报机旁，停下按发报。发完再走。';
  else if(c.dispatch&&carrier)next=carrier.name+'去发报。'+next;
  else if(!t&&!c.sent&&carrier)next+=(carrier===me?'你带着交接单。':'护送'+carrier.name+'带出交接单。');
  if(rescue)next='你接下了救援。赶到同伴身边，停下按交互。';
  const delivery=c.sent?'学校已收到电报。':c.paper==='lost'?'交接单被扣，没法照原件发报。尽量把人带出去。':
    c.paper==='safe'?'交接单已经带出站。':carrier?'交接单在'+carrier.name+'手里。'+(known&4?'持单人可以发报或直接带出车站。':''):'找一份有他签名的乘车记录。';
  return {stage,entries,job,next,delivery};
}

export function stationHint(s:MatchState,id:string){
  const c=s.inquiry!, task=s.tasks.find(t=>t.id===id);
  if(!task)return s.exits.some(e=>e.powered)?'停下拉闸，开门后向外走。':
    '开闸还需要'+[!c.relay&&'接通一处电源',!s.tasks[0].done&&'在电报所查回电并放行'].filter(Boolean).join('、')+'。';
  if(task.done){
    if(id==='task_1')return paperLabel(c,s.units)+'。随车人签的是刘建平。';
    if(id==='task_4')return '查过了，名单上没有刘建平。';
    if(id==='task_0')return c.sent?'学校已收到电报。':c.holder?'已放行。持交接单的人可以在这里发报。':paperLabel(c,s.units);
    return '已给出口接电。';
  }
  if(id==='task_0'&&(!s.tasks[4].done||!s.tasks[1].done))return '先对照客车名单和货车交接单，确定该查哪一班。';
  if(id in relays&&c.relay)return '已经从另一处接上电了。';
  return reasons[id]??jobs[id];
}

export function outcomeNote(s:MatchState){
  const c=s.inquiry!;
  if(c.sent&&c.paper==='safe')return '车号和地址先到了学校，交接单也带回来了。能证实建平到了南岸，还不知道他现在在哪儿。';
  if(c.sent)return '交接单被扣了。你们及时发出了电报，学校还留着车次和南岸的地址。';
  if(c.paper==='safe')return '没发电报，幸好有人把签过名的交接单带出了车站。';
  if(c.paper==='lost'&&!s.tasks[0].done)return '没来得及查到回电，交接单也被扣了。下次让同伴帮忙查车次，尽早把单子交给安全的人。';
  if(c.paper==='lost')return '带交接单的人没能出站，学校也没收到电报。下次可以先发报，或在被抓前把单子交给同伴。';
  return '没找到交接单。乙仓里有跟车人的签字，找到它才能查车次。';
}

export const replyAddress='南岸转运处 · '+telegram.address;
