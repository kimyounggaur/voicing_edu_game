"use client";
import { useMemo, useState } from "react";
import { Keyboard, type KeyLook } from "@/components/Keyboard";
import { piano } from "@/lib/audio";
import { isCorrect } from "@/lib/grade";
import { SHAPE_LABEL, canonicalVoicing, problemsForKeys, voicingNoteNames, type KeyName } from "@/lib/music";
import { T } from "@/lib/strings";
import { useProgress } from "@/store/progress";

/**
 * 새 조 배우기 (설계서 9장): 세 코드 × 두 모양 = 6단계를 시간 제한 없이.
 * 눌러야 할 건반에 불이 들어오고 음 이름이 보임.
 */
export function Learn({ keyName, onDone, onBack }: { keyName: KeyName; onDone: () => void; onBack: () => void }) {
  const labels = useProgress((s) => s.settings.labels);
  const markLearned = useProgress((s) => s.markLearned);
  const steps = useMemo(() => problemsForKeys([keyName]), [keyName]);
  const [i, setI] = useState(0);
  const [pressed, setPressed] = useState<number[]>([]);
  const [state, setState] = useState<"try" | "right" | "wrong">("try");
  const step = steps[i];
  const target = canonicalVoicing(step);
  const names = voicingNoteNames(step);

  const looks: Record<number, KeyLook> = {};
  for (const m of target) looks[m] = "guide";
  for (const m of pressed) looks[m] = state === "right" ? "right" : state === "wrong" ? "wrong" : "pressed";
  const marks: Record<number, string> = {};
  target.forEach((m, k) => (marks[m] = names[k]));

  const press = (m: number) => {
    if (state === "right") return;
    if (state === "wrong") {
      setState("try");
      setPressed([m]);
      piano.play(m);
      return;
    }
    if (pressed.includes(m)) {
      setPressed(pressed.filter((x) => x !== m));
      return;
    }
    piano.play(m);
    const next = [...pressed, m];
    setPressed(next);
    if (next.length === 3) {
      const ok = isCorrect(step, next);
      setState(ok ? "right" : "wrong");
      if (ok) piano.chord(next);
    }
  };

  const nextStep = () => {
    if (i + 1 >= steps.length) {
      markLearned(keyName);
      onDone();
      return;
    }
    setI(i + 1);
    setPressed([]);
    setState("try");
  };

  return (
    <div className="no-touch-ui safe flex h-full flex-col">
      <div className="flex h-[13%] min-h-[40px] items-center justify-between text-sm">
        <button type="button" className="btn !min-h-[40px]" onClick={onBack}>
          ← {T.home}
        </button>
        <div className="font-bold">
          {keyName}조 {T.learn} · {i + 1} / {steps.length}
        </div>
        <button type="button" className="btn !min-h-[40px]" onClick={() => piano.chord(target)}>
          ♪ 들어 보기
        </button>
      </div>
      <div className="flex flex-1 flex-col items-center justify-center gap-2">
        <div className="flex items-baseline gap-4">
          <span className="text-5xl font-extrabold">{step.chord.name}</span>
          <span className="rounded-lg bg-[var(--ink-3)] px-3 py-1 text-xl font-bold text-[var(--brass-2)]">
            {SHAPE_LABEL[step.shape]}
          </span>
        </div>
        <div className="text-base text-[var(--muted)]">
          아래부터 <b className="text-[var(--ivory)]">{names.join(", ")}</b> · 불이 들어온 건반 세 개를 누르세요
        </div>
        <div className="flex h-12 items-center gap-3">
          {state === "right" && (
            <>
              <span className="pop text-xl font-bold text-[var(--ok)]">✓ 잘했어요</span>
              <button type="button" className="btn btn-primary" onClick={nextStep}>
                {i + 1 >= steps.length ? "배우기 마치기" : "다음"}
              </button>
            </>
          )}
          {state === "wrong" && <span className="pop text-lg font-bold text-[var(--bad)]">✕ 다시 눌러 보세요 (다른 건반을 누르면 새로 시작해요)</span>}
        </div>
      </div>
      <div className="h-[50%] rounded-t-lg bg-[#0b0e1f] p-[2px]">
        <Keyboard looks={looks} marks={marks} labels={labels} onPress={press} />
      </div>
    </div>
  );
}
