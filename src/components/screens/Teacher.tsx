"use client";
import { useEffect, useRef, useState } from "react";
import { Keyboard, type KeyLook } from "@/components/Keyboard";
import { VoiceRibbon } from "@/components/VoiceRibbon";
import { voiceView } from "@/lib/voiceView";
import { DEMO_TRANSITIONS, demoExample, namedHand, type DemoTransition } from "@/lib/studioDemo";
import { KEY_ORDER, type KeyName, type Shape } from "@/lib/music";
import { useDemoPlayback } from "./useDemoPlayback";

const QUESTIONS = [
  "다음 코드에서 필요한 세 음을 찾아볼까요?",
  "남은 음의 역할도 그대로인가요?",
  "거리 계산에 들어간 음은 몇 개인가요?",
] as const;

export function Teacher({ onBack }: { onBack: () => void }) {
  const [key, setKey] = useState<KeyName>("C");
  const [shape, setShape] = useState<Shape>("137");
  const [transition, setTransition] = useState<DemoTransition>(0);
  const [stage, setStage] = useState(0);
  const [repeat, setRepeat] = useState(false);
  const [large, setLarge] = useState(false);
  const ownedFullscreen = useRef<Element | null>(null);
  const { frame, play, stop } = useDemoPlayback();
  const example = demoExample(key, shape, transition);
  const { from, to, source, goal, common, rows, distance } = example;
  const looks: Record<number, KeyLook> = {};
  const marks: Record<number, string> = {};
  if (frame) {
    for (const n of frame.notes) looks[n] = "pressed";
  } else if (stage === 2) {
    for (const n of from) if (!to.includes(n)) looks[n] = "departed";
    for (const row of rows) {
      looks[row.targetMidi] = common.includes(row.targetMidi) ? "shared" : "right";
      marks[row.targetMidi] = row.targetRole === "1" ? "R" : row.targetRole + "음";
    }
  } else {
    for (const n of from) looks[n] = stage === 1 && common.includes(n) ? "shared" : "pressed";
  }
  const reset = () => { stop(); setStage(0); };
  function reveal(value: number) { stop(); setStage(value); }
  function compare(upper: boolean) {
    setStage(2);
    play([
      { notes: upper ? from.slice(1) : from, label: upper ? source.name + " · 루트 제외" : source.name },
      { notes: upper ? to.slice(1) : to, label: upper ? goal.name + " · 루트 제외" : goal.name },
    ], 900, repeat);
  }
  useEffect(() => {
    // Presentation fullscreen belongs to this view only.
    return () => { if (ownedFullscreen.current && document.fullscreenElement === ownedFullscreen.current) void document.exitFullscreen?.().catch(() => {}); };
  }, []);
  async function fullscreen() {
    if (document.fullscreenElement) {
      await document.exitFullscreen?.().catch(() => {});
      return;
    }
    setLarge(true);
    try {
      const target = document.querySelector<HTMLElement>(".logical-viewport");
      if (target?.requestFullscreen) { await target.requestFullscreen(); ownedFullscreen.current = target; }
    } catch { /* text size remains large */ }
  }

  return <section data-screen="teacher" className="safe flex h-full min-h-0 flex-col gap-1 overflow-hidden">
    <header className="flex shrink-0 items-center justify-between gap-2">
      <button className="btn !px-3" onClick={() => { stop(); onBack(); }}>← 닫기</button>
      <h1 className="text-lg font-bold text-[var(--brass-2)]">교사용 시범</h1>
      <div className="flex gap-1">
        <button className="btn !px-3" aria-pressed={large} onClick={() => setLarge(v => !v)}>큰 글자</button>
        <button className="btn !px-3" onClick={() => void fullscreen()}>전체화면</button>
      </div>
    </header>
    <div className="flex min-h-0 flex-1 gap-2">
    <div className="panel min-h-0 flex-[3] overflow-y-auto p-2 sm:p-3">
      <div className="flex flex-wrap items-baseline gap-x-4">
        <strong className={large ? "text-[clamp(30px,6vw,58px)]" : "text-[clamp(25px,5vw,42px)]"}>{source.name} <span className="text-[var(--muted)]">→</span> {goal.name}</strong>
        <span className="text-sm text-[var(--muted)]">출발: {namedHand(from, source)}</span>
      </div>
      <p className={large ? "text-xl" : "text-sm"}>{QUESTIONS[stage]}</p>
      {stage === 1 && <p className="font-bold text-[var(--ok)]">남는 음: {common.length ? namedHand(common, source) : "없음"}</p>}
      {stage === 2 && <div className="mt-2 flex flex-wrap gap-2" data-demo-revealed>
        {rows.map(row => <div key={row.sourceMidi} className={"rounded-lg border border-[var(--ink-3)] p-2 " + (row.isRoot ? "text-sky-300" : row.offset === 0 ? "text-[var(--ok)]" : "text-orange-200")}>
          <p className="text-xs">{row.isRoot ? "루트 · 거리 제외" : row.offset === 0 ? "○ 유지" : row.offset < 0 ? "↓ 내려가기" : "↑ 올라가기"}</p>
          <p className={large ? "text-xl font-bold" : "font-semibold"}>{row.sourceLabel} → {row.targetLabel}</p>
          <p className="text-xs">{row.sourceRole}음 → {row.targetRole}음 · {Math.abs(row.offset)}칸</p>
        </div>)}
        <div className="self-center text-lg font-bold text-[var(--brass-2)]">윗음 합계 {distance}칸</div>
      </div>}
      {frame && <p role="status" className="text-[var(--brass-2)]">재생: {frame.label}</p>}
    </div>
      <aside aria-label="시범 조작" className="flex min-h-0 flex-[2] flex-col gap-1 overflow-y-auto">
    <div className="flex flex-wrap items-center gap-1 text-sm">
      <label>조 <select className="btn !px-2" value={key} onChange={e => { reset(); setKey(e.target.value as KeyName); }}>{KEY_ORDER.map(k => <option key={k}>{k}</option>)}</select></label>
      <label>출발 모양 <select className="btn !px-2" value={shape} onChange={e => { reset(); setShape(e.target.value as Shape); }}><option value="137">1–3–7</option><option value="173">1–7–3</option></select></label>
      <label>진행 <select className="btn !px-2" value={transition} onChange={e => { reset(); setTransition(Number(e.target.value) as DemoTransition); }}>{DEMO_TRANSITIONS.map((name, i) => <option key={name} value={i}>{name}</option>)}</select></label>
      <button className="btn !px-3" onClick={() => { reset(); setKey(KEY_ORDER[(KEY_ORDER.indexOf(key) + 1) % KEY_ORDER.length]); }}>다른 조로</button>
    </div>
    <div className="flex flex-wrap items-center gap-1">
      <button className={"btn !px-3 "+(stage === 0 ? "btn-primary" : "")} aria-pressed={stage === 0} onClick={reset}>문제만</button>
      <button className={"btn !px-3 "+(stage === 1 ? "btn-primary" : "")} aria-pressed={stage === 1} onClick={() => reveal(1)}>남는 음</button>
      <button className={"btn !px-3 "+(stage === 2 ? "btn-primary" : "")} aria-pressed={stage === 2} onClick={() => reveal(2)}>경로 보기</button>
      <button className="btn !px-3" onClick={() => compare(false)}>전후 듣기</button>
      <button className="btn !px-3" onClick={() => compare(true)}>윗음만 듣기</button>
      <label className="flex items-center gap-1 p-2 text-sm"><input type="checkbox" checked={repeat} onChange={e => { stop(); setRepeat(e.target.checked); }}/>3회 반복</label>
      <button className="btn !px-3" disabled={!frame} onClick={stop}>정지</button>
    </div>
      </aside>
    </div>
    {stage === 2 && !frame && <div className="h-11 shrink-0 px-[2px]" aria-label="건반에 정렬된 이음 경로"><VoiceRibbon view={voiceView(from, to, source, goal)}/></div>}
    <div className="h-[clamp(115px,34%,270px)] shrink-0 rounded-xl bg-[#0b1515] p-[2px]" aria-label="시범용 건반">
      <Keyboard looks={looks} marks={marks} labels="all" chord={goal} fromChord={source} disabled />
    </div>
  </section>;
}
