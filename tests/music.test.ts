import { describe, expect, it } from "vitest";
import {
  ALL_CHORDS, ALL_PROBLEMS, KEY_ORDER, KEYBOARD_HIGH, KEYBOARD_LOW, canonicalVoicing,
  chordsForKey, isBlackKey, spelledName, validRoots,
} from "@/lib/music";

// 설계서 5장의 코드 표 그대로 (루트, 3음, 7음)
const DOC_TABLE: Record<string, string[]> = {
  C: ["Dm7: D, F, C", "G7: G, B, F", "Cmaj7: C, E, B"],
  F: ["Gm7: G, B♭, F", "C7: C, E, B♭", "Fmaj7: F, A, E"],
  "B♭": ["Cm7: C, E♭, B♭", "F7: F, A, E♭", "B♭maj7: B♭, D, A"],
  "E♭": ["Fm7: F, A♭, E♭", "B♭7: B♭, D, A♭", "E♭maj7: E♭, G, D"],
  "A♭": ["B♭m7: B♭, D♭, A♭", "E♭7: E♭, G, D♭", "A♭maj7: A♭, C, G"],
  "D♭": ["E♭m7: E♭, G♭, D♭", "A♭7: A♭, C, G♭", "D♭maj7: D♭, F, C"],
  "G♭": ["A♭m7: A♭, C♭, G♭", "D♭7: D♭, F, C♭", "G♭maj7: G♭, B♭, F"],
  B: ["C#m7: C#, E, B", "F#7: F#, A#, E", "Bmaj7: B, D#, A#"],
  E: ["F#m7: F#, A, E", "B7: B, D#, A", "Emaj7: E, G#, D#"],
  A: ["Bm7: B, D, A", "E7: E, G#, D", "Amaj7: A, C#, G#"],
  D: ["Em7: E, G, D", "A7: A, C#, G", "Dmaj7: D, F#, C#"],
  G: ["Am7: A, C, G", "D7: D, F#, C", "Gmaj7: G, B, F#"],
};

describe("음악 규칙", () => {
  it("조 순서가 C, F, B♭ … G (4도씩)", () => {
    expect([...KEY_ORDER]).toEqual(["C", "F", "B♭", "E♭", "A♭", "D♭", "G♭", "B", "E", "A", "D", "G"]);
  });

  it("규칙으로 만든 코드가 설계서 5장의 표와 모두 같다", () => {
    for (const key of KEY_ORDER) {
      const got = chordsForKey(key).map(
        (c) => `${c.name}: ${spelledName(c.root)}, ${spelledName(c.third)}, ${spelledName(c.seventh)}`,
      );
      expect(got).toEqual(DOC_TABLE[key]);
    }
  });

  it("36개 코드가 겹치지 않고 문제는 72개", () => {
    expect(ALL_CHORDS).toHaveLength(36);
    expect(new Set(ALL_CHORDS.map((c) => c.id)).size).toBe(36);
    expect(ALL_PROBLEMS).toHaveLength(72);
    expect(new Set(ALL_PROBLEMS.map((p) => p.id)).size).toBe(72);
  });

  it("건반은 C3~E5, 흰 건반 17개와 검은 건반 12개", () => {
    let white = 0, black = 0;
    for (let m = KEYBOARD_LOW; m <= KEYBOARD_HIGH; m++) (isBlackKey(m) ? black++ : white++);
    expect([white, black]).toEqual([17, 12]);
  });

  it("모든 정답이 건반 범위 안에 들어온다", () => {
    for (const p of ALL_PROBLEMS) {
      const v = canonicalVoicing(p);
      expect(v[0]).toBeGreaterThanOrEqual(KEYBOARD_LOW);
      expect(v[2]).toBeLessThanOrEqual(KEYBOARD_HIGH);
      expect(validRoots(p).length).toBeGreaterThanOrEqual(1);
    }
  });

  it("가장 넓은 정답은 Bmaj7의 1-7-3 (B3, A#4, D#5)", () => {
    const p = ALL_PROBLEMS.find((x) => x.id === "Bmaj7/173")!;
    expect(canonicalVoicing(p)).toEqual([59, 70, 75]);
    const maxTop = Math.max(...ALL_PROBLEMS.map((x) => canonicalVoicing(x)[2]));
    expect(maxTop).toBe(75);
  });
});
