"use client";
import { useCallback, useEffect, useRef, useState, type ReactNode } from "react";
import { Keyboard, type KeyLook } from "@/components/Keyboard";
import { piano } from "@/lib/audio";
import { fingersForHand, notesForFingers, type Finger } from "@/lib/fingers";
import { confirmLearn, createLearnState, editLearn, equalHand, LOCKED_FEEDBACK, CORRECT_LOCKED_FEEDBACK, stepPrompt } from "@/lib/learn";
import { keyLabel, roleFor, pitchClass, type KeyName } from "@/lib/music";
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

export function Learn({ keyName, recap = false, onDone, onBack }: { keyName: KeyName; recap?: boolean; onDone: () => void; onBack: () => void }) {
  const labels = useProgress((s) => s.settings.labels);
  const [state, setState] = useState(() => createLearnState(keyName, recap));
  const current = useRef(state);
  const [fingers, setFingers] = useState(() => fingersForHand(state.notes));
  const [notice, setNotice] = useState("");
  const finished = useRef(false);

  const changeHand = useCallback((next: Finger[], midi?: number) => {
    const before = current.current;
    if (before.status !== "solving") {
      setNotice(before.status === "assisted" ? LOCKED_FEEDBACK : CORRECT_LOCKED_FEEDBACK);
      return;
    }
    if (midi !== undefined) {
      piano.unlock();
      piano.play(midi);
    }
    const after = editLearn(before, notesForFingers(next));
    current.current = after;
    setState(after);
    setFingers(next);
    setNotice("");
  }, []);

  const sayNotice = useCallback((message: string) => {
    const phase = current.current.status;
    setNotice(phase === "assisted" ? LOCKED_FEEDBACK : phase === "correct" ? CORRECT_LOCKED_FEEDBACK : message);
  }, []);

  const confirm = useCallback(() => {
    if (finished.current) return;
    piano.unlock();
    const before = current.current;
    const after = confirmLearn(before);
    current.current = after;
    setState(after);
    setNotice("");
    // Preserve finger IDs across normal valid transitions; only programmed hand replacement allocates again.
    if (!equalHand(before.notes, after.notes)) setFingers(fingersForHand(after.notes));
    if (after.status === "complete") {
      finished.current = true;
      piano.cancel("learn");
      if (!recap) useProgress.getState().markLearned(keyName);
      onDone();
      return;
    }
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
  }, [keyName, recap, onDone]);

  const listen = useCallback(() => {
    piano.unlock();
    const now = current.current;
    piano.listen(now.steps[now.index].start, now.notes);
  }, []);
  useEffect(() => () => { piano.cancel("learn"); piano.cancel("key"); }, []);
  useEffect(() => {
    const handler = (e: KeyboardEvent) => {
      if (e.altKey || e.ctrlKey || e.metaKey || e.shiftKey || e.isComposing || e.repeat) return;
      const target = e.target as HTMLElement | null;
      if (document.querySelector('[data-screen="learn"]')?.closest("[inert]")) return;
      if (target?.closest("input,textarea,select,[contenteditable=true],dialog[open]")) return;
      if (e.key === "Enter" && !target?.closest("button,a[href],[role=button]")) {
        e.preventDefault();
        confirm();
      } else if (e.key.toLowerCase() === "l") {
        e.preventDefault();
        listen();
      }
    };
    window.addEventListener("keydown", handler);
    return () => window.removeEventListener("keydown", handler);
  }, [confirm, listen]);

  const step = state.steps[state.index];
  const accepted = state.status === "correct";
  const assisted = state.status === "assisted";
  const looks: Record<number, KeyLook> = {};
  const marks: Record<number, string> = {};
  for (const m of step.start || []) if (!state.notes.includes(m)) looks[m] = "departed";
  for (const m of state.notes) {
    looks[m] = accepted ? (step.start?.includes(m) ? "shared" : "right") : assisted ? "reveal" : "pressed";
    if (accepted) marks[m] = roleFor(step.chord, m) || "";
  }
  if (state.problemMidi !== undefined && !accepted && !assisted) looks[state.problemMidi] = "wrong";
  const feedback = notice || state.feedback || state.transition || "";
  const actualNames = accepted ? state.notes.map((m) => LEARN_TEXT.role(keyLabel(m, step.chord), roleFor(step.chord,m) || "")).join("  ·  ") : null;

  return (
    <section className="safe flex h-full min-h-0 flex-col gap-1" data-screen="learn" data-stage={state.index+1} data-learn-status={state.status}>
      <header className="flex h-[44px] shrink-0 items-center justify-between gap-2">
        <button type="button" className="btn !px-3 shrink-0" onClick={onBack}>← {T.home}</button>
        <div className="flex items-center justify-center gap-2 text-sm font-bold">
          <span>{recap ? LEARN_TEXT.recap : `${keyName}조 ${T.learn}`}</span>
          <span className="text-[var(--muted)] tabular-nums">{state.index+1}/{state.steps.length}</span>
        </div>
        <div className="flex shrink-0 gap-[3px] text-[17px]" aria-label="학습 기록">
          {state.marks.map((m,i) => <span key={i} className={`${i === state.index ? "underline underline-offset-2" : ""} ${m === "○" ? "text-[var(--muted)]" : "text-[var(--ok)]"}`} aria-label={LEARN_TEXT.progress(i+1,m)}>{m}</span>)}
        </div>
      </header>
      <div className="flex min-h-0 flex-1 items-center gap-2">
        <div className="flex min-w-0 flex-1 flex-col items-start justify-center">
          <div className="flex flex-wrap items-baseline gap-x-3">
            <h1 className="text-[clamp(24px,5vh,42px)] font-extrabold leading-tight text-[var(--ivory)]">{step.chord.name}</h1>
            {step.previousChord && <span className="text-[12px] text-[var(--muted)]">{LEARN_TEXT.from} {step.previousChord.name}</span>}
          </div>
          <p className="text-[clamp(12px,2.8vh,16px)] leading-tight text-[var(--muted)]">{actualNames || stepPrompt(step)}</p>
          <p aria-live="polite" className={`min-h-[2.4em] text-[clamp(12px,2.8vh,16px)] font-semibold leading-tight ${accepted ? "text-[var(--ok)]" : state.result && !accepted ? "text-[var(--bad)]" : "text-[var(--ivory)]"}`}>{feedback}</p>
        </div>
        <div className="flex shrink-0 flex-col items-end gap-1">
          <div className="flex gap-1">
            <LessonAction action={listen}>♪ {LEARN_TEXT.listen}</LessonAction>
            <LessonAction primary action={confirm}>{accepted ? state.index+1 === state.steps.length ? LEARN_TEXT.done : LEARN_TEXT.next : LEARN_TEXT.confirm}</LessonAction>
          </div>
          <span className="text-[12px] tabular-nums text-[var(--muted)]">{LEARN_TEXT.handCount(state.notes.length)}</span>
        </div>
      </div>
      <div className="h-[clamp(132px,45%,300px)] shrink-0 rounded-lg bg-[#0b0e1f] p-[2px]" aria-label="손가락을 놓고 옮기는 건반">
        <Keyboard looks={looks} marks={marks} labels={labels} fingers={fingers} onFingersChange={changeHand} disabled={state.status !== "solving"} onNotice={sayNotice} />
      </div>
      <p className="hidden shrink-0 text-center text-xs text-[var(--muted)] [@media(pointer:fine)]:block">{LEARN_TEXT.keyboardHelp}</p>
    </section>
  );
}
