import type { MatchState, Unit } from './GameLogic';
import { crew, exchangePartner, sendPossible, withinReach } from './Inquiry';
import { departed, mobile, needsHelp } from './Pursuit';
import { stoneLabel } from './Stones';

export type CommandKey = 'X'|'Q'|'V'|'G'|'T'|'R'|'F';
export type FieldAction = {hotkey: CommandKey; label: string; disabled?: boolean; help?: string};
export const walking=(me:Unit)=>mobile(me)&&['idle','walk','run'].includes(me.action);

// One source for both layouts. Only advertise a throw/pickup when the actual
// throw controller can use it. A pending help order remains cancellable.
export function fieldActions(s:MatchState, me:Unit):FieldAction[]{
  if (departed(me))return [{hotkey:'F',label:'快进至结算'}];
  const c=s.inquiry;
  const controls:FieldAction[]=[];
  const free=walking(me);
  const help=s.units.some(needsHelp)&&s.units.some(u=>u.role==='civilian'&&mobile(u));
  if (s.order||help) {
    const label=s.order?(s.order.helper===me.id||!mobile(me)?'取消指令':'我去救'):mobile(me)?'派人救援':'呼救';
    controls.push({hotkey:'R',label});
  }
  if(c&&free){
    const holder=s.units.find(u=>u.id===c.holder);
    if(s.tasks[0].done&&!c.sent&&holder&&(c.dispatch||mobile(holder))){
      const label=sendPossible(c,me,s.tasks[0])?'发报':c.dispatch?'取消发报':c.holder===me.id?'去发报':'请队友发报';
      controls.push({hotkey:'T',label});
    }
    const partner=exchangePartner(c,me,s.units);
    if(c.paper==='held'&&partner){
      const label=withinReach(partner,me)?(c.holder===me.id?'交给'+partner.name:'取回'):c.call?'取消召集':'召集'+partner.name;
      controls.push({hotkey:'G',label});
    }
  }
  if (c&&mobile(me)) {
    const usable=c.actor===0?me.action==='work'||c.checks>0:
      c.actor===3?me.state==='injured'||s.units.some(u=>u!==me&&u.role==='civilian'&&!u.hidden&&
        (u.state==='injured'||u.state==='down')&&withinReach(me,u)):true;
    if (usable) {
      const person=crew[c.actor];
      const time=c.effect||c.skillCd;
      const label=person.skill+(c.checks?' ×'+c.checks:time?' '+Math.ceil(time)+'s':'');
      controls.push({hotkey:'X',label,help:person.detail,disabled:c.skillCd>0});
    }
  }
  if(free&&!s.stones.flight&&(s.stones.nearby||s.stones.held))controls.push({
    hotkey:'Q',label:stoneLabel(s.stones),help:s.stones.held?'朝面向的方向扔出去，石子碰墙会反弹':'从草丛里捡起石子'
  });
  if(s.canVault)controls.push({hotkey:'V',label:'翻越'});
  return controls;
}
