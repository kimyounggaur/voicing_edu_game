import { createLearnState, type LearnMark, type LearnState } from "./learn";
import { fingersForHand, notesForFingers, type Finger } from "./fingers";
import { KEYBOARD_HIGH, KEYBOARD_LOW, type KeyName } from "./music";

/** Versioned resume data, independent of the existing progress format. */
export type LessonResume = {
  key: KeyName;
  courseRevision: 1;
  stepIndex: number;
  marks: LearnMark[];
  attempts: number;
  helpUsed: boolean;
  fingers: Finger[];
};

/** Always resume at a solving state; never infer completion from a stored hand. */
export function restoreLesson(key: KeyName, recap: boolean, saved?: LessonResume | null): {
  state: LearnState; fingers: Finger[]; helpUsed: boolean;
} {
  const initial = createLearnState(key, recap);
  const fallback = { state: initial, fingers: fingersForHand(initial.notes), helpUsed: false };
  if (recap || !saved || saved.key !== key || saved.courseRevision !== 1 ||
      !Number.isInteger(saved.stepIndex) || saved.stepIndex < 0 || saved.stepIndex >= initial.steps.length ||
      !Array.isArray(saved.marks) || saved.marks.length !== initial.steps.length ||
      saved.marks.some((mark, i) => i < saved.stepIndex ? mark !== "●" && mark !== "◐" : mark !== "○") ||
      !Number.isInteger(saved.attempts) || saved.attempts < 0 || saved.attempts > 2 ||
      typeof saved.helpUsed !== "boolean" || !Array.isArray(saved.fingers) || saved.fingers.length > 3 ||
      saved.fingers.some(f => !f || ![1, 2, 3].includes(f.id) || !Number.isInteger(f.midi) || f.midi < KEYBOARD_LOW || f.midi > KEYBOARD_HIGH) ||
      new Set(saved.fingers.map(f=>f.id)).size !== saved.fingers.length ||
      new Set(saved.fingers.map(f=>f.midi)).size !== saved.fingers.length) return fallback;
  return {
    state: {...initial, index: saved.stepIndex, marks: [...saved.marks], notes: notesForFingers(saved.fingers), attempts:saved.attempts},
    fingers: saved.fingers.map(f=>({...f})),
    helpUsed: saved.helpUsed || saved.attempts >= 2,
  };
}

export function checkpointLesson(key: KeyName, state: LearnState, fingers: readonly Finger[], helpUsed: boolean): LessonResume | null {
  if (state.recap || state.status === "complete") return null;
  const marks = state.marks.map((m,i) => i >= state.index ? "○" : m) as LearnMark[];
  return {
    key, courseRevision: 1, stepIndex: state.index, marks,
    attempts: Math.min(state.attempts,2),
    helpUsed: helpUsed || state.status === "assisted",
    fingers: fingers.map(f=>({...f})),
  };
}
