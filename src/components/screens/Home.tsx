"use client";
import { isIOS } from "@/lib/audio";
import { KEY_ORDER, type KeyName } from "@/lib/music";
import { T } from "@/lib/strings";
import { reviewCount, useProgress } from "@/store/progress";

export function Home({ onStart, onLearn, onRecap, onSettings }: {
  onStart: () => void; onLearn: (k: KeyName) => void; onRecap: () => void; onSettings: () => void;
}) {
  const unlockedCount = useProgress((s) => s.unlockedCount);
  const learned = useProgress((s) => s.learnedKeys);
  const bestScore = useProgress((s) => s.bestScore);
  const bestCombo = useProgress((s) => s.bestCombo);
  const stats = useProgress((s) => s.stats);
  const rounds = useProgress((s) => s.roundsCompleted);
  const sound = useProgress((s) => s.settings.sound);
  const notLearned = KEY_ORDER.slice(0, unlockedCount).find((k) => !learned.includes(k));
  const canPlay = learned.length > 0;
  return <main className="safe flex h-full flex-col gap-2">
    <header className="flex shrink-0 items-center justify-between gap-2">
      <div><h1 className="text-2xl font-extrabold text-[var(--brass-2)]">{T.appName}</h1>
      <p className="text-xs text-[var(--muted)]">ii–V–I · {T.keysOpen(unlockedCount)}</p></div>
      <button type="button" className="btn" onClick={onSettings}>⚙ {T.settings}</button>
    </header>
    <div className="flex min-h-0 flex-1 gap-3 overflow-y-auto">
      <section className="flex min-w-0 flex-[3] flex-col gap-2">
        <p className="text-xs text-[var(--muted)]">{T.keysHint}</p>
        <div className="grid grid-cols-4 gap-1.5 md:grid-cols-6">
          {KEY_ORDER.map((k,i) => {
            const open=i<unlockedCount, done=learned.includes(k);
            return <button key={k} type="button" disabled={!open} onClick={() => onLearn(k)}
              className={`rounded-lg border px-1 min-h-11 font-bold leading-tight ${!open ? "border-[var(--ink-3)] bg-[var(--ink-2)] text-[var(--muted)]" : done ? "border-[var(--ok)] bg-[var(--ink-3)]" : "border-[var(--brass)] bg-[var(--brass)] text-[#1b1405]"}`}
              aria-label={`${k}조 ${open ? done ? "배움" : "열림" : "잠김"}`}>
              <span className="block text-base">{k}</span>
              <span className="block text-xs">{!open ? "잠김" : done ? "✓ 배움" : "열림"}</span>
            </button>;
          })}
        </div>
        {learned.includes("B♭") && <button className="btn" onClick={onRecap}>{T.recap}</button>}
      </section>
      <section className="flex min-w-0 flex-[2] flex-col gap-2">
        <div className="panel grid grid-cols-3 gap-1 p-2 text-center">
          {[[T.bestScore,bestScore],[T.bestCombo,bestCombo],[T.review,reviewCount(stats)]].map(([label,n]) => <div key={label}><p className="text-xs text-[var(--muted)]">{label}</p><strong className="break-all text-base tabular-nums">{n.toLocaleString()}</strong></div>)}
        </div>
        {notLearned && <button className="btn btn-primary" onClick={() => onLearn(notLearned)}>{T.learnNewKey(notLearned)}</button>}
        <button className={`btn ${notLearned ? "" : "btn-primary"}`} disabled={!canPlay} onClick={onStart}>▶ {T.start} (3분)</button>
        {notLearned && canPlay && <p className="text-xs text-[var(--muted)]">{T.playExisting}</p>}
        {sound && rounds === 0 && isIOS() && <p className="text-xs text-[var(--muted)]">{T.muteHint}</p>}
      </section>
    </div>
  </main>;
}
