/** 개정 설계의 조정값: 수업·판정·시계·저장·음향 경로가 공유한다. */
export const CONFIG = {
  roundSeconds: 180,
  tempo: 80,
  beatsPerBar: 4,
  countInBeats: 4,
  leadSec: 0.100,
  graceSec: 0.150,
  pollMs: 25,
  futureCodesMin: 7,
  basePoints: 100,
  shortestBonus: 50,
  unlockAccuracy: 0.8,
  storageVersion: 2,
  minWidth: 560,
  minHeight: 320,
  soundDefault: true,
  noteNamesDefault: "c",
  audioReadySec: 0.6,
  sampleOffsetSec: 0.012,
  rollSec: 0.015,
  listenIntervalSec: 0.9,
  gains: {
    key: 0.50, gameKey: 0.26, learnPrevious: 0.42, learnCurrent: 0.55,
    caught: 0.60, revoice: 0.36, comping: 0.22, bass: 0.32, hat: 0.18, ride: 0.13, countIn: 1.3,
  },
  /** 출현 당시 콤보로 배수와 ii·V 마디 길이를 고정한다. */
  stages: [
    { minCombo: 0, bars: 2, multiplier: 1 },
    { minCombo: 5, bars: 1, multiplier: 2 },
    { minCombo: 10, bars: 1, multiplier: 3 },
    { minCombo: 20, bars: 1, multiplier: 4 },
  ],
  /** 복습 선두의 최대 묶음 수와 연속 제때 해제 조건. */
  reviewFirstMax: 5,
  reviewExitStreak: 2,
  weights: { normal: 1, recentKey: 2 },
  recentRoundsKept: 20,
} as const;

export type Stage = (typeof CONFIG.stages)[number];
