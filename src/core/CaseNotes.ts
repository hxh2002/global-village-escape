// These notes belong to the current night. A previous ending in localStorage
// must never tell the player where the train went, or who is still out there.
import type { MatchState } from './GameLogic';
import { currentTask, jobs, paperLabel, progressTitle, relays } from './Inquiry';
import { documents, evidence, telegram } from './NightShift';

export const friends = [
  '我记得那本书。第三十七页上有水印，他怕我罚钱，还特意翻给我看。',
  '上回抄错一个字，我挨了处分。这回我听了两遍，没抄错。他们还是让我划掉。',
  '那道闸的继电器是我换的。下班一断电，从里头也推不开。我把备用线路画在图上了。',
  '建平上周来换过药。要是办了转诊，我这儿该有存根。可我翻了一下午，没找着。'
];
export const watch = '村里都叫它“校长”。白天，它在学校礼堂帮孩子找丢的东西。今晚它在车站查出入证。我们四个，谁也没有。';
export const starts = [
  {id:'task_4', place:'东楼二层', name:'查客车名单',why:'村委说他周三去了东镇。先看验票簿上有没有他的签名。'},
  {id:'task_1', place:'乙仓', name:'找货车交接单',why:'周五加开的货车不卖客票。跟车的人得在交接单上签字。'},
  {id:'task_3', place:'地下泵房', name:'给出口接电',why:'侧门只能进。先把备用电接上，等同伴在电报所放行，就能开闸。'}
] as const;
export type FirstJob=typeof starts[number]['id'];

export const reasons:Record<string,string>={
  task_4:'周三那班车上，有他的名字吗？',
  task_1:'玛拉在乙仓听见有人喊他。看看随车栏里有没有他的名字。',
  task_0:'用交接单上的车号找回电，看哪一站接了人。查完把出口拨到放行。',
  task_3:'楼梯通往地下室。在总闸接上备用电，校长就有 45 秒没法点名。',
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
  if(known&4)return '把凭据送回学校';
  if(known===3)return '谁接走了他？';
  if(known===2)return '周三的名单上有他吗？';
  if(known===1)return '他跟货车走了吗？';
  return '刘师傅上了哪班车？';
}

export function tonight(s:MatchState){
  const c=s.inquiry!, known=evidence(s), open=s.exits.find(e=>e.id===c.destination)?.open??s.exits.some(e=>e.open);
  const me=s.units.find(u=>u.isLocal)!;
  const carrier=s.units.find(u=>u.id===c.holder);
  const entries=[
    {source:'周三　10 月 17 日　·　村委的说法',title:'“坐客车去东镇培训”',body:'村委要注销建平的借书证。申请上写他周三离村，到十一月底才结束培训。林秋见过他，周五他还在村里。她没盖章。'},
    {source:'周五　10 月 19 日　·　林秋亲眼所见',title:'他还在村里',body:'建平亲手还了《铁路沿线植物图册》，说要去车站修电机，托林秋给他留一本书，周一再来拿。'},
    {source:'周六　10 月 20 日　·　刘老师来找林秋',title:'弟弟没回家，常用药还在',body:'问讯处要家属先报车次。玛拉听见有人在乙仓喊“刘师傅”，又接到撤回电报的指令。周五加开过一班货车。到十点，夜班车就要把单据运走。林秋找来读书会的三个朋友，赶在封站前从侧门进了货场。'}
  ];
  for(let i=0;i<3;i++)if(known&(1<<i))entries.push(documents[i+1]);
  if(known&4)entries.push({...documents[4],source:'回电上的寄件地址'});
  const stage=investigation(s);
  const t=currentTask(s.tasks,c);
  const rescue=s.order?.helper===me.id?s.units.find(u=>u.id===s.order?.target):null;
  const job=me.action==='send'?'向学校发报':rescue?'救援'+rescue.name:open&&(!c.dispatch||carrier!==me)?'穿过闸门离站':progressTitle(s.tasks,c);
  let next=t?reasons[t.id]:open?'沿箭头走出开着的闸门。':'到出口拉闸，闸开后走出去。';
  if(t?.id==='task_4'&&known&2)next='交接单上有他的签名。还得核对客车名单，否则村委可以说他先去培训，又回村修电机。';
  if(t?.id==='task_1'&&known&1)next='客车上没他。周五加开的货车呢？随车人员要在乙仓签字。';
  if(me.action==='send')next='正在发往学校值班室，等对方确认再走。';
  else if(c.dispatch&&carrier===me)next='带交接单到电报机旁，按发报。发完再走。';
  else if(c.dispatch&&carrier)next=carrier.name+'去发报。'+next;
  else if(!t&&!c.sent&&carrier)next+=(carrier===me?'你带着交接单。':'护送'+carrier.name+'带出交接单。');
  if(c.call)next=s.units.find(u=>u.id===c.call)?.name+'正在赶来。靠近后再按交接，途中可以取消召集。';
  if(rescue)next='你接下了救援。赶到同伴身边，按交互救人。';
  const delivery=c.sent?'学校已收到电报。':c.paper==='lost'?'交接单被扣了，没法核验发报。尽量把同伴带回去。':
    c.paper==='safe'?'交接单已经带出站。':carrier?'交接单在'+carrier.name+'手里。'+(known&4?'发报要核对原件上的签名和印章，也可以直接带单离站。':''):'找一份有他签名的乘车记录。';
  return {stage,entries,job,next,delivery};
}

export function stationHint(s:MatchState,id:string){
  const c=s.inquiry!, task=s.tasks.find(t=>t.id===id);
  if(!task)return s.exits.find(e=>e.id===id)?.open?'闸门开了。走到门口就会离站，离站后无法回来救人。':s.exits.some(e=>e.powered)?'拉闸开门，走到门口即可离开。':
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
  if(c.sent&&c.paper==='safe')return '车号和地址先到了学校，交接单也带回来了。南岸接收了一个跟车的电工。接他的人是谁，他现在在哪儿，得去当面问。';
  if(c.sent)return '交接单被扣了。你们及时发出了电报，学校还留着车次和南岸的地址。';
  if(c.paper==='safe')return '电报没发出去。凭交接单上的签名和车号，刘老师这回能填完整张查询单了。';
  if(c.paper==='lost'&&!s.tasks[0].done)return '没来得及查到回电，交接单也被扣了。下次让同伴帮忙查车次，尽早把单子交给安全的人。';
  if(c.paper==='lost')return '带交接单的人没能出站，学校也没收到电报。下次可以先发报，或在被抓前把单子交给同伴。';
  return '没找到交接单。乙仓里有跟车人的签字，找到它才能查车次。';
}

export const replyAddress='南岸转运处 · '+telegram.address;
