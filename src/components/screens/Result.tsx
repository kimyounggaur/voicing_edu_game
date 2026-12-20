"use client";
import { useState } from "react";
import { Review } from "@/components/screens/Review";
import { roundReviews, reviewTitle } from "@/lib/reviewSession";
import type { KeyName } from "@/lib/music";
import type { RoundResult } from "@/lib/round";
import { T } from "@/lib/strings";
import { useProgress } from "@/store/progress";

export interface ResultInfo extends RoundResult {
  newKey: KeyName | null;
  newBestScore: boolean;
  newBestCombo: boolean;
  blockedByLearning: boolean;
}
export function Result({info,onAgain,onHome,onLearn,onNextStep,onRulebook}:{
  info:ResultInfo;onAgain:()=>void;onHome:()=>void;onLearn:(k:KeyName)=>void;onNextStep:()=>void;onRulebook?:()=>void;
}){
  const {tally,misses,newKey}=info;
  const unlocked=useProgress(s=>s.unlockedCount);
  const problems=roundReviews(info.roundId,misses);
  const [selectedId,setSelectedId]=useState(()=>problems.find(p=>p.source)?.id??problems[0]?.id??"");
  const [reviewOpen,setReviewOpen]=useState(false);
  const selected=problems.find(p=>p.id===selectedId);
  const next=selected?problems[problems.indexOf(selected)+1]:undefined;
  const pct=tally.passed?Math.round(100*tally.onTime/tally.passed):0;
  if(reviewOpen && selected) return <Review key={selected.id} problem={selected} onBack={()=>setReviewOpen(false)}
    onNext={next?()=>setSelectedId(next.id):undefined}/>;
  return <main className="safe flex h-full min-h-0 flex-col gap-2">
    <header className="flex shrink-0 items-center justify-between">
      <h1 className="text-xl font-bold">합주 결과</h1>
      <div className="flex gap-2">{onRulebook&&<button type="button" className="btn" onClick={onRulebook}>룰북</button>}<button type="button" className="btn" onClick={onHome}>{T.home}</button></div>
    </header>
    <div className="flex min-h-0 flex-1 gap-2">
      <section className="flex min-h-0 flex-[3] flex-col gap-2">
        <div className="min-h-0 flex-1 overflow-y-auto">
          <div className="panel grid grid-cols-2 gap-2 p-3 text-center sm:grid-cols-3">
            <div className="col-span-2 text-left sm:col-span-3">
              <p className="text-xs text-[var(--muted)]">제때 잡은 코드 / 전체 출현</p>
              <strong className="text-3xl font-bold tabular-nums text-[var(--ok)]">{tally.onTime}/{tally.passed}</strong>
              <span className="ml-3 text-sm"> {pct}% · 기준 80%</span>
              <div className="mt-1 h-2 overflow-hidden rounded-full bg-[var(--ink-3)]" role="progressbar" aria-label="제때 잡은 코드 비율" aria-valuenow={pct} aria-valuemin={0} aria-valuemax={100}><div className="h-full rounded-full bg-[var(--ok)]" style={{width:`${pct}%`}}/></div>
            </div>
            <div><p className="text-xs text-[var(--muted)]">{T.score}</p><strong className="text-xl tabular-nums">{tally.score.toLocaleString()}</strong>{info.newBestScore&&<p className="text-xs text-[var(--brass-2)]">★ {T.newBest}</p>}</div>
            <div><p className="text-xs text-[var(--muted)]">{T.bestCombo}</p><strong className="text-xl tabular-nums">{tally.bestCombo}</strong>{info.newBestCombo&&<p className="text-xs text-[var(--brass-2)]">★ {T.newBest}</p>}</div>
            <div><p className="text-xs text-[var(--muted)]">최단 이음</p><strong>{tally.smooth}회</strong></div>
            <div className="col-span-2 sm:col-span-3 rounded-lg bg-[var(--ink)] p-2 text-left text-xs">
              <p><strong>실제 이동</strong> {info.moves==null?"기록 없음":`${info.moves}칸`} · <strong>한 판 최소</strong> {info.shortest==null?"기록 없음":`${info.shortest}칸`}</p>
              <p className="text-[var(--muted)]">실제는 중간 재배치 포함 · 최소는 시작 손이 자유로운 전체 코드열 기준</p>
            </div>
          </div>
          {newKey?<p className="mt-1 font-bold text-sm text-[var(--brass-2)]">{T.newKeyOpened(newKey)}</p>:
            <p className="mt-1 text-xs text-[var(--muted)]">{info.blockedByLearning?T.learnFirst:unlocked===12?T.allKeys:T.needMore(80)}</p>}
        </div>
        <div className="flex shrink-0 gap-2">
          {newKey && <button className={`btn ${selected?"":"btn-primary"} flex-1 px-2 text-sm`} onClick={()=>onLearn(newKey)}>{T.goLearn(newKey)}</button>}
          <button className={`btn ${selected||newKey?"":"btn-primary"} flex-1 px-2 text-sm`} onClick={onAgain}>{T.oneMore}</button>
        </div>
      </section>
      <section className="min-h-0 flex min-w-0 flex-[2] flex-col gap-2" aria-label="놓친 이음">
        <h2 className="text-sm font-bold">이번 판에 놓친 이음 ({misses.length})</h2>
        {!problems.length ? <p className="text-sm text-[var(--muted)]">이번 판에 놓친 이음이 없어요.</p>:
          <>
            <div className="flex min-h-0 flex-1 flex-col gap-1 overflow-y-auto">
              {problems.map(p=><button key={p.id} type="button" aria-pressed={selectedId===p.id}
                onClick={()=>setSelectedId(p.id)} className={`btn shrink-0 px-2 text-left text-sm ${selectedId===p.id?"ring-2 ring-inset ring-[var(--brass)]":""}`}>
                <span className="block text-xs">{p.kind==="round"?`${p.firstBar+1}마디 · `:""}{p.source?"이음":"첫 코드"}</span>
                <strong>{reviewTitle(p)}</strong>
              </button>)}
            </div>
            {selected&&<button type="button" className="btn btn-primary shrink-0 px-2" onClick={()=>setReviewOpen(true)}>{selected.target.name} 다시 짚기</button>}
          </>}
        <button className="text-xs text-left min-h-11 text-[var(--brass-2)] underline" onClick={onNextStep}>{T.nextStep}</button>
      </section>
    </div>
  </main>;
}
