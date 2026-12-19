import { learningRings } from "./learn";
import { chordsForKey, keyLabel, moveCost, parFor, roleFor, type Chord, type Hand, type KeyName, type Shape } from "./music";

/** Teaching has the same rules as the pupil, but deliberately owns no progress state. */
export type DemoTransition = 0 | 1 | 2;
export const DEMO_TRANSITIONS = ["ii → V", "V → I", "I → ii"] as const;
export function demoExample(key: KeyName, shape: Shape, transition: DemoTransition) {
  const chords = chordsForKey(key);
  const hands = learningRings(key)[shape === "137" ? 0 : 1];
  const next = (transition + 1) % 3;
  const from = hands[transition];
  const to = hands[next];
  const source = chords[transition];
  const goal = chords[next];
  const rows = ([0, 1, 2] as const).map(index => ({
    sourceMidi: from[index], targetMidi: to[index],
    sourceLabel: keyLabel(from[index], source), targetLabel: keyLabel(to[index], goal),
    sourceRole: roleFor(source, from[index]), targetRole: roleFor(goal, to[index]),
    offset: to[index] - from[index], isRoot: index === 0,
  }));
  return { from, to, source, goal, rows, distance: moveCost(from, to),
    common: from.slice(1).filter(midi => to.slice(1).includes(midi)) };
}

export function bookExamples(lessonKey?: KeyName) {
  // The active C lesson cannot see its own example; D is the fixed alternate workbook.
  const key = lessonKey === "C" ? "D" : "C";
  const first = demoExample(key, "137", 0);
  const second = demoExample(key, "173", 0);
  const shift = key === "D" ? 2 : 0;
  const transpose = (notes: Hand) => notes.map(n => n + shift) as unknown as Hand;
  const farStart = transpose([50, 53, 60]);
  const closeStart = transpose([50, 60, 65]);
  const far = parFor(farStart, first.goal);
  const close = parFor(closeStart, first.goal);
  const fifthMidi = first.from[0] + 7;
  const wrong = [first.to[0], first.to[1], first.to[2] + 1] as Hand;
  return { key, first, second, farStart, closeStart, far, close, fifthMidi, wrong,
    stepFrom: 72 + shift, stepTo: 71 + shift, chromaticFrom: 60 + shift, chromaticTo: 61 + shift };
}

export function namedHand(hand: readonly number[], chord?: Chord) {
  return hand.map(n => keyLabel(n, chord)).join(" · ");
}
