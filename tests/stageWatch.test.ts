import { describe, expect, it } from "vitest";
import { CONFIG } from "@/lib/config";
import type { GameDriver } from "@/lib/gameDriver";
import { silentGameAudio } from "@/lib/gameDriver";
import { BandWatch, type BarReport } from "@/lib/stage/bandWatch";
import { CueQueue, tee } from "@/lib/stage/stageCues";
import { play, type Opt } from "./stageSim";

/** 한 판을 치며 마디마다 적힌 것과, 소리 길목을 실제로 지나간 베이스를 함께 모은다 */
function round(o: Opt) {
  let driver: GameDriver | null = null;
  const reports: BarReport[] = [],
    bass = new Map<number, Set<number>>(),
    leads = new Map<number, number>(),
    cut = new Set<number>();
  const barOf = (at: number) => Math.floor((at - driver!.timeline.barAt(0)) / driver!.timeline.barSec + 1e-6);
  const watch = new BandWatch(barOf);
  play(
    {
      ...o,
      port: (now) => {
        const log = {
          ...silentGameAudio,
          band: (e: Parameters<typeof silentGameAudio.band>[0]) => {
            const b = barOf(e.at);
            if (e.kind === "bass") bass.set(b, (bass.get(b) ?? new Set()).add(e.beat));
            leads.set(b, Math.min(leads.get(b) ?? Infinity, e.at - now()));
          },
        };
        return tee(log, new CueQueue(), now, watch);
      },
    },
    (d, _now, act) => {
      driver = d;
      if (/pause/.test(act)) {
        cut.add(d.state.bar);
        cut.add(d.state.bar + 1);
      }
      reports.push(...watch.take());
    },
  );
  return { reports, bass, leads, cut };
}

describe("박 지킴", () => {
  it("제때 살피면 빠진 박이 없고 여유가 넉넉하다", () => {
    let bars = 0,
      thinnest = Infinity;
    for (let seed = 1; seed <= 40; seed++) {
      const { reports } = round({ seed, seconds: 90, tempo: [66, 80, 92][seed % 3], pPause: seed % 2 ? 0 : 0.0006 });
      for (const r of reports) {
        expect(r.missing).toBe(0);
        thinnest = Math.min(thinnest, r.lead);
        bars++;
      }
    }
    console.log("온전한 마디", bars, "가장 얇은 여유", Math.round(thinnest * 1000) + "ms");
    expect(bars).toBeGreaterThan(900);
    expect(thinnest).toBeGreaterThan(CONFIG.leadSec - 0.046);
  }, 180_000);

  it("다음 마디의 첫 박을 예약한 채 멈췄다 이어 해도 빠진 것으로 세지 않는다", () => {
    let paused = 0,
      bars = 0;
    for (let seed = 1; seed <= 30; seed++) {
      const { reports, cut } = round({ seed, seconds: 60, pPause: 0.02 });
      paused += cut.size;
      bars += reports.length;
      for (const r of reports) expect(r.missing).toBe(0);
    }
    console.log("멈춘 마디", paused, "적힌 마디", bars);
    expect(paused).toBeGreaterThan(200);
  }, 180_000);

  it("살피는 일이 밀리면 빠진 박을 그대로 센다", () => {
    let bars = 0,
      missing = 0,
      skipped = 0;
    for (let seed = 1; seed <= 40; seed++) {
      const { reports, bass, leads } = round({ seed, seconds: 90, pPause: 0, dt: seed % 4 ? [0.02, 0.32] : [0.02, 4.5] });
      expect(reports.map((r) => r.bar)).toEqual(reports.map((_, i) => reports[0].bar + i));
      for (const r of reports) {
        const seen = bass.get(r.bar)?.size ?? 0;
        expect(r.missing).toBe(4 - seen);
        if (seen) expect(r.lead).toBeCloseTo(leads.get(r.bar)!, 9);
        else expect(r.lead).toBe(0);
        bars++;
        missing += r.missing;
        if (!seen) skipped++;
      }
    }
    console.log("밀린 마디", bars, "빠진 박", missing, "통째로 빠진 마디", skipped);
    expect(missing).toBeGreaterThan(500);
    expect(skipped).toBeGreaterThan(10);
  }, 180_000);
});
