import type { MatchState } from './GameLogic';
import { crew, type Inquiry } from './Inquiry';

export const finds = [
  {x:1.25,z:23.8,kind:'satchel',place:'南街 · 长凳边',name:'扎着红绳的药包',text:'刘老师把药包放在长凳上，让我过安检前记得拿。她在牛皮纸上写了两个大字，「饭后」。'},
  {x:12.8,z:9.2,kind:'board',place:'村委会 · 后院',name:'换班黑板',text:'粉笔字刚擦过。「末班客车 19:40」下方，留着「临时装卸 20:12」的凹痕。'},
  {x:-12.65,z:-13.6,kind:'box',place:'仓库 · 北墙',name:'学校的工具箱',text:'箱角用白漆写着「校务 07」。箱里少了把扳手，钥匙还插在锁上。'},
  {x:17.35,z:-12.2,kind:'spool',place:'电报所 · 雨棚',name:'第二卷纸带',text:'回收袋里有两条打孔纸。第一条是「到站」，第二条只写着「撤销」。两条都没剪掉报头。'},
  {x:-8.8,z:-20.55,kind:'board',place:'北货场 · 信号箱旁',name:'两面站牌',text:'被卸下来的旧站牌正面是「货运」，背面贴着褪色的蓝十字。'},
  {x:23.7,z:2.9,kind:'box',place:'东街 · 路口',name:'空饭盒',text:'盖子上有两双小手印。值班员在里头塞了张字条，「明晚调班，接孩子去」。'}
] as const;

export const telegram={received:'21:06',revoked:'21:12',number:'0719'} as const;

export const documents=[
  {source:'当事人陈述 · 刘老师',title:'一包没带走的药',body:'弟弟在学校做后勤。昨晚一张临时派工单把他叫去转运站。村里说，他周三就坐末班车去外地培训了。可他的换洗衣物还晾在院子里。林秋说，周五他还来图书室还过书。'},
  {source:'原始材料 · 周三客运清单',title:'19:40　末班客车',body:'发车记录盖过章。售票二十八张，实到二十八人。逐行核对，名单上没有刘先生。'},
  {source:'原始材料 · 周五临运单 0719',title:'20:12　临时装卸',body:'学校后勤，刘。随车人员一名。去向栏被一张「培训」的纸条盖着，纸条下露出半枚蓝色的章。'},
  {source:'原始材料 · 周五撤销回执',title:telegram.received+'　同一编号',body:'临运 '+telegram.number+'，随车人员一名已交接。收件地址，南岸区域转运处，沿河路七号。六分钟后，'+telegram.revoked+'，站方要求撤销这份回执。'},
  {source:'新明学会 · 推断',title:'接下来，去南岸',body:'车站说的行程和两份记录对不上。我们有了可以上门核实的地址。刘先生为什么随车，他现在是否平安，都还需要当面确认。'}
] as const;

export const finales = {
  home:{title:'有人等门',line:'天刚发白，刘老师收到了纸本和电报。她对过两遍门牌号，把药包放进布袋。门外响起了自行车铃。'},
  paper:{title:'雨水洇开的蓝章',line:'湿透的临运单在台灯下慢慢摊平。刘老师用指尖压住卷边，读出了沿河路的门牌号。她决定亲自去问。'},
  wire:{title:'请保留票根',line:'清晨六点，电报员把副本从门缝塞进刘家。纸上只有一个编号和一行地址。刘老师把它缝进了外套的内袋。'},
  echo:{title:'无人应答',line:'没有人赶回图书室。值班员却收到了那封电报。他把地址抄在一张废票背面，敲开了刘老师家的门。'},
  witness:{title:'口述记录',line:'桌上少了那份单据。幸存的成员各自写下记得的号码，再把纸叠起来。吃完早饭，他们还要回去找原件。'},
  dark:{title:'熄灯以后',line:'门锁响了三次。值班员把一截断纸藏进茶叶罐，关了灯。第二天，刘老师照旧多带了一份早饭。'}
} as const;
export type Ending=keyof typeof finales;
export function ending(c:Inquiry,escaped:number):Ending {
  if(c.sent&&c.paper==='safe'&&escaped>=3)return 'home';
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
  ['林秋','「二十八个名字。我按姓氏又排了一遍。没有他。」'],
  ['玛拉','「那一晚我还在值班。有人叫我把纸带剪了。」'],
  ['陈守时','「先看钟。站房那只，是我昨天才对过的。」'],
  ['伊莱亚斯','「他没带药。得有人把它带过去。」']
];
export function fieldLine(s:MatchState){
  const c=s.inquiry!;
  if(c.caption)return c.caption;
  const me=s.units.find(u=>u.isLocal)!;
  const line=crew[c.actor].name;
  if(me.state==='restrained')return '校长　“请在黄线内等候接送。”';
  if(me.action==='send')return line+'　“南岸……沿河路……七号。”';
  if(me.action==='rescue')return line+'　“把手伸给我。轻点，别碰响铃。”';
  return '';
}
