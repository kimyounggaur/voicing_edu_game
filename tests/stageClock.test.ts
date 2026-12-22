import { describe, expect, it } from "vitest";
import { StageClock } from "@/lib/stage/stageClock";
import { rng } from "./stageSim";
describe("화면용 시계", () => {
  for (const q of [3, 10, 23, 40])
    it(`소리 시계가 ${q}ms씩 뛰어도 매끈하다`, () => {
      let p = 100;
      const r = rng(q),
        clock = new StageClock(
          () => p,
          () => Math.floor(((p - 100) * 1.0004) / (q / 1000)) * (q / 1000) + 7,
        ),
        raw = () => Math.floor(((p - 100) * 1.0004) / (q / 1000)) * (q / 1000) + 7;
      let last = clock.now(),
        lastRaw = raw(),
        worst = 0,
        worstRaw = 0,
        gap = 0;
      for (let i = 0; i < 60 * 180; i++) {
        const d = (16.67 + (r() - 0.5) * 0.4) / 1000;
        p += d;
        const n = clock.now(),
          x = raw();
        expect(n).toBeGreaterThanOrEqual(last);
        if (i > 120) {
          worst = Math.max(worst, Math.abs(n - last - d));
          worstRaw = Math.max(worstRaw, Math.abs(x - lastRaw - d));
          gap = Math.max(gap, Math.abs(n - ((p - 100) * 1.0004 + 7)));
        }
        last = n;
        lastRaw = x;
      }
      console.log(
        `${q}ms 덩어리: 그대로 쓰면 프레임마다 ${(worstRaw * 1000).toFixed(1)}ms 흔들림, 고르게 하면 ${(worst * 1000).toFixed(2)}ms, 실제 소리 시각과의 차이 최대 ${(gap * 1000).toFixed(1)}ms`,
      );
      expect(worst).toBeLessThan(0.0015);
    });
  it("소리 시계가 크게 건너뛰면 바로 따라간다", () => {
    let p = 0,
      off = 0;
    const c = new StageClock(
      () => p,
      () => p + off,
    );
    c.now();
    p = 1;
    off = 0.5;
    expect(c.now()).toBeCloseTo(1.5, 6);
  });
  it("소리 시계가 뒤로 가도 그림은 뒤로 가지 않는다", () => {
    let p = 0,
      off = 0;
    const c = new StageClock(
      () => p,
      () => p + off,
    );
    c.now();
    p = 1;
    const a = c.now();
    off = -0.5;
    p = 1.02;
    const b = c.now();
    expect(b).toBeGreaterThanOrEqual(a);
    p = 1.7;
    expect(c.now()).toBeCloseTo(1.2, 6);
  });
});
