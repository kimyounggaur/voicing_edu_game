"use client";
import { EnsembleStage } from "@/components/stage/EnsembleStage";
import { StageText, type StageLine } from "@/components/stage/StageText";
import type { StageFeed, StageMode } from "@/components/stage/stageRunner";
import { CueQueue, tee } from "@/lib/stage/stageCues";
import { BandWatch } from "@/lib/stage/bandWatch";
import { stageView, type StageView } from "@/lib/stage/stageView";
import { useCallback, useEffect, useMemo, useRef, useState } from "react";
import { Keyboard, type KeyLook } from "@/components/Keyboard";
import { piano } from "@/lib/audio";
import { CONFIG } from "@/lib/config";
import { MusicClock } from "@/lib/clock";
import { GameDriver, type GameAudioPort } from "@/lib/gameDriver";
import { createRound, type RoundState, type RoundResult } from "@/lib/round";
import { buildPicker } from "@/lib/picker";
import { notesForFingers, type Finger } from "@/lib/fingers";
import { CHORDS_BY_ID, roleFor } from "@/lib/music";
import { feedbackText, judge, movementText } from "@/lib/grade";
import { chordBeingPrepared } from "@/lib/keyNames";
import { barsForChord, stageForCombo } from "@/lib/score";
import { trailHands, voiceTrail } from "@/lib/voiceTrail";
import { GAME_T, T } from "@/lib/strings";
import { useProgress } from "@/store/progress";
export type { RoundResult } from "@/lib/round";

type Position = ReturnType<GameDriver["position"]>;
type GameView = {state: RoundState;position: Position;feed: StageFeed;stage: StageView};
const FLAT_NOTICE: Partial<Record<string,string>> = {slow:"기기가 버거워해서 평면 화면으로 바꿨어요.",lost:"3D 그림이 끊겨 평면 화면으로 이어 가요."};

function gameAudio(clock: MusicClock): GameAudioPort {
  const time=(at:number)=>{
    const t=clock.toAudioTime(at),now=piano.now();
    return t===null || now===null ? null : Math.max(t,now);
  };
  return {
    count: (at,index)=>{const t=time(at);if(t!==null)piano.countIn(t,index);},
    chord: (notes,at,kind)=>{
      const t=time(at);if(t===null)return false;
      piano.scheduleChord(notes,t,kind==="revoice"?CONFIG.gains.revoice:CONFIG.gains.caught,"catch");
      return true;
    },
    band: event=>{const t=time(event.at);if(t!==null)piano.band({...event,at:t});},
    signal: (kind,at)=>{const t=time(at);if(t!==null)piano.signal(kind==="success"?"correct":kind,t);},
    cancel: ()=>piano.cancel(),
  };
}

const TRAIL_COLOR={root:"var(--voice-root)",hold:"var(--voice-hold)",move:"var(--voice-move)",rest:"var(--studio-text)"} as const;
/** Last actual caught notes only; the future has chord names but never shapes. */
function VoiceTrail({state}:{state:RoundState}) {
  const hands=trailHands(state),{lines,dots}=voiceTrail(hands);
  const notes=hands.flat(),high=Math.max(...notes),span=Math.max(12,high-Math.min(...notes));
  const x=(i:number)=>hands.length===1?52:10+i*84/(hands.length-1);
  const y=(n:number)=>4+(high-n)*22/span;
  return (
    <svg role="img" aria-label={GAME_T.voices} viewBox="0 0 106 30" preserveAspectRatio="none" className="h-full w-full" fill="none" strokeLinecap="round">
      {lines.map(l=><path key={`${l.step}-${l.to}`} data-tone={l.tone} d={`M${x(l.step)} ${y(l.from)}L${x(l.step+1)} ${y(l.to)}`} strokeWidth={2} vectorEffect="non-scaling-stroke" style={{stroke:TRAIL_COLOR[l.tone]}}/>)}
      {dots.map(d=><path key={`${d.step}-${d.midi}`} data-dot={d.tone} d={`M${x(d.step)} ${y(d.midi)}h.01`} strokeWidth={6} vectorEffect="non-scaling-stroke" style={{stroke:TRAIL_COLOR[d.tone]}}/>)}
    </svg>
  );
}

export function Game({onEnd,onQuit}:{onEnd:(r:RoundResult)=>void;onQuit:(r:RoundResult)=>void}) {
  const labels=useProgress(s=>s.settings.labels);
  const root=useRef<HTMLDivElement>(null);
  const driver=useRef<GameDriver|null>(null);
  const feed=useRef<StageFeed|null>(null);
  const [stageMode,setStageMode]=useState<StageMode>({mode:"flat",why:null});
  const [view,setView]=useState<GameView|null>(null);
  const [fingers,setFingers]=useState<Finger[]>([]);
  const [notice,setNotice]=useState("");
  const endCallback=useRef(onEnd);
  const quitCallback=useRef(onQuit);
  const resumeButton=useRef<HTMLButtonElement>(null);
  const quitButton=useRef<HTMLButtonElement>(null);
  useEffect(()=>{endCallback.current=onEnd;quitCallback.current=onQuit},[onEnd,onQuit]);

  const publish=useCallback(()=>{
    const controller=driver.current;
    const source=feed.current;
    if(!controller||!source)return;
    setView({state:controller.state,position:controller.position(),feed:source,stage:stageView(controller.state,controller.timeline,source.now())});
  },[]);

  useEffect(()=>{
    const progress=useProgress.getState();
    if(!progress.learnedKeys.length)return;
    const seed=new Uint32Array(1);
    crypto.getRandomValues(seed);
    const picker=buildPicker({learnedKeys:progress.learnedKeys,unlockedCount:progress.unlockedCount,review:progress.stats,seed:seed[0]});
    const clock=new MusicClock(()=>performance.now()/1000,()=>piano.now());
    const roundId=typeof crypto.randomUUID==="function"?crypto.randomUUID():`${Date.now()}-${seed[0]}`;
    const queue=new CueQueue();
    const watch=new BandWatch(at=>Math.floor((at-controller.timeline.barAt(0))/controller.timeline.barSec+1e-6));
    const port=tee(gameAudio(clock),queue,()=>clock.nowSec(),watch);
    const controller:GameDriver=new GameDriver(createRound(picker,{roundId}),clock,port,r=>endCallback.current(r));
    feed.current={driver:controller,now:()=>clock.nowSec(),queue,watch,fingers:[],touches:[],staged:false};
    driver.current=controller;
    void piano.load();
    // Timer advances rules and schedules audio. rAF ONLY reads position for presentation.
    let raf=0, lastFrame=-Infinity;
    const poll=()=>controller.poll();
    let timer:ReturnType<typeof setInterval>|undefined;
    const stopLoop=()=>{
      if(timer!==undefined){clearInterval(timer);timer=undefined;}
      cancelAnimationFrame(raf);
    };
    const display=(ts:number)=>{
      if(ts-lastFrame>=40){
        lastFrame=ts;publish();
        // 무대가 없을 때는 아무도 쓰지 않는 사건을 여기서 버린다.
        if(feed.current&&!feed.current.staged){queue.due(clock.nowSec());watch.take();}
      }
      if(controller.state.phase!=="paused"&&controller.state.phase!=="ended")raf=requestAnimationFrame(display);
    };
    let audioWasRunning=piano.now()!==null;
    const startLoop=()=>{
      stopLoop();
      timer=setInterval(poll,CONFIG.pollMs);
      poll();
      raf=requestAnimationFrame(display);
    };
    const pause=(advance=true)=>{
      controller.pause(advance);
      if(controller.state.phase==="paused"||controller.state.phase==="ended")stopLoop();
      publish();
    };
    const hidden=()=>{if(document.visibilityState==="hidden")pause(false);};
    const pagehide=()=>pause(false);
    const tooSmall=()=>pause(false);
    const stateChanged=piano.onStateChange(state=>{
      if(state==="running"){audioWasRunning=true;return;}
      if(audioWasRunning && piano.enabled){audioWasRunning=false;pause(false);}
    });
    const resume=()=>{
      audioWasRunning=piano.now()!==null;
      controller.resume();publish();startLoop();
    };
    const onResume=()=>resume();
    const onPause=()=>pause();
    const onPauseKey=(e:KeyboardEvent)=>{
      if(e.defaultPrevented || e.repeat || e.altKey || e.shiftKey || e.ctrlKey || e.metaKey || e.key!=="Enter")return;
      if(root.current?.closest("[inert]"))return;
      if(e.target instanceof HTMLElement && e.target.closest("button,input,textarea,select,a,[contenteditable=true]"))return;
      e.preventDefault();
      if(controller.state.phase==="paused"){piano.unlock();resume();} else pause();
    };
    window.addEventListener("voicing-game-resume",onResume);
    window.addEventListener("voicing-game-pause",onPause);
    window.addEventListener("voicing-pause",tooSmall);
    document.addEventListener("visibilitychange",hidden);
    window.addEventListener("pagehide",pagehide);
    window.addEventListener("keydown",onPauseKey);
    startLoop();publish();
    return ()=>{
      stopLoop();controller.dispose();stateChanged();
      window.removeEventListener("voicing-game-resume",onResume);
      window.removeEventListener("voicing-game-pause",onPause);
      window.removeEventListener("voicing-pause",tooSmall);
      document.removeEventListener("visibilitychange",hidden);
      window.removeEventListener("pagehide",pagehide);
      window.removeEventListener("keydown",onPauseKey);
      if(driver.current===controller)driver.current=null;
    };
  },[publish]);

  const handChange=useCallback((next:Finger[],playedMidi?:number)=>{
    const controller=driver.current;
    if(!controller || controller.state.phase==="paused" || controller.state.phase==="ended")return;
    piano.unlock();
    controller.hand(notesForFingers(next));
    if(playedMidi!==undefined)piano.play(playedMidi,CONFIG.gains.gameKey);
    if(feed.current){feed.current.fingers=next;if(playedMidi!==undefined&&feed.current.staged)feed.current.touches.push(playedMidi);}
    setFingers(next);setNotice("");publish();
  },[publish]);

  const changeStage=useCallback((next:StageMode)=>{
    setStageMode(next);
    const text=next.mode==="flat"&&next.why?FLAT_NOTICE[next.why]:undefined;
    if(text)setNotice(text);
  },[]);

  const isPaused=view?.state.phase==="paused";
  useEffect(()=>{if(isPaused)resumeButton.current?.focus();},[isPaused]);
  const current=view?.state.current;
  const chord=current?.chord??view?.state.picker.queue[0];
  const waiting=Boolean(current?.missed&&!current.caught);
  const miss=waiting?view?.state.misses.find(m=>m.occurrence===current?.occurrence):undefined;
  const looks=useMemo(()=>{
    const result:Record<number,KeyLook>={};
    if(!view||!chord)return result;
    if(view.state.voicedHand)for(const midi of view.state.voicedHand)result[midi]="departed";
    for(const finger of fingers)result[finger.midi]="pressed";
    if(current?.caught && view.state.voicedHand && chord.id===view.state.voicedChord?.id)for(const midi of view.state.voicedHand){
      if(fingers.some(f=>f.midi===midi)){
        const catchRecord=view.state.catches.find(r=>r.occurrence===current.occurrence);
        result[midi]=catchRecord?.fromHand?.includes(midi)?"shared":"moved";
      }
    }
    if(miss)for(const midi of miss.suggested)if(!fingers.some(f=>f.midi===midi))result[midi]="guide";
    return result;
  },[view,chord,fingers,current,miss]);
  const marks=useMemo(()=>{
    const result:Record<number,string>={};
    if(!chord)return result;
    if(current?.caught||miss)for(const {midi} of fingers){const role=roleFor(chord,midi);if(role && role!=="5")result[midi]=`${role}음`;}
    if(miss)for(const midi of miss.suggested){const role=roleFor(chord,midi);if(role)result[midi]=`${role}음`;}
    return result;
  },[chord,fingers,miss,current]);

  if(!view||!chord)return <div className="flex h-full items-center justify-center">{T.loading}</div>;
  const {state,position}=view;
  const phase=state.phase;
  const future=(current?state.picker.queue:state.picker.queue.slice(1)).slice(0,3);
  const previous=[...state.catches].reverse().find(x=>x.occurrence!==current?.occurrence);
  const lastCatch=state.catches.find(x=>x.occurrence===current?.occurrence);
  const seconds=Math.ceil(position.secondsLeft);
  const stage=stageForCombo(state.tally.combo);
  const multiplier=current?.multiplier??stage.multiplier;
  const bars=current?.bars??barsForChord(stage,chord.degree);
  const playingFrom=current?.playingFromBar??current?.issuedBar??0;
  const progressBar=Math.max(0,Math.min(bars-1,state.bar-playingFrom));
  const activeBeat=phase==="countIn"?position.count-1:phase==="playing"?Math.min(3,Math.floor(position.fraction*4)):-1;
  const currentHand=state.voicedHand;
  let action:string=GAME_T.ready;
  let feedback="";
  let movement="";
  let feedbackError=waiting;
  if(phase==="countIn")action=GAME_T.countdown;
  else if(phase==="playing") action=waiting?GAME_T.waiting:current?.caught?GAME_T.hold:GAME_T.open;
  if(miss){
    feedback=feedbackText(judge(chord,miss.attempted,miss.fromHand),chord,miss.fromHand);
  } else if(lastCatch) {
    if(!lastCatch.onTime) feedback="다시 이었어요 · 이번 코드는 0점";
    else if(lastCatch.fromHand) {
      movement=movementText(lastCatch.fromHand,lastCatch.hand,chord,lastCatch.fromChordId?CHORDS_BY_ID.get(lastCatch.fromChordId):undefined);
      feedback=`${lastCatch.cost===lastCatch.par?"최단 이음":"제때"} +${lastCatch.points} · ${movement}`;
    } else {movement=`${chord.name} 맞아요.`;feedback=`제때 +${lastCatch.points} · ${movement}`;}
  }
  if(!lastCatch && state.phase==="ready" && fingers.length===3){
    const answer=judge(chord,notesForFingers(fingers));
    if(!answer.ok){feedback=feedbackText(answer,chord);feedbackError=true;}
  }
  if(current?.caught && currentHand && lastCatch && currentHand.some((n,i)=>n!==lastCatch.hand[i])){
    movement=movementText(lastCatch.hand,currentHand,chord,chord);
    feedback=`다시 짚었어요. ${movement}`;
  }

  const in3d=stageMode.mode==="3d";
  let line:StageLine|null=null;
  if(notice)line={id:`notice-${notice}`,text:notice,tone:"guide",brief:false};
  else if(waiting)line={id:`miss-${current?.occurrence}`,text:feedback,sub:"다음 마디 첫 박에 다시",tone:"bad",brief:false};
  else if(feedback)line={id:`say-${current?.occurrence??0}-${feedback}`,text:movement&&feedback.endsWith(movement)?movement:feedback,tone:feedbackError?"bad":"plain",brief:!feedbackError};
  else if(phase==="ready")line={id:"ready",text:GAME_T.ready,tone:"guide",brief:false};

  return (
    <div ref={root} data-stage={in3d?"3d":"flat"} className="no-touch-ui safe studio-game relative flex h-full shrink-0 flex-col" aria-label="보이싱 콤보 게임">
      <EnsembleStage feed={view.feed} onMode={changeStage}/>
      {in3d&&lastCatch?.onTime&&<div key={lastCatch.occurrence} className="studio-stage-pop" aria-hidden="true">+{lastCatch.points}<small>{lastCatch.fromHand&&lastCatch.cost===lastCatch.par?"최단 이음":lastCatch.fromHand?"제때":""}</small></div>}
      <div inert={phase==="paused"} className="studio-game-content flex min-h-0 flex-1 flex-col">
      <header className="studio-game-header">
        <div><span className="studio-stat-label">{T.time}</span><strong>{Math.floor(seconds/60)}:{String(seconds%60).padStart(2,"0")}</strong></div>
        <div><span className="studio-stat-label">{T.score}</span><strong>{state.tally.score.toLocaleString("ko-KR")}</strong></div>
        <div><span className="studio-stat-label">{T.combo}</span><strong className="text-[var(--studio-brass)]">{state.tally.combo}</strong><span className="studio-multiplier">×{multiplier}</span></div>
        <button type="button" aria-label={T.pause} disabled={phase==="paused"||phase==="ended"} onClick={()=>window.dispatchEvent(new Event("voicing-game-pause"))} className="btn studio-pause">Ⅱ <span>{T.pause}</span></button>
      </header>

      {in3d?<StageText view={view.stage} now={state.voicedChord?.name??null} line={line}/>:<section className="studio-game-stage">
        <div className="studio-chord-grid">
          <div className="studio-previous">
            <span className="studio-stat-label">{GAME_T.back}</span><strong className="studio-side-chord">{previous ? CHORDS_BY_ID.get(previous.chordId)?.name ?? previous.chordId : "—"}</strong>
            {previous&&<div className="studio-voice-history"><VoiceTrail state={state}/></div>}
          </div>
          <div className={`studio-current-chord ${waiting?"is-waiting":""}`}>
            <div className="studio-current-label"><span>{GAME_T.current}</span><span>{Math.max(1,state.bar+1)} {GAME_T.bar}</span></div>
            <strong className="studio-code">{chord.name}</strong>
            <div className="studio-bar-progress" aria-label={`${bars} 마디 중 ${progressBar+1}`}>
              {Array.from({length:bars},(_,i)=><span key={i} className={i<=progressBar&&phase==="playing"?"is-complete":""}/>)}
            </div>
          </div>
          <div className="studio-future">
            {future.map((entry,i)=><div key={`${entry.id}-${i}`} className={i===0?"studio-next-code":"studio-later-code"}><span className="studio-stat-label">{i===0?GAME_T.upcoming:`+${i+1}`}</span><strong className="studio-side-chord">{entry.name}</strong></div>)}
          </div>
        </div>
        <div className="studio-game-feedback">
          <div className="studio-game-action" role="status"><span className={waiting && !notice ? "studio-waiting-long" : ""}>{notice||action}</span>{waiting && !notice && <span className="studio-waiting-short">다음 첫 박에 다시</span>}</div>
          {feedback && <div className={`studio-game-response ${feedbackError?"text-[var(--bad)]":"text-[var(--ok)]"}`} role="status">{feedback}</div>}
        </div>
      </section>}

      {!in3d&&<div className="studio-beat-strip" aria-label={phase==="countIn"?"넷 세기":"현재 박자"}>
        {[0,1,2,3].map(i=><span key={i} aria-current={i===activeBeat?"step":undefined} className={`studio-beat ${i===0?"is-downbeat":""} ${i===activeBeat?"is-current":""}`}>{i+1}</span>)}
      </div>}
      <div className="studio-game-keyboard">
        <Keyboard labels={labels} looks={looks} marks={marks} fingers={fingers} chord={chordBeingPrepared(state)} fromChord={state.voicedChord} disabled={phase==="paused"||phase==="ended"} onFingersChange={handChange} onNotice={setNotice}/>
      </div>
      </div>

      {phase==="paused"&&<div role="dialog" aria-modal="true" aria-label={T.pause} onKeyDown={e=>{
        if(e.key==="Tab"){e.preventDefault();(document.activeElement===resumeButton.current?quitButton:resumeButton).current?.focus();}
      }} className="absolute inset-0 z-20 flex items-center justify-center bg-[#0e1b20ed]">
        <div className="panel flex w-[min(420px,90%)] flex-col gap-2 p-4 text-center">
          <strong className="text-xl">{T.pause}</strong>
          <p className="text-sm text-[var(--muted)]">{GAME_T.pauseNote}</p>
          <button ref={resumeButton} type="button" className="btn btn-primary" onClick={()=>{piano.unlock();window.dispatchEvent(new Event("voicing-game-resume"))}}>{T.resume}</button>
          <button ref={quitButton} type="button" className="btn" onClick={()=>{const controller=driver.current;if(controller)quitCallback.current(controller.quit());}}>{T.quit}</button>
          <p className="text-xs text-[var(--muted)]">{GAME_T.quitNote}</p>
        </div>
      </div>}
    </div>
  );
}
export const ROUND_SECONDS=CONFIG.roundSeconds;
