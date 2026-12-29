export const costumes=[
  {name:'日常制服',description:'平日上班穿的那套。口袋里各有一件舍不得丢的东西。'},
  {name:'雨季来信',description:'防雨斗篷配上双层挡风领。骑车下坡前，记得扣紧铜搭扣。',top:0x167e82,topDark:0x103550,pants:0x1d3243,accent:0xffb646},
  {name:'枫叶舞会',description:'学校秋季舞会的礼服。金线缝的叶子，是孩子们一针一针绣上去的。',top:0x992e42,topDark:0x391f3f,pants:0x30233c,accent:0xffdb91},
  {name:'初雪巡夜',description:'借来的羊毛大衣，袖口还缝着上一个人的名字。',top:0xeedebe,topDark:0x405a70,pants:0x313854,accent:0x5fe2dd}
] as const;
const key='eev.outfits.v1';
const edition='eev.six.v1';
let illustrated=(()=>{try{return localStorage.getItem(edition)!=='off'}catch{return true}})();
export const sixHeads=()=>illustrated;
export function setSixHeads(on:boolean){
  illustrated=on;
  try{localStorage.setItem(edition,on?'on':'off')}catch{/* Current session only. */}
}
const valid=(i:number)=>Number.isInteger(i)&&i>=0&&i<costumes.length?i:0;
const worn=(()=>{
  try{
    const a=JSON.parse(localStorage.getItem(key)??'[]');
    return [0,1,2,3].map(i=>valid(a?.[i]));
  }catch{return [0,0,0,0]}
})();
export function equipped(actor:number){return worn[actor]??0}
export function dress(actor:number,i:number){
  if(!Number.isInteger(actor)||actor<0||actor>=4)return false;
  worn[actor]=valid(i);
  try{localStorage.setItem(key,JSON.stringify(worn));return true}catch{return false}
}
export function dye<T extends {top:number;topDark:number;accent:number;pants:number}>(base:T,index:number):T{
  const chosen=costumes[valid(index)];
  return 'top' in chosen?{...base,top:chosen.top,topDark:chosen.topDark,accent:chosen.accent,pants:chosen.pants}:base;
}
