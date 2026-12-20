import { describe, expect, it } from "vitest";
import { type StateStorage } from "zustand/middleware";
import {
  APPLIED_ROUND_IDS_KEPT, createProgressStore, PROGRESS_KEY, PROGRESS_VERSION, reviewCount, sanitizeProgress,
} from "@/store/progress";
import { foldLinkRecords, validDate, type LinkRecord } from "@/lib/stats";
import type { RoundResult } from "@/lib/round";

const day = "2026-12-18";
const v1 = {
  version: 1,
  state: {
    unlockedCount: 2, learnedKeys: ["C"],
    stats: { "Dm7/173": { attempts: 4, correct: 2, streak: 0, lastPlayed: "2026-12-17", inReview: true } },
    bestScore: 1200, bestCombo: 8,
    recentRounds: [{ date: "2026-12-17", score: 1200, bestCombo: 8, accuracy: 0.8 }],
    roundsCompleted: 1, settings: { sound: false, labels: "none" },
    introSeen: true, firstOpened: "2026-12-17", lastOpened: "2026-12-17", welcomeBackShown: false,
  },
};

function fakeStorage(value: string | null = null) {
  let serialized = value;
  const storage: StateStorage = {
    getItem: key => key === PROGRESS_KEY ? serialized : null,
    setItem: (key, value) => { if (key === PROGRESS_KEY) serialized = value; },
    removeItem: key => { if (key === PROGRESS_KEY) serialized = null; },
  };
  return { storage, read: () => serialized };
}

function result(
  roundId: string, onTime: number, passed: number, linkRecords: LinkRecord[] = [], abandoned = false,
): RoundResult {
  return {
    roundId, tally: { score: onTime * 100, combo: onTime, bestCombo: onTime, passed, onTime, smooth: 0, moves: 1 },
    moves: 1, shortest: 1, misses: [], catches: [], linkRecords, abandoned,
  };
}

const linkA = { fromId: "Dm7", toId: "G7" };
const linkB = { fromId: "G7", toId: "Cmaj7" };
const returnLink = { fromId: "Cmaj7", toId: "Dm7" };
const rec = (occurrence: number, onTime: boolean, shortest = false, link = linkA): LinkRecord =>
  ({ occurrence, link, onTime, shortest });

describe("v1 -> v2 migration / safe storage", () => {
  it("migrates the attached specimen and preserves legitimate progress and settings", () => {
    const backend = fakeStorage(JSON.stringify(v1));
    const s = createProgressStore(backend.storage);
    expect(s.persist.hasHydrated()).toBe(true);
    expect(s.getState()).toMatchObject({
      unlockedCount: 2, learnedKeys: ["C"], stats: {}, bestScore: 1200, bestCombo: 8,
      settings: { sound: false, labels: "none" }, roundsCompleted: 1, introSeen: true, revoiceSeen: false,
    });
    expect(s.getState().recentRounds[0]).toEqual({
      date: "2026-12-17", score: 1200, bestCombo: 8, accuracy: 0.8, moves: null, shortest: null,
    });
    expect(reviewCount(s.getState().stats)).toBe(0);
    expect(JSON.parse(backend.read() ?? "{}").version).toBe(PROGRESS_VERSION);
    expect(s.getState().finishRound(result("first", 30, 30), day)).toMatchObject({ newKey: null, blockedByLearning: true });
    expect(s.getState().unlockedCount).toBe(2);
    const reopened = createProgressStore(backend.storage);
    expect(reopened.getState().recentRounds[1].moves).toBeNull();
    expect(reopened.getState().recentRounds[0].moves).toBe(1);
    expect(reopened.getState().settings).toEqual({ sound: false, labels: "none" });
  });

  it("validates dates, allowed fields, ranges and nested settings without overriding actions", () => {
    const state = sanitizeProgress({
      unlockedCount: 2, learnedKeys: ["F", "C", "C", "G", "invalid"],
      bestScore: -1, bestCombo: Infinity, roundsCompleted: "8",
      settings: { sound: false }, introSeen: "true", lastOpened: "2026-02-30",
      firstOpened: "2024-02-29", finishRound: "not callable",
      recentRounds: [
        { date: "2026-12-18", score: -4, bestCombo: 3, accuracy: 1 },
        { date: "2026-12-18", score: 400, bestCombo: 3, accuracy: 0.8, moves: 5, shortest: 3 },
        { date: "2026-04-31", score: 100, bestCombo: 3, accuracy: 1 },
      ],
      stats: {
        "Dm7→G7": { appeared: 2, onTime: 1, shortestOnTime: 1, streak: 0, lastPlayed: "2026-12-18", inReview: true },
        "G7→Dm7": { appeared: 2, onTime: 1, shortestOnTime: 1, streak: 0, lastPlayed: day, inReview: true },
        "G7→Cmaj7": { appeared: 1, onTime: 99, shortestOnTime: 2, streak: 0, lastPlayed: day, inReview: true },
      }, appliedRoundIds: [1, "x", "x", ""],
    });
    expect(state.learnedKeys).toEqual(["C", "F"]);
    expect(state.settings).toEqual({ sound: false, labels: "c" });
    expect(state.bestScore).toBe(0);
    expect(state.bestCombo).toBe(0);
    expect(state.roundsCompleted).toBe(0);
    expect(state.lastOpened).toBeNull();
    expect(state.firstOpened).toBe("2024-02-29");
    expect(state).not.toHaveProperty("finishRound");
    expect(Object.keys(state.stats)).toEqual(["Dm7→G7"]);
    expect(state.recentRounds).toHaveLength(1);
    expect(state.appliedRoundIds).toEqual(["x"]);
    expect(validDate("2025-02-29")).toBe(false);
    expect(sanitizeProgress({ unlockedCount: 999, settings: { labels: "none" } }).unlockedCount).toBe(12);
    expect(sanitizeProgress({ unlockedCount: 0, settings: { labels: "none" } }).settings).toEqual({ sound: true, labels: "none" });
  });

  it("does not remain loading on malformed JSON or blocked reads", () => {
    const corrupt = fakeStorage("{bad json");
    const broken = createProgressStore(corrupt.storage);
    expect(broken.persist.hasHydrated()).toBe(true);
    broken.getState().setSound(false);
    expect(JSON.parse(corrupt.read() ?? "{}").state.settings.sound).toBe(false);
    let attemptedWrite = 0;
    const denied = createProgressStore({
      getItem: () => { throw new Error("storage unavailable"); },
      setItem: () => { attemptedWrite++; },
      removeItem: () => { attemptedWrite++; },
    });
    expect(denied.persist.hasHydrated()).toBe(true);
    expect(denied.getState().storageAvailable).toBe(false);
    denied.getState().markLearned("C");
    expect(denied.getState().learnedKeys).toEqual(["C"]);
    expect(attemptedWrite).toBe(0);
  });

  it("continues in memory on write denial and keeps newer-version data unchanged", () => {
    const denied = createProgressStore({
      getItem: () => null,
      setItem: () => { throw new Error("quota"); },
      removeItem: () => { throw new Error("denied"); },
    });
    denied.getState().setSound(false);
    expect(denied.getState()).toMatchObject({ storageAvailable: false, settings: { sound: false } });
    denied.getState().markLearned("C");
    expect(denied.getState().learnedKeys).toEqual(["C"]);
    const futureRaw = JSON.stringify({ version: 3, state: { settings: { sound: false }, futureData: true } });
    const backend = fakeStorage(futureRaw);
    const oldApp = createProgressStore(backend.storage);
    expect(oldApp.persist.hasHydrated()).toBe(true);
    expect(oldApp.getState().storageAvailable).toBe(false);
    oldApp.getState().setSound(false);
    oldApp.getState().resetAll();
    oldApp.persist.clearStorage();
    expect(backend.read()).toBe(futureRaw);
  });

  it("reports denied migration writes and has no hydration deadlock", () => {
    const s = createProgressStore({
      getItem: () => JSON.stringify(v1), setItem: () => { throw new Error("quota"); }, removeItem: () => {},
    });
    expect(s.getState().storageAvailable).toBe(false);
    expect(s.getState().bestScore).toBe(1200);
    expect(s.persist.hasHydrated()).toBe(true);
  });

  it("tracks the next local day welcome once and supports persisted recap/reset", () => {
    const backend = fakeStorage(JSON.stringify(v1));
    const s = createProgressStore(backend.storage);
    expect(s.getState().touchOpen("2026-12-17")).toBe(false);
    expect(s.getState().touchOpen(day)).toBe(true);
    expect(s.getState().touchOpen(day)).toBe(false);
    s.getState().markRevoiceSeen();
    expect(createProgressStore(backend.storage).getState()).toMatchObject({ welcomeBackShown: true, revoiceSeen: true });
    s.getState().resetAll();
    const fresh = createProgressStore(backend.storage).getState();
    expect(fresh).toMatchObject({ unlockedCount: 1, learnedKeys: [], stats: {}, bestScore: 0, bestCombo: 0, revoiceSeen: false, welcomeBackShown: true });
    expect(fresh.recentRounds).toEqual([]);
  });
});

describe("link stats / round disposition", () => {
  it("counts each appearance once and removes review only after two on-time successes", () => {
    const stats = foldLinkRecords({}, [
      rec(1, false), rec(1, true, true), rec(2, true, true),
      rec(3, false, false, linkB), rec(4, true), rec(4, false),
    ], false, day);
    expect(stats["Dm7→G7"]).toEqual({ appeared: 3, onTime: 2, shortestOnTime: 1, streak: 2, lastPlayed: day, inReview: false });
    expect(stats["G7→Cmaj7"].inReview).toBe(true);
  });

  it("keeps missed single-key return after opening F, retires it when F is learned", () => {
    const backend = fakeStorage();
    const s = createProgressStore(backend.storage);
    s.getState().markLearned("C");
    expect(s.getState().finishRound(result("open-f", 24, 30, [rec(1, false, false, returnLink)]), day).newKey).toBe("F");
    expect(s.getState().stats["Cmaj7→Dm7"].inReview).toBe(true);
    s.getState().markLearned("F");
    expect(s.getState().stats["Cmaj7→Dm7"]).toMatchObject({ appeared: 1, inReview: false });
    const reopen = createProgressStore(backend.storage);
    expect(reopen.getState().stats["Cmaj7→Dm7"].appeared).toBe(1);
    expect(reopen.getState().stats["Cmaj7→Dm7"].inReview).toBe(false);
  });

  it("does not save the same round twice, including after reopening", () => {
    const backend = fakeStorage();
    const s = createProgressStore(backend.storage);
    s.getState().markLearned("C");
    const r = result("retry-id", 1, 2, [rec(0, false), rec(1, true)]);
    expect(s.getState().finishRound(r, day).alreadySaved).toBe(false);
    expect(s.getState().finishRound(r, day).alreadySaved).toBe(true);
    const reopened = createProgressStore(backend.storage);
    expect(reopened.getState().finishRound(r, day).alreadySaved).toBe(true);
    expect(reopened.getState().roundsCompleted).toBe(1);
    expect(reopened.getState().stats["Dm7→G7"].appeared).toBe(2);
  });

  it("only applies failures on abandoning and does not change scores, unlocks, recent rounds or streak successes", () => {
    const s = createProgressStore(fakeStorage().storage);
    s.getState().markLearned("C");
    s.getState().finishRound(result("full", 1, 3, [rec(1, false), rec(2, true)]), day);
    const previous = s.getState();
    const abandoned = result("quit", 30, 30, [rec(1, true), rec(2, false, false, linkB)], true);
    s.getState().finishRound(abandoned, day);
    expect(s.getState()).toMatchObject({
      bestScore: previous.bestScore, bestCombo: previous.bestCombo, unlockedCount: previous.unlockedCount,
      roundsCompleted: previous.roundsCompleted, recentRounds: previous.recentRounds,
    });
    expect(s.getState().stats["Dm7→G7"]).toEqual(previous.stats["Dm7→G7"]);
    expect(s.getState().stats["G7→Cmaj7"]).toMatchObject({ appeared: 1, streak: 0, inReview: true });
    expect(s.getState().finishRound(abandoned, day).alreadySaved).toBe(true);
  });

  it.each([[24, 30, true], [23, 30, false], [33, 41, true], [32, 41, false], [0, 0, false]])(
    "uses actual unrounded %s/%s for unlock eligibility (%s)", (onTime, passed, qualifies) => {
      const s = createProgressStore(fakeStorage().storage);
      s.getState().markLearned("C");
      const got = s.getState().finishRound(result("round", onTime as number, passed as number), day);
      expect(got.newKey).toBe(qualifies ? "F" : null);
    },
  );

  it("keeps only the most recent twenty completed rounds", () => {
    const s = createProgressStore(fakeStorage().storage);
    for (let i = 1; i <= 21; i++) s.getState().finishRound(result("round-" + i, i, i + 1), day);
    expect(s.getState().roundsCompleted).toBe(21);
    expect(s.getState().recentRounds).toHaveLength(20);
    expect(s.getState().recentRounds[0].score).toBe(2100);
    expect(s.getState().recentRounds[19].score).toBe(200);
  });

  it("caps appliedRoundIds at the latest entries in finishRound and sanitizeProgress", () => {
    const total = APPLIED_ROUND_IDS_KEPT + 15;
    const s = createProgressStore(fakeStorage().storage);
    for (let i = 1; i <= total; i++) s.getState().finishRound(result("r-" + i, 1, 2), day);
    expect(s.getState().appliedRoundIds).toHaveLength(APPLIED_ROUND_IDS_KEPT);
    expect(s.getState().appliedRoundIds[0]).toBe(`r-${16}`);
    expect(s.getState().appliedRoundIds.at(-1)).toBe(`r-${total}`);
    const sanitized = sanitizeProgress({
      appliedRoundIds: Array.from({ length: total }, (_, i) => `s-${i + 1}`),
    });
    expect(sanitized.appliedRoundIds).toHaveLength(APPLIED_ROUND_IDS_KEPT);
    expect(sanitized.appliedRoundIds[0]).toBe(`s-${16}`);
    expect(sanitized.appliedRoundIds.at(-1)).toBe(`s-${total}`);
  });

  it("does not consume welcomeBackShown before intro is completed", () => {
    const s = createProgressStore(fakeStorage().storage);
    expect(s.getState().touchOpen("2026-12-17")).toBe(false);
    expect(s.getState().touchOpen(day)).toBe(false);
    expect(s.getState().welcomeBackShown).toBe(false);
    s.getState().markIntroSeen();
    expect(s.getState().touchOpen(day)).toBe(true);
    expect(s.getState().welcomeBackShown).toBe(true);
  });
});

it("keeps a reviewed link after exactly one on-time success", () => {
  const miss = foldLinkRecords({}, [rec(1, false)], false, day);
  const once = foldLinkRecords(miss, [rec(2, true, true)], false, day);
  expect(once["Dm7→G7"]).toMatchObject({ appeared: 2, streak: 1, inReview: true });
  const twice = foldLinkRecords(once, [rec(3, true)], false, day);
  expect(twice["Dm7→G7"]).toMatchObject({ appeared: 3, streak: 2, inReview: false });
});
