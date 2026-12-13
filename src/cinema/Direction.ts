import type { MatchState } from '../core/GameLogic';
import { crew, type Investigator } from '../core/Inquiry';
import { ending, finales, telegram, type Ending } from '../core/NightShift';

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

const notes:Record<Ending,[Sound,string]>={
  home:['bell','窗外，两声车铃'], paper:['paper','湿纸贴上桌面'], wire:['tear','棉线绷断'],
  echo:['knock','门外有人轻叩'], witness:['paper','铅笔擦过纸面'], dark:['lock','门锁响了三次']
};

const narration:Record<Ending,string>={
  home:'两份地址，一字不差。刘老师装好药包，门外响起了车铃。',
  paper:'刘老师按住湿透的临运单。沿河路七号，她要亲自去问。',
  wire:'刘老师把电报缝进了大衣。口袋里，藏着弟弟的去处。',
  echo:'谁也没回来。值班员把电报上的地址，抄在一张废票背面。',
  witness:'原件没带回来。他们拼出半个号码，约好今晚再去一趟。',
  dark:'断纸藏进了茶叶罐。第二天，刘老师照旧多带了一份早饭。'
};

export function direct(kind:Film, actor:Investigator, dawn?:Dawn):Shot[]{
  if(kind==='opening')return [
    {cut:'book',place:'十月十九日 · 周五　图书室',who:'刘先生',cue:'school',seconds:5.1,
      text:'三十七页还湿着。修电机那本，帮我留到周一。'},
    {cut:'portrait',place:'次日傍晚 · 闭馆前',who:'刘老师',cue:'note',seconds:6.3,
      text:'林秋，村里说我弟周三就去培训了。你真见过他？'},
    {cut:'lift',place:'周六 · 注销申请',who:'林秋',cue:'paper',seconds:2.4,action:'移开注销章',
      text:'周三？'},
    {cut:'align',place:'图书室 · 核对日期',who:'林秋',cue:'wood',seconds:3.3,action:'对齐日期栏',
      text:'等等，让我对一下借阅卡。'},
    {cut:'proof',place:'图书室 · 留书',who:'林秋',cue:'paper',seconds:6.1,
      text:'周三离村，周五还书……这水渍，我和他一起擦的。'},
    {cut:'parcel',place:'图书室 · 临走前',who:'刘老师',cue:'paper',seconds:5.45,
      text:'见到他，叫他先吃口饭，再吃药。'},
    {cut:'station',voice:'station-'+actor,place:'当晚 · 第七示范村转运站',who:crew[actor].name,cue:'steam',seconds:5.8,text:[
      '我得给他留书。先去村委后院，查客车名册。',
      '林秋，纸带没剪断。跟我去查名册。',
      '那只钟我修过。找到名册，就能核对时间。',
      '药我来拿。林秋，我们一起去核对名册。'
    ][actor]}
  ];
  if(kind==='wire')return [
    {cut:'reels',place:'站内电报所 · 回收袋',who:'玛拉',cue:'radio',seconds:5.1,action:'对齐两卷报头',
      text:'先来的那封说已交接。再看这封。'},
    {cut:'address',place:'临运 '+telegram.number+' · '+telegram.received+' — '+telegram.revoked,who:'林秋 · 手记',cue:'wood',seconds:5.6,
      text:'两卷都是 0719。六分钟后，他们撤销了回执。'}
  ];
  if(!dawn)throw Error('清晨需要结案快照');
  const {id,returned,original}=dawn;
  const [cue,subtitle]=notes[id];
  const safe=original||id==='wire'||id==='echo';
  return [
    {cut:'delivery',voice:'delivery-'+id,place:'次日 · 清晨　'+subtitle,who:finales[id].title,cue,seconds:8.15,text:narration[id]},
    {cut:'window',voice:!returned?'message':safe?'reserve':'again',place:'图书室 · 窗边的书',who:returned?'林秋':'林秋 · 出发前的留言',cue:returned?'wood':'paper',seconds:6.6,
      text:returned?(safe?'替刘先生保留，归期不限。去南岸，带上这本书。':'他的借阅卡还在，书也还在。今晚，再去一趟车站。'):
        '如果我没回来，书就留在窗边。他记得那个位置。'}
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
