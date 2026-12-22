import { describe, expect, it } from "vitest";
import { frameQuality, limitsFor, newQuality, soundQuality, type Level, type Quality } from "@/lib/stage/quality";
import { rng } from "./stageSim";
const run = (q: Quality, ms: (i: number) => number, sec: number) => {
  let t = 0,
    i = 0;
  const path: [number, Level][] = [[0, q.level]];
  while (t < sec * 1000) {
    const d = ms(i++);
    t += d;
    q = frameQuality(q, d);
    if (path.at(-1)![1] !== q.level) path.push([Math.round(t / 100) / 10, q.level]);
  }
  return { q, path };
};
describe("화질", () => {
  it("60fps면 180초 동안 그대로다", () => expect(run(newQuality(), () => 16.7, 180).path).toEqual([[0, 2]]));
  it("120Hz 화면에서도 그대로다", () =>
    expect(run(newQuality(2, limitsFor(Array(20).fill(8.3))), () => 8.3, 60).path).toEqual([[0, 2]]));
  it("화면이 30fps로 묶인 기기는 느린 것으로 세지 않는다", () => {
    const l = limitsFor(Array(20).fill(33.3));
    expect(l).toEqual({ slowMs: 42, flatMs: 55 });
    expect(run(newQuality(2, l), () => 33.3, 180).path).toEqual([[0, 2]]);
  });
  it("60Hz 화면에서 33fps면 한 단계씩 내려가 맨 아래에 머문다", () => {
    const p = run(newQuality(), () => 30, 60).path;
    console.log("33fps", JSON.stringify(p));
    expect(p.map((x) => x[1])).toEqual([2, 1, 0]);
  });
  it("15fps면 맨 아래를 거쳐 평면이 된다", () => {
    const p = run(newQuality(), () => 66, 60).path;
    console.log("15fps", JSON.stringify(p));
    expect(p.at(-1)![1]).toBe("flat");
    expect(p.at(-1)![0]).toBeLessThan(14);
  });
  it("2fps면 바로 맨 아래로 간 뒤 평면이 된다", () => {
    const p = run(newQuality(), () => 500, 60).path;
    console.log("2fps", JSON.stringify(p));
    expect(p.map((x) => x[1])).toEqual([2, 0, "flat"]);
  });
  it("탭을 떠났다 온 긴 틈 하나는 세지 않는다", () => {
    let q = newQuality();
    for (let k = 0; k < 40; k++) {
      q = frameQuality(q, 30000);
      for (let i = 0; i < 60; i++) q = frameQuality(q, 16.7);
    }
    expect(q.level).toBe(2);
  });
  it("가끔 튀는 정도로는 내려가지 않는다", () => {
    const r = rng(7);
    expect(run(newQuality(), () => (r() < 0.12 ? 50 : 16.7), 180).path).toEqual([[0, 2]]);
  });
  it("한 판 안에서는 올라가지 않는다", () => {
    const r = rng(3);
    let rose = 0;
    for (let k = 0; k < 400; k++) {
      let q = newQuality(3);
      let last = 3;
      for (let i = 0; i < 4000; i++) {
        q = r() < 0.01 ? soundQuality(q, { lead: r() * 0.1, missing: r() < 0.02 ? 1 : 0 }) : frameQuality(q, 6 + r() * r() * 140);
        const n = q.level === "flat" ? -1 : q.level;
        if (n > last) rose++;
        last = n;
      }
    }
    expect(rose).toBe(0);
  });
  const lead = (ms: number) => ({ lead: ms / 1000, missing: 0 });
  it("박 여유가 세 마디 거푸 얇으면 내린다", () => {
    let q = newQuality();
    for (const m of [30, 30, 41, 30, 30]) q = soundQuality(q, lead(m));
    expect(q.level).toBe(2);
    q = soundQuality(q, lead(30));
    expect(q.level).toBe(0);
    for (let i = 0; i < 3; i++) q = soundQuality(q, lead(30));
    expect(q.level).toBe("flat");
    expect(frameQuality(q, 5).level).toBe("flat");
    expect(soundQuality(q, lead(90)).level).toBe("flat");
  });
  it("박이 하나라도 빠지면 바로 내린다", () => {
    const q = soundQuality(newQuality(3), { lead: 0.09, missing: 1 });
    expect(q.level).toBe(0);
    expect(soundQuality(q, { lead: 0.09, missing: 1 }).level).toBe("flat");
    expect(soundQuality(newQuality(), { lead: 0.09, missing: 0 }).level).toBe(2);
  });
});
