"use client";
import { isIOS, piano } from "@/lib/audio";
import { KEY_ORDER, type KeyName } from "@/lib/music";
import { T } from "@/lib/strings";
import { reviewCount, useProgress } from "@/store/progress";

/** 홈 (설계서 3장) */
export function Home({
  onStart,
  onLearn,
  onSettings,
}: {
  onStart: () => void;
  onLearn: (k: KeyName) => void;
  onSettings: () => void;
}) {
  const unlockedCount = useProgress((s) => s.unlockedCount);
  const learned = useProgress((s) => s.learnedKeys);
  const bestScore = useProgress((s) => s.bestScore);
  const bestCombo = useProgress((s) => s.bestCombo);
  const stats = useProgress((s) => s.stats);
  const rounds = useProgress((s) => s.roundsCompleted);
  const sound = useProgress((s) => s.settings.sound);
  const review = reviewCount(stats);
  const notLearned = KEY_ORDER.slice(0, unlockedCount).find((k) => !learned.includes(k));
  const canPlay = learned.length > 0;

  return (
    <div className="safe flex h-full gap-4 overflow-y-auto">
      <div className="flex min-w-0 flex-1 flex-col justify-center gap-3">
        <div className="flex items-center justify-between">
          <h1 className="text-3xl font-extrabold text-[var(--brass-2)]">{T.appName}</h1>
          <button type="button" className="btn !min-h-[40px]" onClick={onSettings}>
            ⚙ {T.settings}
          </button>
        </div>
        <div className="text-sm text-[var(--muted)]">
          {T.keysOpen(unlockedCount)} · 조를 누르면 배우기를 다시 볼 수 있어요
        </div>
        <div className="grid grid-cols-6 gap-2">
          {KEY_ORDER.map((k, i) => {
            const open = i < unlockedCount;
            const done = learned.includes(k);
            return (
              <button
                key={k}
                type="button"
                disabled={!open}
                onClick={() => {
                  piano.unlock();
                  onLearn(k);
                }}
                className={`flex h-11 items-center justify-center rounded-lg text-lg font-bold ${
                  !open
                    ? "bg-[var(--ink-2)] text-[#4a5070]"
                    : done
                      ? "bg-[var(--ink-3)] text-[var(--ivory)]"
                      : "bg-[var(--brass)] text-[#1b1405]"
                }`}
                aria-label={`${k}조 ${open ? (done ? "배움" : "새로 열림") : "잠김"}`}
              >
                {open ? k : "🔒"}
                {open && !done && <span className="ml-1 text-xs">NEW</span>}
              </button>
            );
          })}
        </div>
      </div>
      <div className="flex w-[38%] flex-col justify-center gap-3">
        <div className="panel grid grid-cols-3 gap-2 p-3 text-center">
          <div>
            <div className="text-xs text-[var(--muted)]">{T.bestScore}</div>
            <div className="text-xl font-extrabold">{bestScore.toLocaleString()}</div>
          </div>
          <div>
            <div className="text-xs text-[var(--muted)]">{T.bestCombo}</div>
            <div className="text-xl font-extrabold">{bestCombo}</div>
          </div>
          <div>
            <div className="text-xs text-[var(--muted)]">{T.review}</div>
            <div className="text-xl font-extrabold">{review}</div>
          </div>
        </div>
        {notLearned ? (
          <button
            type="button"
            className="btn btn-primary"
            onClick={() => {
              piano.unlock();
              onLearn(notLearned);
            }}
          >
            {T.learnNewKey(notLearned)}
          </button>
        ) : null}
        <button
          type="button"
          className={`btn ${notLearned ? "" : "btn-primary"} !min-h-[60px] text-xl`}
          disabled={!canPlay}
          onClick={() => {
            piano.unlock();
            onStart();
          }}
        >
          ▶ {T.start} (3분)
        </button>
        {sound && rounds === 0 && isIOS() && <p className="text-xs text-[var(--muted)]">{T.muteHint}</p>}
      </div>
    </div>
  );
}
