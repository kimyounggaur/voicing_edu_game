import { describe, expect, it } from "vitest";
import type { EnsembleHandle, EnsembleOptions } from "@/components/stage/draw";
import { runStage, SETTLE_SEC, type StageFeed, type StageMode } from "@/components/stage/stageRunner";
import { BandWatch } from "@/lib/stage/bandWatch";
import type { Level } from "@/lib/stage/quality";
import { CueQueue, tee } from "@/lib/stage/stageCues";
import { stageBox } from "@/lib/stage/stageFrame";
import { GameDriver, silentGameAudio } from "@/lib/gameDriver";
import { placements } from "@/lib/music";
import { buildPicker } from "@/lib/picker";
import { createRound } from "@/lib/round";

const rect = (left: number, top: number, width: number, height: number) => ({ left, top, width, height, right: left + width, bottom: top + height });
const flush = async () => { for (let i = 0; i < 30; i++) await Promise.resolve(); };

/** 손으로 넘기는 시계 위에서 실제 판과 가짜 무대를 돌린다 */
function bench(o: { steps?: number; fail?: boolean; level?: 0 | 1 | 2 | 3 } = {}) {
  let ms = 1000, id = 0, polling = true, gap = 1000 / 60, polled = 0, drawnAt = 0;
  const frames = new Map<number, (ts: number) => void>(), timers: { at: number; run: () => void }[] = [];
  const now = () => ms / 1000, queue = new CueQueue();
  const watch = new BandWatch((at) => Math.floor((at - driver.timeline.barAt(0)) / driver.timeline.barSec + 1e-6));
  const driver: GameDriver = new GameDriver(
    createRound(buildPicker({ learnedKeys: ["C"], unlockedCount: 1, review: {}, seed: 3 }), { roundId: "t", roundSeconds: 60 }),
    { nowSec: now }, tee(silentGameAudio, queue, now, watch), () => {},
  );
  const feed: StageFeed = { driver, now, queue, watch, fingers: [], touches: [], staged: false };
  const log = { modes: [] as (StageMode & { bar: number })[], levels: [] as { level: Level; bar: number }[], painted: 0, drawn: 0, disposed: 0, cues: [] as string[], lost: () => {} };
  const place = (): number => (now() - driver.timeline.barAt(0)) / driver.timeline.barSec;
  const mount = async ({ step, onLost }: Omit<EnsembleOptions, "model">): Promise<EnsembleHandle> => {
    try { for (let i = 0; i < (o.steps ?? 3); i++) await step(); } catch (error) { log.disposed++; throw error; }
    log.lost = onLost;
    return {
      gpu: "", layout: () => {}, setLevel: () => {}, setCalm: () => {}, touch: () => {}, dispose: () => { log.disposed++; },
      anchors: () => ({ pop: { x: 0, y: 0 }, gate: { x: 0, y: 0 } }), probe: () => ({ x: 0, y: 0 }), info: () => ({ calls: 0, triangles: 0, geometries: 0, textures: 0 }),
      frame: (_t, _dt, input, paint) => { log.drawn++; if (paint) log.painted++; log.cues.push(...input.cues.map((c) => c.type)); },
    };
  };
  const run = runStage({
    feed, level: o.level ?? 2, calm: false, flare: 1,
    box: () => stageBox(rect(0, 0, 844, 390), rect(14, 214, 816, 168), rect(17, 217, 810, 162), false),
    load: async () => { if (o.fail) throw new Error("받지 못함"); return mount; },
    onMode: (mode) => log.modes.push({ ...mode, bar: driver.timeline.running ? place() : NaN }), onAnchors: () => {}, onLevel: (level) => log.levels.push({ level, bar: place() }),
    raf: (tick) => { frames.set(++id, tick); return id; }, cancelRaf: (n) => { frames.delete(n); },
    perf: () => ms, wait: (go, wait) => { timers.push({ at: ms + wait, run: go }); },
  });
  const go = async (sec: number, each?: () => void) => {
    const end = ms + sec * 1000;
    while (ms < end) {
      // 규칙은 25ms마다, 그림은 gap마다 돈다. 그림이 느려도 규칙이 따라 느려지지는 않게 둔다.
      ms = Math.min(polled + 25 > ms ? polled + 25 : ms + 1, drawnAt + gap > ms ? drawnAt + gap : ms + 1);
      for (const t of timers.filter((x) => x.at <= ms)) { timers.splice(timers.indexOf(t), 1); t.run(); }
      if (ms - polled >= 25 - 1e-6) { polled = ms; if (polling) driver.poll(); }
      if (ms - drawnAt >= gap - 1e-6) { drawnAt = ms; const due = [...frames.values()]; frames.clear(); for (const tick of due) tick(ms); }
      await flush();
      each?.();
    }
  };
  const begin = () => driver.hand([...placements(driver.state.picker.queue[0])[0].notes]);
  return { driver, feed, log, run, go, begin, set gap(v: number) { gap = v; }, set polling(v: boolean) { polling = v; } };
}
const error = console.warn;

describe("무대를 켜고 내리는 때", () => {
  it("준비 화면에서 다 세우면 3D로 바꾸고 대기열을 넘겨받는다", async () => {
    const b = bench();
    await b.go(1);
    expect(b.log.modes.map((m) => m.mode)).toEqual(["3d"]);
    expect(b.feed.staged).toBe(true);
    b.begin();
    await b.go(6);
    expect(b.log.cues.filter((c) => c === "count")).toHaveLength(4);
    expect(b.log.cues).toContain("catch");
    b.run.stop();
    expect(b.log.disposed).toBe(1);
    expect(b.feed.staged).toBe(false);
    b.log.lost();
    expect(b.log.modes).toHaveLength(1);
  });

  it("다 세우기 전에 판이 시작되면 평면으로 가고, 일시정지에서 켠다", async () => {
    const b = bench({ steps: 40 });
    await b.go(0.6);
    b.begin();
    await b.go(9);
    expect(b.log.modes).toEqual([]);
    b.driver.pause();
    await b.go(2);
    expect(b.log.modes.map((m) => m.mode)).toEqual(["3d"]);
    b.driver.resume();
    const before = b.log.painted;
    await b.go(2);
    expect(b.log.painted).toBeGreaterThan(before + 60);
    b.run.stop();
  });

  it("받지 못하면 평면으로 남는다", async () => {
    let said = 0;
    console.warn = () => { said++; };
    const b = bench({ fail: true });
    await b.go(1);
    console.warn = error;
    expect(said).toBe(1);
    expect(b.log.modes).toMatchObject([{ mode: "flat", why: "load" }]);
    expect(b.feed.staged).toBe(false);
    b.run.stop();
  });

  it("그림 장치가 끊기면 그 자리에서 평면이 되고, 치우는 일은 판이 멈출 때 한 번만 한다", async () => {
    const b = bench();
    await b.go(1);
    b.begin();
    await b.go(5.3);
    b.log.lost();
    expect(b.log.modes.at(-1)).toMatchObject({ mode: "flat", why: "lost" });
    expect(b.feed.staged).toBe(false);
    const drawn = b.log.drawn;
    await b.go(2);
    expect(b.log.drawn).toBe(drawn);
    expect(b.log.disposed).toBe(0);
    b.driver.pause();
    await b.go(0.5);
    expect(b.log.disposed).toBe(1);
    b.run.stop();
    expect(b.log.disposed).toBe(1);
  });

  it("버거우면 화질을 내리다가 마디줄에서만 평면이 된다", async () => {
    const b = bench();
    await b.go(1);
    b.begin();
    await b.go(4);
    b.gap = 66;
    await b.go(20);
    expect(b.log.levels.map((l) => l.level)).toEqual([1, 0, "flat"]);
    const end = b.log.modes.at(-1)!, fell = b.log.levels.at(-1)!.bar;
    expect(end).toMatchObject({ mode: "flat", why: "slow" });
    // 내리기로 정한 때는 마디 가운데이고, 바뀐 때는 바로 다음 마디줄이다.
    expect(fell % 1).toBeGreaterThan(0.1);
    expect(end.bar % 1).toBeLessThan(0.06);
    expect(Math.floor(end.bar)).toBe(Math.ceil(fell));
    b.run.stop();
  });

  it("준비 화면에서 이미 버거우면 음악이 시작되기 전에 평면이 된다", async () => {
    const b = bench();
    await b.go(1);
    b.gap = 180;
    await b.go(9);
    expect(b.log.levels.map((l) => l.level)).toEqual([0, "flat"]);
    expect(b.log.modes.at(-1)).toMatchObject({ mode: "flat", why: "slow" });
    expect(b.driver.state.phase).toBe("ready");
    await b.go(0.1);
    expect(b.log.disposed).toBe(1);
    b.run.stop();
  });

  it("박이 빠지면 화면이 빨라도 바로 내린다", async () => {
    const b = bench();
    await b.go(1);
    b.begin();
    await b.go(4.2);
    b.polling = false;
    await b.go(1.6);
    b.polling = true;
    await b.go(3);
    expect(b.log.levels[0].level).toBe(0);
    b.run.stop();
  });

  it("일시정지에서 제자리를 찾은 뒤에는 그리지 않는다", async () => {
    const b = bench();
    await b.go(1);
    b.begin();
    await b.go(5);
    b.driver.pause();
    await b.go(SETTLE_SEC + 0.1);
    const drawn = b.log.drawn;
    b.gap = 180;
    await b.go(6);
    expect(b.log.drawn).toBe(drawn);
    expect(b.log.levels).toEqual([]);
    b.gap = 1000 / 60;
    b.driver.resume();
    await b.go(0.5);
    expect(b.log.drawn).toBeGreaterThan(drawn);
    b.run.stop();
  });

  it("세우는 도중에 떠나면 치우고 아무 말도 하지 않는다", async () => {
    const b = bench({ steps: 60 });
    await b.go(0.7);
    let said = 0;
    console.warn = () => { said++; };
    b.run.stop();
    await b.go(1);
    console.warn = error;
    expect(said).toBe(0);
    expect(b.log.modes).toEqual([]);
    expect(b.log.disposed).toBe(1);
  });

  it("준비 화면은 '보통'에서도 두 번에 한 번, 판이 흐르면 매번 그린다", async () => {
    const b = bench();
    await b.go(1);
    const a = { d: b.log.drawn, p: b.log.painted };
    await b.go(2);
    expect((b.log.painted - a.p) / (b.log.drawn - a.d)).toBeCloseTo(0.5, 1);
    b.begin();
    const c = { d: b.log.drawn, p: b.log.painted };
    await b.go(3);
    expect(b.log.painted - c.p).toBe(b.log.drawn - c.d);
    b.run.stop();
  });

  it("준비 화면과 '절약'에서는 두 번에 한 번만 그린다", async () => {
    const b = bench({ level: 0 });
    await b.go(1);
    const a = { d: b.log.drawn, p: b.log.painted };
    await b.go(2);
    expect((b.log.painted - a.p) / (b.log.drawn - a.d)).toBeCloseTo(0.5, 1);
    b.begin();
    await b.go(3);
    expect((b.log.painted - a.p) / (b.log.drawn - a.d)).toBeCloseTo(0.5, 1);
    b.run.stop();
  });
});
