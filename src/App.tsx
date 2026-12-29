import {stationPath} from './world/Worktops';
/**
 * App.tsx — 总装
 *
 * 单一常驻 <canvas>：标题和过场时暂停对局，
 * 开始行动后切到本地操控。渲染（GameView）只读对局状态；React 只画 DOM 界面。
 *
 * 主线从平民序幕进入站区，现场记录与过场冻结计时，结案后回到证据册。
 */
import { lazy, Suspense, useCallback, useEffect, useLayoutEffect, useRef, useState } from 'react';
import * as THREE from 'three';
import { GameLogic, type MatchState, type Role } from './core/GameLogic';
import { prepareCast } from './art/CharacterSkin';
import { prepareTextures } from './art/Textures';
import { GameView } from './core/GameView';
import { consumeInput, attachKeyboard, input, resetInput } from './core/InputState';
import { getSettings, subscribeSettings } from './core/Settings';
import { AudioEngine } from './audio/AudioEngine';
import { ArcadeLink, MainMenu } from './ui/MainMenu';
import type { Investigator } from './core/Inquiry';
import { StoryFilm, type Film } from './ui/StoryFilm';
import { evidence, canPlayInfinite, readJournal, saveJournal } from './core/NightShift';
import { review } from './core/Playtest';
import { departed, mobile, visibleThreat } from './core/Pursuit';
import { Navigation, type Trail } from './core/Navigation';
import { ChapterPage, type Decision } from './ui/Chapter';
import { FieldRun } from './core/FieldRun';
import { FieldReceipt } from './ui/FieldDesk';
import { Notes, Rendezvous } from './ui/NightBook';
import type { FirstJob } from './core/CaseNotes';
import { RouteMap } from './ui/StationPlan';
import { GameHUD } from './ui/GameHUD';
import { LoadingScreen, Briefing, PauseMenu, SettingsPanel, ResultScreen } from './ui/Screens';
import { PerfOverlay } from './ui/PerfOverlay';
import { injectGlobalUIStyles } from './ui/theme';

const South=lazy(()=>import('./south/South'));
const Platform=lazy(()=>import('./platform/Platform'));
type Screen = 'menu' | 'briefing' | 'game' | 'result' | 'south' | 'platform';

const NO_INPUT = { mx: 0, mz: 0, sprint: false, interact: false, skill1: false, skill2: false };

export default function App() {
  useEffect(prepareCast,[]);
  const canvasRef = useRef<HTMLCanvasElement>(null);
  const viewRef = useRef<GameView | null>(null);
  const logicRef = useRef<GameLogic | FieldRun | null>(null);
  const audioRef = useRef<AudioEngine | null>(null);
  const training = useRef(false);
  const compiled = useRef(false);
  const queued = useRef<(() => void) | null>(null);
  const [waiting, setWaiting] = useState(false);
  const [film,setFilm]=useState<Film|null>(null);
  const filmRef=useRef<Film|null>(null);
  const [series,setSeries]=useState({rounds:0,wins:0});
  const [actor,setActor]=useState<Investigator>(0);
  const screenRef = useRef<Screen>('menu');
  const southFrame=useRef<(now:number)=>void>();
  const pausedRef = useRef(false);

  const awaitingAction=useRef(false);
  const [desk,setDesk]=useState<'plan'|'notes'|null>(null);
  const [meeting,setMeeting]=useState(false);
  const survey=useRef<FirstJob>();
  const preview=useCallback((job?:FirstJob)=>{
    if(survey.current&&job&&survey.current!==job)audioRef.current?.chapter('paper');
    survey.current=job;
  },[]);
  const deskRef=useRef(desk);
  deskRef.current=desk;
  const route=useRef<string>();
  const [navigation]=useState(()=>new Navigation(stationPath));
  const trail=useRef<Trail>();
  const pending=useRef<number[]>([]);
  const readNow=useRef(false);
  const [page,setPage]=useState(0);
  const chapter=useRef({seen:0,finds:0});
  const decision=useRef<Decision|undefined>(undefined);
  const [saved,setSaved]=useState(true);
  const [run, setRun] = useState<FieldRun | null>(null);
  const [ready, setReady] = useState(false);
  const [screen, setScreen] = useState<Screen>('menu');
  const [role, setRole] = useState<Role>('civilian');
  const [paused, setPaused] = useState(false);
  const [showSettings, setShowSettings] = useState(false);
  const [hud, setHud] = useState<MatchState | null>(null);
  const [error, setError] = useState<string | null>(null);
  const [glRenderer, setGlRenderer] = useState<THREE.WebGLRenderer | null>(null);

  injectGlobalUIStyles();
  screenRef.current = screen;
  filmRef.current=film;
  pausedRef.current = paused || !!desk || meeting || showSettings || !!page || !!film;

  const frozen=pausedRef.current;
  useLayoutEffect(()=>{
    resetInput();navigation.stop();logicRef.current?.releaseControls();
    if(frozen)audioRef.current?.setThreat(0);
  },[frozen,screen]);

  // ── 初始化渲染器 + 主循环（只执行一次）──────────────────────────────
  useEffect(() => {
    let cancelled = false;
    let close: (() => void) | undefined;
    // A first gesture can happen in the archive while the village is loading.
    const unlock = () => {
      if (!audioRef.current) {
        const a = new AudioEngine();
        audioRef.current = a;
        viewRef.current?.setAudio(a);
        const settings = getSettings();
        a.setMuted(settings.muted);
        a.setVolume(settings.volume);
      }
      audioRef.current.start();
    };
    const visibility=()=>{
      review?.visibility(document.hidden);
      if(document.hidden&&screenRef.current==='game'&&!pausedRef.current){
        pausedRef.current=true;resetInput();setPaused(true);
      }
    };
    document.addEventListener('visibilitychange',visibility);
    window.addEventListener('pointerdown', unlock);
    window.addEventListener('keydown', unlock);
    const unsubscribe = subscribeSettings(s => {
      viewRef.current?.applySettings(s);
      audioRef.current?.setMuted(s.muted);
      audioRef.current?.setVolume(s.volume);
    });
    // Let the opening motion finish on the compositor before constructing
    // thousands of scene objects. A role selection unmounts the nav and
    // cancels its animation, so an early start does not wait for a timer.
    const nav = canvasRef.current?.parentElement?.querySelector('nav');
    const entrance = nav ? new Promise<void>(resolve => {
      requestAnimationFrame(() => {
        const animations = nav.getAnimations?.() ?? [];
        Promise.allSettled(animations.map(a => a.finished)).then(() => {
          requestAnimationFrame(() => resolve());
        });
      });
    }) : Promise.resolve();
    Promise.all([prepareTextures(), entrance]).then(() => {
      if (!cancelled) close = mount();
    }).catch(err => { if (!cancelled) { console.error(err); setError('站区加载失败，请刷新重试。'); } });
    return () => {
      cancelled = true;
      close?.();
      unsubscribe();
      document.removeEventListener('visibilitychange',visibility);
      window.removeEventListener('pointerdown', unlock);
      window.removeEventListener('keydown', unlock);
      audioRef.current?.dispose();
      audioRef.current = null;
    };

    function mount() {
      const canvas = canvasRef.current!;
      let view: GameView;
      try { view = new GameView(canvas); }
      catch (e) { setError('当前浏览器无法启动 WebGL2 渲染。请更换浏览器或开启硬件加速。'); console.error(e); return; }
      viewRef.current = view;
      setGlRenderer(view.renderer);
      view.applySettings(getSettings());

      // 菜单背景：AI 对 AI
      const attract = () => {
        const g = new GameLogic('civilian', Math.floor(Math.random() * 1e5), true);
        logicRef.current = g; view.setMode('attract'); view.newMatch(g.getState());
      };
      attract();

      const detachKb = attachKeyboard();
      const mapKey=(e:KeyboardEvent)=>{
        if(!['KeyN','KeyJ','KeyM'].includes(e.code)||e.repeat||e.altKey||e.metaKey||e.ctrlKey||screenRef.current!=='game')return;
        if(logicRef.current instanceof FieldRun||!logicRef.current?.getState().inquiry)return;
        if(!pausedRef.current||deskRef.current){
          if(e.code==='KeyN'){if(pending.current.length&&!pausedRef.current)readNow.current=true;return}
          const target=e.code==='KeyJ'?'notes':'plan';
          setDesk(v=>v===target?null:target);
        }
      };
      window.addEventListener('keydown',mapKey);
      const onResize = () => view.resize();
      window.addEventListener('resize', onResize);
      window.visualViewport?.addEventListener('resize', onResize);

      view.setAudio(audioRef.current);
      let last = performance.now(), hudAcc = 0, raf = 0, priorPrompt:string|null=null, checking=false;
      const loop = (now: number) => {
        raf = requestAnimationFrame(loop);
        const elapsed = now - last;
        const dt = Math.max(0, Math.min(0.05, elapsed / 1000)); last = now;
        const g = logicRef.current; if (!g) return;
        review?.frame(now,screenRef.current==='game'&&!pausedRef.current&&!awaitingAction.current&&
          !(g instanceof FieldRun)&&!document.hidden,getSettings());
        if (screenRef.current==='menu'&&survey.current&&!filmRef.current&&!document.hidden) {
          view.survey.choose(survey.current);
          // Weather and architecture are live here. No simulation or input
          // can move a witness, advance the station clock or reveal a clue.
          view.frame(dt,g.getState(),[],elapsed);
        }
        if(screenRef.current==='south'||screenRef.current==='platform'){
          consumeInput();input.pauseQueued=false;
          southFrame.current?.(now);
          return;
        }
        if (training.current||filmRef.current||screenRef.current==='menu'||screenRef.current==='result') {
          consumeInput();input.pauseQueued=false;
          return;
        }
        const sc = screenRef.current;

        if (input.pauseQueued) { input.pauseQueued = false; if (sc === 'game' && !pausedRef.current) {pausedRef.current=true;setPaused(true);} }

        if(pausedRef.current&&sc==='game'){
          consumeInput();audioRef.current?.setThreat(0);
          return;
        }
        const playing = sc === 'game';
        if (sc === 'briefing') {
          g.update(dt, NO_INPUT);
          if (g.getState().phase === 'ended') attract();
        } else if (playing) {
          const raw = consumeInput();
          raw.point=route.current;route.current=undefined;
          if(decision.current){
            raw[decision.current]=true;
            raw.mx=raw.mz=0;
            decision.current=undefined;
          }
          GameView.orientInput(raw);
          if(getSettings().showHints||g instanceof FieldRun)navigation.steer(raw,trail.current);
          if(raw.interact||raw.route||raw.point||raw.vault||raw.send||raw.follow||raw.skill1||raw.skill2||raw.ability||raw.exchange)
            hudAcc=1;
          if(awaitingAction.current&&(raw.mx||raw.mz||raw.interact||raw.ability||raw.skill1||raw.vault||raw.point||raw.route))
            awaitingAction.current=false;
          if(!awaitingAction.current)g.update(dt, raw);
        } else consumeInput();

        const st = g.getState();
        if(playing){
          const prev=trail.current;
          trail.current=st.trail=getSettings().showHints||g instanceof FieldRun?
            navigation.update(st,g instanceof FieldRun?g.target:undefined):undefined;
          if(prev?.following!==st.trail?.following||prev?.arrived!==st.trail?.arrived)hudAcc=1;
        }
        view.frame(dt, st, g.drainEvents(), elapsed);

        if (g instanceof FieldRun) g.events.length=0;
        const a = audioRef.current;
        let danger=st.threat;
        if (a && playing && st.units.find(u=>u.isLocal)?.role==='custodian') {
          const guard=st.units.find(u=>u.isLocal)!;
          for(const u of st.units) if(u.visible && !u.hidden && (u.state==='healthy'||u.state==='injured') && u.role==='civilian')
            danger=Math.max(danger,1-Math.hypot(u.x-guard.x,u.z-guard.z)/10);
        }
        if (a) { a.setThreat(playing ? danger : 0); a.setTension(sc === 'game' ? st.tasksDone / st.tasksNeeded : 0.15); }

        if (sc === 'game') {
          hudAcc += dt;
          if(st.prompt!==priorPrompt||checking!==!!st.skillCheck)hudAcc=1;
          priorPrompt=st.prompt;checking=!!st.skillCheck;
          const record=chapter.current;
          if(st.inquiry){
            const found=evidence(st);
            if(record.finds!==st.inquiry.finds||found!==record.seen||st.phase==='ended'){
              const last=record.seen;
              record.finds=st.inquiry.finds;
              record.seen=found;
              setSaved(saveJournal(st));
              // A relay never reveals a document. Show one joint deduction
              // when both independent searches succeed, in either order.
              if((found&3)===3&&(last&3)!==3)pending.current.push(2);
              if((found&4)&&!(last&4))pending.current.push(3);
            }
            // A teammate can finish an investigation while the player is
            // vaulting, doing a timing check or dodging a blow. Keep control
            // until a safe beat, or open explicitly from the evidence tab.
            const me=st.units.find(u=>u.isLocal)!;
            const safe=mobile(me)&&['idle','walk','run'].includes(me.action)&&!st.skillCheck&&!st.scanWarning&&!me.revealed&&
              !visibleThreat(me,st.units.find(u=>u.role==='custodian'));
            if(pending.current.length&&st.phase==='playing'&&!departed(me)){
              if(safe||readNow.current){
                const next=pending.current.shift()!;
                readNow.current=false;pausedRef.current=true;
                resetInput();hudAcc=1;setPage(next);
                if(next===3){a?.setThreat(0);setFilm('wire')}
              }else st.pendingPage=pending.current[0];
            }
          }
          if (hudAcc >= 1 / 20 || st.skillCheck) { hudAcc = 0; setHud(g instanceof FieldRun ? {...st} : st); }
          if (st.phase === 'ended') {
            screenRef.current='result';
            setHud(st);
            const role=st.units.find(u=>u.isLocal)?.role;
            const win=st.outcome===(role==='custodian'?'custodian_win':'civilian_win');
            const kept=st.inquiry&&(st.inquiry.sent||st.inquiry.paper==='safe');
            if(st.inquiry)setFilm('morning');
            else if(!(g instanceof FieldRun)){
              setSeries(prev=>({rounds:prev.rounds+1,wins:prev.wins+Number(win)}));
            }
            a?.setThreat(0);
            a?.endSting(g instanceof FieldRun || (kept??win));
            setScreen('result');
          }
        }
      };
      view.precompile(logicRef.current!.getState()).catch(console.warn).then(() => {
        if (cancelled) return;
        compiled.current = true;
        const enter = queued.current;
        queued.current = null;
        enter?.();
        last = performance.now();
        loop(last);
        setReady(true);
        performance.mark('village-ready');
      });

      return () => {
        cancelAnimationFrame(raf); detachKb();
        window.removeEventListener('resize', onResize); window.visualViewport?.removeEventListener('resize', onResize);
        view.dispose(); viewRef.current = null;
      };
    }
  }, []);

  // ── 流程控制 ──────────────────────────────────────────────────────
  const startField = useCallback((line:0 | 1) => {
    const view=viewRef.current;
    if(!view)return;
    navigation.reset();trail.current=undefined;
    awaitingAction.current=false;
    const session = new FieldRun(line);
    logicRef.current=session;
    view.setMode('play'); view.newMatch(session.state); view.resize();
    input.mx=input.mz=0; input.sprint=false; consumeInput();
    setRun(session); setHud(session.state); setPaused(false); setScreen('game');
    screenRef.current='game';
  }, []);

  const startMatch = useCallback((r: Role, actor?:Investigator,afterOpening=false,first?:FirstJob) => {
    if(actor===undefined&&!canPlayInfinite())return;
    if(actor!==undefined&&(r!=='civilian'||actor!==0&&readJournal().runs===0))return;
    const view = viewRef.current; if (!view) return;
    setRun(null);setDesk(null);setMeeting(false);route.current=undefined;
    if(actor!==undefined&&!afterOpening)review?.begin();
    awaitingAction.current=actor!==undefined;
    pending.current=[];readNow.current=false;navigation.reset();trail.current=undefined;
    chapter.current={seen:0,finds:0};
    decision.current=undefined;
    setPage(0);setSaved(true);
    setRole(r);
    const g = new GameLogic(r, undefined, false,actor);
    if(first)g.chooseFirstJob(first);
    logicRef.current = g;
    view.setMode('play'); view.newMatch(g.getState()); view.resize();
    input.mx = 0; input.mz = 0; input.sprint = false; consumeInput();
    setHud(g.getState()); setPaused(false); setScreen('game');
    screenRef.current = 'game';
  }, []);

  const toMenu = useCallback(() => {
    const view = viewRef.current; if (!view) return;
    const g = new GameLogic('civilian', Math.floor(Math.random() * 1e5), true);
    logicRef.current = g; view.setMode('attract'); view.newMatch(g.getState()); view.resize();
    decision.current=undefined;
    audioRef.current?.setThreat(0);
    audioRef.current?.setTension(.15);
    setPage(0);setRun(null); setPaused(false); setScreen('menu');
  }, []);

  // Opening the ledger, practice and briefings does not require a WebGL frame.
  // Only entries into 3D wait. Consume the selection once, after precompilation.
  const enterWorld = (enter: () => void) => {
    if (compiled.current) { enter(); return; }
    queued.current = enter;
    setWaiting(true);
  };
  const click = () => audioRef.current?.uiClick();
  const goSouth=()=>{
    if(!readJournal().cleared)return;
    click();
    enterWorld(()=>{
      resetInput();setHud(null);setScreen('south');
      screenRef.current='south';
    });
  };
  const goPlatform=()=>{
    if(readJournal().cleared<2)return;
    click();
    enterWorld(()=>{
      resetInput();setHud(null);setScreen('platform');
      screenRef.current='platform';
    });
  };
  const finishFilm=()=>{
    click();input.pauseQueued=false;input.mx=input.mz=0;input.sprint=false;consumeInput();
    setFilm(null);
    if(film==='morning'&&hud)review?.finish(hud);
    if(film==='opening'){audioRef.current?.setRoom('street');setMeeting(true);}
  };

  return (
    <div className="eev-root" style={{ position: 'fixed', inset: 0, background: '#0b1016', overflow: 'hidden', touchAction: 'none' }}>
      <canvas ref={canvasRef} style={{ position: 'absolute', inset: 0, width: '100%', height: '100%', display: 'block' }} />

      {error && <div style={{ position: 'absolute', inset: 0, display: 'grid', placeItems: 'center', color: '#E8DFC8', padding: 24, textAlign: 'center', fontSize: 15 }}>
        <div className="term-deck"><p>{error}</p><ArcadeLink/></div>
      </div>}

      {!error && !ready && waiting && <LoadingScreen />}
      {!error && (ready || !waiting) && <>
      {film&&<StoryFilm audio={audioRef.current} renderer={ready?glRenderer:null} kind={film} actor={actor} state={hud} done={finishFilm} cue={key=>audioRef.current?.chapter(key)}/>}
      {meeting&&<Rendezvous actor={actor} preview={preview} ready={ready} back={()=>{click();setMeeting(false)}} begin={first=>{
        click();setMeeting(false);enterWorld(()=>startMatch('civilian',actor,true,first));
      }}/>}
      {screen==='south'&&glRenderer&&<Suspense fallback={<LoadingScreen/>}>
        <South frame={southFrame} renderer={glRenderer} audio={audioRef.current} quit={toMenu} onward={goPlatform}/>
      </Suspense>}
      {screen==='platform'&&glRenderer&&<Suspense fallback={<LoadingScreen/>}>
        <Platform frame={southFrame} renderer={glRenderer} audio={audioRef.current} quit={toMenu}/>
      </Suspense>}
      {!film && !meeting && screen === 'menu' && <MainMenu onPlatform={goPlatform} onSouth={goSouth} onCase={chosen=>{review?.begin();click();setActor(chosen);setFilm('opening')}} onField={line => enterWorld(() => startField(line))} onTrainingChange={active => { training.current = active; }} onStart={r => { if(canPlayInfinite()){click();setSeries({rounds:0,wins:0});setRole(r);setScreen('briefing')} }} onSettings={() => { click(); setShowSettings(true); }} />}
      {screen === 'briefing' && <Briefing role={role} onGo={() => { click(); enterWorld(() => startMatch(role)); }} onBack={() => { click(); setScreen('menu'); }} />}
      {!film && screen==='game' && !!page && hud?.inquiry && <ChapterPage key={page} state={hud} page={page} resume={choice=>{
        click();consumeInput();
        if(page===2&&pending.current[0]===3){
          pending.current.shift();setPage(3);setFilm('wire');
        }else{decision.current=choice;setPage(0)}
      }}/>}
      {desk==='notes'&&hud?.inquiry&&<Notes state={hud} close={()=>{
        input.pauseQueued=false;consumeInput();setDesk(null);
      }} plan={()=>setDesk('plan')}/>}
      {desk==='plan'&&hud?.inquiry&&<RouteMap state={hud} close={id=>{
        input.pauseQueued=false;consumeInput();route.current=id;setDesk(null);
      }}/>}
      {screen === 'game' && !page && !film && !paused && !desk && hud && <GameHUD onRead={()=>{readNow.current=true}} onPlan={hud.inquiry?()=>setDesk('plan'):undefined} onNotes={hud.inquiry?()=>setDesk('notes'):undefined} run={run} state={hud} onPause={() => { click(); setPaused(true); }} />}
      {screen === 'game' && paused && !page && !showSettings && <PauseMenu state={hud} saved={saved} onResume={() => { click(); setPaused(false); }} onSettings={() => { click(); setShowSettings(true); }} onQuit={() => { click(); toMenu(); }} />}
      {screen === 'result' && run && <FieldReceipt run={run} onStart={startField} onClose={toMenu} />}
      {!film && screen === 'result' && hud && !run && <ResultScreen onSouth={goSouth} series={series} saved={saved} state={hud} onRetry={() => {
        click();
        if(hud.inquiry){setActor(hud.inquiry.actor);toMenu();setMeeting(true);review?.begin()}
        else startMatch(role);
      }} onMenu={() => { click(); toMenu(); }} />}
      {showSettings && <SettingsPanel audio={audioRef.current} onClose={() => { click(); setShowSettings(false); }} />}
      </>}
      <PerfOverlay renderer={glRenderer} />
    </div>
  );
}
