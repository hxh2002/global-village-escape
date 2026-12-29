import type { Shot } from './Direction';

// Seconds from each decoded clip, on its original sample clock. Each marker
// is a phrase boundary (including the initial silence of the next breath).
type Break = readonly [at: number, before: string];
export const breaks: Readonly<Record<string, readonly Break[]>> = {
  lift: [[2.42,'你等等']],
  portrait: [[4.05,'到现在'],[6.39,'村里说'],[8.98,'一换季'],[11.88,'他连药']],
  book: [[2.08,'修电机'],[5.02,'学校叫我'],[7.45,'我礼拜一']],
  proof: [[2.33,'可周五'],[5.5,'我去问问']],
  parcel: [[1.89,'有消息'],[4.43,'我在值班室'],[6.24,'先问他']],
  'station-notice': [[1.91,'进货场']],
  reels: [[2.84,'你把后发'],[5.39,'看它叫']],
  address: [[3.84,'南岸签收'],[7.14,'这边就'],[10.31,'纸带还在']],
  'delivery-home': [[1.55,'把电报'],[4.86,'要是还说'],[7.02,'我就请']],
  'delivery-paper': [[3.22,'等它干了'],[6.1,'问问是谁']],
  'delivery-wire': [[2.57,'你把地址'],[5.92,'我给医务室']],
  'delivery-echo': [[2.19,'写完再帮'],[5.55,'我想问问']],
  'delivery-dark': [[1.8,'你把昨晚'],[4.77,'我到值班室']],
  'delivery-witness': [[2.99,'记得哪一段'],[6.09,'空着的']],
  message: [[2.85,'修电机'],[5.19,'我答应']],
  reserve: [[2.1,'我把柜台']],
  again: [[2.13,'等白天']]
};

export type Caption = {at:number; text:string};
export function captions(shot: Shot): Caption[] {
  if (shot.written) return [{at:0,text:shot.text}];
  const lines:Caption[] = [];
  let from=0, at=0;
  for (const [second,match] of breaks[shot.voice??shot.cut]??[]) {
    const end=shot.text.indexOf(match,from+1);
    if (end<0) continue;
    lines.push({at,text:shot.text.slice(from,end)});
    from=end;
    at=second;
  }
  lines.push({at,text:shot.text.slice(from)});
  return lines;
}

export function captionAt(lines: Caption[], seconds: number) {
  let i=0;
  while (i<lines.length-1 && seconds>=lines[i+1].at) i++;
  return lines[i];
}
