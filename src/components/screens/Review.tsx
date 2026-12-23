"use client";
import { useEffect, useRef, useState } from "react";
import { Keyboard, type KeyLook } from "@/components/Keyboard";
import { VoiceRibbon } from "@/components/VoiceRibbon";
import { voiceView } from "@/lib/voiceView";
import { piano } from "@/lib/audio";
import { CONFIG } from "@/lib/config";
import { notesForFingers, fingersForHand, removeFinger, type FingerId, type Finger } from "@/lib/fingers";
import { describeMovement, feedbackText } from "@/lib/grade";
import { keyLabel, roleFor, parFor, type Chord } from "@/lib/music";
import { beginReview, editReview, resetReview, updateReviewDraft, submitReview, reviewTitle, selectPracticeReviews, type ReviewProblem, type ReviewSession } from "@/lib/reviewSession";
import { useProgress } from "@/store/progress";
import { useStudioPrefs } from "@/store/studioPrefs";

type Playback = { kind: "original" | "hint" | "draft"; frame: "before" | "after"; notes: readonly number[] };
const notesText = (notes: readonly number[], chord?: Chord) => notes.map(midi => keyLabel(midi, chord)).join(" · ") || "없음";

export function Review({problem, onBack, onNext}: {problem:ReviewProblem;onBack:()=>void;onNext?:()=>void}) {
  const labels = useProgress(s=>s.settings.labels);
  const sound = useProgress(s=>s.settings.sound);
  const defaultMode=useStudioPrefs(s=>s.lessonInput);
  const [movementMode,setMovementMode]=useState(defaultMode);
  const [selection,setSelection]=useState<FingerId>();
  const [keyboardVersion,setKeyboardVersion]=useState(0);
  const [session,setSession] = useState(()=>beginReview(problem));
  const live = useRef(session);
  const [playback,setPlayback] = useState<Playback|null>(null);
  const [revealed,setRevealed] = useState(false);
  const [visualOnly,setVisualOnly] = useState(false);
  const [notice,setNotice] = useState("");
  const serial = useRef(0);
  const timers = useRef<ReturnType<typeof setTimeout>[]>([]);
  const update = (next:ReviewSession) => { live.current=next; setSession(next); };
  const stop = () => {
    serial.current++;
    timers.current.forEach(clearTimeout); timers.current=[];
    piano.cancel("result");
    setPlayback(null);
  };
  useEffect(()=>{
    const cleanup = () => {
      serial.current++;
      timers.current.forEach(clearTimeout); timers.current=[];
      piano.cancel("result");
    };
    const interrupted = () => {cleanup();setPlayback(null);};
    window.addEventListener("blur",interrupted);
    window.addEventListener("orientationchange",interrupted);
    window.addEventListener("voicing-pause",interrupted);
    document.addEventListener("visibilitychange",interrupted);
    return ()=>{
      cleanup();
      window.removeEventListener("blur",interrupted);
      window.removeEventListener("orientationchange",interrupted);
      window.removeEventListener("voicing-pause",interrupted);
      document.removeEventListener("visibilitychange",interrupted);
    };
  },[]);
  const play = async (kind:Playback["kind"]) => {
    if (playback?.kind === kind) { stop(); return; }
    const notes = kind==="original" ? problem.original : kind==="hint" ? problem.suggested : notesForFingers(live.current.draft);
    if (!notes?.length) return;
    stop();
    piano.unlock();
    const run = serial.current;
    if(kind==="hint") setRevealed(true);
    setNotice("");
    const snapshot = [...notes];
    await piano.ready();
    if(serial.current!==run) return;
    const playbackClock=piano.listenPrepared(problem.start,snapshot,"result");
    setVisualOnly(playbackClock===null);
    setPlayback({kind,frame:problem.start?"before":"after",notes:snapshot});
    const remaining = playbackClock ? Math.max(0,playbackClock.arrival-(piano.now()??playbackClock.start)) : problem.start?CONFIG.listenIntervalSec:0;
    if(problem.start) timers.current.push(setTimeout(()=>{
      if(serial.current===run) setPlayback({kind,frame:"after",notes:snapshot});
    }, remaining*1000));
    timers.current.push(setTimeout(()=>{
      if(serial.current===run) setPlayback(null);
    }, (remaining+CONFIG.listenIntervalSec)*1000));
  };
  const applyDraft = (next:Finger[], played?:number) =>{
    stop();
    setNotice("");
    update(updateReviewDraft(live.current,next));
    if(played!==undefined){piano.unlock();piano.play(played);}
  };
  const startEditing = () => { stop();setNotice(""); update(editReview(live.current)); };
  const resetKeyboard = () => {setSelection(undefined);setKeyboardVersion(v=>v+1);};
  const retry = () => { stop();setNotice("");setRevealed(false);resetKeyboard();update(resetReview(live.current,true)); };
  const submit = () => { stop();setNotice("");update(submitReview(live.current)); };
  const hidden = session.phase==="retryHidden";
  const interactive = session.phase==="edit" || hidden;
  const keyboardActive = interactive && !playback;
  const inspecting = session.phase==="inspect";
  const draft = notesForFingers(session.draft);
  const shown = playback ? playback.frame==="before" ? problem.start ?? [] : playback.notes
    : inspecting ? problem.original?.length ? problem.original : problem.start ?? [] : draft;
  const shownChord = playback?.frame==="before" || (inspecting && !problem.original?.length && !playback) ? problem.source ?? undefined : problem.target;
  const looks:Record<number,KeyLook> = {};
  const marks:Record<number,string> = {};
  if (playback) for (const midi of shown) {
    looks[midi] = playback.kind==="original" && playback.frame==="after" ? "pressed" : "right";
    if(playback.kind==="hint" || playback.frame==="before") marks[midi] = roleFor(shownChord ?? problem.target,midi) || keyLabel(midi,shownChord);
  }
  if (!hidden && !playback && revealed && session.phase!=="done") for(const midi of problem.suggested) {
    looks[midi] = draft.includes(midi) ? "shared" : "guide";
    marks[midi] = roleFor(problem.target,midi) || keyLabel(midi,problem.target);
  }
  const showMovement = revealed && !hidden && problem.start && problem.source;
  const ribbon = showMovement ? voiceView(problem.start,problem.suggested,problem.source,problem.target) : null;
  const movement = showMovement ? describeMovement(problem.start!, problem.suggested, problem.target, problem.source!) : [];
  const listening = !sound || visualOnly ? "보기" : "듣기";
  const feedback = session.grade ?
    hidden && !session.grade.ok ? "아직 코드가 완성되지 않았어요. 다시 짚어 보세요."
      : feedbackText(session.grade,problem.target,problem.start,problem.source??undefined) : "";
  const shorter = session.phase==="edit" && session.grade?.ok && session.grade.kind==="ok.far";
  return <main className="safe flex h-full min-h-0 flex-col gap-2 overflow-hidden" data-screen="review">
    <header className="flex shrink-0 items-center justify-between gap-2">
      <div>
        <p className="text-xs text-[var(--muted)]">{problem.kind==="round"?`${problem.firstBar+1}마디 · 놓친 코드`:"누적 복습 · 연습 예시"}</p>
        <h1 className="text-lg font-bold md:text-2xl">{reviewTitle(problem)}</h1>
      </div>
      <button type="button" className="btn shrink-0" onClick={()=>{stop();onBack();}}>돌아가기</button>
    </header>
    <div className="min-h-0 flex flex-1 gap-2">
      <section className="panel min-h-0 flex-[3] overflow-y-auto p-2 sm:p-3">
        {session.phase==="done" ? <div role="status">
          <h2 className="text-lg font-bold text-[var(--ok)]">혼자 이었어요!</h2>
          <p className="text-sm">{feedback}</p>
          <p className="mt-1 text-xs text-[var(--muted)]">이번 연습은 점수와 누적 복습 통계를 바꾸지 않아요.</p>
        </div> : hidden ? <>
          <h2 className="font-bold">가이드 없이 한 번 더</h2>
          <p className="text-sm">앞 손에서 {problem.target.name}으로 스스로 이어 보세요.</p>
        </> : <>
          <h2 className="font-bold">{inspecting ? "내 입력과 추천 이음" : "직접 고치기"}</h2>
          {problem.original!==null && <>
            <p className="mt-1 text-sm">내 입력: <strong>{notesText(problem.original,problem.target)}</strong></p>
            {problem.original.length===0 ? <p className="text-xs text-[var(--muted)]">첫 박에 놓인 음이 없었어요.</p> :
              problem.original.length<3 ? <p className="text-xs text-[var(--muted)]">{problem.original.length}음만 놓였어요.</p> :
                <p className="text-xs text-[var(--muted)]">첫 판정창이 닫힐 때 남은 음이에요. 실제 음원 녹음은 아니에요.</p>}
          </>}
          {problem.start && <p className="mt-1 text-sm">앞 손: {notesText(problem.start,problem.source??undefined)}</p>}
          {problem.kind==="practice" && <p className="mt-1 text-xs text-[var(--muted)]">이전 판의 오답 대신 만든 새 연습이에요.</p>}
          {!inspecting && <p className="mt-1 text-sm">편집 손: <strong>{notesText(draft,problem.target)}</strong></p>}
          {revealed && <div className="mt-2 rounded-lg border border-[var(--ink-3)] p-2 text-xs">
            <p className="font-bold text-[var(--brass-2)]">추천: {notesText(problem.suggested,problem.target)}</p>
            {showMovement && <>
              <p className="mt-1 text-sky-300">루트 {keyLabel(problem.start![0],problem.source!)} → {keyLabel(problem.suggested[0],problem.target)} (이동 합계 제외)</p>
              {movement.map((m,i)=><p key={i} className={m.distance===0?"text-[var(--ok)]":"text-[var(--voice-move)]"}>
                {m.fromName} → {m.toName} {m.distance===0?"유지":`${m.distance}칸 ${m.toMidi>m.fromMidi?"↑":"↓"}`} · {m.fromRole}음 → {m.toRole}음
              </p>)}
              <p className="font-bold">윗 두 음 최소 {parFor(problem.start!,problem.target).cost}칸</p>
            </>}
          </div>}
        </>}
        {session.phase!=="done" && <p className="mt-1 text-sm" aria-live="polite">{notice || feedback}</p>}
        {playback && <p className="mt-1 text-sm font-semibold text-[var(--brass-2)]" role="status">{playback.frame==="before"?"앞 손":playback.kind==="original"?"내 입력":playback.kind==="hint"?"추천 이음":"고친 손"} · {notesText(shown,shownChord)} {visualOnly?"(시각 비교)":""}</p>}
      </section>
      <section className="flex min-h-0 flex-[2] flex-col gap-1" aria-label="복습 조작">
        <div className="flex min-h-0 flex-1 flex-col gap-1 overflow-y-auto">
        {!hidden && session.phase!=="done" && <>
          {problem.original!==null && <button type="button" className="btn shrink-0 px-2 text-sm" disabled={!problem.original.length} onClick={()=>void play("original")}>{playback?.kind==="original"?"■ 멈춤":`A · 내 입력 ${listening}`}</button>}
          <button type="button" className="btn shrink-0 px-2 text-sm" onClick={()=>void play("hint")}>{playback?.kind==="hint"?"■ 멈춤":`${problem.original!==null?"B · ":""}추천 이음 ${listening}`}</button>
          {!inspecting && <>
            <button type="button" className="btn shrink-0 px-2 text-sm" disabled={!draft.length} onClick={()=>void play("draft")}>{playback?.kind==="draft"?"■ 멈춤":`고친 손 ${listening}`}</button>
            {shorter && <button type="button" className="btn shrink-0 px-2 text-sm" onClick={()=>void play("hint")}>더 짧게 잇기</button>}
          </>}
        </>}
        {hidden && <button type="button" className="btn shrink-0 px-2 text-sm" onClick={()=>{stop();setNotice("");resetKeyboard();update(resetReview(live.current));}}>해설로 돌아가기</button>}
        {session.phase==="done" && <>
          <button type="button" className="btn shrink-0 px-2" onClick={retry}>한 번 더</button>
        </>}
        {interactive && <>
          <div className="flex shrink-0 gap-1">
            <button type="button" className="btn flex-1 px-2 text-xs" onClick={()=>{stop();setNotice("");resetKeyboard();update(resetReview(live.current,hidden));}}>처음 자리</button>
            <button type="button" className="btn flex-1 px-2 text-xs" onClick={()=>{stop();resetKeyboard();setMovementMode(mode=>mode==="direct"?"select":"direct");}}>{movementMode==="direct"?"탭 이동":"끌기 이동"}</button>
          </div>
          {movementMode==="select"&&<button type="button" className="btn shrink-0 px-2 text-sm" disabled={!selection||!session.draft.some(f=>f.id===selection)} onClick={()=>{if(selection){applyDraft(removeFinger(live.current.draft,selection).fingers);resetKeyboard();}}}>음 빼기</button>}
        </>}
        </div>
        {inspecting && <button type="button" className="btn btn-primary shrink-0 px-2 text-sm" onClick={startEditing}>{problem.kind==="practice"?"직접 짚기":"직접 고치기"}</button>}
        {interactive && (!hidden && session.grade?.ok ?
          <button type="button" className="btn btn-primary shrink-0 px-2 text-sm" onClick={retry}>가이드 없이 한 번 더</button> :
          <button type="button" className="btn btn-primary shrink-0 px-2" onClick={submit}>확인</button>)}
        {session.phase==="done"&&onNext&&<button type="button" className="btn btn-primary shrink-0 px-2" onClick={()=>{stop();onNext();}}>다음 이음</button>}
      </section>
    </div>
    <div className="h-[clamp(114px,38%,296px)] shrink-0 flex flex-col" aria-label={interactive?"복습 입력 건반":"이음 재생 건반"}>
      <div className="h-9 shrink-0" aria-hidden={!ribbon}><VoiceRibbon view={ribbon}/></div>
      <div className="flex-1 min-h-0"><Keyboard key={keyboardVersion} labels={labels} marks={marks} looks={looks} chord={problem.target} fromChord={problem.source} fingers={keyboardActive?session.draft:fingersForHand(shown)}
        disabled={!keyboardActive} onFingersChange={keyboardActive?applyDraft:undefined} onNotice={keyboardActive?setNotice:undefined} movementMode={movementMode} onSelectionChange={setSelection}/></div>
    </div>
  </main>;
}

export function PracticeReview({onBack}:{onBack:()=>void}){
  const learned = useProgress(s=>s.learnedKeys);
  const unlocked = useProgress(s=>s.unlockedCount);
  const stats = useProgress(s=>s.stats);
  const [index,setIndex] = useState(0);
  const problems = selectPracticeReviews(unlocked,learned,stats);
  const problem = problems[index];
  if(!problem) return <main className="safe flex h-full flex-col items-center justify-center gap-3">
    <h1 className="text-xl font-bold">복습할 이음이 없어요</h1>
    <button type="button" className="btn btn-primary" onClick={onBack}>홈으로</button>
  </main>;
  return <Review key={problem.id} problem={problem} onBack={onBack}
    onNext={problems.length>index+1 ? ()=>setIndex(i=>i+1):undefined}/>;
}
