import type { Problem } from "./music";
import { pitchClass } from "./music";

/**
 * 채점 (설계서 5장):
 * 켜진 건반 세 개를 낮은 음부터 늘어놓았을 때 가장 낮은 음이 루트이고
 * 음 사이 간격이 문제의 모양과 같으면 정답. 누른 순서와 옥타브는 보지 않음.
 */
export function isCorrect(problem: Problem, pressed: readonly number[]): boolean {
  if (pressed.length !== 3) return false;
  const [low, mid, high] = [...pressed].sort((x, y) => x - y);
  if (new Set(pressed).size !== 3) return false;
  if (((low % 12) + 12) % 12 !== pitchClass(problem.chord.root)) return false;
  const [a, b] = problem.intervals;
  return mid - low === a && high - low === b;
}
