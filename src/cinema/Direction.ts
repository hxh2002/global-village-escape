import type { MatchState } from '../core/GameLogic';
import { type Investigator } from '../core/Inquiry';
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
  written?: boolean;
  identity?: string;
  insert?: 'family'|'dates';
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

export function direct(kind:Film, _actor:Investigator, dawn?:Dawn):Shot[]{
  if(kind==='opening')return [
    {cut:'lift',place:'周六下午　·　学校图书室',who:'林秋',identity:'图书管理员',cue:'paper',seconds:4.6,action:'挪开印章',
      text:'刚送来的，让我销他的借书证。你等等，我还没盖。'},
    {cut:'portrait',insert:'family',place:'周六　·　图书室柜台',who:'刘老师',identity:'刘建平的姐姐 · 画外',cue:'knock',seconds:13.96,
      text:'林秋，我弟昨晚说去车站帮个忙，到现在没回来。村里说他去培训了。一换季就咳得睡不着，他连药都没带。'},
    {cut:'align',place:'周六　·　学校图书室',who:'林秋',identity:'图书管理员',cue:'wood',seconds:3.2,action:'对齐日期栏',
      text:'这是我给他签的。你看日子。'},
    {cut:'book',place:'前一天　·　周五 10 月 19 日',who:'刘建平',identity:'学校电工，大家都叫他刘师傅',cue:'school',seconds:9.42,
      text:'第三十七页还湿着。修电机那本给我留一下吧。学校叫我去车站搭把手，我礼拜一再来拿。'},
    {cut:'proof',insert:'dates',place:'周六　·　学校图书室',who:'林秋',cue:'paper',seconds:9.1,
      text:'这上头写他周三就走了。可周五那本书是他亲手还的。我去问问夜班的，昨天站里谁见过他。'},
    {cut:'parcel',place:'周六傍晚　·　柜台前',who:'刘老师',identity:'刘建平的姐姐',cue:'paper',seconds:9.95,
      text:'你帮我带着药。有消息就往学校发电报，我在值班室等。先问他在哪儿，别跟人吵。'},
    {cut:'station',voice:'station-notice',place:'周六 21:52　·　转运站',who:'校长 · 站内广播',identity:'学校的监护机器',cue:'steam',seconds:6.5,
      text:'候车室关门了。进货场的，请先到窗口登记。'},
    {cut:'station',written:true,place:'转运站　·　卸货侧门',who:'玛拉塞给林秋的纸条',identity:'电报员',cue:'paper',seconds:9,
      text:'昨晚乙仓有人喊“刘师傅”。后来站长让我划掉一封回电。纸带我藏在电报所了。'},
    {cut:'station',written:true,place:'周六 21:52　·　转运站',who:'林秋给读书会的留言',cue:'lock',seconds:7,
      text:'问讯处说得有车次才肯查。十点，单据就要跟车运走了。咱们从侧门进，分头找。'}
  ];
  if(kind==='wire')return [
    {cut:'reels',place:'电报所 · 玛拉留下的两卷纸带',who:'玛拉',identity:'电报员 · 事先留下的口信',cue:'radio',seconds:7.65,action:'对齐两卷报头',
      text:'我就留了这两卷。你把后发的那卷拉过来，看它叫我撤的是哪一封。'},
    {cut:'address',place:'临运 '+telegram.number+' · '+telegram.received+' — '+telegram.revoked,who:'玛拉',identity:'电报员 · 事先留下的口信',cue:'wood',seconds:14.4,
      text:'零七一九，对上了。南岸签收才六分钟，这边就叫我把回执撤掉。纸带还在，地址抄得下来。'}
  ];
  if(!dawn)throw Error('清晨需要结案快照');
  const {id,returned,original}=dawn;
  const cue=dawnSound[id];
  const safe=original||id==='wire'||id==='echo';
  return [
    {cut:'delivery',voice:'delivery-'+id,place:'周日清晨 · 学校值班室',who:'刘老师',identity:'刘建平的姐姐',cue,seconds:10,text:sister[id]},
    {cut:'delivery',written:true,place:'星期日 · 早班记录',who:'学校收发室 · 值班簿',cue:'note',seconds:7,
      text:({
        home:'六点整。刘老师报了车号。电话那头有人念出“刘建平”，又问她中午前能不能来一趟。',
        paper:'六点十分。交接单上的字干了。南岸说，只要家属带原件来，就肯查当晚的值班簿。',
        wire:'六点一刻。南岸医务室回话，说会按车号查周五的登记簿。刘老师问，常用药能不能先捎过去。',
        echo:'六点半。站里只肯报昨晚送走的行李件数。刘老师说她问的是人。那边把电话挂了。',
        witness:'六点半。问讯处开门了。刘老师带着口述记录又去了一趟，窗口还是要她出示站里盖过章的单据。',
        dark:'六点四十。去东镇的早班车开了。刘老师还坐在窗口前，膝头摊着五张寻人单。'
      })[id]},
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
