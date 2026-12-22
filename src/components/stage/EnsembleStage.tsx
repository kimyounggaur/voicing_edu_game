"use client";
import { useEffect, useRef, useSyncExternalStore } from "react";
import "./stage.css";
import type { Level } from "@/lib/stage/quality";
import { stageBox } from "@/lib/stage/stageFrame";
import { STAGE_FLARE, stageStart } from "@/lib/stage/stageGate";
import { useStudioPrefs } from "@/store/studioPrefs";
import { runStage, type StageFeed, type StageMode, type StageRunner } from "./stageRunner";

export const STAGE_MODEL = "./studio-assets/stage/ensemble.json";
/** 앞선 판에서 내려간 화질. 앱을 닫을 때까지만 기억한다. */
let carried: Level | null = null;

const CALM = "(prefers-reduced-motion: reduce)";
function useCalm() {
  const system = useSyncExternalStore(
    (changed) => { const media = window.matchMedia(CALM); media.addEventListener("change", changed); return () => media.removeEventListener("change", changed); },
    () => window.matchMedia(CALM).matches,
    () => false,
  );
  return useStudioPrefs((s) => s.motion) === "reduced" || system;
}

/** 합주의 3D 무대. 켜지지 않아도 판은 평면 화면으로 그대로 돌아간다. */
export function EnsembleStage({ feed, onMode }: { feed: StageFeed; onMode: (mode: StageMode) => void }) {
  const host = useRef<HTMLDivElement>(null);
  const runner = useRef<StageRunner | null>(null);
  const pref = useStudioPrefs((s) => s.stage);
  const art = useStudioPrefs((s) => s.art);
  const calm = useCalm();
  const calmNow = useRef(calm);
  useEffect(() => { calmNow.current = calm; runner.current?.setCalm(calm); }, [calm]);
  useEffect(() => {
    const el = host.current, root = el?.closest<HTMLElement>(".studio-game");
    const bed = root?.querySelector<HTMLElement>(".studio-game-keyboard"), keys = bed?.querySelector<HTMLElement>('[role="group"]');
    if (!el || !root || !bed || !keys) return;
    // 점검용 빌드에서만 판과 무대의 손잡이를 내놓는다. 보통 빌드에서는 통째로 빠진다.
    if (process.env.NEXT_PUBLIC_STAGE_QA) Object.assign(window, { __feed: feed, __stage: null });
    const device = navigator as Navigator & { connection?: { saveData?: boolean }; deviceMemory?: number };
    const start = stageStart(pref, {
      art, saveData: Boolean(device.connection?.saveData), memoryGB: device.deviceMemory ?? null,
      longSide: Math.max(window.innerWidth, window.innerHeight), carried,
    });
    if ("flat" in start) { onMode({ mode: "flat", why: start.flat }); return; }
    const run = runStage({
      feed, level: start.level, calm: calmNow.current, flare: STAGE_FLARE, onMode,
      box: () => stageBox(root.getBoundingClientRect(), bed.getBoundingClientRect(), keys.getBoundingClientRect(), root.closest<HTMLElement>("[data-rotated]")?.dataset.rotated === "yes"),
      load: async (signal) => {
        const model = fetch(STAGE_MODEL, { signal }).then((res) => { if (!res.ok) throw new Error(`무대 모델 ${res.status}`); return res.text(); });
        model.catch(() => { /* 무대를 세울 때 다시 던진다 */ });
        const { mountEnsemble } = await import("./draw");
        return (options) => mountEnsemble(el, { ...options, model });
      },
      onAnchors: ({ pop, gate }) => {
        for (const [name, p] of [["pop", pop], ["gate", gate]] as const) { root.style.setProperty(`--${name}-x`, `${p.x}px`); root.style.setProperty(`--${name}-y`, `${p.y}px`); }
      },
      onLevel: (level) => { carried = level; },
      raf: (tick) => window.requestAnimationFrame(tick), cancelRaf: (id) => window.cancelAnimationFrame(id),
      perf: () => performance.now(), wait: (go, ms) => { window.setTimeout(go, ms); },
    });
    runner.current = run;
    if (process.env.NEXT_PUBLIC_STAGE_QA) Object.assign(window, { __stage: run });
    const watch = new ResizeObserver(() => run.relayout());
    watch.observe(root); watch.observe(bed);
    return () => { watch.disconnect(); run.stop(); runner.current = null; };
  }, [feed, onMode, pref, art]);
  return <div ref={host} className="studio-stage-host" aria-hidden="true" />;
}
