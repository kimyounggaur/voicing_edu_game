import { keyLabel, roleFor, type Chord } from "./music";
import type { RoundState } from "./round";

/** 손이 실제로 짚는 음(루트·3음·7음)인가. 5음은 쉘 보이싱에서 짚지 않는다. */
function inShell(chord: Chord, midi: number): boolean {
  const role = roleFor(chord, midi);
  return role !== null && role !== "5";
}

/**
 * 건반 한 칸에 적는 음 이름.
 * 1. 지금 잡을 코드(chord)가 짚는 음은 그 코드의 철자로 적는다.
 * 2. 아직 쥐고 있는 앞 코드(fromChord)가 짚는 음은 앞 코드의 철자로 적는다.
 * 3. 나머지 건반은 지금 잡을 코드가 속한 조의 음계와 조표를 따른다.
 * 코드를 모르면 검은건반은 샵이다. 같은 순간에는 같은 소리가 모든 옥타브에서 같은 이름이다.
 */
export function keyNameFor(midi: number, chord?: Chord | null, fromChord?: Chord | null, withOctave = true): string {
  if (chord && inShell(chord, midi)) return keyLabel(midi, chord, withOctave);
  if (fromChord && inShell(fromChord, midi)) return keyLabel(midi, fromChord, withOctave);
  return keyLabel(midi, chord ?? fromChord ?? undefined, withOctave);
}

/**
 * 합주에서 손이 지금 준비하는 코드.
 * 이번 코드를 잡은 뒤에는 다음 코드를 미리 짚고, 아직 못 잡았으면 이번 코드를 잡는다.
 */
export function chordBeingPrepared(state: Pick<RoundState, "current" | "picker">): Chord | undefined {
  const next = state.picker.queue[0];
  if (!state.current) return next;
  return state.current.caught ? next ?? state.current.chord : state.current.chord;
}
