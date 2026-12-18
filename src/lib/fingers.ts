import { KEYBOARD_HIGH, KEYBOARD_LOW, isBlackKey } from "./music";
import { FINGER_TEXT } from "./strings";

export type FingerId = 1 | 2 | 3;
export type Finger = { readonly id: FingerId; readonly midi: number };
export const FINGER_IDS = [1, 2, 3] as const;
export const FOURTH_FINGER = FINGER_TEXT.fourth;
export const OCCUPIED = FINGER_TEXT.occupied;
export const RANGE = FINGER_TEXT.range;

export const fingersForHand = (hand: readonly number[]): Finger[] =>
  [...hand].sort((a, b) => a - b).slice(0, 3).map((midi, i) => ({ id: FINGER_IDS[i], midi }));
export const notesForFingers = (fingers: readonly Finger[]) =>
  fingers.map(({ midi }) => midi).sort((a, b) => a - b);
export const fingerAt = (fingers: readonly Finger[], midi: number) => fingers.find((f) => f.midi === midi);
export type FingerResult = { fingers: Finger[]; playedMidi?: number; selectedId?: FingerId; notice?: string };

export function placeFinger(fingers: readonly Finger[], midi: number): FingerResult {
  if (!Number.isInteger(midi) || midi < KEYBOARD_LOW || midi > KEYBOARD_HIGH) {
    return { fingers: [...fingers], notice: RANGE };
  }
  if (fingerAt(fingers, midi)) return { fingers: [...fingers], notice: OCCUPIED };
  const id = FINGER_IDS.find((id) => !fingers.some((f) => f.id === id));
  if (!id) return { fingers: [...fingers], notice: FOURTH_FINGER };
  return { fingers: [...fingers, { id, midi }], selectedId: id, playedMidi: midi };
}

export function moveFinger(fingers: readonly Finger[], id: FingerId, midi: number): FingerResult {
  if (!Number.isInteger(midi) || midi < KEYBOARD_LOW || midi > KEYBOARD_HIGH) {
    return { fingers: [...fingers], notice: RANGE };
  }
  const finger = fingers.find((f) => f.id === id);
  if (!finger || finger.midi === midi) return { fingers: [...fingers] };
  if (fingerAt(fingers, midi)) return { fingers: [...fingers], notice: OCCUPIED };
  return {
    fingers: fingers.map((f) => f.id === id ? { id, midi } : f),
    selectedId: id, playedMidi: midi,
  };
}

export const removeFinger = (fingers: readonly Finger[], id: FingerId): FingerResult => ({
  fingers: fingers.filter((f) => f.id !== id),
});

export function placeNextWhite(fingers: readonly Finger[]): FingerResult {
  const ordered = [...Array.from({ length: KEYBOARD_HIGH - 59 }, (_, i) => i + 60),
    ...Array.from({ length: 60 - KEYBOARD_LOW }, (_, i) => KEYBOARD_LOW + i)];
  const midi = ordered.find((m) => !isBlackKey(m) && !fingerAt(fingers, m));
  return midi === undefined ? { fingers: [...fingers], notice: FOURTH_FINGER } : placeFinger(fingers, midi);
}
