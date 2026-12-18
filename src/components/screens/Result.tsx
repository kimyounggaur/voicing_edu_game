"use client";
import { useEffect, useRef, useState } from "react";
import { Keyboard, type KeyLook } from "@/components/Keyboard";
import { piano } from "@/lib/audio";
import { CONFIG } from "@/lib/config";
import { fingersForHand } from "@/lib/fingers";
import { CHORDS_BY_ID, keyLabel, roleFor, type KeyName } from "@/lib/music";
import type { Miss, RoundResult } from "@/lib/round";
import { T } from "@/lib/strings";
import { useProgress } from "@/store/progress";

export interface ResultInfo extends RoundResult {
  newKey: KeyName | null;
  newBestScore: boolean;
  newBestCombo: boolean;
  blockedByLearning: boolean;
}
export function Result({ info, onAgain, onHome, onLearn, onNextStep }: {
  info: ResultInfo; onAgain: () => void; onHome: () => void;
  onLearn: (k: KeyName) => void; onNextStep: () => void;
}) {
  const { tally, misses, newKey } = info;
  const labels = useProgress((s) => s.settings.labels);
  const unlocked = useProgress((s) => s.unlockedCount);
  const [selected, setSelected] = useState<Miss | null>(null);
  const [phase, setPhase] = useState<"before"|"after">("before");
  const timer = useRef<ReturnType<typeof setTimeout> | null>(null);
  const cancel = () => {
    if (timer.current !== null) clearTimeout(timer.current);
    timer.current = null;
    piano.cancel("result");
  };
  useEffect(() => () => { if (timer.current !== null) clearTimeout(timer.current); piano.cancel("result"); }, []);
  const show = (miss: Miss) => {
    cancel();
    piano.unlock();
    setSelected(miss);
    const previous = miss.fromHand;
    setPhase(previous ? "before" : "after");
    piano.listen(previous, miss.suggested, 0, "result");
    if (previous) timer.current = setTimeout(() => { timer.current = null; setPhase("after"); }, CONFIG.listenIntervalSec * 1000);
  };
  const pct = tally.passed ? Math.round(100*tally.onTime/tally.passed) : 0;
  const target = selected && CHORDS_BY_ID.get(selected.chordId);
  const source = selected?.link ? CHORDS_BY_ID.get(selected.link.fromId) : undefined;
  const hand = selected ? (phase === "before" && selected.fromHand ? selected.fromHand : selected.suggested) : [];
  const chord = phase === "before" ? source : target ?? undefined;
  const marks: Record<number,string> = {};
  const looks: Record<number,KeyLook> = {};
  for (const n of hand) {
    marks[n] = (chord && roleFor(chord,n)) || keyLabel(n,chord);
    looks[n] = "right";
  }
  return <main className="safe flex h-full flex-col gap-1.5">
    <header className="flex shrink-0 items-center justify-between">
      <h1 className="text-xl font-bold shrink-0">연주 결과</h1>
      <div className="flex min-w-0 items-center gap-2"><button className="min-h-11 px-2 text-xs text-[var(--brass-2)] underline" onClick={() => { cancel(); onNextStep(); }}>{T.nextStep}</button>
      <button className="btn shrink-0" type="button" onClick={() => { cancel(); onHome(); }}>{T.home}</button></div>
    </header>
    <div className="flex flex-1 min-h-0 gap-2">
      <section className="flex flex-[3] min-h-0 flex-col gap-1.5">
        <div className="min-h-0 flex-1 overflow-y-auto"><div className="panel grid grid-cols-3 gap-1 p-2 text-center">
          <div><p className="text-xs text-[var(--muted)]">{T.score}</p><strong className="break-all text-xl tabular-nums">{tally.score.toLocaleString()}</strong>{info.newBestScore && <p className="text-xs text-[var(--brass-2)]">★ {T.newBest}</p>}</div>
          <div><p className="text-xs text-[var(--muted)]">{T.bestCombo}</p><strong className="text-xl tabular-nums">{tally.bestCombo}</strong>{info.newBestCombo && <p className="text-xs text-[var(--brass-2)]">★ {T.newBest}</p>}</div>
          <div><p className="text-xs text-[var(--muted)]">제때 / 출현</p><strong className="text-xl tabular-nums">{tally.onTime}/{tally.passed}</strong><p className="text-xs">{pct}%</p></div>
          <div><p className="text-xs text-[var(--muted)]">{T.shortest}</p><strong>{tally.smooth}회</strong></div>
          <div className="col-span-2"><p className="text-xs text-[var(--muted)]">{T.movement}</p><strong>{info.moves} / {info.shortest}칸</strong></div>
        </div>
        {newKey ? <p className="mt-1 text-xs font-bold text-[var(--brass-2)]">🔓 {T.newKeyOpened(newKey)}</p> :
         <p className="mt-1 text-xs text-[var(--muted)]">{info.blockedByLearning ? T.learnFirst : unlocked === 12 ? T.allKeys : T.needMore(80)}</p>}</div>
        <div className="flex shrink-0 gap-1.5">
          {newKey && <button className="btn btn-primary flex-1" onClick={() => { cancel(); onLearn(newKey); }}>{T.goLearn(newKey)}</button>}
          <button className="btn btn-primary flex-1" onClick={() => { cancel(); onAgain(); }}>{T.oneMore}</button>
        </div>
      </section>
      <section className="flex min-w-0 flex-[2] flex-col gap-1.5">
        <h2 className="text-sm font-bold">{T.wrongList} ({misses.length})</h2>
        {!misses.length && <p className="text-sm text-[var(--muted)]">{T.noMisses}</p>}
        <div className="flex min-h-0 flex-col gap-1 overflow-y-auto">
          {misses.map(m => <button key={m.occurrence} type="button" aria-pressed={selected?.occurrence === m.occurrence} onClick={() => show(m)}
            className={`btn shrink-0 px-2 text-left text-xs ${selected?.occurrence === m.occurrence ? "btn-primary" : ""}`}>
            <span className="block">{m.firstBar + 1}마디 · {m.link ? `${m.link.fromId} → ${m.link.toId}` : `${T.firstMiss}: ${m.chordId}`}</span>
            <span className="block">♪ {T.showAnswer}</span>
          </button>)}
        </div>
        {selected && <div className="panel shrink-0 p-2 text-xs">
          <p className="font-bold">{phase === "before" ? T.beforeHand : T.hintHand}: {hand.map(n => keyLabel(n,chord)).join(" · ")}</p>
          <p className="text-[var(--muted)]">{T.attemptedHand}: {selected.attempted.map(n => keyLabel(n,target ?? undefined)).join(" · ") || "없음"}</p>
        </div>}
      </section>
    </div>
    {selected && <div className="h-[clamp(62px,26%,120px)] shrink-0" aria-label="이음 재생 건반">
      <Keyboard labels={labels} marks={marks} looks={looks} fingers={fingersForHand(hand)} disabled />
    </div>}
  </main>;
}
