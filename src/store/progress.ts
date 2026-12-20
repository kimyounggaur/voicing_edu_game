"use client";
import { create } from "zustand";
import { persist, type PersistStorage, type StateStorage } from "zustand/middleware";
import { CONFIG } from "@/lib/config";
import { KEY_ORDER, type KeyName } from "@/lib/music";
import type { RoundResult } from "@/lib/round";
import {
  foldLinkRecords, isValidLinkId, localDate, retireSingleKeyReturns, validDate,
  type LinkStatsMap,
} from "@/lib/stats";

/** v2 retains v1 scores and learned keys but never interprets old shape stats as links. */
export type LabelMode = "c" | "all" | "none";
export const PROGRESS_VERSION = CONFIG.storageVersion;
export const PROGRESS_KEY = "voicing-game";
export const APPLIED_ROUND_IDS_KEPT = 100;

export interface RecentRound {
  date: string;
  score: number;
  bestCombo: number;
  accuracy: number;
  /** v1: unknown, not zero */
  moves: number | null;
  shortest: number | null;
}

export interface Persisted {
  unlockedCount: number;
  learnedKeys: KeyName[];
  stats: LinkStatsMap;
  bestScore: number;
  bestCombo: number;
  recentRounds: RecentRound[];
  roundsCompleted: number;
  settings: { sound: boolean; labels: LabelMode };
  introSeen: boolean;
  firstOpened: string | null;
  lastOpened: string | null;
  welcomeBackShown: boolean;
  revoiceSeen: boolean;
  /** Local-only idempotency tokens; no audio/control state is persisted. */
  appliedRoundIds: string[];
}

export interface FinishInfo {
  newKey: KeyName | null;
  newBestScore: boolean;
  newBestCombo: boolean;
  blockedByLearning: boolean;
  alreadySaved: boolean;
}

interface Actions {
  finishRound: (result: RoundResult, date?: string) => FinishInfo;
  markLearned: (key: KeyName) => void;
  markIntroSeen: () => void;
  markRevoiceSeen: () => void;
  setSound: (on: boolean) => void;
  setLabels: (m: LabelMode) => void;
  touchOpen: (date?: string) => boolean;
  resetAll: () => void;
}

type ProgressState = Persisted & Actions & { storageAvailable: boolean };

function newProgress(): Persisted {
  return {
    unlockedCount: 1,
    learnedKeys: [],
    stats: {},
    bestScore: 0,
    bestCombo: 0,
    recentRounds: [],
    roundsCompleted: 0,
    settings: { sound: CONFIG.soundDefault, labels: CONFIG.noteNamesDefault },
    introSeen: false,
    firstOpened: null,
    lastOpened: null,
    welcomeBackShown: false,
    revoiceSeen: false,
    appliedRoundIds: [],
  };
}

export const initialProgress = newProgress();
const record = (v: unknown): Record<string, unknown> =>
  v !== null && typeof v === "object" && !Array.isArray(v) ? v as Record<string, unknown> : {};
const count = (v: unknown, fallback = 0): number =>
  typeof v === "number" && Number.isSafeInteger(v) && v >= 0 ? v : fallback;
const flag = (v: unknown, fallback = false): boolean => typeof v === "boolean" ? v : fallback;
const label = (v: unknown): LabelMode => v === "c" || v === "all" || v === "none" ? v : CONFIG.noteNamesDefault;
const dateOrNull = (v: unknown): string | null => validDate(v) ? v : null;
const validCount = (v: unknown): v is number => typeof v === "number" && Number.isSafeInteger(v) && v >= 0;
const validRoundId = (v: unknown): v is string => typeof v === "string" && v.trim().length > 0 && v.length <= 200;

/** Strict allowlist used by migration, same-version restoration, and serialization. */
export function sanitizeProgress(value: unknown, version: number = PROGRESS_VERSION): Persisted {
  const raw = record(value);
  const p = newProgress();
  p.unlockedCount = Math.min(KEY_ORDER.length, Math.max(1, count(raw.unlockedCount, 1)));
  if (Array.isArray(raw.learnedKeys)) {
    p.learnedKeys = KEY_ORDER.slice(0, p.unlockedCount).filter(key => (raw.learnedKeys as unknown[]).includes(key));
  }
  p.bestScore = count(raw.bestScore);
  p.bestCombo = count(raw.bestCombo);
  p.roundsCompleted = count(raw.roundsCompleted);
  const settings = record(raw.settings);
  p.settings = { sound: flag(settings.sound, CONFIG.soundDefault), labels: label(settings.labels) };
  p.introSeen = flag(raw.introSeen);
  p.firstOpened = dateOrNull(raw.firstOpened);
  p.lastOpened = dateOrNull(raw.lastOpened);
  p.welcomeBackShown = flag(raw.welcomeBackShown);
  if (Array.isArray(raw.recentRounds)) {
    for (const input of raw.recentRounds) {
      const r = record(input);
      if (!validDate(r.date) || !validCount(r.score) || !validCount(r.bestCombo) ||
          typeof r.accuracy !== "number" || !Number.isFinite(r.accuracy) || r.accuracy < 0 || r.accuracy > 1) continue;
      p.recentRounds.push({
        date: r.date, score: r.score, bestCombo: r.bestCombo, accuracy: r.accuracy,
        moves: version === PROGRESS_VERSION && validCount(r.moves) ? r.moves : null,
        shortest: version === PROGRESS_VERSION && validCount(r.shortest) ? r.shortest : null,
      });
      if (p.recentRounds.length >= CONFIG.recentRoundsKept) break;
    }
  }
  if (version === PROGRESS_VERSION) {
    for (const [id, input] of Object.entries(record(raw.stats))) {
      if (!isValidLinkId(id)) continue;
      const s = record(input);
      if (!validCount(s.appeared) || !validCount(s.onTime) || !validCount(s.shortestOnTime) ||
          !validCount(s.streak) || s.onTime > s.appeared || s.shortestOnTime > s.onTime || s.streak > s.onTime) continue;
      const streak = s.streak;
      p.stats[id] = {
        appeared: s.appeared, onTime: s.onTime, shortestOnTime: s.shortestOnTime, streak,
        lastPlayed: dateOrNull(s.lastPlayed),
        inReview: flag(s.inReview) && streak < CONFIG.reviewExitStreak,
      };
    }
    p.stats = retireSingleKeyReturns(p.stats, p.learnedKeys);
    p.revoiceSeen = flag(raw.revoiceSeen);
    if (Array.isArray(raw.appliedRoundIds)) p.appliedRoundIds = [...new Set(raw.appliedRoundIds.filter(validRoundId))].slice(-APPLIED_ROUND_IDS_KEPT);
  }
  return p;
}

function nextDay(date: string): string {
  const [y, m, d] = date.split("-").map(Number);
  // setFullYear handles years 1-99 without converting them to 1901-1999.
  const next = new Date(0);
  next.setFullYear(y, m - 1, d + 1);
  return localDate(next);
}

function browserStorage(): StateStorage {
  return {
    getItem: key => typeof window === "undefined" ? null : window.localStorage.getItem(key),
    setItem: (key, value) => { if (typeof window !== "undefined") window.localStorage.setItem(key, value); },
    removeItem: key => { if (typeof window !== "undefined") window.localStorage.removeItem(key); },
  };
}

const noFinish = (): FinishInfo => ({
  newKey: null, newBestScore: false, newBestCombo: false, blockedByLearning: false, alreadySaved: false,
});

/** Injectable synchronous storage enables isolated migration/denial tests. */
export function createProgressStore(source: StateStorage = browserStorage()) {
  let storageAvailable = true;
  const observer: { reportUnavailable?: () => void } = {};
  function disableStorage() {
    if (!storageAvailable) return;
    storageAvailable = false;
    observer.reportUnavailable?.();
  }

  const storage: PersistStorage<Persisted> = {
    getItem(name) {
      if (!storageAvailable) return null;
      let serialized: string | null;
      try {
        const value = source.getItem(name);
        if (value !== null && typeof value !== "string") throw new Error("Asynchronous storage is not supported");
        serialized = value;
      } catch {
        // Initial store creation is not complete during hydration; merge reports the flag.
        storageAvailable = false;
        return null;
      }
      if (serialized === null) return null;
      let envelope: Record<string, unknown>;
      try {
        envelope = record(JSON.parse(serialized));
      } catch {
        // Corrupt JSON: clean start and subsequent saves allowed.
        return null;
      }
      if (typeof envelope.version === "number" && envelope.version > PROGRESS_VERSION) {
        // Never overwrite or remove data created by an app newer than this version.
        storageAvailable = false;
        return null;
      }
      if (envelope.version !== 1 && envelope.version !== PROGRESS_VERSION) return null;
      return { state: envelope.state as Persisted, version: envelope.version };
    },
    setItem(name, value) {
      if (!storageAvailable) return;
      try {
        const result = source.setItem(name, JSON.stringify(value));
        if (result instanceof Promise) void result.catch(disableStorage);
      } catch {
        disableStorage();
      }
    },
    removeItem(name) {
      if (!storageAvailable) return;
      try {
        const result = source.removeItem(name);
        if (result instanceof Promise) void result.catch(disableStorage);
      } catch {
        disableStorage();
      }
    },
  };

  const store = create<ProgressState>()(
    persist<ProgressState, [], [], Persisted>(
      (set, get) => ({
        ...newProgress(),
        storageAvailable: true,
        finishRound: (result, date) => {
          const s = get();
          if (!validRoundId(result.roundId) || s.appliedRoundIds.includes(result.roundId))
            return { ...noFinish(), alreadySaved: true };
          const today = validDate(date) ? date : localDate();
          const stats = retireSingleKeyReturns(
            foldLinkRecords(s.stats, result.linkRecords, result.abandoned, today),
            s.learnedKeys,
          );
          const appliedRoundIds = [...s.appliedRoundIds, result.roundId].slice(-APPLIED_ROUND_IDS_KEPT);
          if (result.abandoned) {
            set({ stats, appliedRoundIds });
            return noFinish();
          }
          const t = result.tally;
          const accuracy = t.passed > 0 ? t.onTime / t.passed : 0;
          const allLearned = KEY_ORDER.slice(0, s.unlockedCount).every(k => s.learnedKeys.includes(k));
          const qualifies = t.passed > 0 && accuracy >= CONFIG.unlockAccuracy;
          const hasNext = s.unlockedCount < KEY_ORDER.length;
          const newKey = qualifies && hasNext && allLearned ? KEY_ORDER[s.unlockedCount] : null;
          const newBestScore = t.score > s.bestScore;
          const newBestCombo = t.bestCombo > s.bestCombo;
          set({
            stats, appliedRoundIds,
            unlockedCount: s.unlockedCount + (newKey ? 1 : 0),
            bestScore: Math.max(s.bestScore, t.score),
            bestCombo: Math.max(s.bestCombo, t.bestCombo),
            roundsCompleted: s.roundsCompleted + 1,
            recentRounds: [{
              date: today,
              score: t.score,
              bestCombo: t.bestCombo,
              accuracy,
              moves: result.moves,
              shortest: result.shortest,
            }, ...s.recentRounds].slice(0, CONFIG.recentRoundsKept),
          });
          return { newKey, newBestScore, newBestCombo, blockedByLearning: qualifies && hasNext && !allLearned, alreadySaved: false };
        },
        markLearned: key => set(s => {
          if (!KEY_ORDER.slice(0, s.unlockedCount).includes(key) || s.learnedKeys.includes(key)) return s;
          const learnedKeys = KEY_ORDER.filter(k => k === key || s.learnedKeys.includes(k));
          return { learnedKeys, stats: retireSingleKeyReturns(s.stats, learnedKeys) };
        }),
        markIntroSeen: () => set({ introSeen: true }),
        markRevoiceSeen: () => set({ revoiceSeen: true }),
        setSound: sound => set(s => ({ settings: { ...s.settings, sound } })),
        setLabels: labels => set(s => ({ settings: { ...s.settings, labels } })),
        touchOpen: date => {
          const s = get();
          const today = validDate(date) ? date : localDate();
          if (!s.firstOpened) {
            set({ firstOpened: today, lastOpened: today });
            return false;
          }
          const back = s.introSeen && !s.welcomeBackShown && today === nextDay(s.firstOpened);
          set({ lastOpened: today, welcomeBackShown: s.welcomeBackShown || back });
          return back;
        },
        resetAll: () => {
          const s = get();
          set({
            ...newProgress(),
            introSeen: true,
            firstOpened: s.firstOpened,
            lastOpened: s.lastOpened,
            welcomeBackShown: s.welcomeBackShown,
          });
        },
      }),
      {
        name: PROGRESS_KEY,
        version: PROGRESS_VERSION,
        storage,
        partialize: s => sanitizeProgress(s),
        migrate: (value, version) => sanitizeProgress(value, version),
        merge: (value, current) => ({ ...current, ...sanitizeProgress(value), storageAvailable }),
      },
    ),
  );
  observer.reportUnavailable = () => store.setState({ storageAvailable: false });
  // Migration can write before the store exists, so reflect any synchronous denial now.
  if (!storageAvailable && store.getState().storageAvailable) observer.reportUnavailable();
  return store;
}

export const useProgress = createProgressStore();

export function learnedInOrder(learned: readonly KeyName[]): KeyName[] {
  return KEY_ORDER.filter(k => learned.includes(k));
}

export function reviewCount(stats: LinkStatsMap): number {
  return Object.values(stats).filter(s => s.inReview).length;
}
