import { CONFIG, type Stage } from "./config";

/** 문제가 뜨는 순간의 콤보로 단계를 정함 (가정) */
export function stageForCombo(combo: number): Stage {
  let stage: Stage = CONFIG.stages[0];
  for (const s of CONFIG.stages) if (combo >= s.minCombo) stage = s;
  return stage;
}

/** 정답 점수: 100점, 제한 시간 절반 안이면 +50, 여기에 배수 (정함) */
export function pointsForCorrect(stage: Stage, elapsedSeconds: number): number {
  const fast = elapsedSeconds <= stage.limitSeconds / 2;
  return (CONFIG.basePoints + (fast ? CONFIG.fastBonus : 0)) * stage.multiplier;
}

export interface Tally {
  score: number;
  combo: number;
  bestCombo: number;
  correct: number;
  wrong: number;
  timeout: number;
}

export function emptyTally(): Tally {
  return { score: 0, combo: 0, bestCombo: 0, correct: 0, wrong: 0, timeout: 0 };
}

export type Outcome = { kind: "correct"; elapsedSeconds: number } | { kind: "wrong" } | { kind: "timeout" };

/** stage는 문제가 뜰 때의 단계 */
export function applyOutcome(t: Tally, stage: Stage, outcome: Outcome): Tally {
  if (outcome.kind === "correct") {
    const combo = t.combo + 1;
    return {
      ...t,
      score: t.score + pointsForCorrect(stage, outcome.elapsedSeconds),
      combo,
      bestCombo: Math.max(t.bestCombo, combo),
      correct: t.correct + 1,
    };
  }
  // 오답과 시간 초과는 콤보만 0, 점수는 그대로 (정함)
  return {
    ...t,
    combo: 0,
    wrong: t.wrong + (outcome.kind === "wrong" ? 1 : 0),
    timeout: t.timeout + (outcome.kind === "timeout" ? 1 : 0),
  };
}

/** 정답률 = 정답 / (정답 + 오답 + 시간 초과). 푼 문제가 없으면 0 */
export function accuracy(t: Tally): number {
  const total = t.correct + t.wrong + t.timeout;
  return total === 0 ? 0 : t.correct / total;
}

export function unlocksNextKey(t: Tally): boolean {
  return accuracy(t) >= CONFIG.unlockAccuracy;
}
