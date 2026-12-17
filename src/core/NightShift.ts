import type { MatchState } from './GameLogic';
import { crew, type Inquiry } from './Inquiry';

export const telegram={
  number:'0719', departure:'20:12', received:'21:06', revoked:'21:12',
  office:'南岸区域转运处', address:'沿河路七号'
} as const;
export const borrowing={
  noticeDate:'十月十七日（周三）',
  returnedDate:'十月十九日（周五）',
  item:'《铁路沿线植物图册》',
  reserved:'《家用电机维修》'
} as const;

export const finds = [
  {x:1.25,z:23.8,kind:'satchel',place:'南街 · 长凳边',name:'下班的帆布包',text:'包里有一双沾灰的手套和半个馒头。长凳背后贴着招工条，找人替周一的早班。'},
  {x:12.8,z:9.2,kind:'board',place:'村委会 · 后院',name:'换班黑板',text:'「周五，临时装卸。学校借来一人。收工后钥匙送回门房。」下面有人补了一句：「钥匙还没还。」'},
  {x:-12.65,z:-13.6,kind:'box',place:'仓库 · 北墙',name:'学校的工具箱',text:'箱盖贴着学校的借用单，经手人是刘师傅。木夹子还夹着一张工时条，只填了到岗，收工一栏空着。'},
  {x:17.35,z:-12.2,kind:'spool',place:'电报所 · 雨棚',name:'纸带领用簿',text:'「纸带八卷，用完的送回本所。接报号抄在留底上，免得换班查错。」最后一行是玛拉的签名。'},
  {x:-8.8,z:-20.55,kind:'board',place:'北货场 · 信号箱旁',name:'货场告示',text:'「设备检修期间，货车由西线出场。明日六时四十分，发往东镇的客车照常。」'},
  {x:23.7,z:2.9,kind:'box',place:'东街 · 路口',name:'空饭盒',text:'盒盖夹着一张条子：「爸，饭热过了。搪瓷碗明天还给食堂。」铅笔字写得很重。'}
] as const;

export const documents=[
  {source:'当事人陈述 · 刘老师',title:'昨天还在家',body:'「我弟在学校做后勤。昨天傍晚，学校叫他去车站帮忙。灶上还温着饭，药也在家。今天我去问，村委说他周三坐末班车去培训。林秋说不对，她周五还给他签了还书。」'},
  {source:'原始材料 · '+borrowing.noticeDate,title:'19:40　末班客车名册',body:'售票二十八张，验票二十八人，均已乘车。名册上没有刘先生。夜班值班员记得，周五另有一班临时货车，调度单留在仓库。'},
  {source:'原始材料 · 十月十九日（周五）',title:telegram.departure+'　临时调度单 '+telegram.number,
    body:`学校后勤一人随车移交。姓名对得上派工单。目的地是${telegram.office}，${telegram.address}。调度单记的是计划去向。到没到，得按编号查签收。`},
  {source:'原始材料 · 十月十九日电报留底',title:'撤掉的签收回执',
    body:`${telegram.received}，${telegram.office}确认签收 ${telegram.number}，随车人员一名。${telegram.revoked}，本站要求从查询簿撤下同号回执。纸带留底上有两条原报文。`},
  {source:'新明学会 · 核对记录',title:'去南岸当面查',
    body:`周五还书的签字对不上培训通知。调度单列着刘先生的名字，南岸的签收回执和调度单是同一编号。拿 ${telegram.number} 去${telegram.address}问接手的人。到站之后有没有再转走，手上的材料还答不了。`}
] as const;

export const finales = {
  home:{title:'两份都到了',line:'电报先到学校，调度单随后送进值班室。刘老师把编号和门牌对了一遍。她拿走抄件，把原件托给学会保管。'},
  paper:{title:'等纸晾干',line:'刘老师等到的是一张湿透的调度单。南岸的章还能看清。她把纸摊在值班室桌上，等它晾干再去问人。'},
  wire:{title:'学校收到电报',line:'原件没带出来，电报到了学校。抄件上有编号、南岸的门牌和签收时间。刘老师请值班员另抄一份给医务室。'},
  echo:{title:'先到的是电报',line:'学校收到电报，等到天亮也没有人从站里回来。刘老师抄下南岸的门牌，又拨了一次站里的电话。'},
  witness:{title:'空着的地方',line:'有人回到了学校，手里没有原件，值班室也没收到电报。刘老师请回来的人先坐下，把记得的部分写下来。'},
  dark:{title:'电话还没通',line:'天亮时，学校还是没有收到电报。刘老师把昨晚出门的人名写在药方背面，拿着去值班窗口。'}
} as const;
export type Ending=keyof typeof finales;
export function ending(c:Inquiry,escaped:number):Ending {
  if(c.sent&&c.paper==='safe')return 'home';
  if(c.sent)return escaped?'wire':'echo';
  if(c.paper==='safe')return 'paper';
  return escaped?'witness':'dark';
}

export const unlockAt=3;
export const chapters=['夜班车','南岸','旧站台'] as const;
export type Journal={cleared:number;pages:number;finds:number;endings:Ending[];runs:number};
const key='eev.nightShift.book.v1';
const empty=():Journal=>({cleared:0,pages:0,finds:0,endings:[],runs:0});
let memory:Journal=empty();
let volatile=false;
export function readJournal():Journal{
  if(volatile)return memory;
  try{
    const raw=localStorage.getItem(key);
    if(!raw)return empty();
    const j=JSON.parse(raw);
    if(!Array.isArray(j.endings)||![j.pages,j.finds,j.runs].every(Number.isSafeInteger))return empty();
    const cleared=Number.isInteger(j.cleared)&&j.cleared>=0&&j.cleared<=chapters.length?j.cleared:0;
    return {cleared,pages:Math.max(0,Math.min(j.pages,4)),finds:j.finds&63,runs:Math.max(j.runs,0),
      endings:j.endings.filter((e:unknown)=>typeof e==='string'&&Object.hasOwnProperty.call(finales,e))};
  }catch{return memory}
}
export function canPlayInfinite(j=readJournal()){
  return j.cleared>=unlockAt;
}
// 只接受按章节顺序结案。重复结案、实习和无限模式都不推进主线。
export function closeChapter(j:Journal,chapter:number){
  if(chapter===j.cleared+1&&chapter<=chapters.length)j.cleared=chapter;
}
export function saveJournal(s:MatchState){
  const c=s.inquiry;
  if(!c)return true;
  const j=readJournal();
  j.pages=Math.max(j.pages,Math.min(3,s.tasksDone));
  j.finds|=c.finds;
  if(s.phase==='ended'){
    j.runs++;
    const id=ending(c,s.stats.escaped);
    if(!j.endings.includes(id))j.endings.push(id);
    if(c.sent||c.paper==='safe'){j.pages=4;closeChapter(j,1)}
  }
  memory=j;
  try{localStorage.setItem(key,JSON.stringify(j));volatile=false;return true}
  catch{volatile=true;return false}
}

export const remarks=[
  ['林秋','「没有他的名字。我把这一页先抄下来。昨晚那趟货车，是另开单子的吧？」'],
  ['玛拉','「货车不进这本册子。得先找临运号，我才能认出昨晚那封回执。」'],
  ['陈守时','「客车是七点四十。值班的说，货车晚一点走。去仓库核一遍出车时间。」'],
  ['伊莱亚斯','「客车里没有他。去仓库吧，要是有人随车，他们总得留一张交接单。」']
];
export function fieldLine(s:MatchState){
  const c=s.inquiry!;
  if(c.caption)return c.caption;
  const me=s.units.find(u=>u.isLocal)!;
  const line=crew[c.actor].name;
  if(me.state==='restrained')return '校长　「请在黄线内等候登记。」';
  if(me.action==='send')return '发往学校值班室 · '+telegram.number;
  if(me.action==='rescue')return line+'　「扶着我，慢一点。」';
  return '';
}
