"use client";
import { useEffect, useState } from "react";
import { piano } from "@/lib/audio";
import { trackScreen } from "@/lib/metrics";
import { HOME_SCREEN_TIP, INTRO_SLIDES, T } from "@/lib/strings";

/** 첫 방문 소개 세 장 (설계서 9장, 가정) */
export function Intro({ onDone }: { onDone: () => void }) {
  const [i, setI] = useState(0);
  useEffect(() => trackScreen("intro"), []);
  const s = INTRO_SLIDES[i];
  const last = i === INTRO_SLIDES.length - 1;
  return (
    <div className="safe flex h-full items-center justify-center">
      <div className="flex w-[min(720px,92%)] flex-col gap-4">
        <div className="text-sm font-bold text-[var(--brass-2)]">
          {T.appName} · {i + 1} / {INTRO_SLIDES.length}
        </div>
        <h1 className="text-3xl font-extrabold leading-tight">{s.title}</h1>
        <p className="text-lg leading-relaxed text-[#dfe3f5]">{s.body}</p>
        {last && <p className="panel p-3 text-sm leading-relaxed text-[var(--muted)]">{HOME_SCREEN_TIP}</p>}
        <div className="flex gap-3">
          {i > 0 && (
            <button type="button" className="btn" onClick={() => setI(i - 1)}>
              이전
            </button>
          )}
          <button
            type="button"
            className="btn btn-primary"
            onClick={() => {
              piano.unlock();
              if (last) onDone();
              else setI(i + 1);
            }}
          >
            {last ? "C조 배우러 가기" : "다음"}
          </button>
        </div>
      </div>
    </div>
  );
}
