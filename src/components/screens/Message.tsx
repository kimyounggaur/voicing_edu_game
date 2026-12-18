"use client";
import { useEffect } from "react";
import { trackScreen, type TrackedScreen } from "@/lib/metrics";

/** "다시 오셨네요", 다음 단계 관심 감사 화면 (설계서 13장) */
export function Message({
  screen,
  title,
  body,
  actions,
}: {
  screen: TrackedScreen;
  title: string;
  body: string;
  actions: { label: string; primary?: boolean; onClick: () => void }[];
}) {
  useEffect(() => trackScreen(screen), [screen]);
  return (
    <div className="safe flex h-full items-center justify-center">
      <div className="flex w-[min(560px,90%)] flex-col gap-4 text-center">
        <h1 className="text-3xl font-extrabold">{title}</h1>
        <p className="text-lg leading-relaxed text-[#dfe3f5]">{body}</p>
        <div className="flex justify-center gap-3">
          {actions.map((a) => (
            <button key={a.label} type="button" className={`btn ${a.primary ? "btn-primary" : ""}`} onClick={a.onClick}>
              {a.label}
            </button>
          ))}
        </div>
      </div>
    </div>
  );
}
