import type { MatchState } from './GameLogic';
import { crew, type Inquiry } from './Inquiry';

// 借阅卡和交接单都使用全名，街坊一般叫他刘师傅。
export const family = {brother:'刘建平',sister:'刘老师'} as const;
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
  {x:1.25,z:23.8,kind:'satchel',place:'南街 · 长凳边',name:'没吃完的晚饭',text:'搪瓷饭盒底下刻着「七小总务」。馒头只咬了一口，两片咸萝卜还夹在里面。'},
  {x:34.4,z:16.7,kind:'board',place:'东楼 · 二层阳台',name:'换班黑板',text:'「周六晚十点封站。旧表装袋，随夜班车送走。」黑板下面，麻袋口的铅封已经穿好了。'},
  {x:-7.6,z:-12.5,kind:'box',place:'乙仓 · 西北角',name:'校工的工具箱',text:'工具箱上拴了张借条。「七小刘建平，借套筒扳手一把。试完车就还。」最小的那一格空着。'},
  {x:17.35,z:-12.2,kind:'spool',place:'电报所 · 雨棚',name:'纸带领用簿',text:'昨晚玛拉签了两次名。她用指甲在第二个签名底下掐出一道月牙。纸背透着一行字。「不是误报，我听了两遍。」'},
  {x:-8.8,z:-20.55,kind:'board',place:'北货场 · 信号箱旁',name:'临时通告',text:'周五晚，西线加开一班货车。随车人员到乙仓签字，客票窗口不留底。'},
  {x:-28.9,z:10.5,kind:'box',place:'西泵房 · 地下一层',name:'漏水的水泵',text:'盒里是刘师傅的工单。「轴承换好了，开机别忘了先灌水。」纸背有一串小脚印，像是泵房那只猫踩的。'}
] as const;

export const documents=[
  {source:'周六 · 学校值班室',title:'姐姐带来的寻人单',body:'我弟刘建平在学校修水电，大家都叫他刘师傅。周五傍晚，车站借他去修电机。他叫我给他留饭。今天我问了一圈，村委说他周三就坐客车去东镇培训了。车站要我填车次才肯查，我上哪儿找车次去？'},
  {source:'东楼二层 · 周三验票簿',title:'19:40　东镇客车',body:'周三开往东镇的客车只有这一班。卖了二十八张票，二十八个人都签了名。里面没有刘建平。'},
  {source:'乙仓 · 周五交接单',title:telegram.departure+'　临时货车 '+telegram.number,
    body:'电机一台，随车试机一人。签名是刘建平。去程盖了章，返程那一栏是空的。到哪儿下车，要查收货站的回电。'},
  {source:'电报所 · 周五两卷纸带',title:'南岸，'+telegram.address+' · 两封电报相隔六分钟',
    body:telegram.received+'　南岸来电　“'+telegram.number+' 次货车已到。电机一台，随车试机一人，均已接收。”\n'+telegram.revoked+'　本站内线　“把上一封从查询簿上划掉。”'},
  {source:'新明学会 · 寻人单存根',title:'南岸的签收人是谁？',
    body:telegram.office+'，'+telegram.address+'。交接单有建平的签名，回电有车次和门牌。能确认的是，他周五晚上到了南岸。后来去了哪儿，还得找当班的人问。'}
] as const;

export const finales = {
  home:{title:'这回，他们肯查了',line:'刘老师照着电报念完车次，又报了交接单上的名字。听筒里一阵翻纸声。“刘建平的家属？今天能来一趟吗？”她捂住话筒，回头问去南岸的头班车是几点。'},
  paper:{title:'别揭，等它干',line:'没能发出电报。交接单摊在两本字典中间，晨风一吹，露出建平签名时总要往上挑的最后一笔。刘老师把这张纸夹进了去南岸要带的本子里。'},
  wire:{title:'药袋上的地址',line:'交接单没带回来。好在学校收到了电报。刘老师把南岸的门牌写在药袋上，又在“刘”字后面补了两个字，建平。'},
  echo:{title:'只有电报到了',line:'“沿河路七号，记下了。”刘老师让接线员再拨一次车站。昨晚来帮忙的四个人，到现在一个也没回学校。'},
  witness:{title:'趁还记得',line:'电报没发出去，交接单也没带回来。刘老师把纸笔推到桌子那边。“你们慢慢写。我先去热饭。”'},
  dark:{title:'五张寻人单',line:'整夜没人回来，电报机也没响。天亮时，刘老师又向窗口要了四张表。她把第一张上的“弟弟”描了一遍，在第二张上写下“朋友”。'}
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
export type Journal={cleared:number;pages:number;documents?:number;finds:number;endings:Ending[];runs:number};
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
    return {cleared,documents:Number.isInteger(j.documents)?j.documents&15:undefined,pages:Math.max(0,Math.min(j.pages,4)),finds:j.finds&63,runs:Math.max(j.runs,0),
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
export function evidence(s:MatchState){
  return (s.tasks[4].done?1:0)|(s.tasks[1].done?2:0)|(s.tasks[0].done?4:0);
}
export function saveJournal(s:MatchState){
  const c=s.inquiry;
  if(!c)return true;
  const j=readJournal();
  // Legacy saves have a prefix length. New saves record the exact pages
  // recovered, including when the freight slip arrives before the manifest.
  j.documents=(j.documents??((1<<j.pages)-1)) | evidence(s);
  j.pages=0;
  while(j.pages<4 && j.documents&(1<<j.pages))j.pages++;
  j.finds|=c.finds;
  if(s.phase==='ended'){
    j.runs++;
    const id=ending(c,s.stats.escaped);
    if(!j.endings.includes(id))j.endings.push(id);
    if(c.sent||c.paper==='safe'){j.pages=4;j.documents=15;closeChapter(j,1)}
  }
  memory=j;
  try{localStorage.setItem(key,JSON.stringify(j));volatile=false;return true}
  catch{volatile=true;return false}
}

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
