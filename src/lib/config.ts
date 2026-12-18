/**
 * 한곳에 모아 둔 게임 숫자 (설계서 14장 표).
 * 직접 해 보신 뒤 바꾸기 쉽게 여기만 고치면 되도록 했습니다.
 */
export const CONFIG = {
  /** 한 판 길이(초). 정함 */
  roundSeconds: 180,
  /** 콤보 단계: 이 콤보 이상이면 그 단계. 정함 */
  stages: [
    { minCombo: 0, limitSeconds: 10, multiplier: 1 },
    { minCombo: 5, limitSeconds: 8, multiplier: 2 },
    { minCombo: 10, limitSeconds: 6, multiplier: 3 },
    { minCombo: 20, limitSeconds: 5, multiplier: 4 },
  ],
  /** 정답 점수, 제한 시간 절반 안에 맞혔을 때 추가 점수. 정함 */
  basePoints: 100,
  fastBonus: 50,
  /** 다음 조를 여는 정답률. 정함 (해 보고 조정) */
  unlockAccuracy: 0.8,
  /** 정답 안내 시간, 오답 안내 시간(초). 가정 */
  correctFeedbackSeconds: 0.6,
  wrongFeedbackSeconds: 1.5,
  /** 틀린 문제가 다시 나오는 간격(몇 문제 뒤). 가정 */
  retryAfter: 3,
  /** 판 시작 때 먼저 내는 복습 문제 수. 가정 */
  reviewFirstMax: 5,
  /** 복습 목록에서 나오는 조건(연속 정답 수). 가정 */
  reviewExitStreak: 2,
  /** 뽑는 비중. 가정 */
  weights: { normal: 1, recentKey: 2, review: 3 },
  /** 카운트다운 초. 가정 */
  countdownSeconds: 3,
  /** 최근 판 기록 개수. 가정 */
  recentRoundsKept: 20,
} as const;

export type Stage = (typeof CONFIG.stages)[number];
