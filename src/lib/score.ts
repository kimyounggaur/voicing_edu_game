import { CONFIG, type Stage } from "./config";
import type { Degree } from "./music";

/** 새 코드가 발급될 때의 콤보로 단계 선택. */
export function stageForCombo(combo: number): Stage {
  let stage: Stage = CONFIG.stages[0];
  for (const s of CONFIG.stages) if (combo >= s.minCombo) stage = s;
  return stage;
}

/** I의 길이는 ii·V의 두 배다. */
export function barsForChord(stage: Stage, degree: Degree, fixed?: 1|2): number {
  return (fixed ?? stage.bars) * (degree === "I" ? 2 : 1);
}

/** 발급 순간 배수로 계산. 늦음은 무득점, 첫 코드는 최단 추가점 없음. */
export function pointsForCatch(stage: Stage, onTime: boolean, shortest: boolean, first = false): number {
  return onTime ? (CONFIG.basePoints + (shortest && !first ? CONFIG.shortestBonus : 0))*stage.multiplier : 0;
}

export function accuracy(tally:{onTime:number;passed:number}):number {
  return tally.passed>0 ? tally.onTime/tally.passed : 0;
}
export function unlocksNextKey(tally:{onTime:number;passed:number}):boolean {
  return accuracy(tally)>=CONFIG.unlockAccuracy;
}
