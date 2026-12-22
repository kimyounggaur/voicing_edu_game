/**
 * 화면의 자리. 세로로 든 폰에서는 앱이 판 전체를 90도 돌려 그린다(Landscape.tsx).
 * 브라우저가 주는 사각형은 돌아간 뒤의 값이므로, 판 안쪽의 가로·세로로 되돌려 쓴다.
 */
import { KEYBOARD_HIGH, KEYBOARD_LOW, isBlackKey } from "@/lib/music";
import { keyboardKeyCenter } from "@/lib/voiceView";

export interface Rect { left: number; top: number; right: number; bottom: number; width: number; height: number }
export interface Box { left: number; top: number; width: number; height: number }
export interface StageKey { midi: number; black: boolean; x: number }
/** 무대가 그려질 자리. 단위는 판 안쪽의 px이고, 왼쪽 위가 0이다. */
export interface StageBox { width: number; height: number; keysLeft: number; keysWidth: number; keys: StageKey[] }

export function toLogical(rect: Rect, frame: Rect, rotated: boolean): Box {
  return rotated
    ? { left: rect.top - frame.top, top: frame.right - rect.right, width: rect.height, height: rect.width }
    : { left: rect.left - frame.left, top: rect.top - frame.top, width: rect.width, height: rect.height };
}

/** frame: 판 전체, bed: 건반을 둘러싼 테, keys: 건반이 실제로 놓인 곳. 자리가 아직 없으면 null. */
export function stageBox(frame: Rect, bed: Rect, keys: Rect, rotated: boolean): StageBox | null {
  const whole = toLogical(frame, frame, rotated), edge = toLogical(bed, frame, rotated), row = toLogical(keys, frame, rotated);
  if (whole.width < 1 || edge.top < 1 || row.width < 1) return null;
  const list: StageKey[] = [];
  for (let midi = KEYBOARD_LOW; midi <= KEYBOARD_HIGH; midi++)
    list.push({ midi, black: isBlackKey(midi), x: row.left + (keyboardKeyCenter(midi)! / 100) * row.width });
  return { width: whole.width, height: edge.top, keysLeft: row.left, keysWidth: row.width, keys: list };
}
