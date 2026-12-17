import type { MatchState } from '../core/GameLogic';
import { crew, type Investigator } from '../core/Inquiry';
import { ending, telegram, type Ending } from '../core/NightShift';

export type Film = 'opening' | 'wire' | 'morning';
export type Cut = 'book' | 'portrait' | 'lift' | 'align' | 'proof' | 'parcel' | 'station' | 'reels' | 'address' | 'delivery' | 'window';
export type Sound = 'note' | 'school' | 'power' | 'radio' | 'wood' | 'bell' | 'tear' | 'knock' | 'paper' | 'lock' | 'steam';
export type Shot = {
  cut: Cut;
  place: string;
  who: string;
  text: string;
  seconds: number;
  voice?: string;
  cue: Sound;
  action?: string;
};
export type Dawn = { id: Ending; returned: boolean; original: boolean; count: number };

// Freeze only facts needed for the shot. No animation writes to the journal or world.
export function dawnFacts(s: MatchState): Dawn {
  const c=s.inquiry!;
  return {id:ending(c,s.stats.escaped),returned:s.units.some(u=>u.role==='civilian'&&u.charIndex===0&&u.state==='escaped'),
    original:c.paper==='safe',count:s.stats.escaped};
}

const dawnSound:Record<Ending,Sound>={
  home:'bell', paper:'paper', wire:'wood', echo:'knock', witness:'paper', dark:'lock'
};

const sister:Record<Ending,string>={
  home:'原件你们收着。把电报给我，我到南岸问人。要是还说他去培训了，我就请他看签收章。',
  paper:'别揭，这张纸一湿就破。等它干了，我拿去南岸，问问是谁签的字。',
  wire:'他是从这里送过去的。你把地址再写一遍吧，我给医务室也留一张。',
  echo:'你把地址念慢一点。写完再帮我拨一次站里的电话。我想问问，昨晚去找我弟的人呢？',
  witness:'你先坐下，手都冻僵了。记得哪一段就写哪一段，空着的我再去问。',
  dark:'站里还没人接。你把昨晚去的人都写下来，我到值班室，一个一个问。'
};

export function direct(kind:Film, actor:Investigator, dawn?:Dawn):Shot[]{
  if(kind==='opening')return [
    {cut:'book',place:'十月十九日 · 周五　图书室',who:'刘先生',cue:'school',seconds:11,
      text:'第三十七页还湿着。修电机那本给我留一下吧。学校叫我去车站搭把手，我礼拜一再来拿。'},
    {cut:'portrait',place:'十月二十日 · 周六　闭馆前',who:'刘老师',cue:'note',seconds:14.1,
      text:'林秋，我弟昨晚说去车站帮个忙，到现在没回来。村里说他去培训了。一换季就咳得睡不着，他连药都没带。'},
    {cut:'lift',place:'图书室 · 村委送来的注销申请',who:'林秋',cue:'paper',seconds:6,action:'挪开印章',
      text:'刚送来的，让我销他的借书证。你等等，我还没盖。'},
    {cut:'align',place:'图书室 · 核对日期',who:'林秋',cue:'wood',seconds:4,action:'对齐日期栏',
      text:'这是我给他签的。你看日子。'},
    {cut:'proof',place:'图书室 · 借阅记录',who:'林秋',cue:'paper',seconds:11,
      text:'这上头写他周三就走了。可周五那本书是他亲手还的。我去问问夜班的，昨天站里谁见过他。'},
    {cut:'parcel',place:'图书室 · 临走前',who:'刘老师',cue:'paper',seconds:10,
      text:'你帮我带着药。有消息就往学校发电报，我在值班室等。先问他在哪儿，别跟人吵。'},
    {cut:'station',voice:'station-notice',place:'周六夜 · 转运站',who:'校长 · 站内广播',cue:'steam',seconds:6.5,
      text:'候车室关门了。进货场的，请先到窗口登记。'},
    {cut:'station',voice:'station-'+actor,place:'南街 · 站外',who:crew[actor].name,cue:'note',seconds:[10,10,13.2,11][actor],text:[
      '值班的说，周三的名册还在村委后院。趁这班的人还没来收，我们先去看一眼。',
      '昨晚站里让我撤一封回执。先看客车名单。要是没他，再查那班货车。纸带我没丢。',
      '村委后院那把锁我修过。先看名册。要是对不上，再去看昨晚的调度单。货车另记一本。',
      '昨晚学校医务室没接到通知。先去后院查名册，问到他去了哪儿，我再托那边的医务室找人。'
    ][actor]}
  ];
  if(kind==='wire')return [
    {cut:'reels',place:'电报所 · 玛拉的留底',who:'玛拉 · 留底便笺',cue:'radio',seconds:8.5,action:'对齐两卷报头',
      text:'我就留了这两卷。你把后发的那卷拉过来，看它叫我撤的是哪一封。'},
    {cut:'address',place:'临运 '+telegram.number+' · '+telegram.received+' — '+telegram.revoked,who:'玛拉 · 留底批注',cue:'wood',seconds:14.4,
      text:'零七一九，对上了。南岸签收才六分钟，这边就叫我把回执撤掉。纸带还在，地址抄得下来。'}
  ];
  if(!dawn)throw Error('清晨需要结案快照');
  const {id,returned,original}=dawn;
  const cue=dawnSound[id];
  const safe=original||id==='wire'||id==='echo';
  return [
    {cut:'delivery',voice:'delivery-'+id,place:'周日清晨 · 学校值班室',who:'刘老师',cue,seconds:10,text:sister[id]},
    {cut:'window',voice:!returned?'message':safe?'reserve':'again',place:'图书室 · 窗边的书',who:returned?'林秋':'林秋 · 出发前的留言',cue:returned?'wood':'paper',seconds:returned?6.9:7.9,
      text:returned?(safe?'刘老师，您等我一下。我把柜台锁了，跟您一道去。':'借书证我先留着。等白天换班，我再去问那个值班的。'):
        '刘老师，要是您来得早，修电机那本在窗边。我答应给他留到礼拜一。'}
  ];
}

// A held shot never advances from a timeout. Moving the object and pressing
// its discrete action share the same transition, including after a resize.
export const ease = (x:number) => {const k=Math.min(1,Math.max(0,x));return k*k*(3-2*k)};
export function dragAmount(cut:Cut,dx:number,dy:number,w:number,h:number){
  const step=Math.min(w,h)*.22;
  return Math.min(1,Math.max(0,(cut==='align'?-dy:cut==='reels'?dx:-dx)/step));
}

export class ShotClock {
  seconds=0;
  private last?:number;
  stop(){this.last=undefined}
  tick(now:number){
    if(this.last!==undefined)this.seconds+=Math.min(.15,Math.max(0,(now-this.last)/1000));
    this.last=now;
  }
  advance(shot:Shot,last:boolean){return !last&&!shot.action&&this.seconds>=shot.seconds}
}
