import type { MatchState } from './GameLogic';
import { crew, type Inquiry } from './Inquiry';
import {inspect,plans,rotate,validBoard,type BoardSave} from '../platform/Switchboard';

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
    body:'电机一台，随车试机一人。签名是刘建平。去程栏盖了章，回程栏空着。目的地那联已经撕走了。'},
  {source:'电报所 · 周五两卷纸带',title:'南岸，'+telegram.address+' · 两封电报相隔六分钟',
    body:telegram.received+'　南岸来电　“'+telegram.number+' 次货车已到。电机一台，随车试机一人，均已接收。”\n'+telegram.revoked+'　本站内线　“把上一封从查询簿上划掉。”'},
  {source:'新明学会 · 寻人单存根',title:'南岸那晚谁值班？',
    body:telegram.office+'，'+telegram.address+'。交接单有建平的签名，回电有车次和门牌。两张纸对得上。可南岸接走他以后呢？得找那晚值班的人问问。'}
] as const;

export const finales = {
  home:{title:'这回，他们肯查了',line:'挂了电话，刘老师把那张退回来的表找了出来。她在空格里填上“0719”。笔尖停了一下，又在下面垫了张复写纸。“这一份，我自己留着。”'},
  paper:{title:'别揭，等它干',line:'刘老师把交接单摊在两本字典中间。雨水洇开了“建”字，最后一笔还是往上挑的。她指给值班员看。“他小时候写字就这样，我怎么教都没用。”'},
  wire:{title:'药袋上的地址',line:'交接单没带回来。刘老师把电报上的地址抄到药袋上。写完门牌，她又在“刘”字后面补了两个字，建平。'},
  echo:{title:'只有电报到了',line:'“沿河路七号，记下了。”刘老师让接线员再拨一次车站。她把电报翻过来，在背面写下昨晚来帮忙的四个人的名字。'},
  witness:{title:'趁还记得',line:'窗口把那份口述记录退了回来。刘老师没再争。她从问讯处借了个信封，把每个人记得的那一段，按时间排好，装了进去。'},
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
export type Crossing={paper:boolean;wire:boolean;detained?:boolean};
export type Journal={cleared:number;pages:number;documents?:number;finds:number;endings:Ending[];runs:number;
  crossing?:Crossing; southProof?:Crossing; south?:number; replies?:number;
  latestReply?:0|1; board?:BoardSave; returns?:number};
// Old books know which endings occurred but not whether Mara was among the
// missing. Keep the last *successful* journey together, never pool evidence.
export function crossing(j:Journal):Crossing{
  if(j.south&&j.southProof)return j.southProof;
  if(j.crossing)return j.crossing;
  const id=[...j.endings].reverse().find(e=>e==='wire'||e==='home'||e==='echo'||e==='paper');
  return {paper:id==='paper'||id==='home',wire:id!=='paper',detained:id==='echo'?true:undefined};
}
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
    const proof=(c:Crossing|undefined)=>c&&(c.wire===true||c.paper===true)
      ?{wire:c.wire===true,paper:c.paper===true,detained:typeof c.detained==='boolean'?c.detained:undefined}:undefined;
    const south=cleared&&Number.isInteger(j.south)&&j.south>=0&&j.south<=3?j.south:0;
    const replies=cleared>=2&&Number.isInteger(j.replies)?j.replies&3:0;
    return {cleared,documents:Number.isInteger(j.documents)?j.documents&15:undefined,pages:Math.max(0,Math.min(j.pages,4)),finds:j.finds&63,runs:Math.max(j.runs,0),
      crossing:proof(j.crossing),south,southProof:south?proof(j.southProof):undefined,replies,
      latestReply:(j.latestReply===1&&(replies&2))||replies===2?1:0,
      board:cleared>=2&&validBoard(j.board)?j.board:undefined,
      returns:cleared>=3&&Number.isInteger(j.returns)?j.returns&3:0,
      endings:j.endings.filter((e:unknown)=>typeof e==='string'&&Object.hasOwnProperty.call(finales,e))};
  }catch(error){return error instanceof SyntaxError?empty():memory}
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
    if(c.sent||c.paper==='safe'){
      j.pages=4;j.documents=15;closeChapter(j,1);
      j.crossing={paper:c.paper==='safe',wire:c.sent,
        detained:!s.units.some(u=>u.role==='civilian'&&u.charIndex===1&&u.state==='escaped')};
    }
  }
  return writeJournal(j);
}
export function saveSouth(stage:number,reply?:0|1){
  const j=readJournal();
  if(!j.cleared||!Number.isInteger(stage)||stage<0||stage>3)return false;
  const previous=j.south??0;
  if(reply===undefined&&stage!==0&&stage!==previous+1)return false;
  if(reply!==undefined&&(stage!==3||previous!==3||(reply!==0&&reply!==1)))return false;
  j.southProof=stage&&reply===undefined?crossing(j):undefined;
  j.south=stage;
  if(reply!==undefined){
    j.replies=(j.replies??0)|(1<<reply);
    j.latestReply=reply;
    j.south=0;
    closeChapter(j,2);
  }
  return writeJournal(j);
}
export function startBoard(j:Journal):BoardSave{
  return j.board??{step:0,tiles:plans[0].initial,via:j.latestReply??0};
}
export function playBoard(action:'turn'|'reset'|'advance'|'finish',index=0){
  const j=readJournal();
  if(j.cleared<2)return false;
  const b=startBoard(j),p=plans[b.step];
  const done=inspect(p,b.tiles).done;
  switch(action){
    case 'turn':
      if(done||!Number.isInteger(index)||!b.tiles[index])return false;
      j.board={...b,tiles:b.tiles.map((m,i)=>i===index?rotate(m):m)};
      break;
    case 'reset': j.board={...b,tiles:p.initial};break;
    case 'advance':
      if(!done||b.step>=plans.length-1)return false;
      j.board={step:b.step+1,tiles:plans[b.step+1].initial,via:b.via};
      break;
    case 'finish':
      if(!done||b.step!==plans.length-1||(index!==0&&index!==1))return false;
      closeChapter(j,3);
      j.returns=(j.returns??0)|(1<<index);
      j.board=undefined;
      break;
  }
  return writeJournal(j);
}
function writeJournal(j:Journal){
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
