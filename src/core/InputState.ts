/**
 * InputState.ts — 全局输入汇总（键盘 / 触屏 / 手柄写入，主循环读取）
 * 触屏 UI 与键盘处理器都只写这里；GameLogic 每帧通过 consumeInput() 取一次。
 */
import type { Input } from './GameLogic';

export const input = {
  mx: 0, mz: 0,              // 摇杆向量（屏幕上方为 -z），长度 ≤ 1
  sprint: false,             // 按住奔跑
  interactQueued: false,     // 交互 / 攻击（按下一次即排队一次）
  skill1Queued: false,       // 逃生者捡石或投石，监护者点名
  skill2Queued: false,       // 监护者：封锁
  follow:false,route:false,ability:false, exchange:false, send:false,
  vault:false, skip:false,
  pauseQueued: false,
};

// Reused within one update. No consumer retains input between frames.
const out: Input = { mx:0, mz:0, sprint:false, interact:false, skill1:false, skill2:false };
export function consumeInput(): Input {
  out.mx=input.mx; out.mz=input.mz; out.sprint=input.sprint;
  out.interact=input.interactQueued; out.skill1=input.skill1Queued; out.skill2=input.skill2Queued;
  out.follow=input.follow;input.follow=false;
  out.route=input.route;input.route=false;
  out.ability=input.ability;out.exchange=input.exchange;out.send=input.send;
  input.ability=input.exchange=input.send=false;
  out.vault=input.vault;out.skip=input.skip;
  input.vault=input.skip=false;
  input.interactQueued = false; input.skill1Queued = false; input.skill2Queued = false;
  return out;
}

const keys = new Set<string>();
export function resetInput(){
  keys.clear();
  input.mx=input.mz=0;
  input.sprint=input.pauseQueued=false;
  consumeInput();
}

/** 桌面键鼠：WASD/方向键移动，Shift 奔跑，E/空格 交互，Q/1 点名，R/2 封锁，Esc 暂停 */
export function attachKeyboard(): () => void {

  let joyActive = false;
  const sync = () => {
    let x = 0, z = 0;
    if (keys.has('KeyW') || keys.has('ArrowUp')) z -= 1;
    if (keys.has('KeyS') || keys.has('ArrowDown')) z += 1;
    if (keys.has('KeyA') || keys.has('ArrowLeft')) x -= 1;
    if (keys.has('KeyD') || keys.has('ArrowRight')) x += 1;
    const l = Math.hypot(x, z);
    if (l > 0) { input.mx = x / l; input.mz = z / l; joyActive = true; }
    else if (joyActive) { input.mx = 0; input.mz = 0; joyActive = false; }

  };
  const down = (e: KeyboardEvent) => {
    if(e.defaultPrevented||e.metaKey||e.altKey||e.ctrlKey||document.querySelector('dialog[open]')) return;
    if(e.code==='Space'&&e.target instanceof HTMLButtonElement&&e.target.matches(':focus-visible'))return;
    if(e.code==='Space'||e.code.startsWith('Arrow'))e.preventDefault();
    if(e.repeat)return;
    keys.add(e.code);
    if(e.code==='KeyC')input.follow=true;
    if(e.code==='KeyB')input.route=true;
    if(e.code==='KeyX')input.ability=true;
    if(e.code==='KeyG')input.exchange=true;
    if(e.code==='KeyT')input.send=true;
    if(e.code==='KeyV') input.vault=true;
    if(e.code==='KeyF') input.skip=true;
    if (e.code === 'KeyE' || e.code === 'Space') { input.interactQueued = true; e.preventDefault(); }
    if (e.code === 'KeyQ' || e.code === 'Digit1') input.skill1Queued = true;
    if (e.code === 'KeyR' || e.code === 'Digit2') input.skill2Queued = true;
    if (e.code === 'Escape' || e.code === 'KeyP') input.pauseQueued = true;
    if(e.key==='Shift')input.sprint=true;
    sync();
  };
  const up = (e: KeyboardEvent) => {
    if(!keys.delete(e.code))return;
    if(e.key==='Shift')input.sprint=keys.has('ShiftLeft')||keys.has('ShiftRight');
    sync();
  };
  const blur = () => { joyActive=false;resetInput(); };
  window.addEventListener('keydown', down);
  window.addEventListener('keyup', up);
  window.addEventListener('blur', blur);
  return () => {
    window.removeEventListener('keydown', down);
    window.removeEventListener('keyup', up);
    window.removeEventListener('blur', blur);
  };
}
