import { CONFIG } from "./config";
import type { KeyName, Problem } from "./music";
import type { StatsMap } from "./stats";

/**
 * 출제 (설계서 10장)
 * - 판을 시작할 때 복습 목록 문제부터 최대 5개
 * - 같은 판에서 틀린 문제는 3문제 뒤에 다시 (그 문제를 포함해 3번째 다음 문제)
 * - 그 밖에는 비중을 두고 무작위: 보통 1, 가장 최근에 연 조 2, 복습 목록 3
 * - 같은 문제가 연달아 나오지 않음
 */
export class QuestionPicker {
  private issued = 0;
  private last: string | null = null;
  private reviewFirst: Problem[];
  private scheduled = new Map<number, Problem>();
  private byId: Map<string, Problem>;

  constructor(
    private pool: Problem[],
    private opts: {
      recentKey: KeyName | null;
      stats: () => StatsMap;
      rng: () => number;
    },
  ) {
    if (pool.length < 2) throw new Error("문제 묶음이 너무 작습니다");
    this.byId = new Map(pool.map((p) => [p.id, p]));
    const stats = opts.stats();
    this.reviewFirst = pool
      .filter((p) => stats[p.id]?.inReview)
      .sort((a, b) => {
        const la = stats[a.id]?.lastPlayed ?? "";
        const lb = stats[b.id]?.lastPlayed ?? "";
        return la < lb ? -1 : la > lb ? 1 : a.id < b.id ? -1 : 1;
      })
      .slice(0, CONFIG.reviewFirstMax);
  }

  /** 지금까지 낸 문제 수 */
  get count(): number {
    return this.issued;
  }

  next(): Problem {
    const slot = this.issued;
    let problem: Problem | undefined;

    const due = this.scheduled.get(slot);
    if (due) {
      this.scheduled.delete(slot);
      if (due.id !== this.last) problem = due;
      else this.schedule(due, slot + 1);
    }
    while (!problem && this.reviewFirst.length > 0) {
      const cand = this.reviewFirst.shift()!;
      const waiting = [...this.scheduled.values()].some((p) => p.id === cand.id);
      if (cand.id !== this.last && !waiting) problem = cand;
    }
    if (!problem) problem = this.weightedPick();

    this.issued += 1;
    this.last = problem.id;
    return problem;
  }

  /** 방금 낸 문제의 결과. 틀렸으면 3문제 뒤에 다시 냄 */
  report(problemId: string, correct: boolean): void {
    if (correct) return;
    const p = this.byId.get(problemId);
    if (!p) return;
    const questionIndex = this.issued - 1;
    this.schedule(p, questionIndex + CONFIG.retryAfter);
  }

  private schedule(p: Problem, slot: number): void {
    // 이미 다른 문제가 잡혀 있으면 그다음 자리로
    for (const [k, v] of this.scheduled) if (v.id === p.id && k >= slot) return;
    let s = slot;
    while (this.scheduled.has(s)) s += 1;
    this.scheduled.set(s, p);
  }

  weightOf(p: Problem): number {
    const stats = this.opts.stats();
    const w = CONFIG.weights;
    if (stats[p.id]?.inReview) return w.review;
    if (this.opts.recentKey && p.chord.key === this.opts.recentKey) return w.recentKey;
    return w.normal;
  }

  private weightedPick(): Problem {
    // 다시 낼 차례를 기다리는 문제는 그 자리에서 나오도록 무작위에서 뺌
    const waiting = new Set([...this.scheduled.values()].map((p) => p.id));
    let cands = this.pool.filter((p) => p.id !== this.last && !waiting.has(p.id));
    if (cands.length === 0) cands = this.pool.filter((p) => p.id !== this.last);
    const weights = cands.map((p) => this.weightOf(p));
    const total = weights.reduce((a, b) => a + b, 0);
    let r = this.opts.rng() * total;
    for (let i = 0; i < cands.length; i++) {
      r -= weights[i];
      if (r < 0) return cands[i];
    }
    return cands[cands.length - 1];
  }
}
