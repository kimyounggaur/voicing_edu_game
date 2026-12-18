import { describe, expect, it } from "vitest";
import { accuracy, applyOutcome, emptyTally, pointsForCorrect, stageForCombo, unlocksNextKey } from "@/lib/score";

describe("점수와 콤보", () => {
  it("콤보 단계: 0~4 10초 1배, 5~9 8초 2배, 10~19 6초 3배, 20 이상 5초 4배", () => {
    const s = (c: number) => [stageForCombo(c).limitSeconds, stageForCombo(c).multiplier];
    expect(s(0)).toEqual([10, 1]);
    expect(s(4)).toEqual([10, 1]);
    expect(s(5)).toEqual([8, 2]);
    expect(s(9)).toEqual([8, 2]);
    expect(s(10)).toEqual([6, 3]);
    expect(s(19)).toEqual([6, 3]);
    expect(s(20)).toEqual([5, 4]);
    expect(s(99)).toEqual([5, 4]);
  });

  it("설계서 8장의 계산 예와 같다", () => {
    let t = { ...emptyTally(), combo: 4 };
    // 콤보 4에서 문제: 10초, 1배. 3초 만에 맞힘 -> 150점, 콤보 5
    t = applyOutcome(t, stageForCombo(t.combo), { kind: "correct", elapsedSeconds: 3 });
    expect(t.score).toBe(150);
    expect(t.combo).toBe(5);
    // 다음: 8초, 2배. 5초에 맞힘 -> 200점
    t = applyOutcome(t, stageForCombo(t.combo), { kind: "correct", elapsedSeconds: 5 });
    expect(t.score).toBe(350);
    expect(t.combo).toBe(6);
    // 그다음을 틀림 -> 점수 그대로, 콤보 0, 다시 10초 1배
    t = applyOutcome(t, stageForCombo(t.combo), { kind: "wrong" });
    expect(t.score).toBe(350);
    expect(t.combo).toBe(0);
    expect(stageForCombo(t.combo).limitSeconds).toBe(10);
    expect(t.bestCombo).toBe(6);
  });

  it("절반 경계: 10초 단계에서 5초는 빠른 정답", () => {
    expect(pointsForCorrect(stageForCombo(0), 5)).toBe(150);
    expect(pointsForCorrect(stageForCombo(0), 5.01)).toBe(100);
  });

  it("시간 초과도 콤보만 0", () => {
    let t = applyOutcome({ ...emptyTally(), combo: 7, score: 900 }, stageForCombo(7), { kind: "timeout" });
    expect(t).toMatchObject({ score: 900, combo: 0, timeout: 1 });
    t = applyOutcome(t, stageForCombo(0), { kind: "wrong" });
    expect(t.wrong).toBe(1);
  });

  it("정답률과 조 열기 80%", () => {
    const t = { ...emptyTally(), correct: 8, wrong: 1, timeout: 1 };
    expect(accuracy(t)).toBeCloseTo(0.8);
    expect(unlocksNextKey(t)).toBe(true);
    expect(unlocksNextKey({ ...t, correct: 7 })).toBe(false);
    expect(accuracy(emptyTally())).toBe(0);
    expect(unlocksNextKey(emptyTally())).toBe(false);
  });
});
