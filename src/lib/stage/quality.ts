/**
 * 화질을 스스로 내리는 규칙. 화면 갱신 간격과 박 여유만 보고, 한 판 안에서는 내리기만 한다.
 * 먼저 아무것도 그리지 않은 채 간격을 재어 화면의 기준을 정한다. 저전력 모드처럼 30fps로 묶인 화면을 느린 기기로 잘못 읽지 않으려는 것이다.
 */
export type Level = 3 | 2 | 1 | 0 | "flat";
export interface Limits { slowMs: number; flatMs: number }
export interface Quality { level: Level; limits: Limits; ema: number; slow: number; heavy: number; thin: number; long: number }
export const Q = {
  start: 2 as Level,
  smooth: 0.06,
  /** 느린 상태가 이만큼 쌓이면 한 단계 내린다. */
  downSec: 1.6,
  /** 간격이 이보다 길면 한 번에 맨 아래 단계로 내린다. */
  jumpMs: 150,
  /** 맨 아래 단계에서도 느린 상태가 이만큼 이어지면 평면으로 바꾼다. */
  flatSec: 4,
  /** 박 여유가 이보다 얇은 마디가 이만큼 거푸 나오면 맨 아래 단계로, 거기서도 그러면 평면으로 바꾼다. 박이 빠지면 기다리지 않는다. */
  marginMs: 40,
  marginBars: 3,
  /** 이보다 오래 비면 탭을 떠났던 것으로 본다. 거푸 비면 기기가 느린 것이다. */
  awayMs: 400,
} as const;

/** 빈 화면의 갱신 간격(가운뎃값)에서 두 문턱을 정한다. */
export function limitsFor(intervals: readonly number[]): Limits {
  const sorted = intervals.filter((x) => x > 0).sort((a, b) => a - b);
  const base = sorted.length ? sorted[sorted.length >> 1] : 16.7;
  return base > 25 ? { slowMs: 42, flatMs: 55 } : { slowMs: 26, flatMs: 42 };
}
export const newQuality = (level: Level = Q.start, limits: Limits = { slowMs: 26, flatMs: 42 }): Quality =>
  ({ level, limits, ema: Math.min(16.7, limits.slowMs * 0.8), slow: 0, heavy: 0, thin: 0, long: 0 });

/** 화면 갱신 한 번마다 부른다. dtMs는 그린 간격이 아니라 갱신 간격이다. */
export function frameQuality(q: Quality, dtMs: number): Quality {
  if (q.level === "flat" || !(dtMs > 0)) return q;
  const long = dtMs >= Q.awayMs ? q.long + 1 : 0;
  if (long === 1) return { ...q, long };
  const ms = Math.min(dtMs, 1500), sec = ms / 1000;
  const ema = q.ema + (Math.min(ms, 250) - q.ema) * Q.smooth;
  if (q.level === 0) {
    const heavy = ema > q.limits.flatMs ? q.heavy + sec : Math.max(0, q.heavy - sec * 2);
    return heavy > Q.flatSec ? newQuality("flat", q.limits) : { ...q, ema, heavy, long };
  }
  const slow = ema > q.limits.slowMs ? q.slow + sec : Math.max(0, q.slow - sec * 2);
  if (slow <= Q.downSec) return { ...q, ema, slow, long };
  return newQuality(ms > Q.jumpMs ? 0 : ((q.level - 1) as Level), q.limits);
}
/**
 * 마디마다 한 번, 그 마디에서 밴드가 박을 지켰는지 넣는다. 소리가 그림보다 먼저다.
 * 소리는 0.1초 앞까지만 예약해 두므로 여유가 40ms면 화면이 이미 60ms를 막은 것이고, 0.1초를 막으면 박이 빠진다.
 */
export function soundQuality(q: Quality, bar: { lead: number; missing: number }): Quality {
  if (q.level === "flat") return q;
  const thin = bar.lead * 1000 < Q.marginMs ? q.thin + 1 : 0;
  if (!bar.missing && thin < Q.marginBars) return { ...q, thin };
  return newQuality(q.level === 0 ? "flat" : 0, q.limits);
}
