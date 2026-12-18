"use client";
import { useState } from "react";
import { T } from "@/lib/strings";
import { useProgress, type LabelMode } from "@/store/progress";

const LABEL_OPTIONS: { value: LabelMode; label: string }[] = [
  { value: "c", label: "C에만" },
  { value: "all", label: "모든 건반" },
  { value: "none", label: "표시 안 함" },
];

/** 설정 (설계서 3장) */
export function Settings({ onBack }: { onBack: () => void }) {
  const sound = useProgress((s) => s.settings.sound);
  const labels = useProgress((s) => s.settings.labels);
  const setSound = useProgress((s) => s.setSound);
  const setLabels = useProgress((s) => s.setLabels);
  const resetAll = useProgress((s) => s.resetAll);
  const [confirm, setConfirm] = useState(false);
  const [done, setDone] = useState(false);

  return (
    <div className="safe flex h-full flex-col gap-3 overflow-y-auto">
      <div className="flex items-center justify-between">
        <h1 className="text-2xl font-extrabold">{T.settings}</h1>
        <button type="button" className="btn" onClick={onBack}>
          ← {T.home}
        </button>
      </div>
      <div className="grid grid-cols-2 gap-3">
        <section className="panel flex flex-col gap-2 p-3">
          <div className="font-bold">소리</div>
          <div className="flex gap-2">
            {[true, false].map((v) => (
              <button
                key={String(v)}
                type="button"
                className={`btn flex-1 ${sound === v ? "btn-primary" : ""}`}
                aria-pressed={sound === v}
                onClick={() => setSound(v)}
              >
                {v ? "켜기" : "끄기"}
              </button>
            ))}
          </div>
          <p className="text-xs text-[var(--muted)]">{T.muteHint}</p>
        </section>
        <section className="panel flex flex-col gap-2 p-3">
          <div className="font-bold">건반 음 이름 표시</div>
          <div className="flex gap-2">
            {LABEL_OPTIONS.map((o) => (
              <button
                key={o.value}
                type="button"
                className={`btn flex-1 !px-2 text-sm ${labels === o.value ? "btn-primary" : ""}`}
                aria-pressed={labels === o.value}
                onClick={() => setLabels(o.value)}
              >
                {o.label}
              </button>
            ))}
          </div>
        </section>
        <section className="panel flex flex-col gap-2 p-3">
          <div className="font-bold">기록 지우기</div>
          {done ? (
            <p className="text-sm">기록을 지웠어요. C조부터 다시 시작해요.</p>
          ) : confirm ? (
            <>
              <p className="text-sm">열린 조, 점수, 복습 목록이 모두 지워지고 되돌릴 수 없어요.</p>
              <div className="flex gap-2">
                <button
                  type="button"
                  className="btn flex-1 bg-[var(--bad)] text-[#2a0905]"
                  onClick={() => {
                    resetAll();
                    setConfirm(false);
                    setDone(true);
                  }}
                >
                  지우기
                </button>
                <button type="button" className="btn flex-1" onClick={() => setConfirm(false)}>
                  취소
                </button>
              </div>
            </>
          ) : (
            <button type="button" className="btn" onClick={() => setConfirm(true)}>
              기록 지우기…
            </button>
          )}
        </section>
        <section className="panel flex flex-col gap-1 p-3 text-xs leading-relaxed text-[var(--muted)]">
          <div className="text-base font-bold text-[var(--ivory)]">앱 정보</div>
          <p>
            피아노 소리: Salamander Grand Piano V3, Alexander Holm, CC BY 3.0
            (creativecommons.org/licenses/by/3.0). 음 11개를 골라 3초로 자르고 MP3로 바꾼 뒤 RMS가 큰 채널을 선택하고 음량을 정규화했어요. 베이스와 드럼은 합성음이에요.
          </p>
          <p>
            개인정보: 열린 조, 배운 조, 최고 점수·콤보, 최근 20판, 이음 복습, 설정을 이 브라우저에만 저장하고 외부로 보내지 않아요. 로그인은 없어요. 위 기록 지우기 버튼으로 삭제할 수 있어요. 브라우저 삭제·저장 거부 등으로 기록이 사라질 수 있어요. iOS 홈 화면 앱과 Safari의 기록은 다를 수 있어요.
          </p>
          <p>{T.appName} · 첫 버전 미리보기</p>
        </section>
      </div>
    </div>
  );
}
