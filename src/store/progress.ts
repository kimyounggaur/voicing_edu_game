"use client";
import { create } from "zustand";
import { createJSONStorage, persist, type StateStorage } from "zustand/middleware";
import { CONFIG } from "@/lib/config";
import { KEY_ORDER, type KeyName } from "@/lib/music";
import { accuracy, unlocksNextKey, type Tally } from "@/lib/score";
import { localDate, recordAnswer, type StatsMap } from "@/lib/stats";

/** 기록 (설계서 12장): 로그인 없이 폰의 브라우저 안에만 저장 */
export type LabelMode = "c" | "all" | "none";

export interface RecentRound {
  date: string;
  score: number;
  bestCombo: number;
  accuracy: number;
}

interface Persisted {
  /** 열린 조 개수 (C부터 차례로) */
  unlockedCount: number;
  learnedKeys: KeyName[];
  stats: StatsMap;
  bestScore: number;
  bestCombo: number;
  recentRounds: RecentRound[];
  roundsCompleted: number;
  settings: { sound: boolean; labels: LabelMode };
  introSeen: boolean;
  firstOpened: string | null;
  lastOpened: string | null;
  welcomeBackShown: boolean;
}

interface Actions {
  recordAnswer: (problemId: string, correct: boolean) => void;
  /** 한 판을 끝까지 했을 때. 새로 열린 조를 돌려줌 */
  finishRound: (t: Tally) => { newKey: KeyName | null; newBestScore: boolean; newBestCombo: boolean };
  markLearned: (key: KeyName) => void;
  markIntroSeen: () => void;
  setSound: (on: boolean) => void;
  setLabels: (m: LabelMode) => void;
  /** 앱을 열 때. 처음 연 날의 다음 날에 다시 열었으면 true (한 번만) */
  touchOpen: () => boolean;
  resetAll: () => void;
}

export const initialProgress: Persisted = {
  unlockedCount: 1,
  learnedKeys: [],
  stats: {},
  bestScore: 0,
  bestCombo: 0,
  recentRounds: [],
  roundsCompleted: 0,
  settings: { sound: true, labels: "c" },
  introSeen: false,
  firstOpened: null,
  lastOpened: null,
  welcomeBackShown: false,
};

/** 저장이 막힌 환경에서도 오류 없이 돌도록 감쌈 */
const safeStorage: StateStorage = {
  getItem: (k) => {
    try {
      return window.localStorage.getItem(k);
    } catch {
      return null;
    }
  },
  setItem: (k, v) => {
    try {
      window.localStorage.setItem(k, v);
    } catch {}
  },
  removeItem: (k) => {
    try {
      window.localStorage.removeItem(k);
    } catch {}
  },
};

function nextDay(date: string): string {
  const [y, m, d] = date.split("-").map(Number);
  return localDate(new Date(y, m - 1, d + 1));
}

export const useProgress = create<Persisted & Actions>()(
  persist(
    (set, get) => ({
      ...initialProgress,
      recordAnswer: (id, correct) =>
        set((s) => ({ stats: { ...s.stats, [id]: recordAnswer(s.stats[id], correct, localDate()) } })),
      finishRound: (t) => {
        const s = get();
        const unlockedKeys = KEY_ORDER.slice(0, s.unlockedCount);
        // 한 판에 한 조씩. 열린 조를 모두 배운 뒤에만 다음 조를 엶 (가정)
        const allLearned = unlockedKeys.every((k) => s.learnedKeys.includes(k));
        const canUnlock = unlocksNextKey(t) && s.unlockedCount < KEY_ORDER.length && allLearned;
        const newKey = canUnlock ? KEY_ORDER[s.unlockedCount] : null;
        const newBestScore = t.score > s.bestScore;
        const newBestCombo = t.bestCombo > s.bestCombo;
        set({
          unlockedCount: s.unlockedCount + (canUnlock ? 1 : 0),
          bestScore: Math.max(s.bestScore, t.score),
          bestCombo: Math.max(s.bestCombo, t.bestCombo),
          roundsCompleted: s.roundsCompleted + 1,
          recentRounds: [
            { date: localDate(), score: t.score, bestCombo: t.bestCombo, accuracy: accuracy(t) },
            ...s.recentRounds,
          ].slice(0, CONFIG.recentRoundsKept),
        });
        return { newKey, newBestScore, newBestCombo };
      },
      markLearned: (key) =>
        set((s) => (s.learnedKeys.includes(key) ? s : { learnedKeys: [...s.learnedKeys, key] })),
      markIntroSeen: () => set({ introSeen: true }),
      setSound: (on) => set((s) => ({ settings: { ...s.settings, sound: on } })),
      setLabels: (m) => set((s) => ({ settings: { ...s.settings, labels: m } })),
      touchOpen: () => {
        const s = get();
        const today = localDate();
        if (!s.firstOpened) {
          set({ firstOpened: today, lastOpened: today });
          return false;
        }
        const back = !s.welcomeBackShown && today === nextDay(s.firstOpened);
        set({ lastOpened: today, welcomeBackShown: s.welcomeBackShown || back });
        return back;
      },
      resetAll: () => set({ ...initialProgress, firstOpened: get().firstOpened, welcomeBackShown: get().welcomeBackShown, introSeen: true }),
    }),
    {
      name: "voicing-game",
      version: 1,
      storage: createJSONStorage(() => safeStorage),
      partialize: (s): Persisted => ({
        unlockedCount: s.unlockedCount,
        learnedKeys: s.learnedKeys,
        stats: s.stats,
        bestScore: s.bestScore,
        bestCombo: s.bestCombo,
        recentRounds: s.recentRounds,
        roundsCompleted: s.roundsCompleted,
        settings: s.settings,
        introSeen: s.introSeen,
        firstOpened: s.firstOpened,
        lastOpened: s.lastOpened,
        welcomeBackShown: s.welcomeBackShown,
      }),
      // 기록 형식이 바뀌면 여기서 예전 기록을 새 형식으로 옮김. 모르는 값은 기본값으로 채움
      migrate: (persisted) => ({ ...initialProgress, ...(persisted as Partial<Persisted>) }),
      merge: (persisted, current) => ({ ...current, ...initialProgress, ...(persisted as Partial<Persisted>) }),
    },
  ),
);

/** 배우기를 마친 조 (게임에 나오는 조), 조 순서대로 */
export function learnedInOrder(learned: KeyName[]): KeyName[] {
  return KEY_ORDER.filter((k) => learned.includes(k));
}

export function reviewCount(stats: StatsMap): number {
  return Object.values(stats).filter((s) => s.inReview).length;
}
