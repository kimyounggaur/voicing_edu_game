"use client";
import { useCallback, useEffect, useMemo, useRef, useState } from "react";
import { Keyboard, type KeyLook } from "@/components/Keyboard";
import { piano } from "@/lib/audio";
import { CONFIG } from "@/lib/config";
import { trackScreen } from "@/lib/metrics";
import { SHAPE_LABEL, canonicalVoicing, problemsForKeys, type KeyName } from "@/lib/music";
import { QuestionPicker } from "@/lib/picker";
import { Round, type RoundView } from "@/lib/round";
import type { Tally } from "@/lib/score";
import { T } from "@/lib/strings";
import { learnedInOrder, useProgress } from "@/store/progress";

export interface RoundResult {
  tally: Tally;
  wrongIds: string[];
}

export function Game({ onEnd, onQuit }: { onEnd: (r: RoundResult) => void; onQuit: () => void }) {
  const labels = useProgress((s) => s.settings.labels);
  const learnedKeys = useProgress((s) => s.learnedKeys);
  const roundRef = useRef<Round | null>(null);
  const [view, setView] = useState<RoundView | null>(null);
  const endedRef = useRef(false);

  const keys: KeyName[] = useMemo(() => learnedInOrder(learnedKeys), [learnedKeys]);

  // 한 판을 만듦 (화면이 열릴 때 한 번)
  useEffect(() => {
    trackScreen("game");
    const recentKey = keys[keys.length - 1] ?? null;
    const picker = new QuestionPicker(problemsForKeys(keys), {
      recentKey,
      stats: () => useProgress.getState().stats,
      rng: Math.random,
    });
    const round = new Round(picker, (e) => {
      useProgress.getState().recordAnswer(e.problem.id, e.outcome.kind === "correct");
      if (e.outcome.kind === "correct") piano.chord(round.pressed.length ? round.pressed : canonicalVoicing(e.problem));
      else piano.chord(canonicalVoicing(e.problem));
    });
    roundRef.current = round;
    round.start(performance.now());
    let raf = 0;
    const loop = () => {
      const now = performance.now();
      round.tick(now);
      setView(round.view(now));
      if (round.phase === "ended" && !endedRef.current) {
        endedRef.current = true;
        onEnd({ tally: round.tally, wrongIds: round.wrongIds });
        return;
      }
      raf = requestAnimationFrame(loop);
    };
    raf = requestAnimationFrame(loop);

    // 전화가 오거나 다른 앱으로 나가면 자동 일시정지
    const onHide = () => {
      if (document.visibilityState === "hidden") round.pause(performance.now());
    };
    document.addEventListener("visibilitychange", onHide);
    window.addEventListener("pagehide", onHide);
    return () => {
      cancelAnimationFrame(raf);
      document.removeEventListener("visibilitychange", onHide);
      window.removeEventListener("pagehide", onHide);
    };
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, []);

  const onPress = useCallback((midi: number) => {
    const round = roundRef.current;
    if (!round || round.phase !== "question") return;
    const wasOn = round.pressed.includes(midi);
    if (!wasOn) piano.play(midi, 0.6);
    round.press(midi, performance.now());
    setView(round.view(performance.now()));
  }, []);

  const looks = useMemo(() => {
    const l: Record<number, KeyLook> = {};
    if (!view) return l;
    if (view.phase === "question") for (const m of view.pressed) l[m] = "pressed";
    // 안내 중: 정답이면 누른 자리에 ✓, 틀리면 누른 자리 ✕와 정답 자리 ●
    if (view.phase === "feedback" && view.feedback) {
      const fb = view.feedback;
      if (fb.correct) for (const m of fb.pressed) l[m] = "right";
      else {
        for (const m of fb.pressed) l[m] = "wrong";
        for (const m of canonicalVoicing(fb.problem)) l[m] = "reveal";
      }
    }
    return l;
  }, [view]);

  if (!view) return <div className="h-full" />;
  const shown = view.phase === "feedback" ? view.feedback?.problem : view.problem;
  const t = Math.ceil(view.timeLeft);
  const mm = Math.floor(t / 60);
  const ss = String(t % 60).padStart(2, "0");
  const limit = view.stage.limitSeconds;
  const bar = view.phase === "question" ? view.questionTimeLeft / limit : view.phase === "feedback" ? 0 : 1;

  const pause = () => {
    roundRef.current?.pause(performance.now());
    setView(roundRef.current!.view(performance.now()));
  };
  const resume = () => {
    piano.unlock();
    roundRef.current?.resume(performance.now());
  };

  return (
    <div className="no-touch-ui safe flex h-full flex-col">
      {/* 위쪽 띠 */}
      <div className="flex h-[13%] min-h-[40px] items-center justify-between gap-3 text-sm">
        <div className="flex items-baseline gap-2">
          <span className="text-[var(--muted)]">{T.time}</span>
          <span className={`text-2xl font-bold tabular-nums ${t <= 10 ? "text-[var(--bad)]" : ""}`}>
            {mm}:{ss}
          </span>
        </div>
        <div className="flex items-baseline gap-2">
          <span className="text-[var(--muted)]">{T.score}</span>
          <span className="text-2xl font-bold tabular-nums">{view.tally.score.toLocaleString("ko-KR")}</span>
        </div>
        <div className="flex items-center gap-3">
          <div className="flex items-baseline gap-1">
            <span className="text-[var(--muted)]">{T.combo}</span>
            <span className="text-2xl font-bold tabular-nums text-[var(--brass-2)]">{view.tally.combo}</span>
            <span className="rounded-md bg-[var(--ink-3)] px-1.5 text-xs font-bold">×{view.stage.multiplier}</span>
          </div>
          <button type="button" className="btn !min-h-[40px] !px-3" onClick={pause} aria-label={T.pause}>
            ❚❚
          </button>
        </div>
      </div>

      {/* 가운데: 코드 이름, 모양, 제한 시간 막대 */}
      <div className="relative flex flex-1 flex-col items-center justify-center gap-1">
        {view.phase === "countdown" && (
          <div key={Math.ceil(view.countdownLeft)} className="pop text-6xl font-extrabold text-[var(--brass-2)]">
            {Math.max(1, Math.ceil(view.countdownLeft))}
          </div>
        )}
        {(view.phase === "question" || view.phase === "feedback") && shown && (
          <>
            <div className="flex items-baseline gap-4">
              <span className="text-5xl font-extrabold tracking-tight">{shown.chord.name}</span>
              <span className="rounded-lg bg-[var(--ink-3)] px-3 py-1 text-xl font-bold text-[var(--brass-2)]">
                {SHAPE_LABEL[shown.shape]}
              </span>
              {view.phase === "feedback" && view.feedback && (
                <span
                  className={`pop text-2xl font-extrabold ${view.feedback.correct ? "text-[var(--ok)]" : "text-[var(--bad)]"}`}
                >
                  {view.feedback.correct ? `✓ ${T.correct}` : view.feedback.outcome === "timeout" ? `⏱ ${T.timeout}` : `✕ ${T.wrong}`}
                </span>
              )}
            </div>
            <div className="mt-2 h-2 w-[min(60%,420px)] overflow-hidden rounded-full bg-[var(--ink-3)]">
              <div
                className={`h-full rounded-full ${bar < 0.3 ? "bg-[var(--bad)]" : "bg-[var(--brass)]"}`}
                style={{ width: `${Math.max(0, Math.min(1, bar)) * 100}%` }}
              />
            </div>
          </>
        )}
      </div>

      {/* 아래쪽: 건반 */}
      <div className="h-[50%] rounded-t-lg bg-[#0b0e1f] p-[2px]">
        <Keyboard
          looks={looks}
          labels={labels}
          disabled={view.phase !== "question"}
          onPress={onPress}
        />
      </div>

      {view.phase === "paused" && (
        <div className="absolute inset-0 z-10 flex items-center justify-center bg-[rgba(10,12,26,0.92)]">
          <div className="panel flex w-[min(420px,80%)] flex-col gap-3 p-5 text-center">
            <div className="text-xl font-bold">{T.pause}</div>
            <button type="button" className="btn btn-primary" onClick={resume}>
              {T.resume}
            </button>
            <button type="button" className="btn" onClick={onQuit}>
              {T.quit}
            </button>
            <p className="text-xs text-[var(--muted)]">{T.quitNote}</p>
          </div>
        </div>
      )}
    </div>
  );
}

export const ROUND_SECONDS = CONFIG.roundSeconds;
