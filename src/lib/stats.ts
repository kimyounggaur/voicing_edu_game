import { CONFIG } from "./config";

/** 문제별 통계 (설계서 12장). 날짜 간격 복습을 나중에 넣을 수 있게 지금부터 저장 */
export interface ProblemStat {
  attempts: number;
  correct: number;
  /** 연속 정답 수 */
  streak: number;
  /** 마지막으로 푼 날 (YYYY-MM-DD, 폰의 현지 날짜) */
  lastPlayed: string | null;
  inReview: boolean;
}

export type StatsMap = Record<string, ProblemStat>;

export function emptyStat(): ProblemStat {
  return { attempts: 0, correct: 0, streak: 0, lastPlayed: null, inReview: false };
}

/** 한 문제를 풀었을 때 통계 갱신. 틀리거나 시간 초과면 복습 목록에, 두 번 연속 맞히면 빠짐 */
export function recordAnswer(prev: ProblemStat | undefined, correct: boolean, today: string): ProblemStat {
  const s = prev ?? emptyStat();
  if (!correct) {
    return { attempts: s.attempts + 1, correct: s.correct, streak: 0, lastPlayed: today, inReview: true };
  }
  const streak = s.streak + 1;
  return {
    attempts: s.attempts + 1,
    correct: s.correct + 1,
    streak,
    lastPlayed: today,
    inReview: s.inReview && streak < CONFIG.reviewExitStreak,
  };
}

/** 오늘 날짜 (현지 시각 기준) */
export function localDate(d: Date = new Date()): string {
  const p = (n: number) => String(n).padStart(2, "0");
  return `${d.getFullYear()}-${p(d.getMonth() + 1)}-${p(d.getDate())}`;
}
