"use client";
import { useCallback, useEffect, useRef, useState, type ReactNode } from "react";
import { Keyboard, type KeyLook } from "@/components/Keyboard";
import { VoiceRibbon } from "@/components/VoiceRibbon";
import { voiceView } from "@/lib/voiceView";
import { restoreLesson, checkpointLesson, type LessonResume } from "@/lib/lessonResume";
import { CONFIG } from "@/lib/config";
import { piano } from "@/lib/audio";
import { fingersForHand, notesForFingers, removeFinger, type FingerId, type Finger } from "@/lib/fingers";
import { confirmLearn, editLearn, equalHand, LOCKED_FEEDBACK, CORRECT_LOCKED_FEEDBACK, stepPrompt } from "@/lib/learn";
import { keyLabel, roleFor, pitchClass, spelledName, type KeyName } from "@/lib/music";
import { LEARN_TEXT, T } from "@/lib/strings";
import { useProgress } from "@/store/progress";

/** Pointerup does the real work once. Native keyboard and AT clicks stay available. */
function LessonAction({ children, action, primary = false }: { children: ReactNode; action: () => void; primary?: boolean }) {
  const active = useRef<number | null>(null);
  return (
    <button type="button" className={`btn min-w-[52px] !px-3 shrink-0 ${primary ? "btn-primary" : ""}`}
      onPointerDown={(e) => {
        if (e.button !== 0 || active.current !== null) return;
        active.current = e.pointerId;
        try { e.currentTarget.setPointerCapture(e.pointerId); } catch {}
      }}
      onPointerCancel={(e) => { if (active.current === e.pointerId) active.current = null; }}
      onLostPointerCapture={(e) => { if (active.current === e.pointerId) active.current = null; }}
      onPointerUp={(e) => {
        if (active.current !== e.pointerId) return;
        active.current = null;
        if (e.currentTarget.contains(document.elementFromPoint(e.clientX, e.clientY))) action();
      }}
      onClick={(e) => { if (e.detail === 0) action(); }}>
      {children}
    </button>
  );
}

export function Learn({ keyName, recap = false, onDone, onBack, onRulebook, onTeacher, resume, onCheckpoint, lessonInput = "direct" }: {
  keyName: KeyName; recap?: boolean; onDone: () => void; onBack: () => void; onRulebook?:()=>void; onTeacher?:()=>void;
  resume?: LessonResume|null; onCheckpoint?: (resume:LessonResume|null)=>void; lessonInput?: "direct"|"select";
}) {
  const labels = useProgress((s) => s.settings.labels);
  const [initial] = useState(()=>restoreLesson(keyName,recap,resume));
  const [state, setState] = useState(initial.state);
  const current = useRef(state);
  const finished = useRef(false);
  const [fingers, setFingers] = useState(initial.fingers);
  const liveFingers = useRef(fingers);
  const helpUsed = useRef(initial.helpUsed);
  const [guide,setGuide] = useState(false);
  const [inputMode,setInputMode]=useState(lessonInput);
  const [selected,setSelected]=useState<FingerId>();
  const [playing,setPlaying]=useState<"from"|"to"|null>(null);
  const playbackSerial=useRef(0);
  const playbackTimers=useRef<ReturnType<typeof setTimeout>[]>([]);
  const stopPlayback=useCallback(()=>{
    playbackSerial.current++;playbackTimers.current.forEach(clearTimeout);playbackTimers.current=[];
    piano.cancel("learn");setPlaying(null);
  },[]);
  const checkpoint=useCallback(()=>{
    if (!recap && !finished.current) onCheckpoint?.(checkpointLesson(keyName,current.current,liveFingers.current,helpUsed.current));
  },[keyName,onCheckpoint,recap]);
  const checkpointRef=useRef(checkpoint);
  useEffect(()=>{checkpointRef.current=checkpoint},[checkpoint]);
  useEffect(()=>{
    const save=()=>checkpointRef.current();
    const vis=()=>{if(document.hidden)save()};
    window.addEventListener("pagehide",save); document.addEventListener("visibilitychange",vis);
    return()=>{window.removeEventListener("pagehide",save);document.removeEventListener("visibilitychange",vis)};
  },[]);
  const [notice, setNotice] = useState("");

  const changeHand = useCallback((next: Finger[], midi?: number) => {
    const before = current.current;
    if (before.status !== "solving") {
      setNotice(before.status === "assisted" ? LOCKED_FEEDBACK : CORRECT_LOCKED_FEEDBACK);
      return;
    }
    stopPlayback();
    if (midi !== undefined) {
      piano.unlock();
      piano.play(midi);
    }
    const after = editLearn(before, notesForFingers(next));
    current.current = after;
    setState(after);
    liveFingers.current=next;
    setFingers(next);
    setNotice("");
  }, [stopPlayback]);

  const sayNotice = useCallback((message: string) => {
    const phase = current.current.status;
    setNotice(phase === "assisted" ? LOCKED_FEEDBACK : phase === "correct" ? CORRECT_LOCKED_FEEDBACK : message);
  }, []);

  const confirm = useCallback(() => {
    if (finished.current || guide) return;
    stopPlayback();
    piano.unlock();
    const before = current.current;
    let after = confirmLearn(before);
    if (before.status !== "correct" && after.status === "correct" && helpUsed.current) {
      after={...after,marks:after.marks.map((m,i)=>i===after.index?"◐":m)};
    }
    if (before.status === "correct" && after.index !== before.index) {helpUsed.current=false;setSelected(undefined);}
    if (after.status === "assisted") helpUsed.current=true;
    current.current = after;
    setState(after);
    setNotice("");
    // Preserve finger IDs across normal valid transitions; only programmed hand replacement allocates again.
    if (!equalHand(before.notes, after.notes)) {
      const next=fingersForHand(after.notes);liveFingers.current=next;setFingers(next);setSelected(undefined);
    }
    if (after.status === "complete") {
      finished.current = true;
      piano.cancel("learn");
      if (!recap) { useProgress.getState().markLearned(keyName); if(useProgress.getState().learnedKeys.includes(keyName)) onCheckpoint?.(null); }
      onDone();
      return;
    }
    checkpoint();
    if (before.status !== "correct" && after.status === "correct") {
      piano.cancel("key");
      piano.signal("correct");
      const target = after.steps[after.index];
      if (!recap && target.chord.degree === "I") {
        piano.listenCycle(after.steps.slice(after.index-2, after.index+1).map(s => ({
          notes: s.answer, rootPc: pitchClass(s.chord.root),
        })));
      } else piano.listen(target.start, after.notes, 0.3);
    } else if (after.attempts > before.attempts) {
      piano.cancel("learn");
      piano.cancel("key");
      piano.signal(after.status === "assisted" ? "move" : "wrong");
    } else if (before.status === "correct") {
      piano.cancel("learn");
      piano.cancel("key");
      if (after.transitionHand) piano.listen(null, after.transitionHand);
    }
  }, [keyName, recap, onDone, onCheckpoint, checkpoint, guide, stopPlayback]);

  const listen = useCallback(async () => {
    if(playing){stopPlayback();return;}
    stopPlayback();
    const serial=playbackSerial.current;
    piano.unlock();
    const now = current.current;
    const lesson=now.steps[now.index];
    const played=guide?lesson.answer:now.notes;
    await piano.ready();
    if(serial!==playbackSerial.current)return;
    const clock=piano.listenPrepared(lesson.start,played,"learn");
    const remaining=clock?Math.max(0,clock.arrival-(piano.now()??clock.start)):lesson.start?CONFIG.listenIntervalSec:0;
    setPlaying(lesson.start?"from":"to");
    if(clock===null) setNotice("소리 없이 이음을 표시하고 있어요.");
    if(lesson.start) playbackTimers.current.push(setTimeout(()=>{if(serial===playbackSerial.current)setPlaying("to")},remaining*1000));
    playbackTimers.current.push(setTimeout(()=>{if(serial===playbackSerial.current)setPlaying(null)},(remaining+.85)*1000));
  }, [guide, playing, stopPlayback]);
  const reveal=()=>{
    if(current.current.status!=="solving"||current.current.attempts<1)return;
    stopPlayback();helpUsed.current=true;setGuide(true);setNotice("");checkpoint();
  };
  const closeGuide=useCallback(()=>{stopPlayback();setGuide(false)},[stopPlayback]);
  useEffect(() => () => {
    playbackSerial.current++;playbackTimers.current.forEach(clearTimeout);piano.cancel("learn");piano.cancel("key");
  }, []);
  useEffect(()=>{
    const hidden=()=>{if(document.hidden)stopPlayback()};
    document.addEventListener("visibilitychange",hidden);window.addEventListener("voicing-pause",stopPlayback);
    return()=>{document.removeEventListener("visibilitychange",hidden);window.removeEventListener("voicing-pause",stopPlayback)};
  },[stopPlayback]);
  useEffect(() => {
    const handler = (e: KeyboardEvent) => {
      if (e.altKey || e.ctrlKey || e.metaKey || e.shiftKey || e.isComposing || e.repeat) return;
      const target = e.target as HTMLElement | null;
      if (document.querySelector('[data-screen="learn"]')?.closest("[inert]")) return;
      if (target?.closest("input,textarea,select,[contenteditable=true],dialog[open]")) return;
      if (e.key === "Escape" && guide) {e.preventDefault();closeGuide();return;}
      if (e.key === "Enter" && !target?.closest("button,a[href],[role=button]")) {
        e.preventDefault();
        confirm();
      } else if (e.key.toLowerCase() === "l" && !target?.closest("button,a[href],[role=button]")) {
        e.preventDefault();
        listen();
      }
    };
    window.addEventListener("keydown", handler);
    return () => window.removeEventListener("keydown", handler);
  }, [confirm, listen, guide, closeGuide]);

  const step = state.steps[state.index];
  const accepted = state.status === "correct";
  const assisted = state.status === "assisted";
  const revealed=guide||accepted||assisted;
  const visualNotes=guide?step.answer:state.notes;
  const playingSource=playing==="from"&&step.start;
  const visibleNotes=playingSource||visualNotes;
  const shownFingers=guide||playingSource?fingersForHand(visibleNotes):fingers;
  const looks: Record<number, KeyLook> = {};
  const marks: Record<number, string> = {};
  const voice = revealed ? voiceView(step.start,visualNotes,step.previousChord,step.chord):null;
  const heldSet=new Set(voice?.lines.filter(v=>v.held).map(v=>v.to));
  for (const m of step.start || []) if (!visibleNotes.includes(m)) looks[m] = "departed";
  for (const m of visibleNotes) {
    looks[m] = playingSource ? "pressed" : revealed ? (heldSet.has(m) ? "shared" : guide||assisted ? "reveal" : "right") : "pressed";
    if (revealed) marks[m] = roleFor(playingSource?(step.previousChord??step.chord):step.chord, m) || "";
  }
  if (state.problemMidi !== undefined && !revealed && !playingSource) looks[state.problemMidi] = "wrong";
  // Do not expose exact target distance or destinations before the explicit reveal.
  const result=state.result;
  const corrective = !result?.ok && result?.kind==="tone.other" && result.midi!==undefined
     ? `${keyLabel(result.midi,step.chord)}는 ${step.chord.name}의 3음이나 7음이 아니에요.`
     : !result?.ok&&result?.kind==="role.dup" ? `같은 역할이 두 개예요. ${result.missingRole}음을 찾아보세요.`
     : !result?.ok&&result?.kind==="root.missing" ? `루트 ${spelledName(step.chord.root)}가 필요해요.` : state.feedback;
  const feedback = notice || (guide?"추천 자리를 살펴보고 직접 짚기로 돌아가요.":corrective) || state.transition || "";
  const actualNames = revealed ? visualNotes.map((m) => LEARN_TEXT.role(keyLabel(m, step.chord), roleFor(step.chord,m) || "")).join("  ·  ") : null;
  const canGuide=!revealed&&state.attempts>0;
  const selectedLive=selected&&fingers.some(f=>f.id===selected);
  const leave=()=>{checkpoint();stopPlayback();onBack()};
  const toggleMode=()=>{stopPlayback();setInputMode(v=>v==="direct"?"select":"direct");setSelected(undefined)};
  const removeSelected=()=>{if(selected){changeHand(removeFinger(liveFingers.current,selected).fingers);setSelected(undefined);checkpoint()}};
  return (
    <section className="safe flex h-full min-h-0 flex-col gap-1" data-screen="learn" data-stage={state.index+1} data-learn-status={state.status}>
      <header className="flex h-[44px] shrink-0 items-center justify-between gap-2">
        <button type="button" className="btn !px-3 shrink-0" onClick={leave}>← {T.home}</button>
        <div className="flex items-center justify-center gap-2 text-sm font-bold">
          <span>{recap ? LEARN_TEXT.recap : `${keyName}조 ${T.learn}`}</span>
          <span className="text-[var(--muted)] tabular-nums">{state.index+1}/{state.steps.length}</span>
        </div>
        <div className="flex items-center shrink-0 gap-2">
          <div className="flex shrink-0 gap-[3px] text-[17px]" aria-label="학습 기록">
            {state.marks.map((m,i) => <span key={i} className={`${i === state.index ? "underline underline-offset-2" : ""} ${m === "○" ? "text-[var(--muted)]" : "text-[var(--ok)]"}`} aria-label={LEARN_TEXT.progress(i+1,m)}>{m}</span>)}
          </div>
          {onTeacher&&<button type="button" className="btn !px-2 text-xs" onClick={()=>{checkpoint();stopPlayback();onTeacher()}}>시범</button>}
          {onRulebook&&<button type="button" className="btn !px-2 text-xs" onClick={()=>{checkpoint();stopPlayback();onRulebook()}}>룰북</button>}
        </div>
      </header>
      <div className="flex min-h-0 flex-1 items-center gap-2">
        <div className="flex min-w-0 flex-1 flex-col items-start justify-center">
          <div className="flex flex-wrap items-baseline gap-x-3">
            {step.previousChord && <span className="text-[clamp(11px,2vw,20px)] text-[var(--muted)]">{step.previousChord.name} →</span>}
            <h1 className="font-serif text-[clamp(29px,5vw,92px)] font-extrabold leading-none text-[var(--ivory)]" style={{fontSize:"clamp(29px, min(8vw,15vh), 92px)"}}>{step.chord.name}</h1>
          </div>
          <p className="text-[clamp(12px,1.7vw,19px)] leading-tight text-[var(--muted)]">{actualNames || stepPrompt(step)}</p>
          <p aria-live="polite" className={`min-h-[1.2em] text-[clamp(12px,1.55vw,18px)] font-semibold leading-tight ${accepted ? "text-[var(--ok)]" : state.result && !accepted ? "text-[var(--bad)]" : "text-[var(--ivory)]"}`}>{feedback}</p>
        </div>
        <div className="flex shrink-0 flex-col items-end gap-1">
          <div className="flex gap-1">
            <LessonAction action={listen}>{playing?"■ 멈춤":"♪ 이음 듣기"}</LessonAction>
            {guide?<LessonAction primary action={closeGuide}>직접 짚기</LessonAction>
              :<LessonAction primary action={confirm}>{accepted ? state.index+1 === state.steps.length ? LEARN_TEXT.done : LEARN_TEXT.next : LEARN_TEXT.confirm}</LessonAction>}
          </div>
          <div className="flex gap-2 items-center text-xs">
            {canGuide&&<button type="button" className="underline underline-offset-2 text-[var(--brass-2)] min-h-6" onClick={reveal}>해설 보기</button>}
            <span className="tabular-nums text-[var(--muted)]">세 음 {state.notes.length}/3</span>
          </div>
        </div>
      </div>
      <div className="relative h-[clamp(32px,11%,86px)] shrink-0 px-[2px]">
        <VoiceRibbon view={voice}/>
        {!voice&&<div className="absolute inset-0 flex items-center justify-between gap-2 px-1 text-xs text-[var(--muted)]">
          <span>{guide?"추천 자리":inputMode==="select"?"옮길 음 선택 → 빈 건반":"빈 건반을 짚거나 음을 끌어 옮겨요."}</span>
          <div className="flex items-center gap-2">
            {inputMode==="select"&&<button type="button" disabled={!selectedLive||revealed} className="btn !min-h-8 !px-2 text-xs" onClick={removeSelected}>음 빼기</button>}
            {!revealed&&<button type="button" className="btn !min-h-8 !px-2 text-xs" onClick={toggleMode}>{inputMode==="select"?"끌어서 이동":"탭으로 이동"}</button>}
          </div>
        </div>}
      </div>
      <div className="h-[clamp(132px,43%,340px)] shrink-0 rounded-b-lg rounded-t-sm border-t-4 border-[#78523d] bg-[#17282d] p-[2px] shadow-[0_4px_0_#38271d,0_8px_10px_#0005]" aria-label="음을 놓고 옮기는 건반">
        <Keyboard looks={looks} marks={marks} labels={labels} fingers={shownFingers} chord={step.chord} fromChord={step.previousChord} onFingersChange={changeHand}
          disabled={state.status !== "solving"||guide||!!playingSource} onNotice={sayNotice} movementMode={inputMode} onSelectionChange={setSelected} onInteractionEnd={checkpoint} />
      </div>
      <p className="hidden shrink-0 text-center text-xs text-[var(--muted)] [@media(pointer:fine)]:block">{LEARN_TEXT.keyboardHelp}</p>
    </section>
  );
}
