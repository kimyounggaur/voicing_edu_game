import { describe, expect, it } from "vitest";
import { problemsForKeys } from "@/lib/music";
import { QuestionPicker } from "@/lib/picker";
import { seededRandom } from "@/lib/rng";
import { recordAnswer, type StatsMap } from "@/lib/stats";

function setup(seed = 1, stats: StatsMap = {}, keys: ("C" | "F" | "B♭")[] = ["C", "F"]) {
  const pool = problemsForKeys(keys);
  const picker = new QuestionPicker(pool, {
    recentKey: keys[keys.length - 1],
    stats: () => stats,
    rng: seededRandom(seed),
  });
  return { pool, picker, stats };
}

describe("출제", () => {
  it("같은 씨앗이면 같은 순서 (검사가 매번 같게)", () => {
    const a = setup(42).picker, b = setup(42).picker;
    const sa = Array.from({ length: 30 }, () => a.next().id);
    const sb = Array.from({ length: 30 }, () => b.next().id);
    expect(sa).toEqual(sb);
  });

  it("같은 문제가 연달아 나오지 않는다", () => {
    for (let seed = 1; seed <= 50; seed++) {
      const { picker } = setup(seed);
      let prev = "";
      for (let i = 0; i < 200; i++) {
        const id = picker.next().id;
        expect(id).not.toBe(prev);
        // 가끔 틀린 것으로 보고해 다시 내기도 섞어 봄
        if (i % 7 === 0) picker.report(id, false);
        prev = id;
      }
    }
  });

  it("C조만 열렸으면 6문제 안에서만 나온다", () => {
    const { picker, pool } = setup(3, {}, ["C"]);
    expect(pool).toHaveLength(6);
    const ids = new Set(pool.map((p) => p.id));
    for (let i = 0; i < 100; i++) expect(ids.has(picker.next().id)).toBe(true);
  });

  it("틀린 문제는 3문제 뒤에 다시 나온다", () => {
    for (let seed = 1; seed <= 30; seed++) {
      const { picker } = setup(seed);
      const seq: string[] = [];
      seq.push(picker.next().id); // 0
      seq.push(picker.next().id); // 1
      picker.report(seq[1], false); // 1번 문제를 틀림
      seq.push(picker.next().id); // 2
      seq.push(picker.next().id); // 3
      seq.push(picker.next().id); // 4 -> 1번 문제
      expect(seq[4]).toBe(seq[1]);
    }
  });

  it("두 번 연속 맞히면 복습 목록에서 빠진다", () => {
    let s = recordAnswer(undefined, false, "2026-12-17");
    expect(s.inReview).toBe(true);
    s = recordAnswer(s, true, "2026-12-17");
    expect(s.inReview).toBe(true);
    s = recordAnswer(s, false, "2026-12-17");
    expect(s).toMatchObject({ inReview: true, streak: 0 });
    s = recordAnswer(s, true, "2026-12-17");
    s = recordAnswer(s, true, "2026-12-18");
    expect(s).toMatchObject({ inReview: false, streak: 2, attempts: 5, correct: 3, lastPlayed: "2026-12-18" });
  });

  it("판을 시작하면 복습 목록 문제부터 최대 5개 먼저 낸다", () => {
    const pool = problemsForKeys(["C", "F"]);
    const stats: StatsMap = {};
    const review = pool.slice(0, 7);
    review.forEach((p, i) => (stats[p.id] = { ...recordAnswer(undefined, false, `2026-12-0${i + 1}`) }));
    const { picker } = setup(5, stats);
    const first = Array.from({ length: 5 }, () => picker.next().id);
    // 오래전에 틀린 것부터 5개
    expect(first).toEqual(review.slice(0, 5).map((p) => p.id));
  });

  it("복습 목록 문제는 3배, 최근 연 조는 2배로 자주 나온다", () => {
    const pool = problemsForKeys(["C", "F"]);
    const stats: StatsMap = {};
    const target = pool.find((p) => p.chord.key === "C")!;
    stats[target.id] = { attempts: 1, correct: 0, streak: 0, lastPlayed: "2026-12-01", inReview: true };
    const picker = new QuestionPicker(pool, { recentKey: "F", stats: () => stats, rng: seededRandom(9) });
    expect(picker.weightOf(target)).toBe(3);
    expect(picker.weightOf(pool.find((p) => p.chord.key === "F")!)).toBe(2);
    expect(picker.weightOf(pool.find((p) => p.chord.key === "C" && p.id !== target.id)!)).toBe(1);

    const counts = new Map<string, number>();
    picker.next(); // 첫 문제(복습 먼저) 건너뜀
    for (let i = 0; i < 20000; i++) {
      const id = picker.next().id;
      counts.set(id, (counts.get(id) ?? 0) + 1);
    }
    const normal = pool.filter((p) => p.chord.key === "C" && p.id !== target.id).map((p) => counts.get(p.id)!);
    const recent = pool.filter((p) => p.chord.key === "F").map((p) => counts.get(p.id)!);
    const avg = (a: number[]) => a.reduce((x, y) => x + y, 0) / a.length;
    expect(counts.get(target.id)! / avg(normal)).toBeGreaterThan(2.5);
    expect(avg(recent) / avg(normal)).toBeGreaterThan(1.7);
  });
});
