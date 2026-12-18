"use client";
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
import { barsForChord, stageForCombo } from "@/lib/score";
import { GAME_T, T } from "@/lib/strings";
import { useProgress } from "@/store/progress";
export type { RoundResult } from "@/lib/round";

type Position = ReturnType<GameDriver["position"]>;
type GameView = {state: RoundState;position: Position};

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

/** Last actual caught notes only; the future has chord names but never shapes. */
function VoiceTrail({state}:{state:RoundState}) {
  const records=state.catches.slice(-3);
  const hands=records.map((record,i)=>i===records.length-1 && state.voicedHand ? state.voicedHand : record.hand);
  const x=(i:number)=>hands.length===1?52:10+i*84/(hands.length-1);
  const y=(n:number)=>3+(76-n)*24/28;
  return (
    <svg role="img" aria-label={GAME_T.voices} viewBox="0 0 106 30" preserveAspectRatio="none" className="h-full w-full" style={{maxHeight:32}}>
      {([0,1,2] as const).map((voice)=>(
        <g key={voice} stroke={voice===0?"#a9b0cf":voice===1?"#3fc7a5":"#e8b44c"} fill="none" strokeWidth={1.25}>
          {hands.length>1&&<polyline points={hands.map((h,i)=>`${x(i)},${y(h[voice])}`).join(" ")}/>}
          {hands.map((h,i)=><circle key={i} cx={x(i)} cy={y(h[voice])} r={1.65} fill={voice===0?"#a9b0cf":voice===1?"#3fc7a5":"#e8b44c"} />)}
        </g>
      ))}
    </svg>
  );
}

export function Game({onEnd,onQuit}:{onEnd:(r:RoundResult)=>void;onQuit:(r:RoundResult)=>void}) {
  const labels=useProgress(s=>s.settings.labels);
  const driver=useRef<GameDriver|null>(null);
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
    if(!controller)return;
    setView({state:controller.state,position:controller.position()});
  },[]);

  useEffect(()=>{
    const progress=useProgress.getState();
    if(!progress.learnedKeys.length)return;
    const seed=new Uint32Array(1);
    crypto.getRandomValues(seed);
    const picker=buildPicker({learnedKeys:progress.learnedKeys,unlockedCount:progress.unlockedCount,review:progress.stats,seed:seed[0]});
    const clock=new MusicClock(()=>performance.now()/1000,()=>piano.now());
    const roundId=typeof crypto.randomUUID==="function"?crypto.randomUUID():`${Date.now()}-${seed[0]}`;
    const controller=new GameDriver(createRound(picker,{roundId}),clock,gameAudio(clock),r=>endCallback.current(r));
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
      if(e.target instanceof HTMLElement && (e.target.closest("button,input,textarea,select,a,[contenteditable=true]") || e.target.closest("[data-role='keyboard']")))return;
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
    setFingers(next);setNotice("");publish();
  },[publish]);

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
        result[midi]=catchRecord?.fromHand?.includes(midi)?"shared":"right";
      }
    }
    if(miss)for(const midi of miss.suggested)result[midi]="guide";
    return result;
  },[view,chord,fingers,current,miss]);
  const marks=useMemo(()=>{
    const result:Record<number,string>={};
    if(!chord)return result;
    for(const {midi} of fingers){const role=roleFor(chord,midi);if(role && role!=="5")result[midi]=role;}
    if(miss)for(const midi of miss.suggested)result[midi]=roleFor(chord,midi)??"";
    return result;
  },[chord,fingers,miss]);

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
  const activeBeat=phase==="playing"?Math.min(3,Math.floor(position.fraction*4)):-1;
  const currentHand=state.voicedHand;
  let action:string=GAME_T.ready;
  let feedback="";
  if(phase==="countIn")action=GAME_T.countdown;
  else if(phase==="playing") action=waiting?GAME_T.waiting:current?.caught?GAME_T.hold:GAME_T.open;
  if(miss){
    feedback=feedbackText(judge(chord,miss.attempted,miss.fromHand),chord,miss.fromHand);
  } else if(lastCatch) {
    if(!lastCatch.onTime) feedback=GAME_T.late;
    else if(lastCatch.fromHand) {
      const movement=movementText(lastCatch.fromHand,lastCatch.hand,chord,lastCatch.fromChordId?CHORDS_BY_ID.get(lastCatch.fromChordId):undefined);
      feedback=`+${lastCatch.points} · ${movement}`;
    } else feedback=`+${lastCatch.points} · ${chord.name} 맞아요.`;
  }
  if(!lastCatch && state.phase==="ready" && fingers.length===3){
    const answer=judge(chord,notesForFingers(fingers));
    if(!answer.ok)feedback=feedbackText(answer,chord);
  }
  if(current?.caught && currentHand && lastCatch && currentHand.some((n,i)=>n!==lastCatch.hand[i])){
    feedback=`다시 짚었어요. ${movementText(lastCatch.hand,currentHand,chord,chord)}`;
  }

  return (
    <div className="no-touch-ui safe flex h-full shrink-0 flex-col gap-1" aria-label="보이싱 콤보 게임">
      <header className="flex h-11 shrink-0 items-center justify-between gap-2 border-b border-[var(--ink-3)] text-sm">
        <div className="whitespace-nowrap"><span className="text-xs text-[var(--muted)]">{T.time}</span> <strong className="text-xl tabular-nums">{Math.floor(seconds/60)}:{String(seconds%60).padStart(2,"0")}</strong></div>
        <div className="whitespace-nowrap"><span className="text-xs text-[var(--muted)]">{T.score}</span> <strong className="text-xl tabular-nums">{state.tally.score.toLocaleString("ko-KR")}</strong></div>
        <div className="flex items-center gap-2 whitespace-nowrap"><span className="text-xs text-[var(--muted)]">{T.combo}</span><strong className="text-xl tabular-nums text-[var(--brass-2)]">{state.tally.combo}</strong><span className="rounded bg-[var(--ink-3)] px-1.5 text-xs font-bold">×{multiplier}</span>
          <button type="button" aria-label={T.pause} disabled={phase==="paused"||phase==="ended"} onClick={()=>window.dispatchEvent(new Event("voicing-game-pause"))} className="btn !px-3 text-sm">Ⅱ</button>
        </div>
      </header>

      <section className="flex min-h-0 flex-1 flex-col justify-center gap-1 overflow-hidden">
        <div className="grid flex-1 grid-cols-[0.76fr_1.4fr_1.8fr] items-stretch gap-1.5" style={{minHeight:44,maxHeight:110}}>
          <div className="panel flex flex-col justify-center px-2 py-0.5 text-center">
            <span className="text-xs text-[var(--muted)]">{GAME_T.back}</span>
            <span className="text-sm font-bold tabular-nums">{previous?.chordId??"—"}</span>
            {previous&&<div className="mx-auto mt-0.5 w-full flex-1 min-h-2 max-h-7"><VoiceTrail state={state}/></div>}
          </div>
          <div className={`flex flex-col justify-center rounded-xl border-2 px-2 text-center ${waiting?"border-dashed border-[var(--bad)]":"border-[var(--brass)]"} bg-[var(--ink-2)]`}>
            <div className="flex items-center justify-center gap-2">
              <span className="min-w-0 text-2xl font-extrabold leading-tight text-[var(--brass-2)] sm:text-3xl">{chord.name}</span>
              {phase==="countIn"&&position.count>0&&<span className="rounded-md bg-[var(--brass)] px-1.5 text-lg font-extrabold text-[#10142a]" aria-label={`넷 세기 ${position.count}`}>{position.count}</span>}
            </div>
            <div className="flex items-center justify-center gap-2 text-xs">
              <span className="whitespace-nowrap text-[var(--muted)]">{Math.max(1,state.bar+1)} {GAME_T.bar}</span>
              <div className="flex max-w-28 flex-1 gap-0.5" aria-label={`${bars} 마디 중 ${progressBar+1}`}>
                {Array.from({length:bars},(_,i)=><span key={i} className={`h-1.5 flex-1 rounded-sm border ${waiting?"border-dashed border-[var(--bad)]":phase==="playing"&&i<=progressBar?"border-[var(--brass)] bg-[var(--brass)]":"border-[var(--muted)]"}`}/>)}
              </div>
              <div className="flex gap-0.5" aria-hidden="true">{[0,1,2,3].map(i=><span key={i} className={`h-2 w-2 rounded-full border border-[var(--brass-2)] ${i===activeBeat?"bg-[var(--brass-2)]":"bg-transparent"}`}/>)}</div>
            </div>
          </div>
          <div className="panel flex items-stretch justify-between gap-0.5 px-1 text-center">
            {future.map((entry,i)=><div key={`${entry.id}-${i}`} className="flex flex-1 flex-col justify-center border-r border-[var(--ink-3)] last:border-r-0"><span className="text-xs text-[var(--muted)]">{i===0?GAME_T.upcoming:`+${i+1}`}</span><strong className="text-sm font-bold leading-tight sm:text-base">{entry.name}</strong></div>)}
          </div>
        </div>
        <div aria-live="polite" className="min-h-[16px] shrink-0 text-center text-xs leading-[1.25] text-[var(--muted)] sm:text-sm">{notice||action}</div>
        <div aria-live="polite" className={`min-h-4 shrink-0 text-center text-xs font-semibold leading-[1.25] sm:text-sm ${waiting?"text-[var(--bad)]":"text-[var(--ok)]"}`}>{feedback||"\u00a0"}</div>
      </section>

      <div inert={phase==="paused"} className="shrink-0 rounded-t-lg bg-[#0b0e1f] p-0.5" style={{height:"clamp(132px, 45%, 300px)"}}>
        <Keyboard labels={labels} looks={looks} marks={marks} fingers={fingers} disabled={phase==="paused"||phase==="ended"} onFingersChange={handChange} onNotice={setNotice}/>
      </div>

      {phase==="paused"&&<div role="dialog" aria-modal="true" aria-label={T.pause} onKeyDown={e=>{
        if(e.key==="Tab"){e.preventDefault();(document.activeElement===resumeButton.current?quitButton:resumeButton).current?.focus();}
      }} className="absolute inset-0 z-20 flex items-center justify-center bg-[#0a0c1ae8]">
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
