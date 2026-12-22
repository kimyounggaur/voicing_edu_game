"use client";
import { create } from "zustand";
import { KEY_ORDER, KEYBOARD_LOW, KEYBOARD_HIGH, type KeyName } from "@/lib/music";
import type { LessonResume } from "@/lib/lessonResume";
import type { Finger } from "@/lib/fingers";
import type { LearnMark } from "@/lib/learn";
import type { StagePref } from "@/lib/stage/stageGate";

export const STUDIO_KEY = "voicing-studio-ui-v1";
export type StudioPrefs = { version: 1; motion: "system" | "reduced"; art: "auto" | "still"; lessonInput: "direct" | "select"; stage: StagePref; resume: LessonResume | null };
type ProgressContext = { unlockedCount: number; learnedKeys: readonly KeyName[] };
type Storage = { getItem: (key: string) => string | null; setItem: (key: string, value: string) => void; removeItem: (key: string) => void };
const defaults = (): StudioPrefs => ({ version: 1, motion: "system", art: "auto", lessonInput: "direct", stage: "auto", resume: null });
const object = (x: unknown): Record<string, unknown> => typeof x === "object" && x !== null && !Array.isArray(x) ? x as Record<string, unknown> : {};
export function validateResume(value: unknown, context: ProgressContext): LessonResume | null {
  const r = object(value);
  if (r.courseRevision !== 1 || !KEY_ORDER.slice(0, context.unlockedCount).includes(r.key as KeyName) || context.learnedKeys.includes(r.key as KeyName)) return null;
  const n = r.stepIndex;
  if (typeof n !== "number" || !Number.isInteger(n) || n < 0 || n >= 6 || !Array.isArray(r.marks) || r.marks.length !== 6 ||
    !r.marks.every((v, i) => i < n ? v === "●" || v === "◐" : v === "○")) return null;
  if (typeof r.attempts !== "number" || !Number.isSafeInteger(r.attempts) || r.attempts < 0 || r.attempts > 2 ||
    typeof r.helpUsed !== "boolean" || !Array.isArray(r.fingers) || r.fingers.length > 3) return null;
  const ids = new Set<number>(), midis = new Set<number>(), fingers: Finger[] = [];
  for (const input of r.fingers) {
    const f = object(input);
    if (typeof f.id !== "number" || ![1,2,3].includes(f.id) || ids.has(f.id) || typeof f.midi !== "number" ||
      !Number.isInteger(f.midi) || f.midi < KEYBOARD_LOW || f.midi > KEYBOARD_HIGH || midis.has(f.midi)) return null;
    ids.add(f.id); midis.add(f.midi); fingers.push({ id: f.id as Finger["id"], midi: f.midi });
  }
  return { key: r.key as KeyName, courseRevision: 1, stepIndex: n, marks: [...r.marks] as LearnMark[], attempts: r.attempts, helpUsed: r.helpUsed, fingers };
}
export function parseStudioPrefs(raw: string | null, context: ProgressContext): { prefs: StudioPrefs; future: boolean } {
  if (raw === null) return { prefs: defaults(), future: false };
  try {
    const data = object(JSON.parse(raw));
    if (typeof data.version === "number" && data.version > 1) return { prefs: defaults(), future: true };
    if (data.version !== 1) return { prefs: defaults(), future: false };
    return { future: false, prefs: { version: 1, motion: data.motion === "reduced" ? "reduced" : "system",
      art: data.art === "still" ? "still" : "auto", lessonInput: data.lessonInput === "select" ? "select" : "direct",
      stage: data.stage === "on" || data.stage === "off" ? data.stage : "auto",
      resume: validateResume(data.resume, context) } };
  } catch { return { prefs: defaults(), future: false }; }
}
type State = StudioPrefs & { available: boolean; loaded: boolean;
  hydrate: (context: ProgressContext) => void;
  configure: (update: Partial<Pick<StudioPrefs, "motion"|"art"|"lessonInput"|"stage">>) => void;
  checkpoint: (resume: LessonResume | null, context: ProgressContext) => void;
  reset: () => void };
function browserStorage(): Storage {
  return { getItem: key => window.localStorage.getItem(key), setItem: (key, value) => window.localStorage.setItem(key, value), removeItem: key => window.localStorage.removeItem(key) };
}
export function createStudioPrefsStore(storage = browserStorage()) {
  let writable = true;
  return create<State>((set, get) => {
    const save = () => {
      if (!writable || !get().loaded) return;
      const { version, motion, art, lessonInput, stage, resume } = get();
      try { storage.setItem(STUDIO_KEY, JSON.stringify({ version, motion, art, lessonInput, stage, resume })); }
      catch { writable = false; set({ available: false }); }
    };
    return { ...defaults(), available: true, loaded: false,
      hydrate: context => {
        if (get().loaded) return;
        try {
          const result = parseStudioPrefs(storage.getItem(STUDIO_KEY), context);
          writable = !result.future;
          set({ ...result.prefs, available: writable, loaded: true });
        } catch { writable = false; set({ available:false, loaded:true }); }
      },
      configure: update => { set(update); save(); },
      checkpoint: (resume, context) => {
        const validated = validateResume(resume, context);
        if (resume && !validated) return;
        set({ resume: validated }); save();
      },
      reset: () => {
        set(defaults());
        if (writable) try { storage.removeItem(STUDIO_KEY); } catch { writable = false; set({ available: false }); }
      },
    };
  });
}
export const useStudioPrefs = createStudioPrefsStore();
