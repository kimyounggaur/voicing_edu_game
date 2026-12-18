import {
  chordsForKey, KEY_ORDER, moveCost, placements, parFor, normalizedHand, keyLabel,
  type KeyName, type Chord, type Hand, type Shape,
} from "./music";
import { judge, feedbackText, type GradeResult } from "./grade";
import { LEARN_TEXT } from "./strings";

export type LearnNeed = "shell" | "par" | "revoice";
export type LearnStep = {
  chord: Chord;
  previousChord: Chord | null;
  start: Hand | null;
  answer: Hand;
  need: LearnNeed;
  distance?: number;
  revoiceHands?: readonly Hand[];
  recap?: boolean;
};
type Ring = readonly [Hand, Hand, Hand];
export const equalHand = (a: readonly number[] | null, b: readonly number[] | null) =>
  a !== null && b !== null && a.length === b.length && a.every((n, i) => n === b[i]);

/** Only unique 1→1→2 shortest loops that return to exactly the starting position. */
export function learningRings(key: KeyName): readonly [Ring, Ring] {
  const [ii, v, tonic] = chordsForKey(key);
  const rings: { shape: Shape; hands: Ring }[] = [];
  for (const placement of placements(ii)) {
    const iiHand = placement.notes;
    const toV = parFor(iiHand, v);
    if (toV.cost !== 1 || toV.hands.length !== 1) continue;
    const vHand = toV.hands[0];
    const toI = parFor(vHand, tonic);
    if (toI.cost !== 1 || toI.hands.length !== 1) continue;
    const iHand = toI.hands[0];
    const back = parFor(iHand, ii);
    if (back.cost !== 2 || back.hands.length !== 1 || !equalHand(back.hands[0], iiHand)) continue;
    rings.push({ shape: placement.shape, hands: [iiHand, vHand, iHand] });
  }
  const a = rings.filter(({ shape }) => shape === "137");
  const b = rings.filter(({ shape }) => shape === "173");
  if (a.length !== 1 || b.length !== 1) throw new Error(`${key}: expected one 137 and one 173 closed learning ring; found ${a.length}/${b.length}`);
  return [a[0].hands, b[0].hands];
}

export function validateStep(step: LearnStep) {
  if (!judge(step.chord, step.answer).ok) throw new Error(`${step.chord.id}: invalid correction ${step.answer}`);
  if (step.need === "shell") return;
  if (!step.start || !step.previousChord || !judge(step.previousChord, step.start).ok) throw new Error(`${step.chord.id}: invalid start ${step.start}`);
  if (step.need === "par") {
    const { cost, hands } = parFor(step.start, step.chord);
    const max = step.recap ? 11 : 2;
    if (cost <= 0 || cost > max || cost !== step.distance || hands.length !== 1 || !equalHand(hands[0], step.answer)) {
      throw new Error(`${step.chord.id}: start ${step.start} expected ${step.answer}/${step.distance}; par ${cost}, candidates ${hands.join(";")}`);
    }
  } else if (step.revoiceHands?.some((hand) => equalHand(hand, step.start) || !judge(step.chord, hand).ok) ||
      !step.revoiceHands?.some((hand) => equalHand(hand, step.answer))) throw new Error("Invalid recap alternatives");
}

export function learningSteps(key: KeyName): LearnStep[] {
  const [ii, v, tonic] = chordsForKey(key);
  const [first, second] = learningRings(key);
  const index = KEY_ORDER.indexOf(key);
  const previousKey = index === 0 ? null : KEY_ORDER[index - 1];
  const previousChord = previousKey ? chordsForKey(previousKey)[2] : null;
  const previous = previousKey ? learningRings(previousKey)[1][2] : null;
  if (moveCost(first[2], second[2]) !== 12) throw new Error(`${key}: I revoice expected 12 semitones`);
  const steps: LearnStep[] = [
    { chord: ii, previousChord, start: previous, answer: first[0], need: previous ? "par" : "shell", distance: previous ? 2 : undefined },
    { chord: v, previousChord: ii, start: first[0], answer: first[1], need: "par", distance: 1 },
    { chord: tonic, previousChord: v, start: first[1], answer: first[2], need: "par", distance: 1 },
    { chord: ii, previousChord: tonic, start: second[2], answer: second[0], need: "par", distance: 2 },
    { chord: v, previousChord: ii, start: second[0], answer: second[1], need: "par", distance: 1 },
    { chord: tonic, previousChord: v, start: second[1], answer: second[2], need: "par", distance: 1 },
  ];
  steps.forEach(validateStep);
  return steps;
}

/** Recap is a distinct three-step course, not a relaxation of the 72 normal steps. */
export function recapSteps(revoiced: Hand = [50, 60, 65]): LearnStep[] {
  const [ii, v] = chordsForKey("C");
  const far: Hand = [50, 53, 60];
  const { hands, cost } = parFor(revoiced, v);
  const steps: LearnStep[] = [
    { chord: v, previousChord: ii, start: far, answer: [55, 59, 65], distance: 11, need: "par", recap: true },
    { chord: ii, previousChord: ii, start: far, answer: [50, 60, 65], revoiceHands: [[50, 60, 65], [62, 65, 72]], need: "revoice", recap: true },
    { chord: v, previousChord: ii, start: revoiced, answer: hands[0], distance: cost, need: "par", recap: true },
  ];
  if (cost !== 1 || hands.length !== 1) throw new Error("Recap requires unique one-semitone path");
  steps.forEach(validateStep);
  return steps;
}

export type LearnStatus = "solving" | "assisted" | "correct" | "complete";
export type LearnMark = "○" | "●" | "◐";
export type LearnState = {
  steps: readonly LearnStep[];
  index: number;
  status: LearnStatus;
  notes: readonly number[];
  attempts: number;
  marks: readonly LearnMark[];
  feedback: string;
  problemMidi?: number;
  result?: GradeResult;
  transition?: string;
  /** The source chord played on an intentional lesson reset or shape switch, never an answer preview. */
  transitionHand?: Hand;
  recap: boolean;
};

export function createLearnState(key: KeyName, recap = false): LearnState {
  const steps = recap ? recapSteps() : learningSteps(key);
  return {
    steps, index: 0, status: "solving", notes: steps[0].start || [], attempts: 0,
    marks: steps.map(() => "○"), feedback: "", recap,
  };
}

export const LOCKED_FEEDBACK = LEARN_TEXT.locked;
export const CORRECT_LOCKED_FEEDBACK = LEARN_TEXT.correctLocked;
export function editLearn(state: LearnState, notes: readonly number[]): LearnState {
  if (state.status !== "solving") return { ...state, feedback: state.status === "assisted" ? LOCKED_FEEDBACK : CORRECT_LOCKED_FEEDBACK };
  return { ...state, notes: [...notes], problemMidi: undefined, feedback: "", transition: undefined, transitionHand: undefined, result: undefined };
}

export function confirmLearn(state: LearnState): LearnState {
  if (state.status === "complete") return state;
  const step = state.steps[state.index];
  if (state.status === "correct") {
    const index = state.index + 1;
    if (index >= state.steps.length) return { ...state, status: "complete" };
    let steps = state.steps;
    if (state.recap && index === 2) {
      const actual = normalizedHand(state.notes);
      if (!actual) throw new Error("Missing actual recap position");
      steps = recapSteps(actual);
    }
    const next = steps[index];
    let transition: string | undefined;
    let transitionHand: Hand | undefined;
    if (!state.recap && index === 1 && step.need === "shell" && !equalHand(state.notes, next.start)) {
      transition = LEARN_TEXT.moveC;
      transitionHand = next.start ?? undefined;
    } else if (!state.recap && index === 3 && next.start) {
      transition = LEARN_TEXT.moveI(next.previousChord?.name ?? "");
      transitionHand = next.start;
    } else if (state.recap && index === 1) {
      transition = LEARN_TEXT.returnDm7;
      transitionHand = next.start ?? undefined;
    }
    return {
      ...state, steps, index, status: "solving", notes: next.start || [], attempts: 0,
      feedback: "", problemMidi: undefined, result: undefined, transition, transitionHand,
    };
  }
  const result = judge(step.chord, state.notes, step.start);
  if (!result.ok && result.kind === "count") {
    return { ...state, feedback: feedbackText(result, step.chord, step.start, step.previousChord ?? undefined), result };
  }
  const pass = result.ok && (
    step.need === "shell" || (step.need === "par" && result.kind === "ok.par") ||
    (step.need === "revoice" && step.revoiceHands?.some((h) => equalHand(h, result.hand)))
  );
  if (pass && result.ok) {
    const marks = state.marks.map((m, i) => i === state.index ? (state.attempts > 0 ? "◐" : "●") : m) as LearnMark[];
    const feedback = step.need === "revoice"
      ? LEARN_TEXT.revoiced
      : step.need === "shell" ? LEARN_TEXT.shellSuccess(step.chord.name)
      : feedbackText(result, step.chord, step.start, step.previousChord ?? undefined);
    return { ...state, status: "correct", notes: result.hand, marks, result, feedback, transition: undefined, problemMidi: undefined };
  }
  const attempts = state.attempts + 1;
  if (attempts >= 2) {
    return {
      ...state, attempts, status: "assisted", notes: step.answer,
      feedback: LOCKED_FEEDBACK, problemMidi: undefined, result, transition: undefined,
    };
  }
  const feedback = step.need === "revoice" && (result.ok || result.kind === "stay")
    ? LEARN_TEXT.revoiceError
    : feedbackText(result, step.chord, step.start, step.previousChord ?? undefined);
  return { ...state, attempts, feedback, result, transition: undefined, problemMidi: result.ok ? undefined : result.midi };
}

export function stepPrompt(step: LearnStep): string {
  return step.need === "shell" ? LEARN_TEXT.shellPrompt
    : step.need === "revoice" ? LEARN_TEXT.revoicePrompt
    : LEARN_TEXT.parPrompt;
}

/** Spell actual notes against their current chords, not enharmonic keyboard shortcuts. */
export function displayHand(hand: readonly number[], chord: Chord) {
  return hand.map((m) => keyLabel(m, chord, true)).join("·");
}
