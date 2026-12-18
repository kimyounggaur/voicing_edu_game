"use client";
import { useEffect, useMemo } from "react";
import { piano } from "@/lib/audio";
import { CONFIG } from "@/lib/config";
import { trackScreen } from "@/lib/metrics";
import { PROBLEMS_BY_ID, SHAPE_LABEL, canonicalVoicing, voicingNoteNames, type KeyName } from "@/lib/music";
import { accuracy, type Tally } from "@/lib/score";
import { T } from "@/lib/strings";

export interface ResultInfo {
  tally: Tally;
  wrongIds: string[];
  newKey: KeyName | null;
  newBestScore: boolean;
  newBestCombo: boolean;
  /** 정답률은 넘었지만 열린 조를 다 배우지 않아 새 조가 안 열렸을 때 */
  blockedByLearning: boolean;
}

/** 결과 (설계서 3장) */
export function Result({
  info,
  onAgain,
  onHome,
  onLearn,
  onNextStep,
}: {
  info: ResultInfo;
  onAgain: () => void;
  onHome: () => void;
  onLearn: (k: KeyName) => void;
  onNextStep: () => void;
}) {
  useEffect(() => trackScreen("result"), []);
  const { tally, wrongIds, newKey } = info;
  const pct = Math.round(accuracy(tally) * 100);
  const wrong = useMemo(
    () => wrongIds.map((id) => PROBLEMS_BY_ID.get(id)).filter((p) => p !== undefined),
    [wrongIds],
  );

  return (
    <div className="safe flex h-full gap-4 overflow-y-auto">
      <div className="flex flex-1 flex-col justify-center gap-3">
        <div className="grid grid-cols-3 gap-2 text-center">
          <div className="panel p-3">
            <div className="text-xs text-[var(--muted)]">{T.score}</div>
            <div className="text-3xl font-extrabold">{tally.score.toLocaleString()}</div>
            {info.newBestScore && <div className="text-xs font-bold text-[var(--brass-2)]">★ {T.newBest}</div>}
          </div>
          <div className="panel p-3">
            <div className="text-xs text-[var(--muted)]">{T.bestCombo}</div>
            <div className="text-3xl font-extrabold">{tally.bestCombo}</div>
            {info.newBestCombo && <div className="text-xs font-bold text-[var(--brass-2)]">★ {T.newBest}</div>}
          </div>
          <div className="panel p-3">
            <div className="text-xs text-[var(--muted)]">{T.accuracy}</div>
            <div className="text-3xl font-extrabold">{pct}%</div>
            <div className="text-xs text-[var(--muted)]">
              {tally.correct} / {tally.correct + tally.wrong + tally.timeout}
            </div>
          </div>
        </div>
        {newKey ? (
          <button type="button" className="btn btn-primary" onClick={() => onLearn(newKey)}>
            🔓 {T.newKeyOpened(newKey)} · {T.goLearn(newKey)}
          </button>
        ) : info.blockedByLearning ? (
          <p className="text-sm text-[var(--muted)]">{T.learnFirst}</p>
        ) : (
          <p className="text-sm text-[var(--muted)]">{T.needMore(Math.round(CONFIG.unlockAccuracy * 100))}</p>
        )}
        <div className="flex gap-2">
          <button
            type="button"
            className={`btn flex-1 ${newKey ? "" : "btn-primary"}`}
            onClick={() => {
              piano.unlock();
              onAgain();
            }}
          >
            {T.oneMore}
          </button>
          <button type="button" className="btn flex-1" onClick={onHome}>
            {T.home}
          </button>
        </div>
        <button type="button" className="text-sm text-[var(--brass-2)] underline" onClick={onNextStep}>
          {T.nextStep}
        </button>
      </div>
      <div className="flex w-[40%] flex-col gap-2 py-2">
        <div className="text-sm font-bold">
          {T.wrongList} {wrong.length > 0 ? `(${wrong.length})` : ""}
        </div>
        {wrong.length === 0 ? (
          <p className="text-sm text-[var(--muted)]">틀린 코드가 없어요.</p>
        ) : (
          <ul className="flex flex-col gap-2 overflow-y-auto">
            {wrong.map((p) => (
              <li key={p.id}>
                <details className="panel px-3 py-2">
                  <summary className="cursor-pointer text-base font-bold">
                    {p.chord.name} <span className="text-sm text-[var(--muted)]">{SHAPE_LABEL[p.shape]}</span>
                  </summary>
                  <div className="mt-1 flex items-center justify-between gap-2 text-sm">
                    <span>아래부터 {voicingNoteNames(p).join(", ")}</span>
                    <button
                      type="button"
                      className="btn !min-h-[36px] !px-3 text-sm"
                      onClick={() => {
                        piano.unlock();
                        piano.chord(canonicalVoicing(p));
                      }}
                    >
                      ♪ 듣기
                    </button>
                  </div>
                </details>
              </li>
            ))}
          </ul>
        )}
      </div>
    </div>
  );
}
