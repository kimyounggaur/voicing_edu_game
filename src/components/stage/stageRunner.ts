/**
 * 무대를 언제 켜고, 언제 그리고, 언제 내릴지 정한다. three를 모르고, 판의 상태는 읽기만 한다.
 * 켜는 것은 판이 멈춰 있을 때(준비, 일시정지)만 하고, 버거워서 내리는 것은 멈춰 있을 때나 마디줄에서만 한다.
 */
import type { Finger } from "@/lib/fingers";
import type { GameDriver } from "@/lib/gameDriver";
import type { BandWatch } from "@/lib/stage/bandWatch";
import { frameQuality, limitsFor, newQuality, soundQuality, type Level, type Quality } from "@/lib/stage/quality";
import { StageClock } from "@/lib/stage/stageClock";
import { CueQueue, diffCues, stageIndex } from "@/lib/stage/stageCues";
import type { StageBox } from "@/lib/stage/stageFrame";
import type { FlatReason } from "@/lib/stage/stageGate";
import { BEATS, stageView } from "@/lib/stage/stageView";
import type { DrawLevel, EnsembleHandle, EnsembleOptions, Point } from "./draw";

/** 판이 무대에 내주는 것. 무대는 여기에 있는 것만 본다. */
export interface StageFeed {
  readonly driver: Pick<GameDriver, "state" | "timeline">;
  /** 소리 시계(초) */
  readonly now: () => number;
  readonly queue: CueQueue;
  /** 밴드가 박을 지키는지 마디마다 적은 것 */
  readonly watch: Pick<BandWatch, "take">;
  fingers: readonly Finger[];
  /** 방금 누른 건반. 무대가 꺼내 가면 빈다. */
  touches: number[];
  /** 참이면 무대가 대기열을 비운다. 비우는 곳은 늘 하나다. */
  staged: boolean;
}
export type StageMode = { mode: "3d" } | { mode: "flat"; why: FlatReason | null };
export interface StageRunnerOptions {
  feed: StageFeed;
  level: DrawLevel;
  calm: boolean;
  flare: number;
  box: () => StageBox | null;
  /** 코드와 모델을 받는다. 받는 것은 판을 방해하지 않으므로 판이 흐르는 중에도 한다. */
  load: (signal: AbortSignal) => Promise<(options: Omit<EnsembleOptions, "model">) => Promise<EnsembleHandle>>;
  onMode: (mode: StageMode) => void;
  onAnchors: (anchors: { pop: Point; gate: Point }) => void;
  onLevel: (level: Level) => void;
  raf: (tick: (ts: number) => void) => number;
  cancelRaf: (id: number) => void;
  /** 화면 시계(ms) */
  perf: () => number;
  wait: (run: () => void, ms: number) => void;
}
export interface StageRunner { relayout(): void; setCalm(calm: boolean): void; stop(): void; readonly handle: EnsembleHandle | null; readonly quality: Quality }

/** 빈 화면의 갱신 간격을 재는 횟수 */
export const BLANK_FRAMES = 24;
/** 일시정지 뒤 무대가 제자리를 찾는 데 주는 시간(초). 그 뒤에는 그리지 않는다. */
export const SETTLE_SEC = 0.8;
const aborted = () => new DOMException("무대를 떠났다", "AbortError");

export function runStage(options: StageRunnerOptions): StageRunner {
  const { feed, raf, cancelRaf, perf, wait } = options;
  const abort = new AbortController();
  const visual = new StageClock(() => perf() / 1000, feed.now);
  let handle: EnsembleHandle | null = null, quality = newQuality(options.level), calm = options.calm;
  let on = false, falling = false, frame = 0, odd = false, bar: number | null = null;
  let lastTs = 0, last = 0, pausedAt: number | null = null, seen = feed.driver.state;

  const phase = () => feed.driver.state.phase;
  const still = () => phase() === "ready" || phase() === "paused";
  const step = () => new Promise<void>((ok, no) => {
    const look = () => { if (abort.signal.aborted) no(aborted()); else if (still()) ok(); else wait(look, 200); };
    wait(look, 0);
  });
  const blank = () => new Promise<number[]>((ok, no) => {
    const gaps: number[] = [];
    let before = 0;
    const look = (ts: number) => {
      if (abort.signal.aborted) { no(aborted()); return; }
      if (before) gaps.push(ts - before);
      before = ts;
      if (gaps.length < BLANK_FRAMES) frame = raf(look); else ok(gaps);
    };
    frame = raf(look);
  });

  const relayout = () => {
    const box = handle && options.box();
    if (!handle || !box) return;
    handle.layout(box);
    options.onAnchors(handle.anchors());
  };
  /** 3D를 그만둔다. 치우는 일은 판이 멈출 때로 미룬다. 버거운 기기에서 마디줄을 더 밀지 않으려는 것이다. */
  const leave = (why: FlatReason) => {
    if (abort.signal.aborted) return;
    on = false; feed.staged = false; cancelRaf(frame);
    options.onMode({ mode: "flat", why });
    const old = handle;
    if (old) void step().then(() => { if (handle === old) { handle = null; old.dispose(); } }, () => {});
  };
  const judge = (next: Quality) => {
    if (next === quality) return;
    const before = quality.level;
    quality = next;
    if (next.level === before) return;
    options.onLevel(next.level);
    if (next.level === "flat") falling = true; else handle?.setLevel(next.level);
  };

  const tick = (ts: number) => {
    frame = raf(tick);
    const gap = ts - lastTs;
    lastTs = ts;
    if (!handle) return;
    const { state, timeline } = feed.driver, now = perf() / 1000;
    // 준비 화면에서도 본다. 음악이 시작되기 전에 버거운 기기를 알아채려는 것이다.
    if (state.phase !== "paused" && !falling) judge(frameQuality(quality, gap));
    pausedAt = state.phase === "paused" ? pausedAt ?? now : null;
    if (pausedAt !== null && now - pausedAt > SETTLE_SEC) { last = now; return; }
    // '절약'과 준비 화면에서는 두 번에 한 번만 그려 열을 줄인다.
    odd = !odd;
    const paint = !((quality.level === 0 || state.phase === "ready") && odd && gap < 25);
    const dt = Math.min(Math.max(now - last, 0), 0.1);
    last = now;
    const cues = feed.queue.due(feed.now());
    let record;
    if (state !== seen) {
      const more = diffCues(seen, state, now);
      seen = state;
      cues.push(...more);
      if (more.some((c) => c.type === "catch" || c.type === "miss")) record = state;
    }
    const view = stageView(state, timeline, visual.now());
    for (const report of feed.watch.take()) if (!falling) judge(soundQuality(quality, report));
    const at = Math.floor(view.flow / BEATS);
    if (falling && (still() || (bar !== null && at !== bar))) { leave("slow"); return; }
    bar = at;
    for (const midi of feed.touches.splice(0)) handle.touch(midi, now);
    handle.frame(now, dt, { cues, view, fingers: feed.fingers, beatSec: timeline.beatSec, combo: state.tally.combo, level: stageIndex(state.tally.combo), record }, paint);
  };

  void (async () => {
    try {
      const [gaps, mount] = await Promise.all([blank(), options.load(abort.signal)]);
      const limits = limitsFor(gaps);
      await step();
      const box = options.box();
      if (!box) throw new Error("무대를 놓을 자리가 없다");
      const { state } = feed.driver;
      const made = await mount({
        box, calm, flare: options.flare, level: options.level, step,
        totalBars: state.totalBars, key: (state.voicedChord ?? state.picker.queue[0]).key,
        onLost: () => leave("lost"),
      });
      if (abort.signal.aborted) { made.dispose(); return; }
      handle = made;
      quality = newQuality(options.level, limits);
      handle.setCalm(calm);
      relayout();
      seen = feed.driver.state; feed.touches.length = 0; feed.watch.take(); feed.staged = true; on = true;
      last = perf() / 1000;
      handle.frame(last, 0.016, { cues: [], view: stageView(seen, feed.driver.timeline, visual.now()), fingers: feed.fingers, beatSec: feed.driver.timeline.beatSec, combo: seen.tally.combo, level: stageIndex(seen.tally.combo), record: seen }, true);
      options.onMode({ mode: "3d" });
      frame = raf((ts) => { lastTs = ts; frame = raf(tick); });
    } catch (error) {
      if (!abort.signal.aborted) { console.warn("3D 무대를 켜지 못했습니다.", error); leave("load"); }
    }
  })();

  return {
    relayout,
    setCalm: (value) => { calm = value; handle?.setCalm(value); },
    stop: () => {
      abort.abort(); cancelRaf(frame);
      on = false; feed.staged = false;
      const old = handle;
      handle = null;
      old?.dispose();
    },
    get handle() { return on ? handle : null; },
    get quality() { return quality; },
  };
}
